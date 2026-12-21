interface AssetBinding {
  fetch(input: Request | URL | string): Promise<Response>;
}

interface WorkerEnv {
  ASSETS: AssetBinding;
  SENDGRID_API_KEY?: string;
  EMAIL_FROM?: string;
  ORDER_NOTIFY_EMAIL?: string;
  WEBHOOK_SECRET?: string;
}

interface ResolvedWorkerProduct {
  id: string;
  sku: string;
  title: string;
  description: string;
  pricePkr: number;
  discountPercent: number;
  imageUrl: string;
  brand: string;
  category: string;
  inStock: boolean;
}

interface FirestoreFieldValue {
  stringValue?: string;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  arrayValue?: { values?: FirestoreFieldValue[] };
}

interface SnapshotPayload {
  products?: Array<Record<string, unknown>>;
}

const FIREBASE_PROJECT_ID = 'zenova-mart-d7467';
const FIRESTORE_DATABASE_ID = 'ai-studio-f0767b9e-49c8-4714-a221-b16e7c44ffc5';
const DEFAULT_ORIGIN = 'https://zenovamart.indevs.in';
const DEFAULT_BANNER_PATH = '/assets/zenova-mart-og-1200x630.jpg';
const BRAND_NAME = 'Zenova Mart';

const ALLOWED_IMAGE_PROXY_HOSTS = new Set([
  'www.markaz.app',
  'static.markaz.app',
  'markaz.app',
  'firebasestorage.googleapis.com',
  'storage.googleapis.com',
  'lh3.googleusercontent.com',
  'images.unsplash.com',
  'cdn.shopify.com',
]);

