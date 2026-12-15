import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { emailToInviteId, findActiveInviteForEmail } from '../services/firestoreService';
import { ADMIN_EMAIL, AdminRole } from '../types';

export const MAX_TEAM_INVITES = 2; // Owner + 2 authorized team admins = 3 Admins total

export interface SafeApiResult<T> {
  apiAvailable: boolean;
  ok: boolean;
  status: number;
  data: T | null;
}

export class AdminApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
  }
}

export async function safeApiJson<T>(
  url: string,
  init?: RequestInit
): Promise<SafeApiResult<T>> {
  try {
    const headers = new Headers(init?.headers || {});
    if (!headers.has('X-Requested-With')) {
      headers.set('X-Requested-With', 'XMLHttpRequest');
    }
    const res = await fetch(url, {
      ...init,
      headers,
      credentials: 'same-origin',
    });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const rawText = await res.text();
    const trimmed = rawText.trimStart();

    if (
      res.status === 404 ||
      res.status === 405 ||
      res.status === 501 ||
      res.status === 502 ||
      res.status === 503 ||
      res.status === 504 ||
      trimmed.startsWith('<') ||
      (rawText.length > 0 && !contentType.includes('application/json'))
    ) {
      return { apiAvailable: false, ok: false, status: res.status, data: null };
    }

    if (!trimmed) {
      return {
        apiAvailable: res.ok && contentType.includes('application/json'),
        ok: res.ok,
        status: res.status,
        data: null,
      };
    }

    try {
      const parsed = JSON.parse(rawText) as T;
      return { apiAvailable: true, ok: res.ok, status: res.status, data: parsed };
    } catch {
      return { apiAvailable: false, ok: false, status: res.status, data: null };
    }
  } catch {
    return { apiAvailable: false, ok: false, status: 0, data: null };
  }
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
    return null;
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    out[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return out;
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

const PBKDF2_V2_ITERATIONS = 600000;

export async function hashPasswordPbkdf2(password: string): Promise<string> {
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const saltHex = bytesToHex(saltBytes);
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: enc.encode(saltHex),
      iterations: PBKDF2_V2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  const derivedHex = bytesToHex(new Uint8Array(derivedBits));
  return `pbkdf2v2$${saltHex}$${derivedHex}`;
}

async function verifyPbkdf2Password(
  password: string,
  saltHex: string,
  expectedHexHash: string,
  iterations: number
): Promise<boolean> {
  const expectedBytes = hexToBytes(expectedHexHash);
  if (!expectedBytes) return false;
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: enc.encode(saltHex),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    expectedBytes.length * 8
  );
  return timingSafeEqualBytes(new Uint8Array(derivedBits), expectedBytes);
}

async function verifyStoredHashOffline(
  password: string,
  storedHash: string
): Promise<{ valid: boolean; unsupportedAlg?: boolean }> {
  const parts = storedHash.split('$');
  if (parts.length !== 3) return { valid: false };
  const [alg, salt, hexHash] = parts;
  if (alg === 'pbkdf2v2') {
    const valid = await verifyPbkdf2Password(password, salt, hexHash, PBKDF2_V2_ITERATIONS);
    return { valid };
  }
  if (alg === 'pbkdf2') {
    const valid = await verifyPbkdf2Password(password, salt, hexHash, 100000);
    return { valid };
  }
  if (alg === 'scrypt') {
    return { valid: false, unsupportedAlg: true };
  }
  return { valid: false };
}

export async function logoutAdminVaultSession(user?: User | null): Promise<void> {
  if (!user) return;
  try {
    const idToken = await user.getIdToken();
    await safeApiJson('/api/admin-lock/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
    });
  } catch {
    // non-blocking on sign-out
  }
}

function createClientVaultToken(uid: string): string {
  const rand = bytesToHex(crypto.getRandomValues(new Uint8Array(12)));
  return `client-vault.${uid}.${rand}`;
}

