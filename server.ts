import compression from 'compression';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { fileURLToPath } from 'url';
import {
  checkOrderNotifyRateLimit,
  dispatchNewOrderEmail,
  getEmailNotifierStatus,
  validateOrderEmailPayload,
} from './server/orderEmailNotifier.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfig = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8')
) as { apiKey: string; projectId: string; firestoreDatabaseId: string };

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const BOOTSTRAPPED_ADMIN_EMAIL = 'alijang6629@gmail.com';
const VAULT_SIGNING_KEY =
  process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface ClaimedLockRecord {
  email: string;
  passwordHash: string;
  lockEnabled: boolean;
  rosterLocked?: boolean;
}

const MAX_TEAM_MEMBERS = 2;

interface TeamCredentialRecord {
  inviteId: string;
  name: string;
  email: string;
  role: 'CEO' | 'Manager' | 'Admin' | 'Staff';
  status: 'Active' | 'Suspended';
  passwordHash: string;
  claimedUid?: string;
  grantedBy: string;
  grantedByEmail: string;
  createdAt?: string;
}

let claimedLockCache: ClaimedLockRecord | null = null;
let teamCacheWarmed = false;
const teamCredentialsCache = new Map<string, TeamCredentialRecord>();

function emailToInviteIdServer(email: string): string {
  const normalized = email.trim().toLowerCase();
  const safe = normalized.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 96);
  return `inv-${safe}`;
}

const PBKDF2_V2_ITERATIONS = 600000;
const VAULT_COOKIE_NAME = 'zm_admin_vault';
const ALLOWED_GOOGLE_API_HOSTS = new Set([
  'identitytoolkit.googleapis.com',
  'firestore.googleapis.com',
]);

function assertSafeGoogleApiUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' || !ALLOWED_GOOGLE_API_HOSTS.has(parsed.hostname)) {
    throw new Error('Blocked disallowed outbound request target.');
  }
  return parsed;
}

function hashLockPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .pbkdf2Sync(password, salt, PBKDF2_V2_ITERATIONS, 32, 'sha256')
    .toString('hex');
  return `pbkdf2v2$${salt}$${derived}`;
}

function verifyPasswordHash(password: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 3) return false;
  const [alg, salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  try {
    if (alg === 'pbkdf2v2') {
      const derived = crypto.pbkdf2Sync(password, salt, PBKDF2_V2_ITERATIONS, 32, 'sha256');
      const storedBuf = Buffer.from(hexHash, 'hex');
      if (derived.length !== storedBuf.length) return false;
      return crypto.timingSafeEqual(derived, storedBuf);
    }
    if (alg === 'pbkdf2') {
      const derived = crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256');
      const storedBuf = Buffer.from(hexHash, 'hex');
      if (derived.length !== storedBuf.length) return false;
      return crypto.timingSafeEqual(derived, storedBuf);
    }
    if (alg === 'scrypt') {
      const derived = crypto.scryptSync(password, salt, 64);
      const storedBuf = Buffer.from(hexHash, 'hex');
      if (derived.length !== storedBuf.length) return false;
      return crypto.timingSafeEqual(derived, storedBuf);
    }
    return false;
  } catch {
    return false;
  }
}

function verifyEnvPassword(input: string, envSecret: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(envSecret).digest();
  return crypto.timingSafeEqual(a, b);
}

function signPreAuthToken(email: string, role: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      kind: 'preauth',
      email: email.toLowerCase(),
      role,
      exp: Date.now() + 5 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', VAULT_SIGNING_KEY)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyPreAuthToken(token: string, expectedEmail: string): boolean {
  const dot = token.indexOf('.');
  if (dot <= 0) return false;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expectedSig = crypto
    .createHmac('sha256', VAULT_SIGNING_KEY)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      kind?: string;
      email?: string;
      exp?: number;
    };
    return (
      parsed.kind === 'preauth' &&
      parsed.email === expectedEmail.toLowerCase() &&
      typeof parsed.exp === 'number' &&
      parsed.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function signVaultToken(email: string, uid: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      alg: 'HS256',
      email: email.toLowerCase(),
      uid,
      jti: crypto.randomBytes(12).toString('hex'),
      iat: Date.now(),
      exp: Date.now() + 8 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', VAULT_SIGNING_KEY)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyVaultToken(token: string, expectedUid: string, expectedEmail?: string): boolean {
  const dot = token.indexOf('.');
  if (dot <= 0) return false;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expectedSig = crypto
    .createHmac('sha256', VAULT_SIGNING_KEY)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      alg?: string;
      uid?: string;
      email?: string;
      exp?: number;
    };
    const emailMatches =
      !expectedEmail ||
      (typeof parsed.email === 'string' && parsed.email === expectedEmail.toLowerCase());
    return (
      parsed.alg === 'HS256' &&
      parsed.uid === expectedUid &&
      emailMatches &&
      typeof parsed.exp === 'number' &&
      parsed.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function readCookieValue(cookieHeader: string | undefined, name: string): string {
  if (!cookieHeader) return '';
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        return '';
      }
    }
  }
  return '';
}

function extractVaultToken(req: express.Request): string {
  const headerToken = String(req.headers['x-admin-vault-token'] || '').trim();
  if (headerToken) return headerToken;
  return readCookieValue(req.headers.cookie, VAULT_COOKIE_NAME);
}