function escapeHtmlAttr(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getDisplayPid(id: string, sku: string): string {
  const cleanSku = (sku || '').trim();
  if (cleanSku) return cleanSku;
  const compact = id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase();
  return `ZM-${compact || 'ITEM'}`;
}

function readStr(field: FirestoreFieldValue | undefined): string {
  return typeof field?.stringValue === 'string' ? field.stringValue.trim() : '';
}

function readNum(field: FirestoreFieldValue | undefined): number {
  if (typeof field?.doubleValue === 'number' && Number.isFinite(field.doubleValue)) {
    return field.doubleValue;
  }
  if (typeof field?.integerValue === 'string') {
    const parsed = Number(field.integerValue);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function readFirstGallery(field: FirestoreFieldValue | undefined): string {
  const values = field?.arrayValue?.values;
  if (!Array.isArray(values)) return '';
  for (const item of values) {
    const s = readStr(item);
    if (s) return s;
  }
  return '';
}

function normalizeImageRef(raw: string): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  if (clean.startsWith('./src/assets/')) return `/${clean.slice(2)}`;
  if (clean.startsWith('src/assets/')) return `/${clean}`;
  if (clean.startsWith('./')) return `/${clean.slice(2)}`;
  return clean;
}

function detectImageMime(url: string): string {
  const lower = (url || '').trim().toLowerCase();
  if (lower.startsWith('data:image/png') || /\.png(\?|#|$)/.test(lower)) return 'image/png';
  if (lower.startsWith('data:image/webp') || /\.webp(\?|#|$)/.test(lower)) return 'image/webp';
  if (lower.startsWith('data:image/gif') || /\.gif(\?|#|$)/.test(lower)) return 'image/gif';
  return 'image/jpeg';
}

function isAllowedProxyUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === 'https:' &&
      ALLOWED_IMAGE_PROXY_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

function decodeBase64ToBytes(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function extractProductIdFromPath(pathname: string): string {
  const match = pathname.match(/^\/(?:product|p)\/([^/?#]+)\/?$/i);
  if (!match) return '';
  try {
    return decodeURIComponent(match[1]).replace(/\.html$/i, '').trim();
  } catch {
    return '';
  }
}

function parseSnapshotProduct(
  row: Record<string, unknown>
): ResolvedWorkerProduct | null {
  const id = typeof row.id === 'string' ? row.id.trim() : '';
  const title = typeof row.title === 'string' ? row.title.trim() : '';
  const gallery = Array.isArray(row.gallery)
    ? row.gallery.find((g): g is string => typeof g === 'string' && g.trim().length > 0) || ''
    : '';
  const imageUrl = normalizeImageRef(
    (typeof row.imageUrl === 'string' && row.imageUrl.trim()) || gallery
  );
  if (!id || !title || !imageUrl) return null;
  return {
    id,
    sku: typeof row.sku === 'string' ? row.sku.trim() : '',
    title,
    description: typeof row.description === 'string' ? row.description.trim() : '',
    pricePkr: Number(row.pricePkr) || 0,
    discountPercent: Number(row.discountPercent) || 0,
    imageUrl,
    brand: typeof row.brand === 'string' && row.brand.trim() ? row.brand.trim() : BRAND_NAME,
    category: typeof row.category === 'string' ? row.category.trim() : '',
    inStock: row.isAvailable !== false && row.stockStatus !== 'out_of_stock',
  };
}

async function lookupProductFromSnapshot(
  env: WorkerEnv,
  origin: string,
  productId: string,
  skuHint: string
): Promise<ResolvedWorkerProduct | null> {
  try {
    const snapRes = await env.ASSETS.fetch(new Request(`${origin}/catalog-snapshot.json`));
    if (!snapRes.ok) return null;
    const ct = snapRes.headers.get('content-type') || '';
    if (!ct.includes('json')) return null;
    const payload = (await snapRes.json()) as SnapshotPayload;
    const products = Array.isArray(payload.products) ? payload.products : [];
    const normPid = (skuHint || '').trim().toLowerCase();

    let match: Record<string, unknown> | undefined;
    if (productId) {
      match = products.find((p) => String(p.id || '') === productId);
    }
    if (!match && normPid) {
      match = products.find((p) => {
        const id = String(p.id || '');
        const sku = String(p.sku || '');
        return (
          sku.trim().toLowerCase() === normPid ||
          getDisplayPid(id, sku).toLowerCase() === normPid
        );
      });
    }
    return match ? parseSnapshotProduct(match) : null;
  } catch {
    return null;
  }
}

async function lookupProductFromFirestore(
  productId: string
): Promise<ResolvedWorkerProduct | null> {
  if (!productId || !/^[a-zA-Z0-9_-]{1,128}$/.test(productId)) return null;
  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/${FIRESTORE_DATABASE_ID}/documents/products/${encodeURIComponent(
      productId
    )}`;
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const json = (await res.json()) as { fields?: Record<string, FirestoreFieldValue> };
    const f = json.fields;
    if (!f) return null;
    if (f.isActive?.booleanValue === false) return null;
    const title = readStr(f.title);
    const imageUrl = normalizeImageRef(readStr(f.imageUrl) || readFirstGallery(f.gallery));
    if (!title || !imageUrl) return null;
    const stockStatus = readStr(f.stockStatus);
    const inStock =
      f.isAvailable?.booleanValue === false || stockStatus === 'out_of_stock' ? false : true;
    return {
      id: productId,
      sku: readStr(f.sku),
      title,
      description: readStr(f.description),
      pricePkr: readNum(f.pricePkr),
      discountPercent: readNum(f.discountPercent),
      imageUrl,
      brand: readStr(f.brand) || BRAND_NAME,
      category: readStr(f.category),
      inStock,
    };
  } catch {
    return null;
  }
}

async function resolveProduct(
  env: WorkerEnv,
  origin: string,
  productId: string,
  skuHint: string
): Promise<ResolvedWorkerProduct | null> {
  const cleanId = (productId || '').trim();
  const cleanPid = (skuHint || '').trim();
  if (cleanId && !/^[a-zA-Z0-9_-]{1,128}$/.test(cleanId)) {
    return null;
  }
  if (!cleanId && !cleanPid) return null;

  // Prefer live Firestore so admin edits to price/photo show up immediately
  if (cleanId) {
    const live = await lookupProductFromFirestore(cleanId);
    if (live) return live;
  }
  return lookupProductFromSnapshot(env, origin, cleanId, cleanPid);
}

async function hasStaticProductOgJpeg(
  env: WorkerEnv,
  origin: string,
  productId: string
): Promise<boolean> {
  try {
    const assetUrl = `${origin}/og/product/${encodeURIComponent(productId)}.jpg`;
    const res = await env.ASSETS.fetch(new Request(assetUrl, { method: 'HEAD' }));
    if (!res.ok) return false;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    return ct.startsWith('image/');
  } catch {
    return false;
  }
}

function buildProductHtml(
  templateHtml: string,
  origin: string,
  product: ResolvedWorkerProduct,
  ogImageUrl: string,
  ogImageMime: string,
  isGuaranteed1200x630Jpeg: boolean,
  isNestedPath: boolean
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const displayPid = getDisplayPid(product.id, product.sku);
  const priceText = `Rs.${Math.round(product.pricePkr).toLocaleString('en-PK')}`;
  const title = escapeHtmlAttr(`${product.title} [ID: ${displayPid}] — ${priceText} | ${BRAND_NAME}`);
  const desc = escapeHtmlAttr(
    `Product ID: ${displayPid} · ${
      product.discountPercent > 0 ? `${product.discountPercent}% OFF · ` : ''
    }${priceText} (Cash on Delivery Pakistan) — ${(product.description || '').slice(0, 125)}`
  );
  const safeImg = escapeHtmlAttr(ogImageUrl);
  const safeMime = escapeHtmlAttr(ogImageMime);
  const safeAlt = escapeHtmlAttr(`${product.title} — ${BRAND_NAME} Pakistan`);
  const pageUrl = `${cleanOrigin}/?product=${encodeURIComponent(product.id)}&pid=${encodeURIComponent(
    displayPid
  )}`;
  const safeUrl = escapeHtmlAttr(pageUrl);
  let domain = 'zenovamart.indevs.in';
  try {
    domain = new URL(cleanOrigin).hostname;
  } catch {
    // keep default
  }

  const priceAmount = String(Math.max(0, Math.round(product.pricePkr)));
  const availability = product.inStock ? 'in stock' : 'out of stock';
  const extraHeadBlock = [
    `    <meta property="product:price:amount" content="${escapeHtmlAttr(priceAmount)}" />`,
    `    <meta property="product:price:currency" content="PKR" />`,
    `    <meta property="product:availability" content="${availability}" />`,
    `    <meta property="product:condition" content="new" />`,
    `    <meta property="product:retailer_item_id" content="${escapeHtmlAttr(displayPid)}" />`,
    `    <meta property="product:brand" content="${escapeHtmlAttr(product.brand || BRAND_NAME)}" />`,
    ...(product.category
      ? [`    <meta property="product:category" content="${escapeHtmlAttr(product.category)}" />`]
      : []),
    `    <meta name="twitter:label1" content="Price" />`,
    `    <meta name="twitter:data1" content="${escapeHtmlAttr(`${priceText} (COD)`)}" />`,
    `    <meta name="twitter:label2" content="Availability" />`,
    `    <meta name="twitter:data2" content="${
      product.inStock ? 'In Stock · Nationwide COD' : 'Out of Stock'
    }" />`,
    `    <meta name="zenova-api" content="1" />`,
  ].join('\n');

  let html = templateHtml.replace(
    /\s*<link\s+rel="preload"\s+as="image"\s+href="\.\/assets\/hero-banner-studio\.webp"[^>]*\/>/i,
    ''
  );
  if (isNestedPath) {
    html = html.replace(/(href|src)="\.\/([^"]+)"/g, '$1="/$2"');
  }

  html = html
    .replace(/<title>.*?<\/title>/is, `<title>${title}</title>`)
    .replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
      `<link rel="canonical" href="${safeUrl}" />`
    )
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/is,
      `<meta name="description" content="${desc}" />`
    )
    .replace(
      /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/is,
      `<meta property="og:type" content="product" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/is,
      `<meta property="og:title" content="${title}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/is,
      `<meta property="og:description" content="${desc}" />`
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/is,
      `<meta property="og:url" content="${safeUrl}" />`
    )
    .replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/is,
      `<meta property="og:image" content="${safeImg}" />`
    )
    .replace(
      /<meta\s+property="og:image:url"\s+content="[^"]*"\s*\/?>/is,
      `<meta property="og:image:url" content="${safeImg}" />`
    )
    .replace(
      /<meta\s+property="og:image:secure_url"\s+content="[^"]*"\s*\/?>/is,
      `<meta property="og:image:secure_url" content="${safeImg}" />`
    )
    .replace(
      /<meta\s+property="og:image:type"\s+content="[^"]*"\s*\/?>/is,
      `<meta property="og:image:type" content="${safeMime}" />`
    )
    .replace(
      /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>/is,
      `<meta property="og:image:alt" content="${safeAlt}" />`
    )
    .replace(
      /<meta\s+name="twitter:domain"\s+content="[^"]*"\s*\/?>/is,
      `<meta name="twitter:domain" content="${escapeHtmlAttr(domain)}" />`
    )
    .replace(
      /<meta\s+name="twitter:url"\s+content="[^"]*"\s*\/?>/is,
      `<meta name="twitter:url" content="${safeUrl}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/is,
      `<meta name="twitter:title" content="${title}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/is,
      `<meta name="twitter:description" content="${desc}" />`
    )
    .replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/is,
      `<meta name="twitter:image" content="${safeImg}" />`
    )
    .replace(
      /<meta\s+name="twitter:image:alt"\s+content="[^"]*"\s*\/?>/is,
      `<meta name="twitter:image:alt" content="${safeAlt}" />`
    );

  if (!isGuaranteed1200x630Jpeg) {
    html = html
      .replace(/<meta\s+property="og:image:width"\s+content="[^"]*"\s*\/?>\s*/i, '')
      .replace(/<meta\s+property="og:image:height"\s+content="[^"]*"\s*\/?>\s*/i, '');
  }

  return html.replace(/<\/head>/i, `${extraHeadBlock}\n  </head>`);
}