export async function fetchAdminLockStatus(
  user: User,
  vaultToken: string
): Promise<{
  lockConfigured: boolean;
  canConfigureLock: boolean;
  envOverride: boolean;
  unlocked: boolean;
  rosterLocked: boolean;
}> {
  const idToken = await user.getIdToken();
  const api = await safeApiJson<{
    lockConfigured: boolean;
    canConfigureLock: boolean;
    envOverride: boolean;
    unlocked: boolean;
    rosterLocked?: boolean;
    error?: string;
  }>('/api/admin-lock/status', {
    headers: {
      Authorization: `Bearer ${idToken}`,
      ...(vaultToken ? { 'X-Admin-Vault-Token': vaultToken } : {}),
    },
  });

  if (api.apiAvailable) {
    if (!api.ok || !api.data) {
      throw new AdminApiError(
        api.data?.error ||
          (api.status === 403
            ? 'Forbidden: Admin role required.'
            : api.status === 401
            ? 'Authentication required.'
            : 'Could not verify lock configuration.'),
        api.status
      );
    }
    return {
      ...api.data,
      rosterLocked: Boolean(api.data.rosterLocked),
    };
  }

  // Static / Shared App Hosting fallback via Firestore security_settings/admin_lock
  const isOwner = (user.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase();
  try {
    const snap = await getDoc(doc(db, 'security_settings', 'admin_lock'));
    const data = snap.exists()
      ? (snap.data() as { passwordHash?: string; rosterLocked?: boolean })
      : null;
    return {
      lockConfigured: Boolean(data?.passwordHash),
      canConfigureLock: isOwner,
      envOverride: false,
      unlocked: Boolean(vaultToken),
      rosterLocked: Boolean(data?.rosterLocked),
    };
  } catch {
    return {
      lockConfigured: true,
      canConfigureLock: isOwner,
      envOverride: false,
      unlocked: Boolean(vaultToken),
      rosterLocked: false,
    };
  }
}

export async function setAdminRosterLocked(
  user: User,
  vaultToken: string,
  rosterLocked: boolean
): Promise<boolean> {
  const signedEmail = (user.email || '').trim().toLowerCase();
  if (signedEmail !== ADMIN_EMAIL.toLowerCase()) {
    throw new Error('Only the primary store owner can change Admin Roster Lock.');
  }

  if (!vaultToken.startsWith('client-vault.')) {
    const idToken = await user.getIdToken();
    const api = await safeApiJson<{ ok?: boolean; rosterLocked?: boolean; error?: string }>(
      '/api/admin-lock/roster-lock',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
          'X-Admin-Vault-Token': vaultToken,
        },
        body: JSON.stringify({ rosterLocked }),
      }
    );
    if (api.apiAvailable) {
      if (!api.ok) {
        throw new Error(api.data?.error || 'Could not update Admin Roster Lock.');
      }
      return Boolean(api.data?.rosterLocked);
    }
  }

  const lockRef = doc(db, 'security_settings', 'admin_lock');
  const existingSnap = await getDoc(lockRef);
  if (!existingSnap.exists() || !(existingSnap.data() as { passwordHash?: string })?.passwordHash) {
    throw new Error('Configure the Admin Lock password before toggling Admin Roster Lock.');
  }
  await updateDoc(lockRef, {
    rosterLocked,
    updatedBy: user.uid,
    updatedAt: serverTimestamp(),
  });
  return rosterLocked;
}