function setVaultHttpOnlyCookie(res: express.Response, token: string): void {
  res.append(
    'Set-Cookie',
    `${VAULT_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/api; Max-Age=28800; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function clearVaultHttpOnlyCookie(res: express.Response): void {
  res.append(
    'Set-Cookie',
    `${VAULT_COOKIE_NAME}=; Path=/api; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  idToken: string;
}

async function authenticateFirebaseBearer(
  authHeader: string | undefined
): Promise<VerifiedFirebaseUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 8192) return null;

  try {
    const safeUrl = assertSafeGoogleApiUrl(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`
    );
    const res = await fetch(safeUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
      redirect: 'error',
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const u = data.users?.[0];
    if (!u?.localId) return null;
    return {
      uid: u.localId,
      email: (u.email || '').toLowerCase(),
      emailVerified: Boolean(u.emailVerified),
      idToken,
    };
  } catch {
    return null;
  }
}

interface VerifiedAdminUser extends VerifiedFirebaseUser {
  role: 'CEO' | 'Manager' | 'Admin' | 'Staff';
  isRootOwner: boolean;
}

interface AdminRequest extends express.Request {
  adminUser?: VerifiedAdminUser;
}

async function resolveVerifiedAdminAccess(
  user: VerifiedFirebaseUser
): Promise<{
  authorized: boolean;
  role?: 'CEO' | 'Manager' | 'Admin' | 'Staff';
  isRootOwner: boolean;
}> {
  if (user.email === BOOTSTRAPPED_ADMIN_EMAIL) {
    return { authorized: true, role: 'CEO', isRootOwner: true };
  }

  try {
    const adminUrl = assertSafeGoogleApiUrl(
      `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/admins/${encodeURIComponent(user.uid)}`
    );
    const adminRes = await fetch(adminUrl, {
      headers: { Authorization: `Bearer ${user.idToken}` },
      redirect: 'error',
      signal: AbortSignal.timeout(3500),
    });
    if (adminRes.ok) {
      const json = (await adminRes.json()) as {
        fields?: { status?: { stringValue?: string }; role?: { stringValue?: string } };
      };
      const status = json.fields?.status?.stringValue;
      if (status && status !== 'Active') {
        return { authorized: false, isRootOwner: false };
      }
      const rawRole = json.fields?.role?.stringValue;
      const role: 'CEO' | 'Manager' | 'Admin' | 'Staff' =
        rawRole === 'CEO' || rawRole === 'Manager' || rawRole === 'Admin' || rawRole === 'Staff'
          ? rawRole
          : 'Manager';
      return { authorized: true, role, isRootOwner: false };
    }
  } catch {
    return { authorized: false, isRootOwner: false };
  }

  // Fallback for active invited team members prior to claiming admins/{uid}
  try {
    const inviteId = emailToInviteIdServer(user.email);
    const inviteUrl = assertSafeGoogleApiUrl(
      `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/team_invites/${encodeURIComponent(inviteId)}`
    );
    const invRes = await fetch(inviteUrl, {
      headers: { Authorization: `Bearer ${user.idToken}` },
      redirect: 'error',
      signal: AbortSignal.timeout(3500),
    });
    if (invRes.ok) {
      const json = (await invRes.json()) as {
        fields?: Record<string, { stringValue?: string }>;
      };
      const f = json.fields;
      const invEmail = (f?.email?.stringValue || '').toLowerCase();
      const invStatus = f?.status?.stringValue || '';
      const invPass = f?.passwordHash?.stringValue || '';
      const grantedByEmail = (f?.grantedByEmail?.stringValue || '').toLowerCase();
      const claimedUid = f?.claimedUid?.stringValue || '';
      if (
        invEmail === user.email &&
        invStatus === 'Active' &&
        invPass.length >= 20 &&
        grantedByEmail === BOOTSTRAPPED_ADMIN_EMAIL &&
        (!claimedUid || claimedUid === user.uid)
      ) {
        const rawRole = f?.role?.stringValue;
        const role: 'CEO' | 'Manager' | 'Admin' | 'Staff' =
          rawRole === 'CEO' || rawRole === 'Manager' || rawRole === 'Admin' || rawRole === 'Staff'
            ? rawRole
            : 'Manager';
        return { authorized: true, role, isRootOwner: false };
      }
    }
  } catch {
    return { authorized: false, isRootOwner: false };
  }

  return { authorized: false, isRootOwner: false };
}

async function requireAdmin(
  req: AdminRequest,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  const user = await authenticateFirebaseBearer(req.headers.authorization);
  if (!user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  if (!user.emailVerified || !user.email) {
    res.status(403).json({ error: 'Forbidden: Admin role required' });
    return;
  }
  const access = await resolveVerifiedAdminAccess(user);
  if (!access.authorized || !access.role) {
    res.status(403).json({ error: 'Forbidden: Admin role required' });
    return;
  }
  req.adminUser = {
    ...user,
    role: access.role,
    isRootOwner: access.isRootOwner,
  };
  next();
}

function requireRootAdmin(
  req: AdminRequest,
  res: express.Response,
  next: express.NextFunction
): void {
  if (!req.adminUser) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  if (!req.adminUser.isRootOwner) {
    res.status(403).json({ error: 'Forbidden: Only the primary store owner can perform this action.' });
    return;
  }
  next();
}

async function fetchStoredAdminLock(idToken: string): Promise<ClaimedLockRecord | null> {
  try {
    const url = assertSafeGoogleApiUrl(
      `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/security_settings/admin_lock`
    );
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        fields?: Record<string, { stringValue?: string; booleanValue?: boolean }>;
      };
      const email = json.fields?.email?.stringValue || '';
      const passwordHash = json.fields?.passwordHash?.stringValue || '';
      const lockEnabled = json.fields?.lockEnabled?.booleanValue ?? true;
      const rosterLocked = json.fields?.rosterLocked?.booleanValue ?? false;
      if (passwordHash) {
        claimedLockCache = { email, passwordHash, lockEnabled, rosterLocked };
        return claimedLockCache;
      }
    }
  } catch {
    // fallback to in-memory cache
  }
  return claimedLockCache;
}

async function persistAdminLock(
  user: VerifiedFirebaseUser,
  record: ClaimedLockRecord,
  createOnly: boolean
): Promise<boolean> {
  const docName = `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/security_settings/admin_lock`;
  const commitUrl = assertSafeGoogleApiUrl(
    `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents:commit`
  );
  try {
    const res = await fetch(commitUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${user.idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        writes: [
          {
            update: {
              name: docName,
              fields: {
                email: { stringValue: record.email.slice(0, 160) },
                passwordHash: { stringValue: record.passwordHash },
                lockEnabled: { booleanValue: record.lockEnabled },
                rosterLocked: { booleanValue: Boolean(record.rosterLocked) },
                updatedBy: { stringValue: user.uid },
              },
            },
            updateTransforms: [
              { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
            ],
            ...(createOnly ? { currentDocument: { exists: false } } : {}),
          },
        ],
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(4500),
    });
    if (res.status === 409 || res.status === 412) {
      return false;
    }
    if (res.ok) {
      claimedLockCache = record;
      return true;
    }
  } catch {
    // if Firestore write fails, still allow initial claim only if createOnly didn't conflict
  }
  if (!createOnly || !claimedLockCache) {
    claimedLockCache = record;
    return true;
  }
  return false;
}

async function fetchTeamInviteByEmail(
  email: string,
  idToken: string
): Promise<TeamCredentialRecord | null> {
  const clean = email.trim().toLowerCase();
  const inviteId = emailToInviteIdServer(clean);
  try {
    const url = assertSafeGoogleApiUrl(
      `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/team_invites/${encodeURIComponent(inviteId)}`
    );
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
    });
    if (res.status === 403 || res.status === 404) {
      teamCredentialsCache.delete(clean);
      return null;
    }
    if (res.ok) {
      const json = (await res.json()) as {
        fields?: Record<string, { stringValue?: string; timestampValue?: string }>;
      };
      const f = json.fields;
      if (f?.email?.stringValue) {
        const rec: TeamCredentialRecord = {
          inviteId,
          name: f.name?.stringValue || 'Team Member',
          email: f.email.stringValue.toLowerCase(),
          role: (f.role?.stringValue as TeamCredentialRecord['role']) || 'Manager',
          status: (f.status?.stringValue as TeamCredentialRecord['status']) || 'Active',
          passwordHash: f.passwordHash?.stringValue || '',
          claimedUid: f.claimedUid?.stringValue,
          grantedBy: f.grantedBy?.stringValue || '',
          grantedByEmail: f.grantedByEmail?.stringValue || BOOTSTRAPPED_ADMIN_EMAIL,
          createdAt: f.createdAt?.timestampValue,
        };
        teamCredentialsCache.set(rec.email, rec);
        return rec;
      }
      teamCredentialsCache.delete(clean);
      return null;
    }
  } catch {
    // fail closed for access checks on error
  }
  return null;
}

async function syncTeamInvitesIntoCache(idToken: string): Promise<void> {
  try {
    const url = assertSafeGoogleApiUrl(
      `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/team_invites?pageSize=100`
    );
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
      redirect: 'error',
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return;
    const json = (await res.json()) as {
      documents?: Array<{
        name?: string;
        fields?: Record<string, { stringValue?: string; timestampValue?: string }>;
      }>;
    };
    const nextEntries = new Map<string, TeamCredentialRecord>();
    for (const d of json.documents || []) {
      const f = d.fields;
      const email = f?.email?.stringValue?.toLowerCase();
      if (!email) continue;
      const inviteId = (d.name || '').split('/').pop() || emailToInviteIdServer(email);
      nextEntries.set(email, {
        inviteId,
        name: f?.name?.stringValue || 'Team Member',
        email,
        role: (f?.role?.stringValue as TeamCredentialRecord['role']) || 'Manager',
        status: (f?.status?.stringValue as TeamCredentialRecord['status']) || 'Active',
        passwordHash: f?.passwordHash?.stringValue || '',
        claimedUid: f?.claimedUid?.stringValue,
        grantedBy: f?.grantedBy?.stringValue || '',
        grantedByEmail: f?.grantedByEmail?.stringValue || BOOTSTRAPPED_ADMIN_EMAIL,
        createdAt: f?.createdAt?.timestampValue,
      });
    }
    teamCredentialsCache.clear();
    for (const [k, v] of nextEntries.entries()) {
      teamCredentialsCache.set(k, v);
    }
    teamCacheWarmed = true;
  } catch {
    // non-blocking cache warm
  }
}

async function upsertTeamInviteInFirestore(
  owner: VerifiedFirebaseUser,
  record: TeamCredentialRecord,
  isExistingUpdate: boolean
): Promise<boolean> {
  const docName = `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/team_invites/${encodeURIComponent(record.inviteId)}`;
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents:commit`;

  const fields: Record<string, { stringValue?: string; timestampValue?: string }> = {
    name: { stringValue: record.name.slice(0, 100) },
    email: { stringValue: record.email.slice(0, 160) },
    role: { stringValue: record.role },
    status: { stringValue: record.status },
    grantedBy: { stringValue: record.grantedBy || owner.uid },
    grantedByEmail: { stringValue: record.grantedByEmail || owner.email },
  };
  if (record.passwordHash) {
    fields.passwordHash = { stringValue: record.passwordHash };
  }
  if (record.claimedUid) {
    fields.claimedUid = { stringValue: record.claimedUid };
  }

  const writeOp = isExistingUpdate
    ? {
        update: {
          name: docName,
          fields,
        },
        updateMask: {
          fieldPaths: Object.keys(fields),
        },
        updateTransforms: [
          { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
        ],
        currentDocument: { exists: true },
      }
    : {
        update: {
          name: docName,
          fields,
        },
        updateTransforms: [
          { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
          { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
        ],
        currentDocument: { exists: false },
      };

  try {
    const res = await fetch(commitUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${owner.idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ writes: [writeOp] }),
      signal: AbortSignal.timeout(4500),
    });
    return res.ok;
  } catch {
    return false;
  }
}

interface ResolvedProductMeta {
  id: string;
  sku: string;
  title: string;
  description: string;
  pricePkr: number;
  discountPercent: number;
  imageUrl: string;
  brand?: string;
  category?: string;
  inStock?: boolean;
}

function escapeHtmlAttr(input: string): string {
  return input
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/`/g, '&#96;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function hasUnsafeNoSqlKeys(value: unknown, depth = 0): boolean {
  if (depth > 8 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    return value.some((item) => hasUnsafeNoSqlKeys(item, depth + 1));
  }
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (
      key.startsWith('$') ||
      key === '__proto__' ||
      key === 'constructor' ||
      key === 'prototype'
    ) {
      return true;
    }
    if (hasUnsafeNoSqlKeys((value as Record<string, unknown>)[key], depth + 1)) {
      return true;
    }
  }
  return false;
}

const rateLimitBuckets = new Map<string, number[]>();

interface RateLimitOutcome {
  retryAfter: number;
  limit: number;
  remaining: number;
  resetEpochSec: number;
}

function checkRateLimitDetailed(
  bucketKey: string,
  maxRequests: number,
  windowMs: number
): RateLimitOutcome {
  const now = Date.now();
  const cutoff = now - windowMs;
  const existing = (rateLimitBuckets.get(bucketKey) || []).filter((ts) => ts > cutoff);
  if (existing.length >= maxRequests) {
    rateLimitBuckets.set(bucketKey, existing);
    const oldest = existing[0] ?? now;
    const retryAfter = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    return {
      retryAfter,
      limit: maxRequests,
      remaining: 0,
      resetEpochSec: Math.ceil((oldest + windowMs) / 1000),
    };
  }
  existing.push(now);
  rateLimitBuckets.set(bucketKey, existing);
  if (rateLimitBuckets.size > 5000) {
    for (const [k, stamps] of rateLimitBuckets.entries()) {
      if (stamps.every((ts) => ts <= cutoff)) {
        rateLimitBuckets.delete(k);
      }
    }
  }
  const oldestAfter = existing[0] ?? now;
  return {
    retryAfter: 0,
    limit: maxRequests,
    remaining: Math.max(0, maxRequests - existing.length),
    resetEpochSec: Math.ceil((oldestAfter + windowMs) / 1000),
  };
}

function applyRateLimitHeaders(res: express.Response, outcome: RateLimitOutcome): void {
  res.setHeader('RateLimit-Limit', String(outcome.limit));
  res.setHeader('RateLimit-Remaining', String(outcome.remaining));
  res.setHeader('RateLimit-Reset', String(outcome.resetEpochSec));
}

function checkRateLimit(bucketKey: string, maxRequests: number, windowMs: number): number {
  return checkRateLimitDetailed(bucketKey, maxRequests, windowMs).retryAfter;
}

function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  timestampHeader: string | undefined,
  secret: string
): boolean {
  if (!secret || !signatureHeader || !timestampHeader) return false;
  const tsMs = Number(timestampHeader) * (timestampHeader.length <= 10 ? 1000 : 1);
  if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > 5 * 60 * 1000) {
    return false;
  }
  const cleanSig = signatureHeader.replace(/^sha256=/i, '').trim();
  if (!/^[0-9a-fA-F]{64}$/.test(cleanSig)) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestampHeader}.${rawBody}`)
    .digest('hex');
  const a = Buffer.from(cleanSig, 'hex');
  const b = Buffer.from(expected, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function readStringField(field: unknown): string {
  if (field && typeof field === 'object' && 'stringValue' in field) {
    return String((field as { stringValue: string }).stringValue);
  }
  return '';
}

function readNumberField(field: unknown): number {
  if (!field || typeof field !== 'object') return 0;
  const obj = field as { integerValue?: string; doubleValue?: number };
  if (obj.integerValue !== undefined) return Number(obj.integerValue);
  if (obj.doubleValue !== undefined) return Number(obj.doubleValue);
  return 0;
}

function readFirstGalleryImage(field: unknown): string {
  if (!field || typeof field !== 'object') return '';
  const arr = (field as { arrayValue?: { values?: unknown[] } }).arrayValue?.values;
  if (!Array.isArray(arr)) return '';
  for (const item of arr) {
    const val = readStringField(item);
    if (val) return val;
  }
  return '';
}

async function resolveProductById(productId: string, skuHint = ''): Promise<ResolvedProductMeta | null> {
  const cleanId = (productId || '').trim();
  const cleanSku = (skuHint || '').trim();
  if (cleanId && !/^[a-zA-Z0-9_-]{1,128}$/.test(cleanId)) {
    return null;
  }
  if (!cleanId && !cleanSku) {
    return null;
  }

  // Fast path: check in-memory public catalog cache first so social crawlers get instant responses
  if (publicCatalogCache?.data?.products?.length) {
    const match = publicCatalogCache.data.products.find(
      (p) =>
        (cleanId && String(p.id || '') === cleanId) ||
        (!cleanId && cleanSku && String(p.sku || '').toLowerCase() === cleanSku.toLowerCase())
    );
    if (match) {
      const mGal = Array.isArray(match.gallery) ? match.gallery.find((g) => typeof g === 'string' && g.trim()) : '';
      const img = String(match.imageUrl || mGal || '').trim();
      const title = String(match.title || '').trim();
      if (title && img) {
        return {
          id: String(match.id),
          sku: String(match.sku || ''),
          title,
          description: String(match.description || ''),
          pricePkr: Number(match.pricePkr || 0),
          discountPercent: Number(match.discountPercent || 0),
          imageUrl: img,
          brand: String(match.brand || 'Zenova Mart'),
          category: String(match.category || ''),
          inStock: match.isAvailable !== false && match.stockStatus !== 'out_of_stock',
        };
      }
    }
  }

  if (cleanId) {
    try {
      const endpoint = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/products/${encodeURIComponent(cleanId)}`;
      const res = await fetch(endpoint, { signal: AbortSignal.timeout(4500) });
      if (res.ok) {
        const docJson = (await res.json()) as { fields?: Record<string, unknown> };
        if (docJson.fields) {
          const title = readStringField(docJson.fields.title);
          const sku = readStringField(docJson.fields.sku);
          const description = readStringField(docJson.fields.description);
          const imageUrl =
            readStringField(docJson.fields.imageUrl) || readFirstGalleryImage(docJson.fields.gallery);
          const pricePkr = readNumberField(docJson.fields.pricePkr);
          const discountPercent = readNumberField(docJson.fields.discountPercent);
          const brand = readStringField(docJson.fields.brand);
          const category = readStringField(docJson.fields.category);
          const stockStatus = readStringField(docJson.fields.stockStatus);
          const isAvailField = docJson.fields.isAvailable as { booleanValue?: boolean } | undefined;
          const inStock =
            isAvailField?.booleanValue === false || stockStatus === 'out_of_stock' ? false : true;
          if (title && imageUrl) {
            return {
              id: cleanId,
              sku,
              title,
              description,
              pricePkr,
              discountPercent,
              imageUrl,
              brand,
              category,
              inStock,
            };
          }
        }
      }
    } catch {
      // Fall back cleanly to starter catalog if Firestore REST lookup times out
    }
  }

  try {
    const catalogMod = (await import('./src/data/catalog.ts')) as {
      INITIAL_SEED_PRODUCTS?: Array<{
        id: string;
        sku?: string;
        title: string;
        description: string;
        pricePkr: number;
        discountPercent: number;
        imageUrl: string;
        brand?: string;
        category?: string;
        isAvailable?: boolean;
        stockStatus?: string;
      }>;
    };
    const seed = catalogMod.INITIAL_SEED_PRODUCTS?.find(
      (p) =>
        (cleanId && p.id === cleanId) ||
        (!cleanId && cleanSku && (p.sku || '').toLowerCase() === cleanSku.toLowerCase())
    );
    if (!seed) return null;
    return {
      id: seed.id,
      sku: seed.sku || '',
      title: seed.title,
      description: seed.description,
      pricePkr: seed.pricePkr,
      discountPercent: seed.discountPercent,
      imageUrl: seed.imageUrl,
      brand: seed.brand || 'Zenova Mart',
      category: seed.category || '',
      inStock: seed.isAvailable !== false && seed.stockStatus !== 'out_of_stock',
    };
  } catch {
    return null;
  }
}

function sendImageFromSource(res: express.Response, imageUrl: string): boolean {
  if (!imageUrl) return false;

  if (imageUrl.startsWith('data:image/svg+xml')) {
    const commaIdx = imageUrl.indexOf(',');
    if (commaIdx > -1) {
      const raw = imageUrl.slice(commaIdx + 1);
      const svgText = imageUrl.includes(';base64,')
        ? Buffer.from(raw, 'base64').toString('utf8')
        : decodeURIComponent(raw);
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.status(200).send(svgText);
      return true;
    }
  }

  const base64Match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,(.+)$/.exec(imageUrl);
  if (base64Match) {
    const mimeType = base64Match[1];
    const buffer = Buffer.from(base64Match[2], 'base64');
    res.setHeader('Content-Type', mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.status(200).send(buffer);
    return true;
  }

  if (imageUrl.startsWith('/assets/') || imageUrl.startsWith('assets/')) {
    const relPath = imageUrl.replace(/^\/+/, '');
    const baseDirs = [path.resolve(__dirname, 'public'), path.resolve(__dirname, 'dist')];
    for (const baseDir of baseDirs) {
      const filePath = path.resolve(baseDir, relPath);
      if (filePath.startsWith(baseDir + path.sep) && fs.existsSync(filePath)) {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.sendFile(filePath);
        return true;
      }
    }
  }

  if (imageUrl.startsWith('/src/assets/') || imageUrl.startsWith('./src/assets/')) {
    const relPath = imageUrl.replace(/^\.?\//, '');
    const baseDirs = [
      path.resolve(__dirname, 'src', 'assets'),
      path.resolve(__dirname, 'dist', 'src', 'assets'),
    ];
    const subPath = relPath.replace(/^src\/assets\//, '');
    for (const baseDir of baseDirs) {
      const filePath = path.resolve(baseDir, subPath);
      if (filePath.startsWith(baseDir + path.sep) && fs.existsSync(filePath)) {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.sendFile(filePath);
        return true;
      }
    }
  }

  return false;
}

interface PublicStoreSeoConfig {
  brandName: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  ogSiteName: string;
  ogTitle: string;
  ogDescription: string;
  ogImageUrl: string;
  seoCanonicalUrl: string;
  seoRobots: string;
}

const UNRESOLVED_CUSTOM_HOSTS = new Set<string>();

function resolveSafeCanonicalOrigin(
  configuredCanonical: string | undefined,
  activeOrigin: string
): string {
  const cleanActive = (activeOrigin || process.env.APP_URL || 'https://zenovamart.indevs.in')
    .trim()
    .replace(/\/+$/, '');
  const trimmed = (configuredCanonical || '').trim();
  if (!trimmed.startsWith('https://')) {
    return cleanActive;
  }
  try {
    const parsedConfig = new URL(trimmed);
    const activeHost = (() => {
      try {
        return new URL(cleanActive).hostname.toLowerCase();
      } catch {
        return '';
      }
    })();
    if (
      UNRESOLVED_CUSTOM_HOSTS.has(parsedConfig.hostname.toLowerCase()) &&
      !UNRESOLVED_CUSTOM_HOSTS.has(activeHost)
    ) {
      return cleanActive;
    }
    return parsedConfig.origin;
  } catch {
    return cleanActive;
  }
}

const DEFAULT_PUBLIC_SEO: PublicStoreSeoConfig = {
  brandName: 'Zenova Mart',
  seoTitle: 'Zenova Mart — Pakistan Online Shopping & Cash on Delivery',
  seoDescription:
    'Shop Zenova Mart Pakistan for homeware, smart gadgets, fashion & everyday essentials with fast nationwide Cash on Delivery and WhatsApp order support.',
  seoKeywords:
    'Zenova Mart, Zenova Mart Pakistan, online shopping Pakistan, Cash on Delivery Pakistan, homeware, smart gadgets, lightning deals',
  ogSiteName: 'Zenova Mart',
  ogTitle: '',
  ogDescription: '',
  ogImageUrl: '',
  seoCanonicalUrl: '',
  seoRobots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
};

let seoCacheValue: PublicStoreSeoConfig | null = null;
let seoCacheExpiresAt = 0;

async function fetchPublicStoreSeoConfig(): Promise<PublicStoreSeoConfig> {
  if (seoCacheValue && Date.now() < seoCacheExpiresAt) {
    return seoCacheValue;
  }
  try {
    const endpoint = assertSafeGoogleApiUrl(
      `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/store_config/main`
    );
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(2200) });
    if (res.ok) {
      const docJson = (await res.json()) as { fields?: Record<string, unknown> };
      const f = docJson.fields;
      if (f) {
        const next: PublicStoreSeoConfig = {
          brandName: readStringField(f.brandName) || DEFAULT_PUBLIC_SEO.brandName,
          seoTitle: readStringField(f.seoTitle) || DEFAULT_PUBLIC_SEO.seoTitle,
          seoDescription: readStringField(f.seoDescription) || DEFAULT_PUBLIC_SEO.seoDescription,
          seoKeywords: readStringField(f.seoKeywords) || DEFAULT_PUBLIC_SEO.seoKeywords,
          ogSiteName: readStringField(f.ogSiteName) || DEFAULT_PUBLIC_SEO.ogSiteName,
          ogTitle: readStringField(f.ogTitle),
          ogDescription: readStringField(f.ogDescription),
          ogImageUrl: readStringField(f.ogImageUrl),
          seoCanonicalUrl: readStringField(f.seoCanonicalUrl),
          seoRobots: readStringField(f.seoRobots) || DEFAULT_PUBLIC_SEO.seoRobots,
        };
        seoCacheValue = next;
        seoCacheExpiresAt = Date.now() + 30_000;
        return next;
      }
    }
  } catch {
    // Non-blocking fallback to default SEO metadata
  }
  return seoCacheValue || DEFAULT_PUBLIC_SEO;
}

const KNOWN_SPA_PATHS = new Set([
  '/',
  '/index.html',
  '/blog',
  '/about',
  '/course',
  '/courses',
  '/contact',
  '/privacy',
  '/terms',
  '/admin',
  '/shipping',
  '/returns',
]);

function normalizePathname(rawPathname: string): string {
  const clean = rawPathname.replace(/\/+$/, '').toLowerCase();
  return clean || '/';
}

function extractProductIdFromPathname(rawPathname: string): string {
  const match = rawPathname.match(/^\/(?:product|p)\/([^/?#]+)\/?$/i);
  if (!match) return '';
  try {
    return decodeURIComponent(match[1]).replace(/\.html$/i, '').trim();
  } catch {
    return '';
  }
}

function isKnownSpaRoute(rawPathname: string): boolean {
  return (
    KNOWN_SPA_PATHS.has(normalizePathname(rawPathname)) ||
    Boolean(extractProductIdFromPathname(rawPathname))
  );
}

function injectProductOpenGraph(
  html: string,
  origin: string,
  product: ResolvedProductMeta | null,
  seo: PublicStoreSeoConfig = DEFAULT_PUBLIC_SEO,
  pathname = '/'
): string {
  const brand = seo.brandName || 'Zenova Mart';
  const cleanPath = normalizePathname(pathname);
  const canonicalOrigin = resolveSafeCanonicalOrigin(seo.seoCanonicalUrl, origin);

  let baseTitle = seo.seoTitle || DEFAULT_PUBLIC_SEO.seoTitle;
  let baseDesc = seo.seoDescription || DEFAULT_PUBLIC_SEO.seoDescription;
  let robotsDirective = seo.seoRobots || DEFAULT_PUBLIC_SEO.seoRobots;
  let pagePathSuffix = '';

  if (cleanPath === '/privacy') {
    baseTitle = `Privacy Policy | ${brand} Pakistan`;
    baseDesc = `Read how ${brand} Pakistan protects customer Cash on Delivery details, cookies, analytics consent, and WhatsApp order privacy.`;
    pagePathSuffix = '/privacy';
  } else if (cleanPath === '/terms') {
    baseTitle = `Terms of Use | ${brand} Pakistan`;
    baseDesc = `Review ${brand} Pakistan terms covering PKR pricing, nationwide Cash on Delivery couriers, 7-day free returns, and 30-day price adjustment.`;
    pagePathSuffix = '/terms';
  } else if (cleanPath === '/blog') {
    baseTitle = `Blog & Shopping Guides | ${brand} Pakistan`;
    baseDesc = `Explore Cash on Delivery parcel tips, home organization ideas, and smart tech setup guides on the ${brand} Pakistan Blog.`;
    pagePathSuffix = '/blog';
  } else if (cleanPath === '/about') {
    baseTitle = `About ${brand} Pakistan — Our Mission & COD Standards`;
    baseDesc = `Learn how ${brand} delivers homeware, smart gadgets, fashion, and everyday essentials across Pakistan with nationwide Cash on Delivery and 7-day returns.`;
    pagePathSuffix = '/about';
  } else if (cleanPath === '/course' || cleanPath === '/courses') {
    baseTitle = `Courses & Zenova Academy | ${brand} Pakistan`;
    baseDesc = `Browse free practical courses on Cash on Delivery e-commerce, smart gadgets setup, and home organization at ${brand} Academy.`;
    pagePathSuffix = cleanPath;
  } else if (cleanPath === '/contact' || cleanPath === '/shipping' || cleanPath === '/returns') {
    baseTitle = `Contact Us & Customer Support | ${brand} Pakistan`;
    baseDesc = `Get 24/7 customer support, Cash on Delivery details, and 7-day return assistance at ${brand} Pakistan.`;
    pagePathSuffix = cleanPath;
  } else if (cleanPath === '/admin') {
    baseTitle = `Store Admin Portal | ${brand}`;
    baseDesc = `${brand} administrative catalog, order, and SEO management portal.`;
    robotsDirective = 'noindex, nofollow';
    pagePathSuffix = '/admin';
  } else if (!KNOWN_SPA_PATHS.has(cleanPath)) {
    baseTitle = `Page Not Found (404) | ${brand} Pakistan`;
    baseDesc = `The requested page could not be found on ${brand} Pakistan.`;
    robotsDirective = 'noindex, follow';
  }

  const configuredOgImg = seo.ogImageUrl?.trim()
    ? seo.ogImageUrl.trim().startsWith('data:')
      ? `${canonicalOrigin}/og/store.jpg`
      : seo.ogImageUrl.trim().startsWith('/')
      ? `${canonicalOrigin}/og/store.jpg`
      : seo.ogImageUrl.trim()
    : `${canonicalOrigin}/assets/zenova-mart-og-1200x630.jpg`;

  const displayPid = product
    ? product.sku.trim() || `ZM-${product.id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase()}`
    : '';

  const title = product
    ? escapeHtmlAttr(
        `${product.title} [ID: ${displayPid}] — Rs.${Math.round(product.pricePkr).toLocaleString('en-PK')} | ${brand}`
      )
    : escapeHtmlAttr(baseTitle);

  const ogTitle = product
    ? title
    : cleanPath === '/' && seo.ogTitle?.trim()
    ? escapeHtmlAttr(seo.ogTitle.trim())
    : title;

  const desc = product
    ? escapeHtmlAttr(
        `Product ID: ${displayPid} · ${product.discountPercent > 0 ? `${product.discountPercent}% OFF · ` : ''}Rs.${Math.round(
          product.pricePkr
        ).toLocaleString('en-PK')} (Cash on Delivery Pakistan) — ${product.description.slice(0, 125)}`
      )
    : escapeHtmlAttr(baseDesc);

  const ogDesc = product
    ? desc
    : cleanPath === '/' && seo.ogDescription?.trim()
    ? escapeHtmlAttr(seo.ogDescription.trim())
    : desc;

  const rawOgImage = product
    ? `${canonicalOrigin}/og/product/${encodeURIComponent(product.id)}.jpg`
    : configuredOgImg;
  const ogImage = escapeHtmlAttr(rawOgImage);

  const isGuaranteed1200x630Jpeg =
    Boolean(product) ||
    !seo.ogImageUrl?.trim() ||
    rawOgImage === `${canonicalOrigin}/og/store.jpg`;
  const detectImageMime = (url: string, fallbackSource = ''): string => {
    if (isGuaranteed1200x630Jpeg) return 'image/jpeg';
    const check = (fallbackSource || url).toLowerCase();
    if (check.startsWith('data:image/png') || /\.png(\?|#|$)/.test(check)) return 'image/png';
    if (check.startsWith('data:image/webp') || /\.webp(\?|#|$)/.test(check)) return 'image/webp';
    if (check.startsWith('data:image/gif') || /\.gif(\?|#|$)/.test(check)) return 'image/gif';
    return 'image/jpeg';
  };
  const ogImageType = escapeHtmlAttr(
    detectImageMime(rawOgImage, product ? '' : seo.ogImageUrl)
  );

  const ogType = product ? 'product' : cleanPath === '/blog' ? 'article' : 'website';
  const ogImageAlt = product
    ? escapeHtmlAttr(`${product.title} — ${brand} Pakistan`)
    : escapeHtmlAttr(`${brand} Pakistan Online Storefront`);

  const ogUrl = product
    ? escapeHtmlAttr(
        `${canonicalOrigin}/?product=${encodeURIComponent(product.id)}&pid=${encodeURIComponent(displayPid)}`
      )
    : escapeHtmlAttr(`${canonicalOrigin}${pagePathSuffix || '/'}`);

  let twitterDomain = 'zenovamart.indevs.in';
  try {
    twitterDomain = new URL(canonicalOrigin).hostname;
  } catch {
    // keep default host
  }

  const keywords = escapeHtmlAttr(seo.seoKeywords || DEFAULT_PUBLIC_SEO.seoKeywords);
  const siteName = escapeHtmlAttr(seo.ogSiteName || brand);
  const safeRobots = escapeHtmlAttr(robotsDirective);

  const extraOgTags: string[] = [];
  if (product) {
    const priceAmount = String(Math.max(0, Math.round(product.pricePkr)));
    const availability = product.inStock === false ? 'out of stock' : 'in stock';
    const priceLabel = `Rs.${Math.round(product.pricePkr).toLocaleString('en-PK')} (COD)`;
    extraOgTags.push(
      `    <meta property="product:price:amount" content="${escapeHtmlAttr(priceAmount)}" />`,
      `    <meta property="product:price:currency" content="PKR" />`,
      `    <meta property="product:availability" content="${availability}" />`,
      `    <meta property="product:condition" content="new" />`,
      `    <meta property="product:retailer_item_id" content="${escapeHtmlAttr(displayPid)}" />`,
      `    <meta property="product:brand" content="${escapeHtmlAttr(product.brand || brand)}" />`,
      ...(product.category
        ? [`    <meta property="product:category" content="${escapeHtmlAttr(product.category)}" />`]
        : []),
      `    <meta name="twitter:label1" content="Price" />`,
      `    <meta name="twitter:data1" content="${escapeHtmlAttr(priceLabel)}" />`,
      `    <meta name="twitter:label2" content="Availability" />`,
      `    <meta name="twitter:data2" content="${availability === 'in stock' ? 'In Stock · Nationwide COD' : 'Out of Stock'}" />`
    );
  }

  const extraHeadBlock = [
    ...(extraOgTags.length > 0 ? extraOgTags : []),
    '    <meta name="zenova-api" content="1" />',
  ].join('\n');

  const updated = html
    .replace(/__OG_TITLE__/g, ogTitle)
    .replace(/__OG_DESCRIPTION__/g, ogDesc)
    .replace(/__OG_IMAGE__/g, ogImage)
    .replace(/__OG_URL__/g, ogUrl)
    .replace(/<\/head>/i, `${extraHeadBlock}\n  </head>`);

  let result = updated
    .replace(/<title>.*?<\/title>/is, `<title>${title}</title>`)
    .replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${ogUrl}" />`)
    .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/is, `<meta name="description" content="${desc}" />`)
    .replace(/<meta\s+name="keywords"\s+content="[^"]*"\s*\/?>/is, `<meta name="keywords" content="${keywords}" />`)
    .replace(/<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/is, `<meta name="robots" content="${safeRobots}" />`)
    .replace(/<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/is, `<meta property="og:type" content="${ogType}" />`)
    .replace(/<meta\s+property="og:site_name"\s+content="[^"]*"\s*\/?>/is, `<meta property="og:site_name" content="${siteName}" />`)
    .replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/is, `<meta property="og:title" content="${ogTitle}" />`)
    .replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/is, `<meta property="og:description" content="${ogDesc}" />`)
    .replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/is, `<meta property="og:image" content="${ogImage}" />`)
    .replace(/<meta\s+property="og:image:url"\s+content="[^"]*"\s*\/?>/is, `<meta property="og:image:url" content="${ogImage}" />`)
    .replace(/<meta\s+property="og:image:secure_url"\s+content="[^"]*"\s*\/?>/is, `<meta property="og:image:secure_url" content="${ogImage}" />`)
    .replace(/<meta\s+property="og:image:type"\s+content="[^"]*"\s*\/?>/is, `<meta property="og:image:type" content="${ogImageType}" />`)
    .replace(/<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>/is, `<meta property="og:image:alt" content="${ogImageAlt}" />`)
    .replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/is, `<meta property="og:url" content="${ogUrl}" />`)
    .replace(/<meta\s+name="twitter:domain"\s+content="[^"]*"\s*\/?>/is, `<meta name="twitter:domain" content="${escapeHtmlAttr(twitterDomain)}" />`)
    .replace(/<meta\s+name="twitter:url"\s+content="[^"]*"\s*\/?>/is, `<meta name="twitter:url" content="${ogUrl}" />`)
    .replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/is, `<meta name="twitter:title" content="${ogTitle}" />`)
    .replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/is, `<meta name="twitter:description" content="${ogDesc}" />`)
    .replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/is, `<meta name="twitter:image" content="${ogImage}" />`)
    .replace(/<meta\s+name="twitter:image:alt"\s+content="[^"]*"\s*\/?>/is, `<meta name="twitter:image:alt" content="${ogImageAlt}" />`);

  if (!isGuaranteed1200x630Jpeg) {
    result = result
      .replace(/<meta\s+property="og:image:width"\s+content="[^"]*"\s*\/?>\s*/i, '')
      .replace(/<meta\s+property="og:image:height"\s+content="[^"]*"\s*\/?>\s*/i, '');
  }

  return result;
}

