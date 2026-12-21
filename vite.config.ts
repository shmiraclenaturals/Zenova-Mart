import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

interface BuildFirestoreValue {
  stringValue?: string;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  nullValue?: null;
  arrayValue?: {values?: BuildFirestoreValue[]};
  mapValue?: {fields?: Record<string, BuildFirestoreValue>};
}

function decodeBuildRestValue(val: BuildFirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if (typeof val.stringValue === 'string') return val.stringValue;
  if (typeof val.booleanValue === 'boolean') return val.booleanValue;
  if (typeof val.integerValue === 'string') return Number(val.integerValue);
  if (typeof val.doubleValue === 'number') return val.doubleValue;
  if ('nullValue' in val) return null;
  if (val.arrayValue) {
    return (val.arrayValue.values || []).map((item) => decodeBuildRestValue(item));
  }
  if (val.mapValue) {
    return decodeBuildRestFields(val.mapValue.fields);
  }
  return undefined;
}

function decodeBuildRestFields(
  fields?: Record<string, BuildFirestoreValue>
): Record<string, unknown> {
  if (!fields) return {};
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    result[k] = decodeBuildRestValue(v);
  }
  return result;
}

function normalizeBuildAssetPath(raw: unknown): string {
  const clean = typeof raw === 'string' ? raw.trim() : '';
  if (!clean) return '';
  if (clean.startsWith('./src/assets/')) return `/${clean.slice(2)}`;
  if (clean.startsWith('src/assets/')) return `/${clean}`;
  return clean;
}