export async function checkAdminLoginCredentials(
  user: User,
  email: string,
  password: string
): Promise<{
  mode: 'verified_preauth' | 'gmail_challenge';
  email: string;
  role?: string;
  preAuthToken?: string;
}> {
  const cleanEmail = email.trim().toLowerCase();
  const idToken = await user.getIdToken();
  const api = await safeApiJson<{
    mode?: 'verified_preauth' | 'gmail_challenge';
    email?: string;
    role?: string;
    preAuthToken?: string;
    error?: string;
  }>('/api/admin-lock/login-credentials', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ email: cleanEmail, password }),
  });

  if (api.apiAvailable) {
    if (!api.ok || !api.data?.mode) {
      throw new AdminApiError(
        api.data?.error ||
          'Access denied. Only the Admin or team members added with Gmail & Password can sign in.',
        api.status
      );
    }
    return {
      mode: api.data.mode,
      email: api.data.email || cleanEmail,
      role: api.data.role,
      preAuthToken: api.data.preAuthToken,
    };
  }

  // Static / Shared App Hosting fallback: verify Gmail ownership, then verify password against Firestore
  return {
    mode: 'gmail_challenge',
    email: cleanEmail,
  };
}

export async function exchangeAdminPreAuth(
  user: User,
  preAuthToken: string
): Promise<{ vaultToken: string }> {
  const idToken = await user.getIdToken();
  const api = await safeApiJson<{ vaultToken?: string; error?: string }>(
    '/api/admin-lock/exchange-preauth',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ preAuthToken }),
    }
  );

  if (!api.apiAvailable || !api.ok || !api.data?.vaultToken) {
    throw new Error(api.data?.error || 'Could not confirm authorized Gmail.');
  }
  return { vaultToken: api.data.vaultToken };
}

export async function verifyAdminVaultPassword(
  user: User,
  email: string,
  password: string
): Promise<{ vaultToken?: string; needsSetup?: boolean }> {
  const cleanEmail = email.trim().toLowerCase();
  const idToken = await user.getIdToken();

  const api = await safeApiJson<{
    vaultToken?: string;
    needsSetup?: boolean;
    error?: string;
  }>('/api/admin-lock/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ email: cleanEmail, password }),
  });

  if (api.apiAvailable) {
    if (api.data?.needsSetup) {
      return { needsSetup: true };
    }
    if (!api.ok || !api.data?.vaultToken) {
      throw new Error(api.data?.error || 'Incorrect Gmail or password.');
    }
    return { vaultToken: api.data.vaultToken };
  }

  // Static / Shared App Hosting fallback via Firestore
  const signedEmail = (user.email || '').trim().toLowerCase();
  if (!cleanEmail || cleanEmail !== signedEmail) {
    throw new Error('Entered Gmail does not match your verified Gmail.');
  }

  if (signedEmail === ADMIN_EMAIL.toLowerCase()) {
    const snap = await getDoc(doc(db, 'security_settings', 'admin_lock'));
    const data = snap.exists() ? (snap.data() as { passwordHash?: string }) : null;
    if (!data?.passwordHash) {
      return { needsSetup: true };
    }
    const check = await verifyStoredHashOffline(password, data.passwordHash);
    if (check.unsupportedAlg) {
      throw new Error(
        'Legacy password format requires verifying once on the live server URL or resetting password in Security.'
      );
    }
    if (!check.valid) {
      throw new Error('Incorrect Admin Panel password.');
    }
    return { vaultToken: createClientVaultToken(user.uid) };
  }

  const inviteSnap = await getDoc(doc(db, 'team_invites', emailToInviteId(signedEmail)));
  const invite = inviteSnap.exists()
    ? (inviteSnap.data() as { status?: string; passwordHash?: string; grantedByEmail?: string })
    : await findActiveInviteForEmail(signedEmail);
  if (!invite) {
    throw new Error(
      'Access Denied: This Gmail is not in the authorized Admin list. No new admins can self-register.'
    );
  }
  if (invite.grantedByEmail && invite.grantedByEmail.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
    throw new Error('Access Denied: Authorization must be granted directly by the primary store owner.');
  }
  if (invite.status !== 'Active') {
    throw new Error('This team account has been suspended by the Admin.');
  }
  if (!invite.passwordHash) {
    throw new Error(
      'Ask the store owner to assign a login password for your account in Team & Security.'
    );
  }
  const check = await verifyStoredHashOffline(password, invite.passwordHash);
  if (check.unsupportedAlg) {
    throw new Error(
      'Ask the CEO to click Reset Password once in Team & Security so your password syncs.'
    );
  }
  if (!check.valid) {
    throw new Error('Incorrect Gmail or team login password.');
  }
  return { vaultToken: createClientVaultToken(user.uid) };
}