interface FirestoreRestFieldValue {
  stringValue?: string;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  timestampValue?: string;
  nullValue?: null;
  arrayValue?: { values?: FirestoreRestFieldValue[] };
  mapValue?: { fields?: Record<string, FirestoreRestFieldValue> };
}

function decodeServerRestVal(val: FirestoreRestFieldValue | undefined): unknown {
  if (!val) return undefined;
  if (typeof val.stringValue === 'string') return val.stringValue;
  if (typeof val.booleanValue === 'boolean') return val.booleanValue;
  if (typeof val.integerValue === 'string') return Number(val.integerValue);
  if (typeof val.doubleValue === 'number') return val.doubleValue;
  if (typeof val.timestampValue === 'string') return val.timestampValue;
  if ('nullValue' in val) return null;
  if (val.arrayValue) {
    return (val.arrayValue.values || []).map((item) => decodeServerRestVal(item));
  }
  if (val.mapValue) {
    return decodeServerRestFields(val.mapValue.fields);
  }
  return undefined;
}

function decodeServerRestFields(
  fields?: Record<string, FirestoreRestFieldValue>
): Record<string, unknown> {
  if (!fields) return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = decodeServerRestVal(v);
  }
  return out;
}

function normalizeServerAssetPath(raw: unknown): string {
  const clean = typeof raw === 'string' ? raw.trim() : '';
  if (!clean) return '';
  if (clean.startsWith('./src/assets/')) return `/${clean.slice(2)}`;
  if (clean.startsWith('src/assets/')) return `/${clean}`;
  return clean;
}