async function handleProductOgImageRequest(
  request: Request,
  env: WorkerEnv,
  rawId: string,
  origin: string
): Promise<Response> {
  const productId = decodeURIComponent(rawId).replace(/\.jpe?g$/i, '').trim();
  if (!productId || !/^[a-zA-Z0-9_-]{1,128}$/.test(productId)) {
    return env.ASSETS.fetch(new Request(`${origin}${DEFAULT_BANNER_PATH}`));
  }

  // Fast path: serve pre-rendered 1200x630 JPEG generated during build
  const staticAssetRes = await env.ASSETS.fetch(
    new Request(`${origin}/og/product/${encodeURIComponent(productId)}.jpg`, {
      method: request.method === 'HEAD' ? 'HEAD' : 'GET',
    })
  );
  if (
    staticAssetRes.ok &&
    (staticAssetRes.headers.get('content-type') || '').toLowerCase().startsWith('image/')
  ) {
    const headers = new Headers(staticAssetRes.headers);
    headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Cache-Control', 'public, max-age=86400, s-maxage=86400');
    return new Response(request.method === 'HEAD' ? null : staticAssetRes.body, {
      status: 200,
      headers,
    });
  }

  // Live fallback for newly added products not yet in static build
  const product = await resolveProduct(env, origin, productId, '');
  if (product?.imageUrl) {
    const imgUrl = product.imageUrl.trim();

    const dataMatch = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,(.+)$/i.exec(imgUrl);
    if (dataMatch) {
      const mime = dataMatch[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : dataMatch[1].toLowerCase();
      const bytes = decodeBase64ToBytes(dataMatch[2]);
      return new Response(request.method === 'HEAD' ? null : bytes, {
        status: 200,
        headers: {
          'Content-Type': mime,
          'Content-Length': String(bytes.byteLength),
          'Content-Disposition': 'inline',
          'Cross-Origin-Resource-Policy': 'cross-origin',
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'public, max-age=86400, s-maxage=86400',
        },
      });
    }

    if (imgUrl.startsWith('/')) {
      const localRes = await env.ASSETS.fetch(new Request(`${origin}${imgUrl}`));
      if (
        localRes.ok &&
        (localRes.headers.get('content-type') || '').toLowerCase().startsWith('image/')
      ) {
        const headers = new Headers(localRes.headers);
        headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
        headers.set('X-Content-Type-Options', 'nosniff');
        headers.set('Cache-Control', 'public, max-age=86400, s-maxage=86400');
        return new Response(request.method === 'HEAD' ? null : localRes.body, {
          status: 200,
          headers,
        });
      }
    }

    if (isAllowedProxyUrl(imgUrl)) {
      try {
        const upstream = await fetch(imgUrl, {
          redirect: 'follow',
          headers: {
            Accept: 'image/jpeg,image/png,image/webp,image/*;q=0.8',
            'User-Agent': 'ZenovaMartOG/1.0',
          },
          signal: AbortSignal.timeout(6000),
        });
        const upstreamType = (upstream.headers.get('content-type') || '').toLowerCase();
        if (upstream.ok && upstreamType.startsWith('image/')) {
          const buf = await upstream.arrayBuffer();
          if (buf.byteLength > 0 && buf.byteLength <= 8 * 1024 * 1024) {
            return new Response(request.method === 'HEAD' ? null : buf, {
              status: 200,
              headers: {
                'Content-Type': upstreamType.split(';')[0].trim(),
                'Content-Length': String(buf.byteLength),
                'Content-Disposition': 'inline',
                'Cross-Origin-Resource-Policy': 'cross-origin',
                'X-Content-Type-Options': 'nosniff',
                'Cache-Control': 'public, max-age=86400, s-maxage=86400',
              },
            });
          }
        }
      } catch {
        // fall through to branded banner fallback
      }
    }
  }

  return env.ASSETS.fetch(
    new Request(`${origin}${DEFAULT_BANNER_PATH}`, {
      method: request.method === 'HEAD' ? 'HEAD' : 'GET',
    })
  );
}

function isValidEmail(raw: string): boolean {
  const clean = raw.trim();
  return clean.length > 3 && clean.length <= 254 && !/[\r\n]/.test(clean) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
}

function cleanLine(raw: unknown, maxLen: number): string {
  return typeof raw === 'string'
    ? raw.replace(/[\r\n\t\0]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen)
    : '';
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function verifyWorkerWebhookSignature(
  rawBody: string,
  sigHeader: string,
  tsHeader: string,
  secret: string
): Promise<boolean> {
  if (!sigHeader || !tsHeader || !secret) return false;
  const tsNum = Number(tsHeader);
  if (!Number.isFinite(tsNum) || Math.abs(Math.floor(Date.now() / 1000) - tsNum) > 300) {
    return false;
  }
  const expectedPrefix = sigHeader.startsWith('sha256=') ? sigHeader.slice(7) : sigHeader;
  if (!/^[a-fA-F0-9]{64}$/.test(expectedPrefix)) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(`${tsHeader}.${rawBody}`));
  const computedHex = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return constantTimeHexEqual(computedHex.toLowerCase(), expectedPrefix.toLowerCase());
}

async function sendWorkerOrderEmailViaSendGrid(
  env: WorkerEnv,
  rawPayload: unknown,
  origin: string
): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }> {
  const obj = rawPayload && typeof rawPayload === 'object' && !Array.isArray(rawPayload)
    ? (rawPayload as Record<string, unknown>)
    : null;
  if (!obj) return { ok: false, status: 400, body: { error: 'Invalid order payload.' } };
  const source =
    obj.order && typeof obj.order === 'object' && !Array.isArray(obj.order)
      ? (obj.order as Record<string, unknown>)
      : obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)
      ? (obj.data as Record<string, unknown>)
      : obj;

  const orderId = cleanLine(source.orderId ?? source.id, 128);
  const orderCode = cleanLine(source.orderCode, 32);
  const customerName = cleanLine(source.customerName, 100);
  const phone = cleanLine(source.phone, 24);
  const city = cleanLine(source.city, 60);
  const address = typeof source.address === 'string' ? source.address.replace(/\0/g, '').trim().slice(0, 300) : '';
  const notes = typeof source.notes === 'string' ? source.notes.replace(/\0/g, '').trim().slice(0, 300) : '';
  const paymentMethod = cleanLine(source.paymentMethod || 'COD', 24) || 'COD';
  const channel = cleanLine(source.channel || 'cod_checkout', 48) || 'cod_checkout';
  const status = cleanLine(source.status || 'Pending', 32) || 'Pending';

  if (!orderId || !/^[a-zA-Z0-9_-]{3,128}$/.test(orderId) || !orderCode || customerName.length < 2 || phone.length < 7) {
    return { ok: false, status: 400, body: { error: 'Missing required order fields.' } };
  }
  if (!Array.isArray(source.items) || source.items.length === 0 || source.items.length > 30) {
    return { ok: false, status: 400, body: { error: 'Order must contain 1 to 30 items.' } };
  }

  const items: Array<{ productId: string; title: string; color: string; quantity: number; pricePkr: number }> = [];
  for (const rawItem of source.items) {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
      return { ok: false, status: 400, body: { error: 'Invalid item entry.' } };
    }
    const it = rawItem as Record<string, unknown>;
    const title = cleanLine(it.title, 180);
    const quantity = Math.round(Number(it.quantity));
    const pricePkr = Math.round(Number(it.pricePkr));
    if (!title || !Number.isFinite(quantity) || quantity < 1 || quantity > 500 || !Number.isFinite(pricePkr) || pricePkr < 0) {
      return { ok: false, status: 400, body: { error: 'Invalid item title, quantity, or price.' } };
    }
    items.push({
      productId: cleanLine(it.productId || it.id || 'item', 128) || 'item',
      title,
      color: cleanLine(it.color, 60),
      quantity,
      pricePkr,
    });
  }

  const subtotalPkr = Math.max(0, Math.round(Number(source.subtotalPkr) || items.reduce((s, i) => s + i.pricePkr * i.quantity, 0)));
  const deliveryFeePkr = Math.max(0, Math.round(Number(source.deliveryFeePkr) || 0));
  const totalPkr = Math.max(0, Math.round(Number(source.totalPkr) || subtotalPkr + deliveryFeePkr));

  const apiKey = (env.SENDGRID_API_KEY || '').trim();
  const to = (env.ORDER_NOTIFY_EMAIL || '').trim();
  const from = (env.EMAIL_FROM || '').trim();
  if (!apiKey || !isValidEmail(to) || !isValidEmail(from)) {
    return {
      ok: true,
      status: 200,
      body: { ok: true, received: true, orderId, orderCode, delivered: false, reason: 'Email secrets not configured on Cloudflare Worker.' },
    };
  }

  const fmt = (n: number) => `Rs. ${Math.max(0, Math.round(n)).toLocaleString('en-PK')}`;
  const subject = `New Order ${orderCode} — ${fmt(totalPkr)} (${customerName})`;
  const text = [
    `NEW ORDER RECEIVED — ${BRAND_NAME}`,
    `Order Code: ${orderCode} (ID: ${orderId})`,
    `Customer: ${customerName} | Phone: ${phone}`,
    `City: ${city || 'N/A'} | Address: ${address || 'N/A'}`,
    ...(notes ? [`Notes: ${notes}`] : []),
    `Channel: ${channel} | Payment: ${paymentMethod} | Status: ${status}`,
    ``,
    `ITEMS:`,
    ...items.map((it, i) => `${i + 1}. ${it.title}${it.color ? ` [${it.color}]` : ''} — ${it.quantity} × ${fmt(it.pricePkr)}`),
    ``,
    `Subtotal: ${fmt(subtotalPkr)}`,
    `Delivery: ${deliveryFeePkr === 0 ? 'FREE' : fmt(deliveryFeePkr)}`,
    `TOTAL: ${fmt(totalPkr)}`,
    `Admin: ${origin}/admin`,
  ].join('\n');

  const rowsHtml = items
    .map(
      (it) =>
        `<tr><td style="padding:8px 10px;border-bottom:1px solid #eee;font-size:13px;"><strong>${escapeHtmlAttr(it.title)}</strong>${it.color ? `<div style="font-size:11px;color:#666;">${escapeHtmlAttr(it.color)}</div>` : ''}</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:center;font-size:13px;">${it.quantity}</td><td style="padding:8px 10px;border-bottom:1px solid #eee;text-align:right;font-size:13px;">${escapeHtmlAttr(fmt(it.pricePkr * it.quantity))}</td></tr>`
    )
    .join('');

  const html = `<!doctype html><html><body style="margin:0;padding:16px;background:#f6f6f6;font-family:Arial,sans-serif;color:#111;"><table width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#fff;border:1px solid #e5e5e5;border-radius:10px;overflow:hidden;"><tr><td style="background:#111;padding:18px 22px;border-bottom:4px solid #FB7701;color:#fff;"><div style="font-size:11px;color:#FB7701;font-weight:700;">ZENOVA MART · NEW ORDER</div><div style="font-size:20px;font-weight:800;margin-top:4px;">${escapeHtmlAttr(orderCode)} · ${escapeHtmlAttr(fmt(totalPkr))}</div></td></tr><tr><td style="padding:18px 22px;font-size:13px;"><p style="margin:0 0 6px;"><strong>Customer:</strong> ${escapeHtmlAttr(customerName)}</p><p style="margin:0 0 6px;"><strong>Phone:</strong> ${escapeHtmlAttr(phone)}</p><p style="margin:0 0 6px;"><strong>City:</strong> ${escapeHtmlAttr(city || 'N/A')}</p><p style="margin:0 0 12px;"><strong>Address:</strong> ${escapeHtmlAttr(address || 'N/A')}</p>${notes ? `<p style="margin:0 0 12px;"><strong>Notes:</strong> ${escapeHtmlAttr(notes)}</p>` : ''}<table width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #eee;border-collapse:collapse;margin-bottom:14px;"><thead><tr style="background:#f9f9f9;"><th style="padding:8px 10px;text-align:left;font-size:12px;">Item</th><th style="padding:8px;text-align:center;font-size:12px;">Qty</th><th style="padding:8px 10px;text-align:right;font-size:12px;">Amount</th></tr></thead><tbody>${rowsHtml}</tbody></table><p style="margin:4px 0;"><strong>Subtotal:</strong> ${escapeHtmlAttr(fmt(subtotalPkr))}</p><p style="margin:4px 0;"><strong>Delivery:</strong> ${deliveryFeePkr === 0 ? 'FREE' : escapeHtmlAttr(fmt(deliveryFeePkr))}</p><p style="margin:10px 0 0;font-size:16px;font-weight:800;color:#C94500;">Total (${escapeHtmlAttr(paymentMethod)}): ${escapeHtmlAttr(fmt(totalPkr))}</p></td></tr></table></body></html>`;

  const sgRes = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: to }] }],
      from: { email: from, name: 'Zenova Mart Orders' },
      subject,
      content: [
        { type: 'text/plain', value: text },
        { type: 'text/html', value: html },
      ],
    }),
  });

  return {
    ok: true,
    status: 200,
    body: {
      ok: true,
      received: true,
      orderId,
      orderCode,
      delivered: sgRes.ok,
      provider: 'sendgrid',
      ...(sgRes.ok ? {} : { reason: `SendGrid returned HTTP ${sgRes.status}` }),
    },
  };
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const origin = url.origin || DEFAULT_ORIGIN;

    if (request.method === 'POST' && (pathname === '/api/orders/notify' || pathname === '/api/webhooks/order-sync')) {
      const rawBody = await request.text();
      if (rawBody.length > 32 * 1024) {
        return new Response(JSON.stringify({ error: 'Payload too large.' }), {
          status: 413,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (pathname === '/api/orders/notify') {
        const reqOrigin = request.headers.get('origin') || '';
        if (reqOrigin && reqOrigin !== origin) {
          return new Response(JSON.stringify({ error: 'Cross-origin request blocked.' }), {
            status: 403,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      } else {
        const secret = (env.WEBHOOK_SECRET || '').trim();
        if (!secret) {
          return new Response(JSON.stringify({ error: 'Webhook verification secret is not configured.' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        const sig = request.headers.get('x-zenova-signature') || '';
        const ts = request.headers.get('x-zenova-timestamp') || '';
        const validSig = await verifyWorkerWebhookSignature(rawBody, sig, ts, secret);
        if (!validSig) {
          return new Response(JSON.stringify({ error: 'Invalid or expired webhook signature.' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawBody || '{}');
      } catch {
        return new Response(JSON.stringify({ error: 'Invalid JSON body.' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const result = await sendWorkerOrderEmailViaSendGrid(env, parsed, origin);
      return new Response(JSON.stringify(result.body), {
        status: result.status,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return env.ASSETS.fetch(request);
    }

    // Dedicated store banner route
    if (pathname === '/og/store.jpg' || pathname === '/api/seo-og-image') {
      const bannerRes = await env.ASSETS.fetch(
        new Request(`${origin}${DEFAULT_BANNER_PATH}`, {
          method: request.method === 'HEAD' ? 'HEAD' : 'GET',
        })
      );
      const headers = new Headers(bannerRes.headers);
      headers.set('Cross-Origin-Resource-Policy', 'cross-origin');
      headers.set('X-Content-Type-Options', 'nosniff');
      return new Response(request.method === 'HEAD' ? null : bannerRes.body, {
        status: bannerRes.status,
        headers,
      });
    }

    // Dynamic product OG image routes
    const ogProductMatch =
      pathname.match(/^\/og\/product\/([^/?#]+)$/i) ||
      pathname.match(/^\/api\/product-image\/([^/?#]+)$/i);
    if (ogProductMatch) {
      return handleProductOgImageRequest(request, env, ogProductMatch[1], origin);
    }

    // Detect product query (?product=...&pid=...) or clean path (/product/:id or /p/:id)
    const pathProductId = extractProductIdFromPath(pathname);
    const queryProductId = url.searchParams.get('product')?.trim() || '';
    const queryPid = url.searchParams.get('pid')?.trim() || '';
    const targetProductId = pathProductId || queryProductId;
    const isRootRequest = pathname === '/' || pathname === '/index.html';

    if (!pathProductId && !(isRootRequest && (queryProductId || queryPid))) {
      return env.ASSETS.fetch(request);
    }

    const indexRes = await env.ASSETS.fetch(new Request(`${origin}/index.html`));
    if (!indexRes.ok) {
      return env.ASSETS.fetch(request);
    }
    const templateHtml = await indexRes.text();

    const product = await resolveProduct(env, origin, targetProductId, queryPid);
    if (!product) {
      const headers = new Headers(indexRes.headers);
      headers.set('Content-Type', 'text/html; charset=utf-8');
      headers.set('Cache-Control', 'public, max-age=60, s-maxage=120');
      return new Response(request.method === 'HEAD' ? null : templateHtml, {
        status: 200,
        headers,
      });
    }

    const hasStaticJpeg = await hasStaticProductOgJpeg(env, origin, product.id);
    const rawImg = product.imageUrl.trim();
    let ogImageUrl = `${origin}/og/product/${encodeURIComponent(product.id)}.jpg`;
    let ogImageMime = 'image/jpeg';
    let isGuaranteed1200x630 = false;

    if (hasStaticJpeg) {
      ogImageUrl = `${origin}/og/product/${encodeURIComponent(product.id)}.jpg`;
      ogImageMime = 'image/jpeg';
      isGuaranteed1200x630 = true;
    } else if (rawImg.startsWith('data:') || isAllowedProxyUrl(rawImg)) {
      ogImageUrl = `${origin}/og/product/${encodeURIComponent(product.id)}.jpg`;
      ogImageMime = detectImageMime(rawImg);
      isGuaranteed1200x630 = false;
    } else if (rawImg.startsWith('https://')) {
      ogImageUrl = rawImg;
      ogImageMime = detectImageMime(rawImg);
      isGuaranteed1200x630 = false;
    } else if (rawImg.startsWith('/')) {
      ogImageUrl = `${origin}${rawImg}`;
      ogImageMime = detectImageMime(rawImg);
      isGuaranteed1200x630 = false;
    }

    const html = buildProductHtml(
      templateHtml,
      origin,
      product,
      ogImageUrl,
      ogImageMime,
      isGuaranteed1200x630,
      Boolean(pathProductId)
    );

    const headers = new Headers(indexRes.headers);
    headers.set('Content-Type', 'text/html; charset=utf-8');
    headers.set('Cache-Control', 'public, max-age=60, s-maxage=300');
    return new Response(request.method === 'HEAD' ? null : html, {
      status: 200,
      headers,
    });
  },
};