export async function setupInitialAdminLock(
  user: User,
  email: string,
  password: string
): Promise<{ vaultToken: string }> {
  const cleanEmail = email.trim().toLowerCase();
  const idToken = await user.getIdToken();

  const api = await safeApiJson<{ vaultToken?: string; error?: string }>(
    '/api/admin-lock/setup',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ email: cleanEmail, password }),
    }
  );

  if (api.apiAvailable) {
    if (!api.ok || !api.data?.vaultToken) {
      throw new Error(api.data?.error || 'Could not configure Admin Lock.');
    }
    return { vaultToken: api.data.vaultToken };
  }

  // Static / Shared App Hosting fallback via Firestore
  const signedEmail = (user.email || '').trim().toLowerCase();
  if (signedEmail !== ADMIN_EMAIL.toLowerCase()) {
    throw new Error('Only the primary owner can configure the Admin Panel lock password.');
  }
  if (cleanEmail !== signedEmail) {
    throw new Error('Entered Gmail must match your signed-in admin Gmail.');
  }

  const lockRef = doc(db, 'security_settings', 'admin_lock');
  const existing = await getDoc(lockRef);
  if (existing.exists() && (existing.data() as { passwordHash?: string })?.passwordHash) {
    throw new Error('Admin lock password is already set. Please enter your password to unlock.');
  }

  const passwordHash = await hashPasswordPbkdf2(password);
  await setDoc(lockRef, {
    email: signedEmail,
    passwordHash,
    lockEnabled: true,
    updatedBy: user.uid,
    updatedAt: serverTimestamp(),
  });

  return { vaultToken: createClientVaultToken(user.uid) };
}

export async function changeAdminVaultPassword(
  user: User,
  vaultToken: string,
  currentPassword: string,
  newPassword: string
): Promise<{ vaultToken: string }> {
  const idToken = await user.getIdToken();
  const api = await safeApiJson<{ vaultToken?: string; error?: string }>(
    '/api/admin-lock/change-password',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
        'X-Admin-Vault-Token': vaultToken,
      },
      body: JSON.stringify({ currentPassword, newPassword }),
    }
  );

  if (api.apiAvailable) {
    if (!api.ok || !api.data?.vaultToken) {
      throw new Error(api.data?.error || 'Could not update password.');
    }
    return { vaultToken: api.data.vaultToken };
  }

  const signedEmail = (user.email || '').trim().toLowerCase();
  if (signedEmail !== ADMIN_EMAIL.toLowerCase()) {
    throw new Error('Only the primary owner can change the lock password.');
  }

  const lockRef = doc(db, 'security_settings', 'admin_lock');
  const existing = await getDoc(lockRef);
  const existingHash = existing.exists()
    ? (existing.data() as { passwordHash?: string })?.passwordHash
    : undefined;

  if (existingHash && !existingHash.startsWith('scrypt$')) {
    const check = await verifyStoredHashOffline(currentPassword, existingHash);
    if (!check.valid) {
      throw new Error('Current password is incorrect.');
    }
  }

  const nextHash = await hashPasswordPbkdf2(newPassword);
  const existingRosterLocked = existing.exists()
    ? Boolean((existing.data() as { rosterLocked?: boolean })?.rosterLocked)
    : false;
  await setDoc(lockRef, {
    email: signedEmail,
    passwordHash: nextHash,
    lockEnabled: true,
    rosterLocked: existingRosterLocked,
    updatedBy: user.uid,
    updatedAt: serverTimestamp(),
  });

  return { vaultToken: createClientVaultToken(user.uid) };
}