interface CachedPublicCatalogPayload {
  products: Record<string, unknown>[];
  categories: Record<string, unknown>[];
  storeConfig: Record<string, unknown> | null;
}

let publicCatalogCache: { data: CachedPublicCatalogPayload; expiresAt: number } | null = null;
let publicCatalogInFlight: Promise<CachedPublicCatalogPayload | null> | null = null;

async function fetchPublicCatalogPayload(): Promise<CachedPublicCatalogPayload | null> {
  if (publicCatalogCache && Date.now() < publicCatalogCache.expiresAt) {
    return publicCatalogCache.data;
  }
  if (publicCatalogInFlight) {
    return publicCatalogInFlight;
  }

  publicCatalogInFlight = (async () => {
    try {
      const runQueryEndpoint = assertSafeGoogleApiUrl(
        `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents:runQuery`
      );
      const configEndpoint = assertSafeGoogleApiUrl(
        `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/store_config/main`
      );

      const queryCollection = async (collectionId: string, limitNum: number) => {
        const res = await fetch(runQueryEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            structuredQuery: {
              from: [{ collectionId }],
              limit: limitNum,
            },
          }),
          signal: AbortSignal.timeout(4500),
        });
        if (!res.ok) return null;
        return (await res.json()) as Array<{
          document?: { name?: string; fields?: Record<string, FirestoreRestFieldValue> };
        }>;
      };

      const [prodRows, catRows, cfgRes] = await Promise.all([
        queryCollection('products', 120),
        queryCollection('categories', 80),
        fetch(configEndpoint, { signal: AbortSignal.timeout(3500) }).catch(() => null),
      ]);

      if (!prodRows && !catRows) return publicCatalogCache?.data || null;

      const resolveServerHealthyReviewCount = (seed: string, current: unknown): number => {
        const num = Math.round(Number(current) || 0);
        if (num >= 501 && num <= 10000000) return num;
        const cleanSeed = (seed || 'zenova-mart').trim() || 'zenova-mart';
        let hash = 2166136261;
        for (let i = 0; i < cleanSeed.length; i += 1) {
          hash ^= cleanSeed.charCodeAt(i);
          hash = Math.imul(hash, 16777619);
        }
        return 515 + ((hash >>> 0) % 735);
      };
      const resolveServerHealthyRating = (current: unknown): number => {
        const num = Number(current);
        return Number.isFinite(num) && num >= 4.5 && num <= 5 ? Math.round(num * 10) / 10 : 4.9;
      };

      const products = (prodRows || [])
        .filter((row) => Boolean(row.document?.name && row.document?.fields))
        .map((row): Record<string, unknown> => {
          const docId = String(row.document!.name!).split('/').pop() || '';
          const raw = decodeServerRestFields(row.document!.fields);
          return {
            ...raw,
            id: docId,
            soldCount: Number(raw.soldCount) || 25000,
            rating: resolveServerHealthyRating(raw.rating),
            reviewCount: resolveServerHealthyReviewCount(
              docId || String(raw.title || ''),
              raw.reviewCount
            ),
            imageUrl: normalizeServerAssetPath(raw.imageUrl),
            gallery: Array.isArray(raw.gallery)
              ? raw.gallery.map((g) => normalizeServerAssetPath(g))
              : [],
          };
        })
        .filter((p) => Boolean(p.id && p.title) && p.isActive !== false);

      const categories = (catRows || [])
        .filter((row) => Boolean(row.document?.name && row.document?.fields))
        .map((row): Record<string, unknown> => {
          const docId = String(row.document!.name!).split('/').pop() || '';
          const raw = decodeServerRestFields(row.document!.fields);
          const rawSubs = Array.isArray(raw.subcategories) ? raw.subcategories : [];
          return {
            ...raw,
            id: docId,
            imageUrl: normalizeServerAssetPath(raw.imageUrl),
            subcategories: rawSubs.map((s) => {
              const subObj = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
              return {
                name: String(subObj.name || ''),
                accent: String(subObj.accent || '#FB7701'),
                imageUrl: normalizeServerAssetPath(subObj.imageUrl),
                imageLocked: Boolean(subObj.imageLocked),
              };
            }),
          };
        })
        .filter((c) => Boolean(c.id && c.name))
        .sort((a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0));

      let storeConfig: Record<string, unknown> | null = null;
      if (cfgRes && cfgRes.ok) {
        const cfgJson = (await cfgRes.json()) as {
          fields?: Record<string, FirestoreRestFieldValue>;
        };
        if (cfgJson.fields) {
          storeConfig = decodeServerRestFields(cfgJson.fields);
        }
      }

      const payload: CachedPublicCatalogPayload = { products, categories, storeConfig };
      publicCatalogCache = { data: payload, expiresAt: Date.now() + 30_000 };
      return payload;
    } catch {
      return publicCatalogCache?.data || null;
    } finally {
      publicCatalogInFlight = null;
    }
  })();

  return publicCatalogInFlight;
}

const ALLOWED_OPT_IMAGE_HOSTS = new Set([
  'www.markaz.app',
  'static.markaz.app',
  'markaz.app',
  'firebasestorage.googleapis.com',
]);

