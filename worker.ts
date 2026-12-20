interface AssetBinding {
  fetch(input: Request | URL | string): Promise<Response>;
}

interface WorkerEnv {
  ASSETS: AssetBinding;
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

  let html = templateHtml;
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

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const origin = url.origin || DEFAULT_ORIGIN;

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