export async function upsertTeamMemberCredentials(
  user: User,
  vaultToken: string,
  input: {
    name: string;
    email: string;
    role: AdminRole;
    status: 'Active' | 'Suspended';
    password?: string;
  }
): Promise<void> {
  const cleanEmail = input.email.trim().toLowerCase();
  const signedEmail = (user.email || '').trim().toLowerCase();
  if (signedEmail !== ADMIN_EMAIL.toLowerCase()) {
    throw new Error('Only the root owner can add or manage team members.');
  }
  if (cleanEmail === ADMIN_EMAIL.toLowerCase()) {
    throw new Error('Primary owner already holds root CEO access.');
  }

  let serverSaved = false;
  let serverPasswordHash = '';

  if (!vaultToken.startsWith('client-vault.')) {
    const idToken = await user.getIdToken();
    const api = await safeApiJson<{
      ok?: boolean;
      savedToFirestore?: boolean;
      passwordHash?: string;
      error?: string;
    }>('/api/admin-team/upsert', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
        'X-Admin-Vault-Token': vaultToken,
      },
      body: JSON.stringify({
        name: input.name.trim(),
        email: cleanEmail,
        role: input.role,
        status: input.status,
        ...(input.password !== undefined ? { password: input.password } : {}),
      }),
    });

    if (api.apiAvailable) {
      if (!api.ok) {
        throw new Error(api.data?.error || 'Could not save team member credentials.');
      }
      serverSaved = Boolean(api.data?.savedToFirestore);
      serverPasswordHash = api.data?.passwordHash || '';
    }
  }

  if (serverSaved) {
    return;
  }

  // Persist directly via authenticated Firebase SDK (handles serverTimestamp + REQUEST_TIME cleanly)
  const inviteId = emailToInviteId(cleanEmail);
  const inviteRef = doc(db, 'team_invites', inviteId);
  const existingSnap = await getDoc(inviteRef);
  const existing = existingSnap.exists()
    ? (existingSnap.data() as {
        passwordHash?: string;
        claimedUid?: string;
        grantedBy?: string;
        grantedByEmail?: string;
        createdAt?: unknown;
      })
    : null;

  if (!existingSnap.exists()) {
    const lockSnap = await getDoc(doc(db, 'security_settings', 'admin_lock'));
    if (lockSnap.exists() && Boolean((lockSnap.data() as { rosterLocked?: boolean })?.rosterLocked)) {
      throw new Error(
        'Admin Roster is locked. No new admins can be added while Admin Roster Lock is active.'
      );
    }
    const currentTeamSnap = await getDocs(query(collection(db, 'team_invites'), limit(5)));
    if (currentTeamSnap.size >= MAX_TEAM_INVITES) {
      throw new Error(
        'Maximum 3 Admins reached (Owner + 2 team members). Remove an existing team member before adding another.'
      );
    }
  }

  const passwordHash =
    serverPasswordHash ||
    (input.password ? await hashPasswordPbkdf2(input.password) : existing?.passwordHash || '');

  if (!passwordHash) {
    throw new Error('Assign a login password of at least 6 characters.');
  }

  if (existingSnap.exists()) {
    await updateDoc(inviteRef, {
      name: input.name.trim().slice(0, 100),
      email: cleanEmail.slice(0, 160),
      role: input.role,
      status: input.status,
      passwordHash,
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(inviteRef, {
      name: input.name.trim().slice(0, 100),
      email: cleanEmail.slice(0, 160),
      role: input.role,
      status: input.status,
      passwordHash,
      grantedBy: user.uid,
      grantedByEmail: signedEmail || ADMIN_EMAIL,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function notifyRemoveTeamMemberCache(
  user: User,
  vaultToken: string,
  email: string
): Promise<void> {
  const idToken = await user.getIdToken();
  await safeApiJson('/api/admin-team/remove', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      'X-Admin-Vault-Token': vaultToken,
    },
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  });
}