const optImageCache = new Map<string, { buffer: Buffer; contentType: string; bytes: number }>();
let optImageCacheTotalBytes = 0;
const MAX_OPT_IMG_ENTRIES = 120;
const MAX_OPT_IMG_CACHE_BYTES = 20 * 1024 * 1024;

function setOptImageCache(key: string, buffer: Buffer, contentType: string): void {
  const bytes = buffer.length;
  if (bytes > 512 * 1024) return;
  if (optImageCache.has(key)) {
    const prev = optImageCache.get(key)!;
    optImageCacheTotalBytes -= prev.bytes;
    optImageCache.delete(key);
  }
  while (
    (optImageCache.size >= MAX_OPT_IMG_ENTRIES ||
      optImageCacheTotalBytes + bytes > MAX_OPT_IMG_CACHE_BYTES) &&
    optImageCache.size > 0
  ) {
    const oldestKey = optImageCache.keys().next().value;
    if (!oldestKey) break;
    const evicted = optImageCache.get(oldestKey);
    if (evicted) optImageCacheTotalBytes -= evicted.bytes;
    optImageCache.delete(oldestKey);
  }
  optImageCache.set(key, { buffer, contentType, bytes });
  optImageCacheTotalBytes += bytes;
}

let optWarmStarted = false;
async function warmOptImageCache(payload: CachedPublicCatalogPayload | null): Promise<void> {
  if (optWarmStarted || !payload?.products?.length) return;
  optWarmStarted = true;
  const candidates: Array<{ url: string; width: number }> = [];
  const seen = new Set<string>();
  for (const prod of payload.products.slice(0, 14)) {
    const rawUrl = typeof prod.imageUrl === 'string' ? prod.imageUrl.trim() : '';
    if (!rawUrl || seen.has(rawUrl)) continue;
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'https:' && ALLOWED_OPT_IMAGE_HOSTS.has(parsed.hostname.toLowerCase())) {
        seen.add(rawUrl);
        candidates.push({ url: parsed.toString(), width: 400 });
        if (candidates.length <= 5) {
          candidates.push({ url: parsed.toString(), width: 360 });
        }
      }
    } catch {
      // skip non-HTTP URLs
    }
  }
  let idx = 0;
  const worker = async () => {
    while (idx < candidates.length) {
      const item = candidates[idx++];
      const key = `${item.width}:${item.url}`;
      if (optImageCache.has(key)) continue;
      try {
        const res = await fetch(item.url, {
          redirect: 'manual',
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) continue;
        const ct = res.headers.get('content-type') || '';
        if (!ct.startsWith('image/')) continue;
        const rawBuf = Buffer.from(await res.arrayBuffer());
        if (rawBuf.length === 0 || rawBuf.length > 10 * 1024 * 1024) continue;
        const webp = await sharp(rawBuf)
          .rotate()
          .resize({ width: item.width, withoutEnlargement: true })
          .webp({ quality: 78, effort: 3 })
          .toBuffer();
        setOptImageCache(key, webp, 'image/webp');
      } catch {
        // non-blocking warmup
      }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
}

function pickCrawlerRasterFallback(productId: string): string {
  const id = productId.toLowerCase();
  if (id.includes('makeup') || id.includes('hair') || id.includes('facial')) {
    return 'src/assets/images/product_makeup_organizer_1795872666695.jpg';
  }
  if (id.includes('sofa') || id.includes('bean') || id.includes('pillow') || id.includes('sleep')) {
    return 'src/assets/images/product_bean_bag_sofa_1795872668054.jpg';
  }
  if (id.includes('screen') || id.includes('gan') || id.includes('watch') || id.includes('keychain')) {
    return 'src/assets/images/product_privacy_screen_kit_1795872667345.jpg';
  }
  if (id.includes('lamp') || id.includes('light') || id.includes('moon') || id.includes('dolphin') || id.includes('projector')) {
    return 'src/assets/images/product_mini_projector_1795872667550.jpg';
  }
  if (id.includes('duster') || id.includes('faucet') || id.includes('tablet') || id.includes('wrench')) {
    return 'src/assets/images/product_retractable_duster_1795872667700.jpg';
  }
  return 'src/assets/images/product_shoe_washing_bag_1795872664971.jpg';
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(compression({ threshold: 512 }));

  const explicitTrustedOrigins = new Set(
    [
      process.env.APP_URL || '',
      'https://zenovamart.indevs.in',
      'https://www.zenovamart.indevs.in',
      'https://zenova-mart.alijang6629.workers.dev',
    ]
      .map((u) => {
        try {
          return u ? new URL(u).origin : '';
        } catch {
          return '';
        }
      })
      .filter(Boolean)
  );

  // Force HTTPS in production behind proxy (skip localhost) & enforce HSTS + baseline security headers
  app.use((req, res, next) => {
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
    const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    const isLocalHost =
      hostHeader.startsWith('localhost') ||
      hostHeader.startsWith('127.0.0.1') ||
      hostHeader.startsWith('0.0.0.0');

    if (IS_PROD && forwardedProto === 'http' && hostHeader && !isLocalHost) {
      res.redirect(301, `https://${hostHeader}${req.originalUrl}`);
      return;
    }

    if (IS_PROD || forwardedProto === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    if (IS_PROD && !req.path.startsWith('/api/')) {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; base-uri 'self'; object-src 'none'; script-src 'self' 'sha256-jYHg7tXSuuVUqjy+JeRT8vyG97+Spkw5IFHdQEBbmrw=' https://apis.google.com https://accounts.google.com https://*.firebaseapp.com https://www.googletagmanager.com https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https: https://www.google-analytics.com https://www.googletagmanager.com; connect-src 'self' https://*.googleapis.com https://apis.google.com https://accounts.google.com https://*.firebaseio.com https://*.firebaseapp.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://cloudflareinsights.com https://static.cloudflareinsights.com wss://*.firebaseio.com; frame-src 'self' https://accounts.google.com https://*.firebaseapp.com; frame-ancestors 'self' https://aistudio.google.com https://*.aistudio.google.com https://*.google.com"
      );
    }
    next();
  });

  // Strict CORS, anti-CSRF Origin + custom-header validation, and API rate limiting
  app.use('/api', (req, res, next) => {
    const clientIp = req.ip || 'unknown';
    const rl = checkRateLimitDetailed(`api:${clientIp}`, 120, 60 * 1000);
    applyRateLimitHeaders(res, rl);
    if (rl.retryAfter > 0) {
      res.setHeader('Retry-After', String(rl.retryAfter));
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }

    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    const expectedSameOrigins = new Set<string>();
    if (forwardedHost) {
      expectedSameOrigins.add(`https://${forwardedHost}`);
      expectedSameOrigins.add(`http://${forwardedHost}`);
    }
    const isOriginAllowed =
      !originHeader ||
      expectedSameOrigins.has(originHeader) ||
      explicitTrustedOrigins.has(originHeader);

    if (!isOriginAllowed && req.path !== '/webhooks/order-sync') {
      res.status(403).json({ error: 'Cross-origin request blocked by security policy.' });
      return;
    }

    if (originHeader && isOriginAllowed) {
      res.setHeader('Access-Control-Allow-Origin', originHeader);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Admin-Vault-Token, X-Requested-With'
      );
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    if (
      (req.path.startsWith('/admin') ||
        req.path.startsWith('/admin-lock') ||
        req.path.startsWith('/admin-team')) &&
      ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)
    ) {
      const hasCustomHeader = req.headers['x-requested-with'] === 'XMLHttpRequest';
      if (!hasCustomHeader && !originHeader) {
        res.status(403).json({ error: 'Missing required anti-CSRF request verification.' });
        return;
      }
    }

    next();
  });

  app.use('/api/admin', express.json({ limit: '16kb' }));
  app.use('/api/admin-lock', express.json({ limit: '16kb' }));
  app.use('/api/admin-team', express.json({ limit: '16kb' }));

  // Block NoSQL operators ($) and prototype pollution keys on all admin JSON endpoints
  app.use(['/api/admin', '/api/admin-lock', '/api/admin-team'], (req, res, next) => {
    if (req.body && hasUnsafeNoSqlKeys(req.body)) {
      res.status(400).json({ error: 'Malformed or disallowed request payload keys.' });
      return;
    }
    next();
  });

  // Enforce verified Admin role on EVERY admin route (unauthenticated -> 401, non-admin -> 403)
  app.use(['/api/admin', '/api/admin-lock', '/api/admin-team'], requireAdmin);

  app.get('/api/admin/session', (req: AdminRequest, res) => {
    const adminUser = req.adminUser!;
    res.status(200).json({
      ok: true,
      uid: adminUser.uid,
      email: adminUser.email,
      role: adminUser.role,
      isRootOwner: adminUser.isRootOwner,
    });
  });

  app.get('/api/admin-lock/status', async (req: AdminRequest, res) => {
    const user = req.adminUser!;
    const envPass = (process.env.ADMIN_PANEL_PASSWORD || '').trim();
    const envOverride = envPass.length > 0;
    const stored = envOverride ? null : await fetchStoredAdminLock(user.idToken);
    const lockConfigured = envOverride || Boolean(stored?.passwordHash);
    const vaultToken = extractVaultToken(req);
    const unlocked = vaultToken ? verifyVaultToken(vaultToken, user.uid, user.email) : false;

    if (user.isRootOwner) {
      void syncTeamInvitesIntoCache(user.idToken);
    } else {
      void fetchTeamInviteByEmail(user.email, user.idToken);
    }

    res.status(200).json({
      lockConfigured,
      envOverride,
      canConfigureLock: user.isRootOwner && !envOverride,
      unlocked,
      rosterLocked: Boolean(stored?.rosterLocked ?? claimedLockCache?.rosterLocked),
      role: user.role,
      isRootOwner: user.isRootOwner,
    });
  });

  app.post('/api/admin-lock/roster-lock', requireRootAdmin, async (req: AdminRequest, res) => {
    const user = req.adminUser!;
    const vaultToken = extractVaultToken(req);
    if (!vaultToken || !verifyVaultToken(vaultToken, user.uid, user.email)) {
      res.status(401).json({ error: 'Unlock the Admin Panel first.' });
      return;
    }
    const body = req.body as { rosterLocked?: unknown };
    const nextLocked = Boolean(body?.rosterLocked);
    const stored = await fetchStoredAdminLock(user.idToken);
    if (!stored?.passwordHash) {
      res.status(400).json({ error: 'Configure the Admin Lock password before toggling roster lock.' });
      return;
    }
    await persistAdminLock(
      user,
      {
        email: stored.email || user.email,
        passwordHash: stored.passwordHash,
        lockEnabled: stored.lockEnabled,
        rosterLocked: nextLocked,
      },
      false
    );
    res.status(200).json({ ok: true, rosterLocked: nextLocked });
  });

  app.post('/api/admin-lock/logout', (_req: AdminRequest, res) => {
    clearVaultHttpOnlyCookie(res);
    res.status(200).json({ ok: true });
  });

  app.post('/api/admin-lock/login-credentials', async (req: AdminRequest, res) => {
    const user = req.adminUser!;
    const body = req.body as { email?: unknown; password?: unknown };
    const emailInput = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const authRetry = checkRateLimit(
      `auth:${req.ip || 'unknown'}:${emailInput.slice(0, 64)}`,
      15,
      5 * 60 * 1000
    );
    if (authRetry > 0) {
      res.setHeader('Retry-After', String(authRetry));
      res.status(429).json({ error: `Too many login attempts. Please wait ${authRetry}s and try again.` });
      return;
    }

    if (!emailInput || !emailInput.includes('@') || emailInput.length > 160) {
      res.status(400).json({ error: 'Please enter a valid Gmail address.' });
      return;
    }
    if (emailInput !== user.email) {
      res.status(403).json({ error: 'Entered Gmail does not match your signed-in Admin Gmail.' });
      return;
    }
    if (!password || password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    if (user.isRootOwner) {
      const envPass = (process.env.ADMIN_PANEL_PASSWORD || '').trim();
      if (envPass.length > 0) {
        if (!verifyEnvPassword(password, envPass)) {
          res.status(401).json({ error: 'Incorrect Gmail or Admin Panel password.' });
          return;
        }
        res.status(200).json({
          mode: 'verified_preauth',
          email: emailInput,
          role: 'CEO',
          preAuthToken: signPreAuthToken(emailInput, 'CEO'),
        });
        return;
      }

      const stored = await fetchStoredAdminLock(user.idToken);
      if (!stored?.passwordHash) {
        res.status(400).json({ error: 'Admin lock password is not configured yet.' });
        return;
      }
      if (!verifyPasswordHash(password, stored.passwordHash)) {
        res.status(401).json({ error: 'Incorrect Gmail or Admin Panel password.' });
        return;
      }
      res.status(200).json({
        mode: 'verified_preauth',
        email: emailInput,
        role: 'CEO',
        preAuthToken: signPreAuthToken(emailInput, 'CEO'),
      });
      return;
    }

    const invite = await fetchTeamInviteByEmail(user.email, user.idToken);
    if (!invite || invite.status !== 'Active') {
      res.status(403).json({ error: 'This team account is not active.' });
      return;
    }
    if (!invite.passwordHash) {
      res.status(401).json({
        error: 'No password assigned to this team member yet. Ask the CEO to set one in Team & Security.',
      });
      return;
    }
    if (!verifyPasswordHash(password, invite.passwordHash)) {
      res.status(401).json({ error: 'Incorrect Gmail or password.' });
      return;
    }
    res.status(200).json({
      mode: 'verified_preauth',
      email: emailInput,
      role: invite.role,
      preAuthToken: signPreAuthToken(emailInput, invite.role),
    });
  });

  app.post('/api/admin-lock/exchange-preauth', async (req: AdminRequest, res) => {
    const user = req.adminUser!;
    const body = req.body as { preAuthToken?: unknown };
    const preAuthToken = typeof body?.preAuthToken === 'string' ? body.preAuthToken : '';
    if (!preAuthToken || !verifyPreAuthToken(preAuthToken, user.email)) {
      res.status(401).json({ error: 'Verified Gmail does not match the unlocked credentials.' });
      return;
    }
    if (!user.isRootOwner) {
      const invite = await fetchTeamInviteByEmail(user.email, user.idToken);
      if (
        !invite ||
        invite.status !== 'Active' ||
        !invite.passwordHash ||
        invite.grantedByEmail.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL
      ) {
        res.status(403).json({
          error: 'Access Denied: Only the 3 authorized Store Admins can sign in. New admin signups are blocked.',
        });
        return;
      }
    } else {
      void syncTeamInvitesIntoCache(user.idToken);
    }
    const vaultToken = signVaultToken(user.email, user.uid);
    setVaultHttpOnlyCookie(res, vaultToken);
    res.status(200).json({ vaultToken });
  });

  app.post('/api/admin-lock/setup', requireRootAdmin, async (req: AdminRequest, res) => {
    const setupRetry = checkRateLimit(`setup:${req.ip || 'unknown'}`, 10, 5 * 60 * 1000);
    if (setupRetry > 0) {
      res.setHeader('Retry-After', String(setupRetry));
      res.status(429).json({ error: 'Too many setup attempts. Please try again shortly.' });
      return;
    }
    const user = req.adminUser!;

    const envPass = (process.env.ADMIN_PANEL_PASSWORD || '').trim();
    if (envPass.length > 0) {
      res.status(409).json({ error: 'Admin password is already enforced via environment secret.' });
      return;
    }

    const body = req.body as { email?: unknown; password?: unknown };
    const emailInput = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (emailInput !== user.email) {
      res.status(400).json({ error: 'Entered Gmail must match your signed-in admin Gmail.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }

    const existing = await fetchStoredAdminLock(user.idToken);
    if (existing?.passwordHash) {
      res.status(409).json({ error: 'Admin lock password is already set. Please enter your password to unlock.' });
      return;
    }

    const passwordHash = hashLockPassword(password);
    const saved = await persistAdminLock(
      user,
      { email: user.email, passwordHash, lockEnabled: true },
      true
    );
    if (!saved) {
      res.status(409).json({ error: 'Admin lock was already configured.' });
      return;
    }

    void syncTeamInvitesIntoCache(user.idToken);
    const vaultToken = signVaultToken(user.email, user.uid);
    setVaultHttpOnlyCookie(res, vaultToken);
    res.status(200).json({ vaultToken });
  });

  app.post('/api/admin-lock/verify', async (req: AdminRequest, res) => {
    const verifyRetry = checkRateLimit(`verify:${req.ip || 'unknown'}`, 15, 5 * 60 * 1000);
    if (verifyRetry > 0) {
      res.setHeader('Retry-After', String(verifyRetry));
      res.status(429).json({ error: `Too many verification attempts. Please wait ${verifyRetry}s.` });
      return;
    }
    const user = req.adminUser!;

    const body = req.body as { email?: unknown; password?: unknown };
    const emailInput = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!emailInput || emailInput !== user.email) {
      res.status(401).json({ error: 'Entered Gmail does not match your verified Gmail.' });
      return;
    }
    if (!password || password.length > 128) {
      res.status(401).json({ error: 'Invalid password.' });
      return;
    }

    if (user.isRootOwner) {
      const envPass = (process.env.ADMIN_PANEL_PASSWORD || '').trim();
      if (envPass.length > 0) {
        if (!verifyEnvPassword(password, envPass)) {
          res.status(401).json({ error: 'Incorrect Admin Panel password.' });
          return;
        }
        void syncTeamInvitesIntoCache(user.idToken);
        const vaultToken = signVaultToken(user.email, user.uid);
        setVaultHttpOnlyCookie(res, vaultToken);
        res.status(200).json({ vaultToken });
        return;
      }

      const stored = await fetchStoredAdminLock(user.idToken);
      if (!stored?.passwordHash) {
        res.status(400).json({
          needsSetup: true,
          error: 'Admin lock password is not configured yet. Please set up your initial password.',
        });
        return;
      }
      if (!verifyPasswordHash(password, stored.passwordHash)) {
        res.status(401).json({ error: 'Incorrect Admin Panel password.' });
        return;
      }

      void syncTeamInvitesIntoCache(user.idToken);
      const vaultToken = signVaultToken(user.email, user.uid);
      setVaultHttpOnlyCookie(res, vaultToken);
      res.status(200).json({ vaultToken });
      return;
    }

    // Team Member (CEO, Manager, Admin, Staff) verification against their own assigned passwordHash
    const invite = await fetchTeamInviteByEmail(user.email, user.idToken);
    if (!invite || invite.status !== 'Active') {
      res.status(403).json({ error: 'No active Admin/Team authorization found for this Gmail.' });
      return;
    }
    if (!invite.passwordHash) {
      res.status(401).json({
        error: 'Ask the store owner to assign a login password for your account in Team & Security.',
      });
      return;
    }
    if (!verifyPasswordHash(password, invite.passwordHash)) {
      res.status(401).json({ error: 'Incorrect Gmail or team login password.' });
      return;
    }

    const vaultToken = signVaultToken(user.email, user.uid);
    setVaultHttpOnlyCookie(res, vaultToken);
    res.status(200).json({ vaultToken });
  });

  app.post('/api/admin-lock/change-password', requireRootAdmin, async (req: AdminRequest, res) => {
    const changeRetry = checkRateLimit(`chpwd:${req.ip || 'unknown'}`, 10, 5 * 60 * 1000);
    if (changeRetry > 0) {
      res.setHeader('Retry-After', String(changeRetry));
      res.status(429).json({ error: 'Too many password change attempts. Please wait and retry.' });
      return;
    }
    const user = req.adminUser!;

    const vaultToken = extractVaultToken(req);
    if (!vaultToken || !verifyVaultToken(vaultToken, user.uid, user.email)) {
      res.status(401).json({ error: 'Unlock the Admin Panel before changing the password.' });
      return;
    }

    const envPass = (process.env.ADMIN_PANEL_PASSWORD || '').trim();
    if (envPass.length > 0) {
      res.status(409).json({ error: 'Password is managed via environment secret ADMIN_PANEL_PASSWORD.' });
      return;
    }

    const body = req.body as { currentPassword?: unknown; newPassword?: unknown };
    const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';

    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 6 and 128 characters.' });
      return;
    }

    const stored = await fetchStoredAdminLock(user.idToken);
    if (stored?.passwordHash && !verifyPasswordHash(currentPassword, stored.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const nextHash = hashLockPassword(newPassword);
    await persistAdminLock(
      user,
      {
        email: user.email,
        passwordHash: nextHash,
        lockEnabled: true,
        rosterLocked: Boolean(stored?.rosterLocked),
      },
      false
    );
    const nextVaultToken = signVaultToken(user.email, user.uid);
    setVaultHttpOnlyCookie(res, nextVaultToken);
    res.status(200).json({ vaultToken: nextVaultToken });
  });

  app.post('/api/admin-team/upsert', requireRootAdmin, async (req: AdminRequest, res) => {
    const user = req.adminUser!;
    const vaultToken = extractVaultToken(req);
    if (!vaultToken || !verifyVaultToken(vaultToken, user.uid, user.email)) {
      res.status(401).json({ error: 'Unlock the Admin Panel first.' });
      return;
    }

    const body = req.body as {
      name?: unknown;
      email?: unknown;
      role?: unknown;
      password?: unknown;
      status?: unknown;
    };
    const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 100) : '';
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase().slice(0, 160) : '';
    const roleRaw = typeof body?.role === 'string' ? body.role : 'Manager';
    const role: TeamCredentialRecord['role'] =
      roleRaw === 'CEO' || roleRaw === 'Manager' || roleRaw === 'Admin' || roleRaw === 'Staff'
        ? roleRaw
        : 'Manager';
    const status: TeamCredentialRecord['status'] =
      body?.status === 'Suspended' ? 'Suspended' : 'Active';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (name.length < 2) {
      res.status(400).json({ error: 'Name must be at least 2 characters.' });
      return;
    }
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Please enter a valid Gmail address.' });
      return;
    }
    if (email === BOOTSTRAPPED_ADMIN_EMAIL) {
      res.status(400).json({ error: 'Primary owner already holds root CEO access.' });
      return;
    }

    const existingRec = await fetchTeamInviteByEmail(email, user.idToken);
    if (!existingRec) {
      const lockState = await fetchStoredAdminLock(user.idToken);
      if (lockState?.rosterLocked) {
        res.status(403).json({
          error: 'Admin Roster is locked. No new admins can be added while Admin Roster Lock is active.',
        });
        return;
      }
      await syncTeamInvitesIntoCache(user.idToken);
      if (teamCredentialsCache.size >= MAX_TEAM_MEMBERS) {
        res.status(403).json({
          error: 'Maximum 3 Admins reached (Owner + 2 team members). Remove an existing team member before adding another.',
        });
        return;
      }
    }
    if (!existingRec && (password.length < 6 || password.length > 128)) {
      res.status(400).json({ error: 'Assign a login password of at least 6 characters.' });
      return;
    }
    if (password && (password.length < 6 || password.length > 128)) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }

    const passwordHash = password ? hashLockPassword(password) : existingRec?.passwordHash || '';
    if (!passwordHash) {
      res.status(400).json({ error: 'Login password (min 6 chars) is required.' });
      return;
    }

    const nextRecord: TeamCredentialRecord = {
      inviteId: emailToInviteIdServer(email),
      name,
      email,
      role,
      status,
      passwordHash,
      claimedUid: existingRec?.claimedUid,
      grantedBy: existingRec?.grantedBy || user.uid,
      grantedByEmail: existingRec?.grantedByEmail || user.email,
      createdAt: existingRec?.createdAt,
    };

    const ok = await upsertTeamInviteInFirestore(user, nextRecord, Boolean(existingRec));
    teamCredentialsCache.set(email, nextRecord);
    teamCacheWarmed = true;

    // Best-effort Firebase Email/Password provisioning if enabled in Firebase Console
    if (password) {
      try {
        const signUpUrl = assertSafeGoogleApiUrl(
          `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(firebaseConfig.apiKey)}`
        );
        await fetch(signUpUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, displayName: name, returnSecureToken: false }),
          redirect: 'error',
          signal: AbortSignal.timeout(2500),
        });
      } catch {
        // Non-blocking if Email/Password provider is disabled in Console
      }
    }

    res.status(200).json({
      ok: true,
      email,
      role,
      status,
      savedToFirestore: ok,
      ...(ok ? {} : { passwordHash }),
    });
  });

  app.post('/api/admin-team/remove', requireRootAdmin, async (req: AdminRequest, res) => {
    const user = req.adminUser!;
    const vaultToken = extractVaultToken(req);
    if (!vaultToken || !verifyVaultToken(vaultToken, user.uid, user.email)) {
      res.status(401).json({ error: 'Unlock the Admin Panel first.' });
      return;
    }
    const body = req.body as { email?: unknown };
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (email) {
      teamCredentialsCache.delete(email);
    }
    res.status(200).json({ ok: true });
  });

  app.get('/api/admin/email-status', (_req, res) => {
    const status = getEmailNotifierStatus();
    res.status(200).json({
      configured: status.configured,
      provider: status.provider,
      missingVars: status.missingVars,
      webhookConfigured: Boolean((process.env.WEBHOOK_SECRET || '').trim()),
    });
  });

  app.post('/api/admin/email-test', async (req, res) => {
    const status = getEmailNotifierStatus();
    if (!status.configured) {
      res.status(400).json({
        ok: false,
        delivered: false,
        reason: `Email service not configured (missing: ${status.missingVars.join(', ')})`,
      });
      return;
    }
    const baseOrigin = (
      process.env.APP_URL ||
      `https://${String(req.headers['x-forwarded-host'] || req.headers.host || 'zenovamart.indevs.in').split(',')[0].trim()}`
    )
      .trim()
      .replace(/\/+$/, '');
    const testId = `ord-test-${Date.now().toString(36)}`;
    const result = await dispatchNewOrderEmail(
      {
        orderId: testId,
        orderCode: 'ZM-TEST',
        customerName: 'Test Notification',
        phone: '0300-0000000',
        city: 'Lahore',
        address: 'Admin Panel Test Send — No actual order created',
        notes: 'This is a verification email triggered from the Zenova Mart Admin Panel.',
        paymentMethod: 'COD',
        channel: 'checkout_cod',
        status: 'Pending',
        items: [
          {
            productId: 'test-item',
            title: 'Sample Test Item (Ignore)',
            pricePkr: 1500,
            quantity: 1,
            color: 'Default',
          },
        ],
        subtotalPkr: 1500,
        deliveryFeePkr: 250,
        totalPkr: 1750,
        createdAtIso: new Date().toISOString(),
      },
      `${/^https?:\/\//i.test(baseOrigin) ? baseOrigin : 'https://zenovamart.indevs.in'}/admin`
    );
    res.status(result.delivered ? 200 : 502).json({
      ok: result.delivered,
      delivered: result.delivered,
      ...(result.provider ? { provider: result.provider } : {}),
      ...(result.reason ? { reason: result.reason } : {}),
    });
  });

  app.post(
    '/api/orders/notify',
    express.json({ limit: '24kb' }),
    async (req, res) => {
      const forwardedFor = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
      const clientIp = forwardedFor || req.socket.remoteAddress || 'unknown';
      const limitState = checkOrderNotifyRateLimit(clientIp);
      if (!limitState.allowed) {
        res.setHeader('Retry-After', String(limitState.retryAfterSec));
        res.status(429).json({ error: 'Too many notification requests. Please wait shortly.' });
        return;
      }

      const validation = validateOrderEmailPayload(req.body);
      if (!validation.valid || !validation.payload) {
        res.status(400).json({ error: validation.error || 'Invalid order payload.' });
        return;
      }

      const baseOrigin = (
        process.env.APP_URL ||
        `https://${String(req.headers['x-forwarded-host'] || req.headers.host || 'zenovamart.indevs.in').split(',')[0].trim()}`
      )
        .trim()
        .replace(/\/+$/, '');
      const adminUrl = `${/^https?:\/\//i.test(baseOrigin) ? baseOrigin : 'https://zenovamart.indevs.in'}/admin`;

      const result = await dispatchNewOrderEmail(validation.payload, adminUrl);
      res.status(200).json({
        ok: true,
        orderId: validation.payload.orderId,
        orderCode: validation.payload.orderCode,
        delivered: result.delivered,
        ...(result.duplicate ? { duplicate: true } : {}),
        ...(result.provider ? { provider: result.provider } : {}),
        ...(result.reason ? { reason: result.reason } : {}),
      });
    }
  );

  app.post(
    '/api/webhooks/order-sync',
    express.raw({ type: 'application/json', limit: '32kb' }),
    async (req, res) => {
      const secret = (process.env.WEBHOOK_SECRET || '').trim();
      if (!secret) {
        res.status(503).json({ error: 'Webhook verification secret is not configured.' });
        return;
      }
      const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
      const signatureHeader = String(req.headers['x-zenova-signature'] || '');
      const timestampHeader = String(req.headers['x-zenova-timestamp'] || '');
      if (!verifyWebhookSignature(rawBody, signatureHeader, timestampHeader, secret)) {
        res.status(401).json({ error: 'Invalid or expired webhook signature.' });
        return;
      }
      try {
        const parsed = JSON.parse(rawBody || '{}') as unknown;
        if (hasUnsafeNoSqlKeys(parsed)) {
          res.status(400).json({ error: 'Invalid webhook payload.' });
          return;
        }
        const validation = validateOrderEmailPayload(parsed);
        if (!validation.valid || !validation.payload) {
          res.status(400).json({ error: validation.error || 'Invalid order webhook payload.' });
          return;
        }

        const baseOrigin = (process.env.APP_URL || 'https://zenovamart.indevs.in')
          .trim()
          .replace(/\/+$/, '');
        const adminUrl = `${/^https?:\/\//i.test(baseOrigin) ? baseOrigin : 'https://zenovamart.indevs.in'}/admin`;

        const result = await dispatchNewOrderEmail(validation.payload, adminUrl);
        res.status(200).json({
          received: true,
          orderId: validation.payload.orderId,
          orderCode: validation.payload.orderCode,
          emailDelivered: result.delivered,
          ...(result.duplicate ? { duplicate: true } : {}),
          ...(result.provider ? { provider: result.provider } : {}),
          ...(result.reason ? { reason: result.reason } : {}),
        });
      } catch {
        res.status(400).json({ error: 'Invalid JSON webhook body.' });
      }
    }
  );

  const ogJpegCache = new Map<string, { buffer: Buffer; bytes: number }>();
  let ogJpegCacheTotalBytes = 0;
  const MAX_OG_JPEG_ENTRIES = 80;
  const MAX_OG_JPEG_CACHE_BYTES = 16 * 1024 * 1024;

  const setOgJpegCache = (key: string, buffer: Buffer) => {
    const bytes = buffer.length;
    if (bytes > 512 * 1024) return;
    if (ogJpegCache.has(key)) {
      ogJpegCacheTotalBytes -= ogJpegCache.get(key)!.bytes;
      ogJpegCache.delete(key);
    }
    while (
      (ogJpegCache.size >= MAX_OG_JPEG_ENTRIES ||
        ogJpegCacheTotalBytes + bytes > MAX_OG_JPEG_CACHE_BYTES) &&
      ogJpegCache.size > 0
    ) {
      const oldestKey = ogJpegCache.keys().next().value;
      if (!oldestKey) break;
      const evicted = ogJpegCache.get(oldestKey);
      if (evicted) ogJpegCacheTotalBytes -= evicted.bytes;
      ogJpegCache.delete(oldestKey);
    }
    ogJpegCache.set(key, { buffer, bytes });
    ogJpegCacheTotalBytes += bytes;
  };

  const resolveOgSourceBuffer = async (imageUrl: string): Promise<Buffer | null> => {
    const trimmed = (imageUrl || '').trim();
    if (!trimmed || trimmed.startsWith('data:image/svg+xml')) return null;

    const base64Match = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,(.+)$/.exec(trimmed);
    if (base64Match) {
      try {
        return Buffer.from(base64Match[1], 'base64');
      } catch {
        return null;
      }
    }

    if (trimmed.startsWith('/assets/') || trimmed.startsWith('assets/')) {
      const relPath = trimmed.replace(/^\/+/, '');
      for (const baseDir of [path.resolve(__dirname, 'public'), path.resolve(__dirname, 'dist')]) {
        const filePath = path.resolve(baseDir, relPath);
        if (filePath.startsWith(baseDir + path.sep) && fs.existsSync(filePath)) {
          return fs.readFileSync(filePath);
        }
      }
      return null;
    }

    if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('./src/assets/')) {
      const subPath = trimmed.replace(/^\.?\//, '').replace(/^src\/assets\//, '');
      for (const baseDir of [
        path.resolve(__dirname, 'src', 'assets'),
        path.resolve(__dirname, 'dist', 'src', 'assets'),
      ]) {
        const filePath = path.resolve(baseDir, subPath);
        if (filePath.startsWith(baseDir + path.sep) && fs.existsSync(filePath)) {
          return fs.readFileSync(filePath);
        }
      }
      return null;
    }

    if (/^https:\/\//i.test(trimmed)) {
      try {
        let currentUrl = new URL(trimmed);
        for (let hop = 0; hop < 3; hop++) {
          if (
            currentUrl.protocol !== 'https:' ||
            !ALLOWED_OPT_IMAGE_HOSTS.has(currentUrl.hostname.toLowerCase())
          ) {
            return null;
          }
          const upstream = await fetch(currentUrl.toString(), {
            redirect: 'manual',
            headers: {
              Accept: 'image/jpeg,image/png,image/webp,image/*;q=0.8',
              'User-Agent': 'ZenovaMart-OG-Renderer/1.0',
            },
            signal: AbortSignal.timeout(7000),
          });
          if (upstream.status >= 300 && upstream.status < 400) {
            const loc = upstream.headers.get('location');
            if (!loc) return null;
            currentUrl = new URL(loc, currentUrl);
            continue;
          }
          if (!upstream.ok) return null;
          const ct = (upstream.headers.get('content-type') || '').toLowerCase();
          if (!ct.startsWith('image/') || ct.includes('svg')) return null;
          const rawBuf = Buffer.from(await upstream.arrayBuffer());
          if (rawBuf.length > 0 && rawBuf.length <= 10 * 1024 * 1024) {
            return rawBuf;
          }
          return null;
        }
      } catch {
        return null;
      }
    }

    return null;
  };

  const renderOgJpeg1200x630 = async (cacheKey: string, sourceUrl: string): Promise<Buffer | null> => {
    const cached = ogJpegCache.get(cacheKey);
    if (cached) return cached.buffer;
    const rawBuf = await resolveOgSourceBuffer(sourceUrl);
    if (!rawBuf) return null;
    try {
      const innerBuf = await sharp(rawBuf)
        .rotate()
        .flatten({ background: '#ffffff' })
        .resize(1140, 590, {
          fit: 'contain',
          background: { r: 255, g: 255, b: 255, alpha: 1 },
        })
        .toBuffer();
      const jpegBuf = await sharp(innerBuf)
        .extend({
          top: 20,
          bottom: 20,
          left: 30,
          right: 30,
          background: { r: 255, g: 255, b: 255, alpha: 1 },
        })
        .jpeg({ quality: 86, progressive: true, mozjpeg: true })
        .toBuffer();
      setOgJpegCache(cacheKey, jpegBuf);
      return jpegBuf;
    } catch {
      return null;
    }
  };

  const sendOgJpegResponse = (res: express.Response, buffer: Buffer, maxAgeSeconds = 86400) => {
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', `public, max-age=${maxAgeSeconds}, s-maxage=${maxAgeSeconds}`);
    res.status(200).send(buffer);
  };

  const serveStoreOgImage = async (_req: express.Request, res: express.Response) => {
    const seo = await fetchPublicStoreSeoConfig();
    if (seo.ogImageUrl) {
      const rendered = await renderOgJpeg1200x630(`store:${seo.ogImageUrl.slice(0, 180)}:${seo.ogImageUrl.length}`, seo.ogImageUrl);
      if (rendered) {
        sendOgJpegResponse(res, rendered, 3600);
        return;
      }
      if (sendImageFromSource(res, seo.ogImageUrl)) {
        return;
      }
    }
    const fallbackCandidates = [
      path.resolve(__dirname, 'public/assets/zenova-mart-og-1200x630.jpg'),
      path.resolve(__dirname, 'dist/assets/zenova-mart-og-1200x630.jpg'),
    ];
    for (const fallback of fallbackCandidates) {
      if (fs.existsSync(fallback)) {
        const buf = fs.readFileSync(fallback);
        sendOgJpegResponse(res, buf, 86400);
        return;
      }
    }
    res.status(404).send('OG image not found');
  };

  const serveProductOgImage = async (req: express.Request, res: express.Response) => {
    const rawId = String(req.params.id || '').replace(/\.jpe?g$/i, '');
    const product = await resolveProductById(rawId);

    if (product?.imageUrl) {
      const rendered = await renderOgJpeg1200x630(
        `prod:${product.id}:${product.imageUrl.length}:${product.imageUrl.slice(-48)}`,
        product.imageUrl
      );
      if (rendered) {
        sendOgJpegResponse(res, rendered, 86400);
        return;
      }
      if (sendImageFromSource(res, product.imageUrl)) {
        return;
      }
    }

    const fallbackCandidates = [
      path.resolve(__dirname, 'public/assets/zenova-mart-og-1200x630.jpg'),
      path.resolve(__dirname, 'dist/assets/zenova-mart-og-1200x630.jpg'),
    ];
    for (const fallback of fallbackCandidates) {
      if (fs.existsSync(fallback)) {
        const buf = fs.readFileSync(fallback);
        sendOgJpegResponse(res, buf, 3600);
        return;
      }
    }
    res.status(404).send('Image not found');
  };

  // Dedicated non-/api/ .jpg Open Graph routes (never blocked by robots.txt or API rate limits)
  app.get('/og/store.jpg', serveStoreOgImage);
  app.get('/og/product/:id', serveProductOgImage);

  // Backwards-compatible /api/* image aliases using the exact same JPEG-converting pipeline
  app.get('/api/seo-og-image', serveStoreOgImage);
  app.get('/api/product-image/:id', serveProductOgImage);

  // Fast server-cached public catalog (products + categories + storeConfig) for instant first render
  app.get('/api/public-catalog', async (_req, res) => {
    const payload = await fetchPublicCatalogPayload();
    if (!payload) {
      res.status(503).json({ error: 'Catalog temporarily unavailable' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=180');
    res.status(200).json(payload);
  });

  // High-efficiency WebP image resizer & immutable cache proxy for heavy supplier product photos
  app.get('/api/opt-image', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const rawW = Number(req.query.w || 400);
    const width = Number.isFinite(rawW) ? Math.min(900, Math.max(120, Math.round(rawW))) : 400;

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      res.status(400).send('Invalid image URL');
      return;
    }

    if (
      parsed.protocol !== 'https:' ||
      !ALLOWED_OPT_IMAGE_HOSTS.has(parsed.hostname.toLowerCase())
    ) {
      res.status(403).send('Disallowed image host');
      return;
    }

    const cacheKey = `${width}:${parsed.toString()}`;
    const cached = optImageCache.get(cacheKey);
    if (cached) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.status(200).send(cached.buffer);
      return;
    }

    try {
      const upstream = await fetch(parsed.toString(), {
        redirect: 'manual',
        signal: AbortSignal.timeout(7000),
      });
      if (!upstream.ok) {
        res.status(upstream.status >= 400 ? upstream.status : 502).send('Upstream image error');
        return;
      }
      const upstreamType = upstream.headers.get('content-type') || 'image/jpeg';
      if (!upstreamType.startsWith('image/')) {
        res.status(415).send('Unsupported upstream content type');
        return;
      }
      const rawBuf = Buffer.from(await upstream.arrayBuffer());
      if (rawBuf.length > 10 * 1024 * 1024) {
        res.status(413).send('Upstream image too large');
        return;
      }

      try {
        const optimized = await sharp(rawBuf)
          .rotate()
          .resize({ width, withoutEnlargement: true })
          .webp({ quality: 78, effort: 3 })
          .toBuffer();
        setOptImageCache(cacheKey, optimized, 'image/webp');
        res.setHeader('Content-Type', 'image/webp');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.status(200).send(optimized);
      } catch {
        res.setHeader('Content-Type', upstreamType);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.status(200).send(rawBuf);
      }
    } catch {
      res.status(504).send('Image optimization timeout');
    }
  });

  // Never let unmatched /api/* routes fall through to SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  // Serve dynamic robots.txt anchored to the live reachable origin
  app.get('/robots.txt', async (req, res) => {
    const seo = await fetchPublicStoreSeoConfig();
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    const reqOrigin = host ? `${proto}://${host}` : process.env.APP_URL || '';
    const baseOrigin = resolveSafeCanonicalOrigin(seo.seoCanonicalUrl, reqOrigin);
    res
      .status(200)
      .set({
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      })
      .send(
        `User-agent: *\nAllow: /\nAllow: /assets/\nAllow: /og/\nAllow: /api/product-image/\nAllow: /api/seo-og-image\nDisallow: /api/\nDisallow: /admin\n\nSitemap: ${baseOrigin}/sitemap.xml\n`
      );
  });

  // Serve llms.txt dynamically anchored to the live reachable origin
  app.get('/llms.txt', async (req, res) => {
    const prodPath = path.resolve(__dirname, 'dist', 'llms.txt');
    const pubPath = path.resolve(__dirname, 'public', 'llms.txt');
    const targetPath = fs.existsSync(prodPath) ? prodPath : pubPath;
    if (!fs.existsSync(targetPath)) {
      res.status(404).type('text/plain').send('Not found');
      return;
    }
    const seo = await fetchPublicStoreSeoConfig();
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    const reqOrigin = host ? `${proto}://${host}` : process.env.APP_URL || '';
    const baseOrigin = resolveSafeCanonicalOrigin(seo.seoCanonicalUrl, reqOrigin);
    const body = fs
      .readFileSync(targetPath, 'utf8')
      .replace(/https:\/\/(?:www\.)?zenovamart\.indevs\.in/gi, baseOrigin)
      .replace(/https:\/\/ais-pre-536g7dsd7jmjr2xefzbrsi-480064575641\.asia-southeast1\.run\.app/gi, baseOrigin);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.status(200).send(body);
  });

  // Dynamic XML Sitemap combining storefront routes & catalog product URLs
  app.get('/sitemap.xml', async (req, res) => {
    const seo = await fetchPublicStoreSeoConfig();
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    const reqOrigin = host ? `${proto}://${host}` : process.env.APP_URL || '';
    const baseOrigin = resolveSafeCanonicalOrigin(seo.seoCanonicalUrl, reqOrigin);
    const today = new Date().toISOString().slice(0, 10);

    const urlEntries: Array<{ loc: string; changefreq: string; priority: string }> = [
      { loc: `${baseOrigin}/`, changefreq: 'daily', priority: '1.0' },
      { loc: `${baseOrigin}/blog`, changefreq: 'weekly', priority: '0.8' },
      { loc: `${baseOrigin}/about`, changefreq: 'monthly', priority: '0.7' },
      { loc: `${baseOrigin}/course`, changefreq: 'weekly', priority: '0.8' },
      { loc: `${baseOrigin}/contact`, changefreq: 'weekly', priority: '0.8' },
      { loc: `${baseOrigin}/shipping`, changefreq: 'weekly', priority: '0.8' },
      { loc: `${baseOrigin}/returns`, changefreq: 'weekly', priority: '0.8' },
      { loc: `${baseOrigin}/privacy`, changefreq: 'monthly', priority: '0.5' },
      { loc: `${baseOrigin}/terms`, changefreq: 'monthly', priority: '0.5' },
    ];

    try {
      const catalogMod = (await import('./src/data/catalog.ts')) as {
        INITIAL_SEED_PRODUCTS?: Array<{ id: string; sku?: string }>;
      };
      for (const p of (catalogMod.INITIAL_SEED_PRODUCTS || []).slice(0, 80)) {
        const pid =
          p.sku?.trim() || `ZM-${p.id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase()}`;
        urlEntries.push({
          loc: `${baseOrigin}/?product=${encodeURIComponent(p.id)}&pid=${encodeURIComponent(pid)}`,
          changefreq: 'weekly',
          priority: '0.7',
        });
      }
    } catch {
      // keep static pages if catalog import unavailable
    }

    const xml =
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      urlEntries
        .map(
          (entry) =>
            `  <url>\n    <loc>${escapeHtmlAttr(entry.loc)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`
        )
        .join('\n') +
      `\n</urlset>\n`;

    res.status(200).set({
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    }).send(xml);
  });

  app.get('/.well-known/ard.json', (_req, res) => {
    const distArd = path.resolve(__dirname, 'dist', '.well-known', 'ard.json');
    const pubArd = path.resolve(__dirname, 'public', '.well-known', 'ard.json');
    const target = fs.existsSync(distArd) ? distArd : pubArd;
    const body = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '{"entries":[]}';
    res.status(200).set({
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=86400',
    }).send(body);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'custom',
    });

    // Serve a lightweight WebSocket-free /@vite/client shim in middleware mode
    // so browsers behind HTTPS reverse proxies never attempt failing HMR WebSocket connections.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.status(200).send(`const sheetsMap = new Map();
