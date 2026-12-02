import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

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
}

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

function hashLockPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex');
  return `pbkdf2$${salt}$${derived}`;
}

function verifyPasswordHash(password: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 3) return false;
  const [alg, salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  try {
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
      email: email.toLowerCase(),
      uid,
      exp: Date.now() + 8 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', VAULT_SIGNING_KEY)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyVaultToken(token: string, expectedUid: string): boolean {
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
      uid?: string;
      exp?: number;
    };
    return parsed.uid === expectedUid && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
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
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(4000),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const u = data.users?.[0];
    if (!u?.localId || !u.email || !u.emailVerified) return null;
    return {
      uid: u.localId,
      email: u.email.toLowerCase(),
      emailVerified: true,
      idToken,
    };
  } catch {
    return null;
  }
}

async function verifyIsFirestoreAdmin(user: VerifiedFirebaseUser): Promise<boolean> {
  if (user.email === BOOTSTRAPPED_ADMIN_EMAIL) return true;
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/admins/${encodeURIComponent(user.uid)}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${user.idToken}` },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return false;
    const json = (await res.json()) as {
      fields?: { status?: { stringValue?: string } };
    };
    const status = json.fields?.status?.stringValue;
    return !status || status === 'Active';
  } catch {
    return false;
  }
}

async function fetchStoredAdminLock(idToken: string): Promise<ClaimedLockRecord | null> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/security_settings/admin_lock`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        fields?: Record<string, { stringValue?: string; booleanValue?: boolean }>;
      };
      const email = json.fields?.email?.stringValue || '';
      const passwordHash = json.fields?.passwordHash?.stringValue || '';
      const lockEnabled = json.fields?.lockEnabled?.booleanValue ?? true;
      if (passwordHash) {
        claimedLockCache = { email, passwordHash, lockEnabled };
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
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents:commit`;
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
    const url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/team_invites/${encodeURIComponent(inviteId)}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
      signal: AbortSignal.timeout(3000),
    });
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
    }
  } catch {
    // fallback to cache
  }
  return teamCredentialsCache.get(clean) || null;
}

async function syncTeamInvitesIntoCache(idToken: string): Promise<void> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/team_invites?pageSize=100`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return;
    const json = (await res.json()) as {
      documents?: Array<{
        name?: string;
        fields?: Record<string, { stringValue?: string; timestampValue?: string }>;
      }>;
    };
    for (const d of json.documents || []) {
      const f = d.fields;
      const email = f?.email?.stringValue?.toLowerCase();
      if (!email) continue;
      const inviteId = (d.name || '').split('/').pop() || emailToInviteIdServer(email);
      teamCredentialsCache.set(email, {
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
}

function escapeHtmlAttr(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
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

async function resolveProductById(productId: string): Promise<ResolvedProductMeta | null> {
  if (!productId || !/^[a-zA-Z0-9_-]{1,128}$/.test(productId)) {
    return null;
  }

  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/products/${encodeURIComponent(productId)}`;
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(2500) });
    if (res.ok) {
      const docJson = (await res.json()) as { fields?: Record<string, unknown> };
      if (docJson.fields) {
        const title = readStringField(docJson.fields.title);
        const sku = readStringField(docJson.fields.sku);
        const description = readStringField(docJson.fields.description);
        const imageUrl = readStringField(docJson.fields.imageUrl);
        const pricePkr = readNumberField(docJson.fields.pricePkr);
        const discountPercent = readNumberField(docJson.fields.discountPercent);
        if (title && imageUrl) {
          return {
            id: productId,
            sku,
            title,
            description,
            pricePkr,
            discountPercent,
            imageUrl,
          };
        }
      }
    }
  } catch {
    // Fall back cleanly to starter catalog if Firestore REST lookup times out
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
      }>;
    };
    const seed = catalogMod.INITIAL_SEED_PRODUCTS?.find((p) => p.id === productId);
    if (!seed) return null;
    return {
      id: seed.id,
      sku: seed.sku || '',
      title: seed.title,
      description: seed.description,
      pricePkr: seed.pricePkr,
      discountPercent: seed.discountPercent,
      imageUrl: seed.imageUrl,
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
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.status(200).send(svgText);
      return true;
    }
  }

  const base64Match = /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/.exec(imageUrl);
  if (base64Match) {
    const mimeType = base64Match[1];
    const buffer = Buffer.from(base64Match[2], 'base64');
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.status(200).send(buffer);
    return true;
  }

  if (imageUrl.startsWith('/assets/') || imageUrl.startsWith('assets/')) {
    const relPath = imageUrl.replace(/^\/+/, '');
    const candidates = [
      path.resolve(__dirname, 'public', relPath),
      path.resolve(__dirname, 'dist', relPath),
    ];
    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.sendFile(filePath);
        return true;
      }
    }
  }

  if (imageUrl.startsWith('/src/assets/') || imageUrl.startsWith('./src/assets/')) {
    const relPath = imageUrl.replace(/^\.?\//, '');
    const candidates = [
      path.resolve(__dirname, relPath),
      path.resolve(__dirname, 'dist', relPath),
    ];
    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.sendFile(filePath);
        return true;
      }
    }
  }

  return false;
}

function injectProductOpenGraph(html: string, origin: string, product: ResolvedProductMeta | null): string {
  const fallbackImg = escapeHtmlAttr(`${origin}/src/assets/images/product_shoe_washing_bag_1795872664971.jpg`);
  const defaultTitle = 'Zenova Mart — Pakistan Online Shopping & Cash on Delivery';
  const defaultDesc =
    'Shop Zenova Mart Pakistan for homeware, smart gadgets, fashion & everyday essentials with fast nationwide Cash on Delivery and WhatsApp order support.';

  const title = product
    ? escapeHtmlAttr(
        `${product.title} [ID: ${
          product.sku.trim() || `ZM-${product.id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase()}`
        }] — Rs.${Math.round(product.pricePkr).toLocaleString('en-PK')} | Zenova Mart`
      )
    : escapeHtmlAttr(defaultTitle);

  const desc = product
    ? escapeHtmlAttr(
        `Product ID: ${
          product.sku.trim() || `ZM-${product.id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase()}`
        } · ${product.discountPercent > 0 ? `${product.discountPercent}% OFF · ` : ''}Rs.${Math.round(
          product.pricePkr
        ).toLocaleString('en-PK')} (Cash on Delivery Pakistan) — ${product.description.slice(0, 125)}`
      )
    : escapeHtmlAttr(defaultDesc);

  const ogImage = product
    ? escapeHtmlAttr(`${origin}/api/product-image/${encodeURIComponent(product.id)}`)
    : fallbackImg;

  const ogUrl = product
    ? escapeHtmlAttr(
        `${origin}/?product=${encodeURIComponent(product.id)}&pid=${encodeURIComponent(
          product.sku.trim() || `ZM-${product.id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase()}`
        )}`
      )
    : escapeHtmlAttr(origin);

  let updated = html
    .replace(/__OG_TITLE__/g, title)
    .replace(/__OG_DESCRIPTION__/g, desc)
    .replace(/__OG_IMAGE__/g, ogImage)
    .replace(/__OG_URL__/g, ogUrl);

  if (product) {
    updated = updated.replace(/<title>.*?<\/title>/, `<title>${title}</title>`);
  }

  return updated
    .replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${ogUrl}" />`)
    .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${desc}" />`)
    .replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${title}" />`)
    .replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${desc}" />`)
    .replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${ogImage}" />`)
    .replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${ogUrl}" />`)
    .replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${title}" />`)
    .replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${desc}" />`)
    .replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:image" content="${ogImage}" />`);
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
  app.use('/api/admin-lock', express.json({ limit: '16kb' }));
  app.use('/api/admin-team', express.json({ limit: '16kb' }));

  app.get('/api/admin-lock/public-status', (_req, res) => {
    const envPass = (process.env.ADMIN_PANEL_PASSWORD || '').trim();
    const envOverride = envPass.length > 0;
    const lockConfigured = envOverride || Boolean(claimedLockCache?.passwordHash);
    res.status(200).json({ lockConfigured, envOverride });
  });

  app.get('/api/admin-lock/status', async (req, res) => {
    const user = await authenticateFirebaseBearer(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const isAdm = await verifyIsFirestoreAdmin(user);
    if (!isAdm) {
      res.status(403).json({ error: 'Admin role required' });
      return;
    }

    const envPass = (process.env.ADMIN_PANEL_PASSWORD || '').trim();
    const envOverride = envPass.length > 0;
    const stored = envOverride ? null : await fetchStoredAdminLock(user.idToken);
    const lockConfigured = envOverride || Boolean(stored?.passwordHash);
    const vaultToken = String(req.headers['x-admin-vault-token'] || '');
    const unlocked = vaultToken ? verifyVaultToken(vaultToken, user.uid) : false;

    if (user.email === BOOTSTRAPPED_ADMIN_EMAIL) {
      void syncTeamInvitesIntoCache(user.idToken);
    } else {
      void fetchTeamInviteByEmail(user.email, user.idToken);
    }

    res.status(200).json({
      lockConfigured,
      envOverride,
      canConfigureLock: user.email === BOOTSTRAPPED_ADMIN_EMAIL && !envOverride,
      unlocked,
    });
  });

  app.post('/api/admin-lock/login-credentials', (req, res) => {
    const body = req.body as { email?: unknown; password?: unknown };
    const emailInput = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!emailInput || !emailInput.includes('@') || emailInput.length > 160) {
      res.status(400).json({ error: 'Please enter a valid Gmail address.' });
      return;
    }
    if (!password || password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const envPass = (process.env.ADMIN_PANEL_PASSWORD || '').trim();

    if (emailInput === BOOTSTRAPPED_ADMIN_EMAIL) {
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

      if (claimedLockCache?.passwordHash) {
        if (!verifyPasswordHash(password, claimedLockCache.passwordHash)) {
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

      // First-run or server restart prior to owner Firestore hydration
      res.status(200).json({
        mode: 'gmail_challenge',
        email: emailInput,
        role: 'CEO',
      });
      return;
    }

    const teamRec = teamCredentialsCache.get(emailInput);
    if (teamRec) {
      if (teamRec.status !== 'Active') {
        res.status(403).json({ error: 'This team account has been suspended by the Admin.' });
        return;
      }
      if (!teamRec.passwordHash) {
        res.status(401).json({
          error: 'No password assigned to this team member yet. Ask the CEO to set one in Team & Security.',
        });
        return;
      }
      if (!verifyPasswordHash(password, teamRec.passwordHash)) {
        res.status(401).json({ error: 'Incorrect Gmail or password.' });
        return;
      }
      res.status(200).json({
        mode: 'verified_preauth',
        email: emailInput,
        role: teamRec.role,
        preAuthToken: signPreAuthToken(emailInput, teamRec.role),
      });
      return;
    }

    // Only allow strict Step 2 Gmail verification if server cache hasn't been warmed yet
    if (!teamCacheWarmed && !claimedLockCache && teamCredentialsCache.size === 0) {
      res.status(200).json({
        mode: 'gmail_challenge',
        email: emailInput,
      });
      return;
    }

    res.status(401).json({
      error: 'Access denied. Only the owner or team members invited with Gmail & Password can sign in.',
    });
  });

  app.post('/api/admin-lock/exchange-preauth', async (req, res) => {
    const user = await authenticateFirebaseBearer(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const body = req.body as { preAuthToken?: unknown };
    const preAuthToken = typeof body?.preAuthToken === 'string' ? body.preAuthToken : '';
    if (!preAuthToken || !verifyPreAuthToken(preAuthToken, user.email)) {
      res.status(401).json({ error: 'Verified Gmail does not match the unlocked credentials.' });
      return;
    }
    const isAdm = await verifyIsFirestoreAdmin(user);
    if (!isAdm && user.email !== BOOTSTRAPPED_ADMIN_EMAIL) {
      const invite = await fetchTeamInviteByEmail(user.email, user.idToken);
      if (!invite || invite.status !== 'Active') {
        res.status(403).json({ error: 'Active team authorization required.' });
        return;
      }
    }
    if (user.email === BOOTSTRAPPED_ADMIN_EMAIL) {
      void syncTeamInvitesIntoCache(user.idToken);
    }
    res.status(200).json({ vaultToken: signVaultToken(user.email, user.uid) });
  });

  app.post('/api/admin-lock/setup', async (req, res) => {
    const user = await authenticateFirebaseBearer(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (user.email !== BOOTSTRAPPED_ADMIN_EMAIL) {
      res.status(403).json({ error: 'Only the primary owner can configure the Admin Panel lock password.' });
      return;
    }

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
    res.status(200).json({ vaultToken });
  });

  app.post('/api/admin-lock/verify', async (req, res) => {
    const user = await authenticateFirebaseBearer(req.headers.authorization);
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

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

    if (user.email === BOOTSTRAPPED_ADMIN_EMAIL) {
      const envPass = (process.env.ADMIN_PANEL_PASSWORD || '').trim();
      if (envPass.length > 0) {
        if (!verifyEnvPassword(password, envPass)) {
          res.status(401).json({ error: 'Incorrect Admin Panel password.' });
          return;
        }
        void syncTeamInvitesIntoCache(user.idToken);
        res.status(200).json({ vaultToken: signVaultToken(user.email, user.uid) });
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
      res.status(200).json({ vaultToken: signVaultToken(user.email, user.uid) });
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

    res.status(200).json({ vaultToken: signVaultToken(user.email, user.uid) });
  });

  app.post('/api/admin-lock/change-password', async (req, res) => {
    const user = await authenticateFirebaseBearer(req.headers.authorization);
    if (!user || user.email !== BOOTSTRAPPED_ADMIN_EMAIL) {
      res.status(403).json({ error: 'Only the primary owner can change the lock password.' });
      return;
    }

    const vaultToken = String(req.headers['x-admin-vault-token'] || '');
    if (!vaultToken || !verifyVaultToken(vaultToken, user.uid)) {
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
      { email: user.email, passwordHash: nextHash, lockEnabled: true },
      false
    );
    res.status(200).json({ vaultToken: signVaultToken(user.email, user.uid) });
  });

  app.post('/api/admin-team/upsert', async (req, res) => {
    const user = await authenticateFirebaseBearer(req.headers.authorization);
    if (!user || user.email !== BOOTSTRAPPED_ADMIN_EMAIL) {
      res.status(403).json({ error: 'Only the root owner can add or manage team members.' });
      return;
    }
    const vaultToken = String(req.headers['x-admin-vault-token'] || '');
    if (!vaultToken || !verifyVaultToken(vaultToken, user.uid)) {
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
        await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password, displayName: name, returnSecureToken: false }),
            signal: AbortSignal.timeout(2500),
          }
        );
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
      passwordHash,
    });
  });

  app.post('/api/admin-team/remove', async (req, res) => {
    const user = await authenticateFirebaseBearer(req.headers.authorization);
    if (!user || user.email !== BOOTSTRAPPED_ADMIN_EMAIL) {
      res.status(403).json({ error: 'Only the root owner can remove team members.' });
      return;
    }
    const vaultToken = String(req.headers['x-admin-vault-token'] || '');
    if (!vaultToken || !verifyVaultToken(vaultToken, user.uid)) {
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

  app.get('/api/product-image/:id', async (req, res) => {
    const product = await resolveProductById(req.params.id);
    const ua = String(req.headers['user-agent'] || '').toLowerCase();
    const isSocialBot = /whatsapp|facebookexternalhit|facebot|twitterbot|telegrambot|linkedinbot|slackbot|discordbot/.test(ua);

    if (product) {
      if (isSocialBot && product.imageUrl.startsWith('data:image/svg+xml')) {
        const rel = pickCrawlerRasterFallback(product.id);
        const candidates = [path.resolve(__dirname, rel), path.resolve(__dirname, 'dist', rel)];
        for (const p of candidates) {
          if (fs.existsSync(p)) {
            res.setHeader('Cache-Control', 'public, max-age=86400');
            res.sendFile(p);
            return;
          }
        }
      }
      if (sendImageFromSource(res, product.imageUrl)) {
        return;
      }
    }
    const fallback = path.resolve(__dirname, 'src/assets/images/product_shoe_washing_bag_1795872664971.jpg');
    if (fs.existsSync(fallback)) {
      res.sendFile(fallback);
      return;
    }
    res.status(404).send('Image not found');
  });

  // Never let unmatched /api/* routes fall through to SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });

    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      try {
        const url = req.originalUrl;
        const templatePath = path.resolve(__dirname, 'index.html');
        let template = fs.readFileSync(templatePath, 'utf8');
        template = await vite.transformIndexHtml(url, template);

        const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
        const host = req.headers.host || `localhost:${PORT}`;
        const origin = `${proto}://${host}`;
        const parsed = new URL(url, origin);
        const productId = parsed.searchParams.get('product') || '';
        const product = productId ? await resolveProductById(productId) : null;

        const html = injectProductOpenGraph(template, origin, product);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false, maxAge: '365d', immutable: true }));

    app.use('*', async (req, res) => {
      const distHtmlPath = path.resolve(distDir, 'index.html');
      const template = fs.readFileSync(distHtmlPath, 'utf8');
      const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
      const host = req.headers.host || `localhost:${PORT}`;
      const origin = `${proto}://${host}`;
      const parsed = new URL(req.originalUrl, origin);
      const productId = parsed.searchParams.get('product') || '';
      const product = productId ? await resolveProductById(productId) : null;

      const html = injectProductOpenGraph(template, origin, product);
      res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Zenova Mart server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
