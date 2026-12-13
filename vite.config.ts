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

async function generateStaticCatalogSnapshot(rootDir: string, distDir: string): Promise<void> {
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

    const compactProducts = (prodRows || [])
      .filter((row) => Boolean(row.document?.name && row.document?.fields))
      .map((row): Record<string, unknown> => {
        const docId = String(row.document!.name!).split('/').pop() || '';
        const raw = decodeBuildRestFields(row.document!.fields);
        const imageUrl = normalizeBuildAssetPath(raw.imageUrl);
        return {
          id: docId,
          title: typeof raw.title === 'string' ? raw.title.slice(0, 140) : '',
          brand: typeof raw.brand === 'string' ? raw.brand : 'Zenova Mart',
          category: typeof raw.category === 'string' ? raw.category : '',
          subcategory: typeof raw.subcategory === 'string' ? raw.subcategory : '',
          description: typeof raw.description === 'string' ? raw.description.slice(0, 220) : '',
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
          gallery: imageUrl ? [imageUrl] : [],
          colors: Array.isArray(raw.colors) ? raw.colors.slice(0, 6) : [],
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

      for (const prod of compactProducts.slice(0, 60)) {
        queueExternalUrl(prod.imageUrl);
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
              const hash = crypto.createHash('sha1').update(url).digest('hex').slice(0, 12);
              const outName = `${hash}-400.webp`;
              const webpBuf = await sharpFn(Buffer.from(arrBuf))
                .rotate()
                .resize({width: 400, withoutEnlargement: true})
                .webp({quality: 74})
                .toBuffer();
              fs.writeFileSync(path.resolve(optDir, outName), webpBuf);
              optImages[url] = `/assets/opt/${outName}`;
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
    } catch {
      // sharp optional fallback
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
                'Shop Zenova Mart Pakistan for homeware, smart gadgets, fashion & everyday essentials with fast nationwide Cash on Delivery and WhatsApp order support.'
              )
              .replace(
                /__OG_IMAGE__/g,
                'https://zenovamart.indevs.in/src/assets/images/product_shoe_washing_bag_1795872664971.jpg'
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

            finalHtml = finalHtml.replace(
              '<link rel="preload" as="script" href="./boot.js" />',
              '<link rel="preload" as="script" href="./boot.js" />\n    <link rel="preload" as="fetch" href="./catalog-snapshot.json" crossorigin="anonymous" />'
            );

            fs.writeFileSync(indexHtmlPath, finalHtml, 'utf8');
            fs.copyFileSync(indexHtmlPath, path.resolve(distDir, '404.html'));
          }

          if (fs.existsSync(distDir)) {
            await generateStaticCatalogSnapshot(rootDir, distDir);
          }
        },
      },
    ],
    build: {
      target: ['es2022', 'chrome109', 'safari16', 'firefox115'],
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