function resolveBuildHealthyReviewCount(seed: string, current: unknown): number {
  const num = Math.round(Number(current) || 0);
  if (num >= 501 && num <= 10000000) return num;
  const cleanSeed = (seed || 'zenova-mart').trim() || 'zenova-mart';
  let hash = 2166136261;
  for (let i = 0; i < cleanSeed.length; i += 1) {
    hash ^= cleanSeed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return 515 + ((hash >>> 0) % 735);
}

function resolveBuildHealthyRating(current: unknown): number {
  const num = Number(current);
  if (Number.isFinite(num) && num >= 4.5 && num <= 5) {
    return Math.round(num * 10) / 10;
  }
  return 4.9;
}

const OPT_HOST_ALLOWLIST = new Set([
  'www.markaz.app',
  'static.markaz.app',
  'markaz.app',
  'firebasestorage.googleapis.com',
]);

function escapeBuildHtmlAttr(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getBuildDisplayPid(id: string, sku: unknown): string {
  const cleanSku = typeof sku === 'string' ? sku.trim() : '';
  if (cleanSku) return cleanSku;
  const compact = id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase();
  return `ZM-${compact || 'ITEM'}`;
}

async function generateStaticCatalogSnapshot(
  rootDir: string,
  distDir: string,
  baseIndexHtml = ''
): Promise<void> {
  try {
    const cfgPath = path.resolve(rootDir, 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return;
    const fbCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
      projectId?: string;
      firestoreDatabaseId?: string;
    };
    if (!fbCfg.projectId || !fbCfg.firestoreDatabaseId) return;

    const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fbCfg.projectId
    )}/databases/${encodeURIComponent(fbCfg.firestoreDatabaseId)}`;

    const runQuery = async (collectionId: string, limitNum: number) => {
      const res = await fetch(`${base}/documents:runQuery`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          structuredQuery: {from: [{collectionId}], limit: limitNum},
        }),
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) return null;
      return (await res.json()) as Array<{
        document?: {name?: string; fields?: Record<string, BuildFirestoreValue>};
      }>;
    };

    const [prodRows, catRows, cfgRes] = await Promise.all([
      runQuery('products', 120).catch(() => null),
      runQuery('categories', 80).catch(() => null),
      fetch(`${base}/documents/store_config/main`, {
        signal: AbortSignal.timeout(4000),
      }).catch(() => null),
    ]);

    if (!prodRows && !catRows) return;

    const galleryExtraUrls: string[] = [];
    const compactProducts = (prodRows || [])
      .filter((row) => Boolean(row.document?.name && row.document?.fields))
      .map((row): Record<string, unknown> => {
        const docId = String(row.document!.name!).split('/').pop() || '';
        const raw = decodeBuildRestFields(row.document!.fields);
        const imageUrl = normalizeBuildAssetPath(raw.imageUrl);
        const galleryList: string[] = [];
        if (Array.isArray(raw.gallery)) {
          for (const gUrl of raw.gallery.slice(0, 8)) {
            const cleanG = normalizeBuildAssetPath(gUrl);
            if (!cleanG) continue;
            if (!galleryList.includes(cleanG)) galleryList.push(cleanG);
            if (cleanG !== imageUrl) galleryExtraUrls.push(cleanG);
          }
        }
        if (imageUrl && !galleryList.includes(imageUrl)) {
          galleryList.unshift(imageUrl);
        }
        return {
          id: docId,
          title: typeof raw.title === 'string' ? raw.title.slice(0, 140) : '',
          brand: typeof raw.brand === 'string' ? raw.brand : 'Zenova Mart',
          category: typeof raw.category === 'string' ? raw.category : '',
          subcategory: typeof raw.subcategory === 'string' ? raw.subcategory : '',
          description: typeof raw.description === 'string' ? raw.description.slice(0, 1200) : '',
          pricePkr: Number(raw.pricePkr) || 0,
          originalPricePkr: Number(raw.originalPricePkr) || 0,
          discountPercent: Number(raw.discountPercent) || 0,
          stock: Number(raw.stock) || 0,
          ...(raw.stockStatus ? {stockStatus: raw.stockStatus} : {}),
          ...(typeof raw.isAvailable === 'boolean' ? {isAvailable: raw.isAvailable} : {}),
          ...(raw.sku ? {sku: raw.sku} : {}),
          soldCount: Number(raw.soldCount) || 25000,
          rating: resolveBuildHealthyRating(raw.rating),
          reviewCount: resolveBuildHealthyReviewCount(docId || String(raw.title || ''), raw.reviewCount),
          imageUrl,
          gallery: galleryList,
          colors: Array.isArray(raw.colors) ? raw.colors.slice(0, 8) : [],
          ...(raw.colorImageIndexes && typeof raw.colorImageIndexes === 'object'
            ? {colorImageIndexes: raw.colorImageIndexes}
            : {}),
          specs: raw.specs && typeof raw.specs === 'object' ? raw.specs : {},
          ...(raw.badgeText ? {badgeText: raw.badgeText} : {}),
          isActive: raw.isActive !== false,
          imageLocked: Boolean(raw.imageLocked),
        };
      })
      .filter((p) => Boolean(p.id && p.title) && p.isActive !== false);

    const categories = (catRows || [])
      .filter((row) => Boolean(row.document?.name && row.document?.fields))
      .map((row): Record<string, unknown> => {
        const docId = String(row.document!.name!).split('/').pop() || '';
        const raw = decodeBuildRestFields(row.document!.fields);
        const rawSubs = Array.isArray(raw.subcategories) ? raw.subcategories : [];
        return {
          ...raw,
          id: docId,
          imageUrl: normalizeBuildAssetPath(raw.imageUrl),
          subcategories: rawSubs.map((s) => {
            const subObj = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
            return {
              name: String(subObj.name || ''),
              accent: String(subObj.accent || '#FB7701'),
              imageUrl: normalizeBuildAssetPath(subObj.imageUrl),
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
        fields?: Record<string, BuildFirestoreValue>;
      };
      if (cfgJson.fields) {
        storeConfig = decodeBuildRestFields(cfgJson.fields);
      }
    }

    const optImages: Record<string, string> = {};
    const optDir = path.resolve(distDir, 'assets', 'opt');
    const productOgBuffers = new Map<string, Buffer>();
    const generatedProductOgIds = new Set<string>();

    try {
      const sharpMod = await import('sharp');
      const sharpFn = sharpMod.default;
      fs.mkdirSync(optDir, {recursive: true});

      const convertDataUri = async (rawUri: unknown, maxWidth: number): Promise<string | null> => {
        if (typeof rawUri !== 'string') return null;
        const m = rawUri.trim().match(/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/i);
        if (!m) return null;
        try {
          const buf = Buffer.from(m[1], 'base64');
          const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12);
          const fileName = `inline-${hash}-${maxWidth}.webp`;
          const outPath = path.resolve(optDir, fileName);
          if (!fs.existsSync(outPath)) {
            const webp = await sharpFn(buf)
              .rotate()
              .resize({width: maxWidth, withoutEnlargement: true})
              .webp({quality: 78})
              .toBuffer();
            fs.writeFileSync(outPath, webp);
          }
          return `/assets/opt/${fileName}`;
        } catch {
          return null;
        }
      };

      if (storeConfig && typeof storeConfig.logoUrl === 'string') {
        const logoWebp = await convertDataUri(storeConfig.logoUrl, 96);
        if (logoWebp) storeConfig.logoUrl = logoWebp;
      }

      for (const cat of categories) {
        const catWebp = await convertDataUri(cat.imageUrl, 128);
        if (catWebp) cat.imageUrl = catWebp;
        if (Array.isArray(cat.subcategories)) {
          for (const sub of cat.subcategories as Array<Record<string, unknown>>) {
            const subWebp = await convertDataUri(sub.imageUrl, 128);
            if (subWebp) sub.imageUrl = subWebp;
          }
        }
      }

      const urlsToOptimize: string[] = [];
      const seenUrls = new Set<string>();
      const queueExternalUrl = (rawUrl: unknown) => {
        const candidate = typeof rawUrl === 'string' ? rawUrl.trim() : '';
        if (!candidate || seenUrls.has(candidate)) return;
        try {
          const parsed = new URL(candidate);
          if (parsed.protocol === 'https:' && OPT_HOST_ALLOWLIST.has(parsed.hostname.toLowerCase())) {
            seenUrls.add(candidate);
            urlsToOptimize.push(candidate);
          }
        } catch {
          // skip non-HTTP URLs
        }
      };

      const primaryProductUrls = new Set<string>();
      for (const prod of compactProducts) {
        if (typeof prod.imageUrl === 'string' && prod.imageUrl.trim()) {
          primaryProductUrls.add(prod.imageUrl.trim());
        }
        queueExternalUrl(prod.imageUrl);
      }
      for (const extraUrl of galleryExtraUrls.slice(0, 240)) {
        queueExternalUrl(extraUrl);
      }
      for (const cat of categories) {
        queueExternalUrl(cat.imageUrl);
        if (Array.isArray(cat.subcategories)) {
          for (const sub of cat.subcategories as Array<Record<string, unknown>>) {
            queueExternalUrl(sub.imageUrl);
          }
        }
      }
      if (storeConfig && storeConfig.quickTabImages && typeof storeConfig.quickTabImages === 'object') {
        for (const qImg of Object.values(storeConfig.quickTabImages as Record<string, unknown>)) {
          queueExternalUrl(qImg);
        }
      }

      if (urlsToOptimize.length > 0) {
        const concurrency = 8;
        let cursor = 0;
        const worker = async () => {
          while (cursor < urlsToOptimize.length) {
            const url = urlsToOptimize[cursor++];
            try {
              const imgRes = await fetch(url, {
                headers: {
                  Accept: 'image/avif,image/webp,image/*,*/*;q=0.8',
                  'User-Agent': 'ZenovaMartBuilder/1.0',
                },
                signal: AbortSignal.timeout(5000),
              });
              if (!imgRes.ok) continue;
              const arrBuf = await imgRes.arrayBuffer();
              if (arrBuf.byteLength === 0 || arrBuf.byteLength > 10 * 1024 * 1024) continue;
              const srcBuf = Buffer.from(arrBuf);
              const hash = crypto.createHash('sha1').update(url).digest('hex').slice(0, 12);
              const out240 = `${hash}-240.webp`;
              const out400 = `${hash}-400.webp`;
              const out600 = `${hash}-600.webp`;
              const isPrimaryProduct = primaryProductUrls.has(url);
              const tasks: Array<Promise<Buffer>> = [
                sharpFn(srcBuf)
                  .rotate()
                  .resize({width: 400, withoutEnlargement: true})
                  .webp({quality: 70})
                  .toBuffer(),
                sharpFn(srcBuf)
                  .rotate()
                  .resize({width: 600, withoutEnlargement: true})
                  .webp({quality: 74})
                  .toBuffer(),
              ];
              if (isPrimaryProduct) {
                tasks.push(
                  sharpFn(srcBuf)
                    .rotate()
                    .resize({width: 240, withoutEnlargement: true})
                    .webp({quality: 70})
                    .toBuffer()
                );
              }
              const results = await Promise.all(tasks);
              fs.writeFileSync(path.resolve(optDir, out400), results[0]);
              fs.writeFileSync(path.resolve(optDir, out600), results[1]);
              if (isPrimaryProduct && results[2]) {
                fs.writeFileSync(path.resolve(optDir, out240), results[2]);
              }
              optImages[url] = `/assets/opt/${out400}`;
              productOgBuffers.set(url, srcBuf);
            } catch {
              // fallback to raw image URL cleanly
            }
          }
        };
        await Promise.all(
          Array.from({length: Math.min(concurrency, urlsToOptimize.length)}, () => worker())
        );

        // Directly rewrite category, subcategory & quick-tab external URLs to local CDN WebP
        for (const cat of categories) {
          if (typeof cat.imageUrl === 'string' && optImages[cat.imageUrl]) {
            cat.imageUrl = optImages[cat.imageUrl];
          }
          if (Array.isArray(cat.subcategories)) {
            for (const sub of cat.subcategories as Array<Record<string, unknown>>) {
              if (typeof sub.imageUrl === 'string' && optImages[sub.imageUrl]) {
                sub.imageUrl = optImages[sub.imageUrl];
              }
            }
          }
        }
        if (storeConfig && storeConfig.quickTabImages && typeof storeConfig.quickTabImages === 'object') {
          const qt = storeConfig.quickTabImages as Record<string, unknown>;
          for (const [k, v] of Object.entries(qt)) {
            if (typeof v === 'string' && optImages[v]) {
              qt[k] = optImages[v];
            }
          }
        }
      }

      // Generate crisp 1200x630 JPEG Open Graph images for every active product (dist/og/product/<id>.jpg)
      const ogProdDir = path.resolve(distDir, 'og', 'product');
      fs.mkdirSync(ogProdDir, {recursive: true});
      const renderProductOg = async (prod: Record<string, unknown>): Promise<void> => {
        const prodId = String(prod.id || '').trim();
        if (!prodId || !/^[a-zA-Z0-9_-]{1,128}$/.test(prodId)) return;
        const imgUrl = String(prod.imageUrl || '').trim();
        if (!imgUrl) return;
        const outPath = path.resolve(ogProdDir, `${prodId}.jpg`);
        try {
          let rawBuf: Buffer | null = productOgBuffers.get(imgUrl) || null;
          if (!rawBuf) {
            const dataMatch = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/i.exec(imgUrl);
            if (dataMatch) {
              rawBuf = Buffer.from(dataMatch[1], 'base64');
            } else if (imgUrl.startsWith('/src/assets/') || imgUrl.startsWith('/assets/')) {
              const localCandidate = path.resolve(rootDir, imgUrl.slice(1));
              const pubCandidate = path.resolve(rootDir, 'public', imgUrl.slice(1));
              if (fs.existsSync(localCandidate)) rawBuf = fs.readFileSync(localCandidate);
              else if (fs.existsSync(pubCandidate)) rawBuf = fs.readFileSync(pubCandidate);
            } else if (imgUrl.startsWith('https://')) {
              const parsed = new URL(imgUrl);
              if (OPT_HOST_ALLOWLIST.has(parsed.hostname.toLowerCase())) {
                const imgRes = await fetch(imgUrl, {
                  headers: {
                    Accept: 'image/avif,image/webp,image/*,*/*;q=0.8',
                    'User-Agent': 'ZenovaMartBuilder/1.0',
                  },
                  signal: AbortSignal.timeout(4500),
                });
                if (imgRes.ok) {
                  const arrBuf = await imgRes.arrayBuffer();
                  if (arrBuf.byteLength > 0 && arrBuf.byteLength <= 10 * 1024 * 1024) {
                    rawBuf = Buffer.from(arrBuf);
                    productOgBuffers.set(imgUrl, rawBuf);
                  }
                }
              }
            }
          }
          if (!rawBuf) return;
          const innerBuf = await sharpFn(rawBuf)
            .rotate()
            .flatten({background: '#ffffff'})
            .resize(1140, 590, {
              fit: 'contain',
              background: {r: 255, g: 255, b: 255, alpha: 1},
            })
            .toBuffer();
          const jpegBuf = await sharpFn(innerBuf)
            .extend({
              top: 20,
              bottom: 20,
              left: 30,
              right: 30,
              background: {r: 255, g: 255, b: 255, alpha: 1},
            })
            .jpeg({quality: 82, progressive: true, mozjpeg: true})
            .toBuffer();
          fs.writeFileSync(outPath, jpegBuf);
          generatedProductOgIds.add(prodId);
        } catch {
          // skip individual product OG render failure without failing build
        }
      };

      const ogConcurrency = 8;
      let ogCursor = 0;
      const ogWorker = async () => {
        while (ogCursor < compactProducts.length) {
          const prod = compactProducts[ogCursor++];
          await renderProductOg(prod);
        }
      };
      await Promise.all(
        Array.from({length: Math.min(ogConcurrency, compactProducts.length)}, () => ogWorker())
      );
    } catch {
      // sharp optional fallback
    }

    // Emit static per-product HTML pages (/product/<id>/index.html) with the product's actual og:image
    // so even pure static hosts without edge workers serve dynamic product social previews.
    if (baseIndexHtml) {
      const origin = 'https://zenovamart.indevs.in';
      const nestedBaseHtml = baseIndexHtml.replace(/(href|src)="\.\/([^"]+)"/g, '$1="/$2"');
      for (const prod of compactProducts) {
        const prodId = String(prod.id || '').trim();
        if (!prodId || !/^[a-zA-Z0-9_-]{1,128}$/.test(prodId)) continue;
        const titleText = String(prod.title || '').trim();
        if (!titleText) continue;
        const displayPid = getBuildDisplayPid(prodId, prod.sku);
        const priceNum = Math.max(0, Math.round(Number(prod.pricePkr) || 0));
        const priceText = `Rs.${priceNum.toLocaleString('en-PK')}`;
        const discountNum = Number(prod.discountPercent) || 0;
        const descText = `Product ID: ${displayPid} · ${
          discountNum > 0 ? `${discountNum}% OFF · ` : ''
        }${priceText} (Cash on Delivery Pakistan) — ${String(prod.description || '').slice(0, 125)}`;

        const hasStaticJpeg = generatedProductOgIds.has(prodId);
        const rawProdImg = String(prod.imageUrl || '').trim();
        const ogImage = hasStaticJpeg
          ? `${origin}/og/product/${encodeURIComponent(prodId)}.jpg`
          : /^https?:\/\//i.test(rawProdImg)
          ? rawProdImg
          : rawProdImg.startsWith('/')
          ? `${origin}${rawProdImg}`
          : `${origin}/assets/zenova-mart-og-1200x630.jpg`;
        const ogMime = hasStaticJpeg
          ? 'image/jpeg'
          : /\.png(\?|#|$)/i.test(ogImage)
          ? 'image/png'
          : /\.webp(\?|#|$)/i.test(ogImage)
          ? 'image/webp'
          : 'image/jpeg';
        const isInStock = prod.isAvailable !== false && prod.stockStatus !== 'out_of_stock';
        const availability = isInStock ? 'in stock' : 'out of stock';
        const pageUrl = `${origin}/?product=${encodeURIComponent(prodId)}&pid=${encodeURIComponent(displayPid)}`;

        const safeTitle = escapeBuildHtmlAttr(`${titleText} [ID: ${displayPid}] — ${priceText} | Zenova Mart`);
        const safeDesc = escapeBuildHtmlAttr(descText);
        const safeImg = escapeBuildHtmlAttr(ogImage);
        const safeAlt = escapeBuildHtmlAttr(`${titleText} — Zenova Mart Pakistan`);
        const safeUrl = escapeBuildHtmlAttr(pageUrl);
        const brandStr = escapeBuildHtmlAttr(String(prod.brand || 'Zenova Mart'));
        const catStr = escapeBuildHtmlAttr(String(prod.category || ''));

        const extraTags = [
          `    <meta property="product:price:amount" content="${priceNum}" />`,
          `    <meta property="product:price:currency" content="PKR" />`,
          `    <meta property="product:availability" content="${availability}" />`,
          `    <meta property="product:condition" content="new" />`,
          `    <meta property="product:retailer_item_id" content="${escapeBuildHtmlAttr(displayPid)}" />`,
          `    <meta property="product:brand" content="${brandStr}" />`,
          ...(catStr ? [`    <meta property="product:category" content="${catStr}" />`] : []),
          `    <meta name="twitter:label1" content="Price" />`,
          `    <meta name="twitter:data1" content="${escapeBuildHtmlAttr(`${priceText} (COD)`)}" />`,
          `    <meta name="twitter:label2" content="Availability" />`,
          `    <meta name="twitter:data2" content="${isInStock ? 'In Stock · Nationwide COD' : 'Out of Stock'}" />`,
          `    <meta name="zenova-api" content="1" />`,
        ].join('\n');

        let prodHtml = nestedBaseHtml
          .replace(/<title>.*?<\/title>/is, `<title>${safeTitle}</title>`)
          .replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${safeUrl}" />`)
          .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/is, `<meta name="description" content="${safeDesc}" />`)
          .replace(/<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/is, `<meta property="og:type" content="product" />`)
          .replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/is, `<meta property="og:title" content="${safeTitle}" />`)
          .replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/is, `<meta property="og:description" content="${safeDesc}" />`)
          .replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/is, `<meta property="og:url" content="${safeUrl}" />`)
          .replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/is, `<meta property="og:image" content="${safeImg}" />`)
          .replace(/<meta\s+property="og:image:url"\s+content="[^"]*"\s*\/?>/is, `<meta property="og:image:url" content="${safeImg}" />`)
          .replace(/<meta\s+property="og:image:secure_url"\s+content="[^"]*"\s*\/?>/is, `<meta property="og:image:secure_url" content="${safeImg}" />`)
          .replace(/<meta\s+property="og:image:type"\s+content="[^"]*"\s*\/?>/is, `<meta property="og:image:type" content="${ogMime}" />`)
          .replace(/<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>/is, `<meta property="og:image:alt" content="${safeAlt}" />`)
          .replace(/<meta\s+name="twitter:url"\s+content="[^"]*"\s*\/?>/is, `<meta name="twitter:url" content="${safeUrl}" />`)
          .replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/is, `<meta name="twitter:title" content="${safeTitle}" />`)
          .replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/is, `<meta name="twitter:description" content="${safeDesc}" />`)
          .replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/is, `<meta name="twitter:image" content="${safeImg}" />`)
          .replace(/<meta\s+name="twitter:image:alt"\s+content="[^"]*"\s*\/?>/is, `<meta name="twitter:image:alt" content="${safeAlt}" />`);

        if (!hasStaticJpeg) {
          prodHtml = prodHtml
            .replace(/<meta\s+property="og:image:width"\s+content="[^"]*"\s*\/?>\s*/i, '')
            .replace(/<meta\s+property="og:image:height"\s+content="[^"]*"\s*\/?>\s*/i, '');
        }

        prodHtml = prodHtml.replace(/<\/head>/i, `${extraTags}\n  </head>`);
        const prodDir = path.resolve(distDir, 'product', prodId);
        fs.mkdirSync(prodDir, {recursive: true});
        fs.writeFileSync(path.resolve(prodDir, 'index.html'), prodHtml, 'utf8');
      }
    }

    const snapshotPayload = {
      generatedAt: Date.now(),
      storeConfig,
      products: compactProducts,
      categories,
      optImages,
    };
    fs.writeFileSync(
      path.resolve(distDir, 'catalog-snapshot.json'),
      JSON.stringify(snapshotPayload),
      'utf8'
    );
  } catch {
    // never fail build if network is unavailable
  }
}

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/, optimizes product thumbnails, and prepares static snapshot
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        async closeBundle(error?: Error): Promise<void> {
          if (error) {
            return;
          }
          const rootDir = import.meta.dirname;
          const distDir = path.resolve(rootDir, 'dist');
          const distAiStudio = path.resolve(distDir, 'assets/aistudio');
          if (fs.existsSync(distAiStudio)) {
            fs.rmSync(distAiStudio, {recursive: true, force: true});
          }
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const indexHtmlPath = path.resolve(distDir, 'index.html');
          if (fs.existsSync(distDir) && fs.existsSync(indexHtmlPath)) {
            fs.writeFileSync(path.resolve(distDir, '.nojekyll'), '');
            const rawHtml = fs.readFileSync(indexHtmlPath, 'utf8');
            let finalHtml = rawHtml
              .replace(/__OG_TITLE__/g, 'Zenova Mart — Pakistan Online Shopping & Cash on Delivery')
              .replace(
                /__OG_DESCRIPTION__/g,
                'Shop Zenova Mart Pakistan for homeware, smart gadgets, fashion & everyday essentials with fast Cash on Delivery & 7-day returns.'
              )
              .replace(
                /__OG_IMAGE__/g,
                'https://zenovamart.indevs.in/assets/zenova-mart-og-1200x630.jpg'
              )
              .replace(/__OG_URL__/g, 'https://zenovamart.indevs.in/');

            // Inline Vite CSS bundle to avoid a render-blocking CSS network round-trip on mobile 4G
            const cssLinkMatch = finalHtml.match(
              /<link\s+rel="stylesheet"[^>]*href="\.\/(assets\/[^"]+\.css)"[^>]*>/
            );
            if (cssLinkMatch) {
              const cssRelPath = cssLinkMatch[1];
              const cssFullPath = path.resolve(distDir, cssRelPath);
              if (fs.existsSync(cssFullPath)) {
                const cssText = fs.readFileSync(cssFullPath, 'utf8');
                finalHtml = finalHtml.replace(cssLinkMatch[0], `<style>${cssText}</style>`);
              }
            }

            let bootScriptHref = './boot.js';
            const bootSrcPath = path.resolve(distDir, 'boot.js');
            if (fs.existsSync(bootSrcPath)) {
              const distAssetsRoot = path.resolve(distDir, 'assets');
              fs.mkdirSync(distAssetsRoot, {recursive: true});
              const assetFiles = fs.existsSync(distAssetsRoot) ? fs.readdirSync(distAssetsRoot) : [];
              const productChunkFile = assetFiles.find(
                (f) => f.startsWith('ProductDetailPage-') && f.endsWith('.js')
              );
              const bootRawText = fs.readFileSync(bootSrcPath, 'utf8');
              const bootAugmentedText = productChunkFile
                ? `window.__zenovaProductChunk="./assets/${productChunkFile}";\n${bootRawText}`
                : bootRawText;
              const bootBuf = Buffer.from(bootAugmentedText, 'utf8');
              const bootHash = crypto.createHash('sha1').update(bootBuf).digest('hex').slice(0, 8);
              const hashedBootFile = `boot.${bootHash}.js`;
              fs.writeFileSync(path.resolve(distAssetsRoot, hashedBootFile), bootBuf);
              fs.rmSync(bootSrcPath, {force: true});
              bootScriptHref = `./assets/${hashedBootFile}`;
              finalHtml = finalHtml
                .replace(/href="\.?\/boot\.js"/g, `href="${bootScriptHref}"`)
                .replace(/src="\.?\/boot\.js"/g, `src="${bootScriptHref}"`);
            }

            const heroPreloadTag =
              '    <link rel="preload" as="image" href="./assets/hero-banner-studio.webp" type="image/webp" fetchpriority="high" />';
            finalHtml = finalHtml.replace(
              `<link rel="preload" as="script" href="${bootScriptHref}" />`,
              `<link rel="preload" as="script" href="${bootScriptHref}" />\n    <link rel="preload" as="fetch" href="./catalog-snapshot.json" crossorigin="anonymous" />`
            );

            const homeIndexHtml = finalHtml.replace('</head>', `${heroPreloadTag}\n  </head>`);
            fs.writeFileSync(indexHtmlPath, homeIndexHtml, 'utf8');
            fs.copyFileSync(indexHtmlPath, path.resolve(distDir, '404.html'));

            // Emit route-specific static HTML files with tailored Open Graph & Twitter tags
            // so WhatsApp/Facebook/Messenger crawlers get exact metadata on static Cloudflare hosting.
            const staticOgRoutes: Array<{
              route: string;
              title: string;
              description: string;
              ogType?: string;
            }> = [
              {
                route: 'about',
                title: 'About Zenova Mart Pakistan — Our Mission & COD Standards',
                description:
                  'Learn how Zenova Mart delivers homeware, smart gadgets, fashion & everyday essentials across Pakistan with Cash on Delivery and 7-day returns.',
              },
              {
                route: 'blog',
                title: 'Blog & Shopping Guides | Zenova Mart Pakistan',
                description:
                  'Explore Cash on Delivery parcel tips, home organization ideas, and smart tech setup guides on the Zenova Mart Pakistan Blog.',
                ogType: 'article',
              },
              {
                route: 'course',
                title: 'Courses & Zenova Academy | Zenova Mart Pakistan',
                description:
                  'Browse free practical courses on Cash on Delivery e-commerce, smart gadgets setup, and home organization at Zenova Mart Academy.',
              },
              {
                route: 'contact',
                title: 'Contact Us & Customer Support | Zenova Mart Pakistan',
                description:
                  'Contact Zenova Mart Pakistan via official WhatsApp helplines or support tickets for fast COD order help, tracking, and returns.',
              },
              {
                route: 'shipping',
                title: 'Nationwide Cash on Delivery & Shipping | Zenova Mart Pakistan',
                description:
                  'Fast nationwide Cash on Delivery across Pakistan via PostEx, Speedaf & TCS with transparent PKR pricing and 2–5 day delivery.',
              },
              {
                route: 'returns',
                title: '7-Day Return & Refund Policy | Zenova Mart Pakistan',
                description:
                  'Read Zenova Mart Pakistan’s 7-day free return, damaged-item replacement, and 30-day price adjustment policy with WhatsApp support.',
              },
              {
                route: 'privacy',
                title: 'Privacy Policy | Zenova Mart Pakistan',
                description:
                  'Read how Zenova Mart Pakistan protects customer Cash on Delivery details, cookies, analytics consent, and WhatsApp order privacy.',
              },
              {
                route: 'terms',
                title: 'Terms of Use | Zenova Mart Pakistan',
                description:
                  'Review Zenova Mart Pakistan terms covering PKR pricing, nationwide Cash on Delivery couriers, 7-day free returns, and price adjustment.',
              },
            ];

            const escAttr = (s: string) =>
              s
                .replace(/&/g, '&amp;')
                .replace(/"/g, '&quot;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');

            for (const entry of staticOgRoutes) {
              const pageUrl = `https://zenovamart.indevs.in/${entry.route}`;
              const safeTitle = escAttr(entry.title);
              const safeDesc = escAttr(entry.description);
              const routeHtml = finalHtml
                // Switch relative ./assets/ and ./catalog-snapshot.json to root-absolute /... inside nested route folders
                .replace(/(href|src)="\.\/([^"]+)"/g, '$1="/$2"')
                .replace(/<title>.*?<\/title>/is, `<title>${safeTitle}</title>`)
                .replace(
                  /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
                  `<link rel="canonical" href="${pageUrl}" />`
                )
                .replace(
                  /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/is,
                  `<meta name="description" content="${safeDesc}" />`
                )
                .replace(
                  /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/is,
                  `<meta property="og:type" content="${entry.ogType || 'website'}" />`
                )
                .replace(
                  /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/is,
                  `<meta property="og:title" content="${safeTitle}" />`
                )
                .replace(
                  /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/is,
                  `<meta property="og:description" content="${safeDesc}" />`
                )
                .replace(
                  /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/is,
                  `<meta property="og:url" content="${pageUrl}" />`
                )
                .replace(
                  /<meta\s+name="twitter:url"\s+content="[^"]*"\s*\/?>/is,
                  `<meta name="twitter:url" content="${pageUrl}" />`
                )
                .replace(
                  /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/is,
                  `<meta name="twitter:title" content="${safeTitle}" />`
                )
                .replace(
                  /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/is,
                  `<meta name="twitter:description" content="${safeDesc}" />`
                );

              const routeDir = path.resolve(distDir, entry.route);
              fs.mkdirSync(routeDir, {recursive: true});
              fs.writeFileSync(path.resolve(routeDir, 'index.html'), routeHtml, 'utf8');
            }
          }

          if (fs.existsSync(distDir)) {
            const builtIndexHtml = fs.existsSync(indexHtmlPath)
              ? fs
                  .readFileSync(indexHtmlPath, 'utf8')
                  .replace(
                    /\s*<link rel="preload" as="image" href="\.\/assets\/hero-banner-studio\.webp"[^>]*\/>/i,
                    ''
                  )
              : '';
            await generateStaticCatalogSnapshot(rootDir, distDir, builtIndexHtml);
          }
        },
      },
    ],
    build: {
      target: ['es2022', 'chrome115', 'safari16.4', 'firefox115'],
      minify: 'esbuild' as const,
      cssMinify: true,
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('node_modules/@firebase/auth') || id.includes('node_modules/firebase/auth')) {
              return 'vendor-firebase-auth';
            }
            if (
              id.includes('node_modules/@firebase/firestore') ||
              id.includes('node_modules/firebase/firestore')
            ) {
              return 'vendor-firebase-firestore';
            }
            if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
              return 'vendor-firebase-core';
            }
            if (
              id.includes('node_modules/react-dom') ||
              id.includes('node_modules/react/') ||
              id.includes('node_modules/scheduler/')
            ) {
              return 'vendor-react';
            }
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