let lastInsertedStyle;
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement('afterend', style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const noop = () => {};
  return { data: {}, accept: noop, prune: noop, dispose: noop, decline: noop, invalidate: noop, on: noop, off: noop, send: noop };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay {
  constructor() {}
}
`);
    });

    // Serve static images with long immutable caching in dev mode too
    app.use(
      '/assets',
      express.static(path.resolve(__dirname, 'public', 'assets'), {
        maxAge: '365d',
        immutable: true,
      })
    );
    app.use(
      '/src/assets/images',
      express.static(path.resolve(__dirname, 'src', 'assets', 'images'), {
        maxAge: '365d',
        immutable: true,
      })
    );
    app.use(
      express.static(path.resolve(__dirname, 'public'), {
        index: false,
        maxAge: '365d',
        immutable: true,
        setHeaders(res, filePath) {
          if (filePath.endsWith('boot.js')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000');
          } else if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Cache-Control', 'public, max-age=2592000');
          } else if (filePath.endsWith('.xml') || filePath.endsWith('.txt')) {
            res.setHeader('Cache-Control', 'public, max-age=3600');
          }
        },
      })
    );

    app.use(vite.middlewares);

    const getSafeRequestOrigin = (req: express.Request): string => {
      const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`)
        .split(',')[0]
        .trim();
      const isLocal =
        rawHost.startsWith('localhost') ||
        rawHost.startsWith('127.0.0.1') ||
        rawHost.startsWith('0.0.0.0');
      const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
        .split(',')[0]
        .trim()
        .toLowerCase();
      const proto = isLocal ? rawProto || 'http' : 'https';
      return `${proto}://${rawHost}`;
    };

    app.use('*', async (req, res, next) => {
      try {
        const url = req.originalUrl;
        const templatePath = path.resolve(__dirname, 'index.html');
        let template = fs.readFileSync(templatePath, 'utf8');
        template = await vite.transformIndexHtml(url, template);

        const origin = getSafeRequestOrigin(req);
        const parsed = new URL(url, origin);
        const pathProductId = extractProductIdFromPathname(parsed.pathname);
        const productId = pathProductId || parsed.searchParams.get('product') || '';
        const pidHint = parsed.searchParams.get('pid') || '';
        const [product, seo] = await Promise.all([
          productId || pidHint ? resolveProductById(productId, pidHint) : Promise.resolve(null),
          fetchPublicStoreSeoConfig(),
        ]);

        const isKnown = isKnownSpaRoute(parsed.pathname);
        const html = injectProductOpenGraph(template, origin, product, seo, parsed.pathname);
        res.status(isKnown ? 200 : 404).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const distHtmlPath = path.resolve(distDir, 'index.html');
    const distHtmlTemplate = fs.existsSync(distHtmlPath) ? fs.readFileSync(distHtmlPath, 'utf8') : '';
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '365d',
        immutable: true,
        setHeaders(res, filePath) {
          if (/[/\\]boot\.js$/.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (filePath.endsWith('catalog-snapshot.json')) {
            res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
          } else if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Cache-Control', 'public, max-age=2592000');
          } else if (filePath.endsWith('.xml') || filePath.endsWith('.txt')) {
            res.setHeader('Cache-Control', 'public, max-age=86400');
          }
        },
      })
    );

    const getSafeRequestOrigin = (req: express.Request): string => {
      const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`)
        .split(',')[0]
        .trim();
      const isLocal =
        rawHost.startsWith('localhost') ||
        rawHost.startsWith('127.0.0.1') ||
        rawHost.startsWith('0.0.0.0');
      const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
        .split(',')[0]
        .trim()
        .toLowerCase();
      const proto = isLocal ? rawProto || 'http' : 'https';
      return `${proto}://${rawHost}`;
    };

    app.use('*', async (req, res) => {
      const template = distHtmlTemplate || fs.readFileSync(distHtmlPath, 'utf8');
      const origin = getSafeRequestOrigin(req);
      const parsed = new URL(req.originalUrl, origin);
      const pathProductId = extractProductIdFromPathname(parsed.pathname);
      const productId = pathProductId || parsed.searchParams.get('product') || '';
      const pidHint = parsed.searchParams.get('pid') || '';
      const [product, seo] = await Promise.all([
        productId || pidHint ? resolveProductById(productId, pidHint) : Promise.resolve(null),
        fetchPublicStoreSeoConfig(),
      ]);

      const isKnown = isKnownSpaRoute(parsed.pathname);
      const html = injectProductOpenGraph(template, origin, product, seo, parsed.pathname);
      res.status(isKnown ? 200 : 404).set({ 'Content-Type': 'text/html' }).end(html);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Zenova Mart server listening on http://0.0.0.0:${PORT}`);
    void fetchPublicCatalogPayload().then((payload) => warmOptImageCache(payload));
  });
}

void startServer();
