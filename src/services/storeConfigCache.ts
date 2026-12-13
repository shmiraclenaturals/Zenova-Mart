import firebaseConfig from '../../firebase-applet-config.json';
import {
  AeoFaqItem,
  CategoryRecord,
  DEFAULT_STORE_CONFIG,
  GeoCitationPolicy,
  Product,
  resolveHealthyRating,
  resolveHealthyReviewCount,
  StoreConfig,
} from '../types';
import { safeExternalUrl, safeLogoSrc } from '../utils/whatsapp';

const STORE_CONFIG_CACHE_KEY = 'zenova_store_config_v1';

const VALID_SEO_ROBOTS = new Set([
  'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
  'index, follow',
  'noindex, follow',
  'noindex, nofollow',
]);

export function sanitizeSeoImageUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 250000) return '';
  if (
    /^(\/assets\/|\/src\/assets\/|\.\/assets\/|\.\/src\/assets\/)[a-zA-Z0-9_./-]+$/.test(trimmed) ||
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)
  ) {
    return trimmed;
  }
  return safeExternalUrl(trimmed) || '';
}

const QUICK_TAB_ALLOWED_KEYS = new Set([
  'Recommended',
  'Best-Selling',
  '5-Star Rated',
  'New In',
]);

function sanitizeProductIdList(raw: unknown, maxItems: number): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().slice(0, 128);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    result.push(clean);
    if (result.length >= maxItems) break;
  }
  return result;
}

export function sanitizeAeoFaqs(raw: unknown): AeoFaqItem[] {
  if (!Array.isArray(raw)) {
    return DEFAULT_STORE_CONFIG.aeoFaqs ? [...DEFAULT_STORE_CONFIG.aeoFaqs] : [];
  }
  const cleaned: AeoFaqItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const q = typeof obj.question === 'string' ? obj.question.trim().slice(0, 180) : '';
    const a = typeof obj.answer === 'string' ? obj.answer.trim().slice(0, 500) : '';
    if (!q || !a) continue;
    cleaned.push({ question: q, answer: a });
    if (cleaned.length >= 8) break;
  }
  return cleaned;
}

function sanitizeGeoCitationPolicy(raw: unknown): GeoCitationPolicy {
  if (raw === 'allow' || raw === 'summary_only' || raw === 'restrict') return raw;
  return 'allow';
}

function sanitizeQuickTabImages(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, string> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!QUICK_TAB_ALLOWED_KEYS.has(key) || typeof val !== 'string') continue;
    const trimmed = val.trim();
    if (!trimmed || trimmed.length > 60000) continue;
    if (
      /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed) ||
      /^\/assets\/[a-zA-Z0-9_./-]+$/.test(trimmed) ||
      /^https?:\/\/.+/.test(trimmed)
    ) {
      result[key] = trimmed;
    }
  }
  return result;
}

export function normalizeStoreConfig(data: Partial<StoreConfig>): StoreConfig {
  const freeShippingEnabled =
    typeof data.freeShippingEnabled === 'boolean' ? data.freeShippingEnabled : false;
  const rawTitle = typeof data.shippingBarTitle === 'string' ? data.shippingBarTitle.trim() : '';
  const shippingBarTitle =
    !freeShippingEnabled && (!rawTitle || rawTitle.toLowerCase().includes('free shipping'))
      ? DEFAULT_STORE_CONFIG.shippingBarTitle
      : rawTitle || DEFAULT_STORE_CONFIG.shippingBarTitle;

  const parsedFee =
    typeof data.deliveryFeePkr === 'number' &&
    data.deliveryFeePkr >= 0 &&
    data.deliveryFeePkr <= 50000
      ? Math.round(data.deliveryFeePkr)
      : DEFAULT_STORE_CONFIG.deliveryFeePkr;
  const deliveryFeePkr =
    !freeShippingEnabled &&
    parsedFee === 0 &&
    (typeof data.freeShippingEnabled !== 'boolean' ||
      !rawTitle ||
      rawTitle.toLowerCase().includes('free shipping'))
      ? DEFAULT_STORE_CONFIG.deliveryFeePkr
      : parsedFee;

  const rawSubtitle =
    typeof data.shippingBarSubtitle === 'string' ? data.shippingBarSubtitle.trim() : '';
  const shippingBarSubtitle =
    !freeShippingEnabled &&
    (!rawSubtitle ||
      rawSubtitle.toLowerCase().includes('limited-time offer') ||
      rawSubtitle.toLowerCase().includes('delivery rs.'))
      ? DEFAULT_STORE_CONFIG.shippingBarSubtitle
      : rawSubtitle || DEFAULT_STORE_CONFIG.shippingBarSubtitle;

  const rawReturnsBar =
    typeof data.returnsBarTitle === 'string' ? data.returnsBarTitle.trim() : '';
  const returnsBarTitle =
    !rawReturnsBar || /^90[-\s]?day\s+returns?$/i.test(rawReturnsBar)
      ? DEFAULT_STORE_CONFIG.returnsBarTitle
      : rawReturnsBar;

  const rawHeroSub =
    typeof data.heroSubheadline === 'string' ? data.heroSubheadline.trim() : '';
  const heroSubheadline = rawHeroSub
    ? rawHeroSub.replace(/\b90[-\s]?day\b/gi, '7-day')
    : DEFAULT_STORE_CONFIG.heroSubheadline;

  return {
    ...DEFAULT_STORE_CONFIG,
    ...data,
    logoUrl: safeLogoSrc(data.logoUrl) || '',
    shippingBarTitle,
    shippingBarSubtitle,
    returnsBarTitle,
    heroSubheadline,
    heroBannerImage:
      typeof data.heroBannerImage === 'string' && data.heroBannerImage.trim()
        ? data.heroBannerImage.trim()
        : DEFAULT_STORE_CONFIG.heroBannerImage,
    heroProductIds: sanitizeProductIdList(data.heroProductIds, 4),
    flashDealEnabled:
      typeof data.flashDealEnabled === 'boolean'
        ? data.flashDealEnabled
        : DEFAULT_STORE_CONFIG.flashDealEnabled,
    flashDealTitle:
      typeof data.flashDealTitle === 'string' && data.flashDealTitle.trim()
        ? data.flashDealTitle.trim().slice(0, 100)
        : DEFAULT_STORE_CONFIG.flashDealTitle,
    flashDealEndsAt:
      typeof data.flashDealEndsAt === 'string'
        ? data.flashDealEndsAt.trim().slice(0, 40)
        : '',
    flashDealProductIds: sanitizeProductIdList(data.flashDealProductIds, 12),
    primaryWhatsapp:
      typeof data.primaryWhatsapp === 'string' && data.primaryWhatsapp.trim().length >= 7
        ? data.primaryWhatsapp.trim().slice(0, 20)
        : DEFAULT_STORE_CONFIG.primaryWhatsapp,
    secondaryWhatsapp:
      typeof data.secondaryWhatsapp === 'string' && data.secondaryWhatsapp.trim().length >= 7
        ? data.secondaryWhatsapp.trim().slice(0, 20)
        : DEFAULT_STORE_CONFIG.secondaryWhatsapp,
    tertiaryWhatsapp:
      typeof data.tertiaryWhatsapp === 'string' && data.tertiaryWhatsapp.trim().length >= 7
        ? data.tertiaryWhatsapp.trim().slice(0, 20)
        : DEFAULT_STORE_CONFIG.tertiaryWhatsapp,
    facebookUrl: data.facebookUrl || '',
    tiktokUrl: data.tiktokUrl || '',
    instagramUrl: data.instagramUrl || '',
    freeShippingEnabled,
    deliveryFeePkr,
    freeDeliveryThresholdPkr:
      typeof data.freeDeliveryThresholdPkr === 'number' &&
      data.freeDeliveryThresholdPkr >= 0 &&
      data.freeDeliveryThresholdPkr <= 1000000
        ? Math.round(data.freeDeliveryThresholdPkr)
        : DEFAULT_STORE_CONFIG.freeDeliveryThresholdPkr,
    defaultPageSize:
      typeof data.defaultPageSize === 'number' &&
      data.defaultPageSize >= 10 &&
      data.defaultPageSize <= 100
        ? data.defaultPageSize
        : DEFAULT_STORE_CONFIG.defaultPageSize,
    quickTabImages: sanitizeQuickTabImages(data.quickTabImages),
    seoTitle:
      typeof data.seoTitle === 'string' && data.seoTitle.trim()
        ? data.seoTitle.trim().slice(0, 100)
        : `${data.brandName?.trim() || DEFAULT_STORE_CONFIG.brandName} — Pakistan Online Shopping & Cash on Delivery`.slice(0, 100),
    seoDescription:
      typeof data.seoDescription === 'string' && data.seoDescription.trim()
        ? data.seoDescription.trim().slice(0, 300)
        : DEFAULT_STORE_CONFIG.seoDescription,
    seoKeywords:
      typeof data.seoKeywords === 'string'
        ? data.seoKeywords.trim().slice(0, 400)
        : DEFAULT_STORE_CONFIG.seoKeywords,
    ogSiteName:
      typeof data.ogSiteName === 'string' && data.ogSiteName.trim()
        ? data.ogSiteName.trim().slice(0, 60)
        : data.brandName?.trim().slice(0, 60) || DEFAULT_STORE_CONFIG.ogSiteName,
    ogTitle:
      typeof data.ogTitle === 'string' ? data.ogTitle.trim().slice(0, 100) : '',
    ogDescription:
      typeof data.ogDescription === 'string' ? data.ogDescription.trim().slice(0, 300) : '',
    ogImageUrl: sanitizeSeoImageUrl(data.ogImageUrl),
    seoCanonicalUrl:
      typeof data.seoCanonicalUrl === 'string' && data.seoCanonicalUrl.trim()
        ? (safeExternalUrl(data.seoCanonicalUrl) || '').slice(0, 200)
        : '',
    seoRobots:
      typeof data.seoRobots === 'string' && VALID_SEO_ROBOTS.has(data.seoRobots)
        ? data.seoRobots
        : DEFAULT_STORE_CONFIG.seoRobots,
    gaMeasurementId:
      typeof data.gaMeasurementId === 'string' && /^G-[A-Z0-9]{4,20}$/.test(data.gaMeasurementId.trim().toUpperCase())
        ? data.gaMeasurementId.trim().toUpperCase()
        : '',
    aeoEnabled:
      typeof data.aeoEnabled === 'boolean'
        ? data.aeoEnabled
        : DEFAULT_STORE_CONFIG.aeoEnabled !== false,
    aeoDirectAnswerTitle:
      typeof data.aeoDirectAnswerTitle === 'string' && data.aeoDirectAnswerTitle.trim()
        ? data.aeoDirectAnswerTitle.trim().slice(0, 120)
        : DEFAULT_STORE_CONFIG.aeoDirectAnswerTitle,
    aeoSummarySnippet:
      typeof data.aeoSummarySnippet === 'string' && data.aeoSummarySnippet.trim()
        ? data.aeoSummarySnippet.trim().slice(0, 400)
        : DEFAULT_STORE_CONFIG.aeoSummarySnippet,
    aeoFaqs: Array.isArray(data.aeoFaqs)
      ? sanitizeAeoFaqs(data.aeoFaqs)
      : DEFAULT_STORE_CONFIG.aeoFaqs,
    geoEnabled:
      typeof data.geoEnabled === 'boolean'
        ? data.geoEnabled
        : DEFAULT_STORE_CONFIG.geoEnabled !== false,
    geoEntitySummary:
      typeof data.geoEntitySummary === 'string' && data.geoEntitySummary.trim()
        ? data.geoEntitySummary.trim().slice(0, 500)
        : DEFAULT_STORE_CONFIG.geoEntitySummary,
    geoServiceRegions:
      typeof data.geoServiceRegions === 'string' && data.geoServiceRegions.trim()
        ? data.geoServiceRegions.trim().slice(0, 300)
        : DEFAULT_STORE_CONFIG.geoServiceRegions,
    geoTrustSignals:
      typeof data.geoTrustSignals === 'string' && data.geoTrustSignals.trim()
        ? data.geoTrustSignals.trim().slice(0, 300)
        : DEFAULT_STORE_CONFIG.geoTrustSignals,
    geoAiCitationPolicy: sanitizeGeoCitationPolicy(data.geoAiCitationPolicy),
    showDiscoveryOnStorefront:
      typeof data.showDiscoveryOnStorefront === 'boolean'
        ? data.showDiscoveryOnStorefront
        : DEFAULT_STORE_CONFIG.showDiscoveryOnStorefront !== false,
  };
}

export function hasCachedStoreConfig(): boolean {
  try {
    return Boolean(localStorage.getItem(STORE_CONFIG_CACHE_KEY));
  } catch {
    return false;
  }
}

export function readCachedStoreConfig(): StoreConfig {
  try {
    const raw = localStorage.getItem(STORE_CONFIG_CACHE_KEY);
    if (!raw) return DEFAULT_STORE_CONFIG;
    const parsed = JSON.parse(raw) as Partial<StoreConfig>;
    return normalizeStoreConfig(parsed);
  } catch {
    return DEFAULT_STORE_CONFIG;
  }
}

export function writeCachedStoreConfig(config: StoreConfig): void {
  try {
    const serialized = JSON.stringify(config);
    if (serialized.length <= 450000) {
      localStorage.setItem(STORE_CONFIG_CACHE_KEY, serialized);
    }
  } catch {
    // ignore storage quota errors
  }
}

type FirestoreRestValue = {
  stringValue?: string;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  nullValue?: null;
  arrayValue?: { values?: FirestoreRestValue[] };
  mapValue?: { fields?: Record<string, FirestoreRestValue> };
};

function decodeFirestoreRestValue(val: FirestoreRestValue | undefined): unknown {
  if (!val) return undefined;
  if (typeof val.stringValue === 'string') return val.stringValue;
  if (typeof val.booleanValue === 'boolean') return val.booleanValue;
  if (typeof val.integerValue === 'string') return Number(val.integerValue);
  if (typeof val.doubleValue === 'number') return val.doubleValue;
  if ('nullValue' in val) return null;
  if (val.arrayValue) {
    return (val.arrayValue.values || []).map((item) => decodeFirestoreRestValue(item));
  }
  if (val.mapValue) {
    return decodeFirestoreRestFields(val.mapValue.fields);
  }
  return undefined;
}

function decodeFirestoreRestFields(
  fields?: Record<string, FirestoreRestValue>
): Record<string, unknown> {
  if (!fields) return {};
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    result[k] = decodeFirestoreRestValue(v);
  }
  return result;
}

const CATALOG_CACHE_KEY = 'zenova_catalog_cache_v1';

interface CachedCatalogSnapshot {
  products: Product[];
  categories: CategoryRecord[];
  optImages?: Record<string, string>;
  updatedAt: number;
}

export function hydrateOptImageMap(map: unknown): void {
  if (typeof window === 'undefined' || !map || typeof map !== 'object' || Array.isArray(map)) {
    return;
  }
  const win = window as Window & { __zenovaOptImageMap?: Record<string, string> };
  const target: Record<string, string> = win.__zenovaOptImageMap
    ? { ...win.__zenovaOptImageMap }
    : {};
  for (const [k, v] of Object.entries(map as Record<string, unknown>)) {
    if (typeof v === 'string' && v.startsWith('/assets/opt/') && k.startsWith('https://')) {
      target[k] = v;
    }
  }
  win.__zenovaOptImageMap = target;
}

function compactProductForCache(p: Product): Product {
  return {
    id: p.id,
    title: (p.title || '').slice(0, 140),
    brand: p.brand || 'Zenova Mart',
    category: p.category || '',
    subcategory: p.subcategory || '',
    description: (p.description || '').slice(0, 260),
    pricePkr: Number(p.pricePkr) || 0,
    originalPricePkr: Number(p.originalPricePkr) || 0,
    discountPercent: Number(p.discountPercent) || 0,
    stock: Number(p.stock) || 0,
    stockStatus: p.stockStatus,
    isAvailable: p.isAvailable,
    sku: p.sku,
    soldCount: Number(p.soldCount) || 25000,
    rating: resolveHealthyRating(p.rating),
    reviewCount: resolveHealthyReviewCount(p.id || p.title, p.reviewCount),
    imageUrl: p.imageUrl || '',
    gallery: Array.isArray(p.gallery) ? p.gallery.slice(0, 8) : [],
    colors: Array.isArray(p.colors) ? p.colors.slice(0, 8) : [],
    colorImageIndexes: p.colorImageIndexes,
    badgeText: p.badgeText,
    isActive: p.isActive !== false,
    imageLocked: Boolean(p.imageLocked),
    createdBy: p.createdBy || '',
  };
}

export function readCachedCatalogFast(): {
  products: Product[];
  categories: CategoryRecord[];
  hasCache: boolean;
} {
  try {
    const raw = localStorage.getItem(CATALOG_CACHE_KEY);
    if (!raw) return { products: [], categories: [], hasCache: false };
    const parsed = JSON.parse(raw) as Partial<CachedCatalogSnapshot>;
    if (parsed.optImages) {
      hydrateOptImageMap(parsed.optImages);
    }
    const products = Array.isArray(parsed.products)
      ? parsed.products
          .filter((p) => Boolean(p && p.id && p.title))
          .map((p) => ({
            ...p,
            rating: resolveHealthyRating(p.rating),
            reviewCount: resolveHealthyReviewCount(p.id || p.title, p.reviewCount),
            imageUrl: normalizeFastAssetUrl(p.imageUrl),
            gallery: Array.isArray(p.gallery)
              ? p.gallery.map((g) => normalizeFastAssetUrl(g))
              : [],
          }))
      : [];
    const categories = Array.isArray(parsed.categories)
      ? parsed.categories
          .filter((c) => Boolean(c && c.id && c.name))
          .map((c) => ({
            ...c,
            imageUrl: normalizeFastAssetUrl(c.imageUrl),
            subcategories: Array.isArray(c.subcategories)
              ? c.subcategories.map((s) => ({
                  ...s,
                  imageUrl: normalizeFastAssetUrl(s.imageUrl),
                }))
              : [],
          }))
      : [];
    return { products, categories, hasCache: products.length > 0 };
  } catch {
    return { products: [], categories: [], hasCache: false };
  }
}

export function writeCachedCatalogFast(
  products?: Product[],
  categories?: CategoryRecord[],
  optImages?: Record<string, string>
): void {
  try {
    const existingRaw = localStorage.getItem(CATALOG_CACHE_KEY);
    const existing = existingRaw
      ? (JSON.parse(existingRaw) as Partial<CachedCatalogSnapshot>)
      : {};
    const compactProducts = Array.isArray(products)
      ? products
          .filter((p) => p && p.id && p.title && p.isActive !== false)
          .slice(0, 60)
          .map(compactProductForCache)
      : existing.products || [];
    const nextCategories = Array.isArray(categories)
      ? categories
      : existing.categories || [];
    const winOpt =
      typeof window !== 'undefined'
        ? (window as Window & { __zenovaOptImageMap?: Record<string, string> }).__zenovaOptImageMap
        : undefined;
    const mergedOptImages = {
      ...(existing.optImages || {}),
      ...(winOpt || {}),
      ...(optImages || {}),
    };
    const payload: CachedCatalogSnapshot = {
      products: compactProducts,
      categories: nextCategories,
      optImages: mergedOptImages,
      updatedAt: Date.now(),
    };
    const serialized = JSON.stringify(payload);
    if (serialized.length <= 420000) {
      localStorage.setItem(CATALOG_CACHE_KEY, serialized);
    } else if (compactProducts.length > 25) {
      payload.products = compactProducts.slice(0, 25);
      const smaller = JSON.stringify(payload);
      if (smaller.length <= 420000) {
        localStorage.setItem(CATALOG_CACHE_KEY, smaller);
      }
    }
  } catch {
    // ignore storage quota errors
  }
}

type FastCatalogApiResponse = {
  products?: Array<Record<string, unknown>>;
  categories?: Array<Record<string, unknown>>;
  storeConfig?: Partial<StoreConfig> | null;
  optImages?: Record<string, string>;
};

type FirestoreQueryRow = {
  document?: { name?: string; fields?: Record<string, FirestoreRestValue> };
};

type WindowWithFastConfig = Window & {
  __zenovaFastConfigPromise?: Promise<{ fields?: Record<string, FirestoreRestValue> } | null>;
  __zenovaFastCatalogApiPromise?: Promise<FastCatalogApiResponse | null>;
  __zenovaSnapshotPromise?: Promise<FastCatalogApiResponse | null>;
  __zenovaFastProductsPromise?: Promise<FirestoreQueryRow[] | null>;
  __zenovaFastCategoriesPromise?: Promise<FirestoreQueryRow[] | null>;
  __zenovaOptImageMap?: Record<string, string>;
};

let sharedCatalogApiPromise: Promise<FastCatalogApiResponse | null> | null = null;

async function consumeServerCatalogApi(): Promise<FastCatalogApiResponse | null> {
  if (typeof window === 'undefined') return null;
  const win = window as WindowWithFastConfig;
  if (win.__zenovaFastCatalogApiPromise) {
    return win.__zenovaFastCatalogApiPromise;
  }
  const hasServerApi = Boolean(document.querySelector('meta[name="zenova-api"][content="1"]'));
  if (!hasServerApi) return null;
  if (!sharedCatalogApiPromise) {
    sharedCatalogApiPromise = fetch('/api/public-catalog', { method: 'GET' })
      .then((res) => {
        const ct = res.headers.get('content-type') || '';
        return res.ok && ct.includes('application/json')
          ? (res.json() as Promise<FastCatalogApiResponse>)
          : null;
      })
      .catch(() => null);
  }
  return sharedCatalogApiPromise;
}

export async function fetchStoreConfigFast(): Promise<StoreConfig | null> {
  try {
    const apiData = await consumeServerCatalogApi();
    if (apiData?.storeConfig) {
      const normalized = normalizeStoreConfig(apiData.storeConfig);
      writeCachedStoreConfig(normalized);
      return normalized;
    }

    const win = window as WindowWithFastConfig;
    let json: { fields?: Record<string, FirestoreRestValue> } | null = null;
    if (win.__zenovaFastConfigPromise) {
      json = await win.__zenovaFastConfigPromise;
      delete win.__zenovaFastConfigPromise;
    }
    if (!json) {
      const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        firebaseConfig.projectId
      )}/databases/${encodeURIComponent(
        firebaseConfig.firestoreDatabaseId
      )}/documents/store_config/main`;
      const res = await fetch(endpoint, { method: 'GET' });
      if (!res.ok) return null;
      json = (await res.json()) as { fields?: Record<string, FirestoreRestValue> };
    }
    if (!json?.fields) return null;
    const raw = decodeFirestoreRestFields(json.fields) as Partial<StoreConfig>;
    const normalized = normalizeStoreConfig(raw);
    writeCachedStoreConfig(normalized);
    return normalized;
  } catch {
    return null;
  }
}

function normalizeFastAssetUrl(raw: unknown): string {
  const clean = typeof raw === 'string' ? raw.trim() : '';
  if (!clean) return '';
  if (clean.startsWith('./src/assets/')) return `/${clean.slice(2)}`;
  if (clean.startsWith('src/assets/')) return `/${clean}`;
  if (typeof window !== 'undefined' && clean.startsWith('https://')) {
    const mapped = (window as Window & { __zenovaOptImageMap?: Record<string, string> })
      .__zenovaOptImageMap?.[clean];
    if (mapped && mapped.startsWith('/assets/opt/')) {
      return mapped;
    }
  }
  return clean;
}

function mapRawCatalogPayload(payload: FastCatalogApiResponse): {
  products: Product[];
  categories: CategoryRecord[];
  storeConfig: StoreConfig | null;
} {
  if (payload.optImages) {
    hydrateOptImageMap(payload.optImages);
  }
  const products: Product[] = (payload.products || [])
    .map((raw) => {
      const id = String(raw.id || '');
      const title = String(raw.title || '');
      return {
        ...(raw as unknown as Product),
        rating: resolveHealthyRating(raw.rating),
        reviewCount: resolveHealthyReviewCount(id || title, raw.reviewCount),
        imageUrl: normalizeFastAssetUrl(raw.imageUrl),
        gallery: Array.isArray(raw.gallery)
          ? raw.gallery.map((g) => normalizeFastAssetUrl(g))
          : [],
      };
    })
    .filter((p) => Boolean(p.id && p.title) && p.isActive !== false);

  const categories: CategoryRecord[] = (payload.categories || [])
    .map((raw) => {
      const rawSubs = Array.isArray(raw.subcategories) ? raw.subcategories : [];
      return {
        ...(raw as unknown as CategoryRecord),
        imageUrl: normalizeFastAssetUrl(raw.imageUrl),
        subcategories: rawSubs.map((s) => {
          const subObj = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
          return {
            name: String(subObj.name || ''),
            accent: String(subObj.accent || '#FB7701'),
            imageUrl: normalizeFastAssetUrl(subObj.imageUrl),
            imageLocked: Boolean(subObj.imageLocked),
          };
        }),
      };
    })
    .filter((c) => Boolean(c.id && c.name))
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  const storeConfig = payload.storeConfig ? normalizeStoreConfig(payload.storeConfig) : null;
  return { products, categories, storeConfig };
}

export async function fetchCatalogSnapshotFast(): Promise<{
  products: Product[];
  categories: CategoryRecord[];
  storeConfig: StoreConfig | null;
} | null> {
  try {
    if (typeof window === 'undefined') return null;
    const hasServerApi = Boolean(document.querySelector('meta[name="zenova-api"][content="1"]'));
    if (hasServerApi) return null;

    const win = window as WindowWithFastConfig;
    const snap = win.__zenovaSnapshotPromise
      ? await win.__zenovaSnapshotPromise
      : await fetch('./catalog-snapshot.json', { method: 'GET', cache: 'no-cache' })
          .then((res) => {
            const ct = res.headers.get('content-type') || '';
            return res.ok && ct.includes('application/json')
              ? (res.json() as Promise<FastCatalogApiResponse>)
              : null;
          })
          .catch(() => null);

    if (!snap || (!Array.isArray(snap.products) && !Array.isArray(snap.categories))) {
      return null;
    }

    const mapped = mapRawCatalogPayload(snap);
    if (mapped.storeConfig) {
      writeCachedStoreConfig(mapped.storeConfig);
    }
    if (mapped.products.length > 0 || mapped.categories.length > 0) {
      writeCachedCatalogFast(mapped.products, mapped.categories, snap.optImages);
    }
    return mapped;
  } catch {
    return null;
  }
}

export async function fetchPublicCatalogFast(): Promise<{
  products: Product[];
  categories: CategoryRecord[];
} | null> {
  try {
    const apiData = await consumeServerCatalogApi();
    if (apiData && (Array.isArray(apiData.products) || Array.isArray(apiData.categories))) {
      const mapped = mapRawCatalogPayload(apiData);
      writeCachedCatalogFast(mapped.products, mapped.categories);
      return { products: mapped.products, categories: mapped.categories };
    }

    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents:runQuery`;

    const runCollectionQuery = async (collectionId: string, limitNum: number) => {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId }],
            limit: limitNum,
          },
        }),
      });
      if (!res.ok) return null;
      return (await res.json()) as FirestoreQueryRow[];
    };

    const win = window as WindowWithFastConfig;
    const prodPromise = win.__zenovaFastProductsPromise || runCollectionQuery('products', 120);
    const catPromise = win.__zenovaFastCategoriesPromise || runCollectionQuery('categories', 80);
    delete win.__zenovaFastProductsPromise;
    delete win.__zenovaFastCategoriesPromise;

    const [prodRows, catRows] = await Promise.all([prodPromise, catPromise]);

    if (!prodRows && !catRows) return null;

    const products: Product[] = (prodRows || [])
      .filter((row) => Boolean(row.document?.name && row.document?.fields))
      .map((row) => {
        const docId = String(row.document!.name!).split('/').pop() || '';
        const raw = decodeFirestoreRestFields(row.document!.fields) as Record<string, unknown>;
        return {
          ...(raw as unknown as Omit<Product, 'id'>),
          id: docId,
          rating: resolveHealthyRating(raw.rating),
          reviewCount: resolveHealthyReviewCount(docId || String(raw.title || ''), raw.reviewCount),
          imageUrl: normalizeFastAssetUrl(raw.imageUrl),
          gallery: Array.isArray(raw.gallery)
            ? raw.gallery.map((g) => normalizeFastAssetUrl(g))
            : [],
        };
      })
      .filter((p) => Boolean(p.id && p.title) && p.isActive !== false);

    const categories: CategoryRecord[] = (catRows || [])
      .filter((row) => Boolean(row.document?.name && row.document?.fields))
      .map((row) => {
        const docId = String(row.document!.name!).split('/').pop() || '';
        const raw = decodeFirestoreRestFields(row.document!.fields) as Record<string, unknown>;
        const rawSubs = Array.isArray(raw.subcategories) ? raw.subcategories : [];
        return {
          ...(raw as unknown as Omit<CategoryRecord, 'id'>),
          id: docId,
          imageUrl: normalizeFastAssetUrl(raw.imageUrl),
          subcategories: rawSubs.map((s) => {
            const subObj = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
            return {
              name: String(subObj.name || ''),
              accent: String(subObj.accent || '#FB7701'),
              imageUrl: normalizeFastAssetUrl(subObj.imageUrl),
              imageLocked: Boolean(subObj.imageLocked),
            };
          }),
        };
      })
      .filter((c) => Boolean(c.id && c.name))
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

    writeCachedCatalogFast(products, categories);
    return { products, categories };
  } catch {
    return null;
  }
}

export async function fetchSingleProductFast(productId: string): Promise<Product | null> {
  const cleanId = productId.trim();
  if (!cleanId) return null;
  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${encodeURIComponent(
      firebaseConfig.firestoreDatabaseId
    )}/documents/products/${encodeURIComponent(cleanId)}`;
    const res = await fetch(endpoint, { method: 'GET' });
    if (!res.ok) return null;
    const doc = (await res.json()) as {
      name?: string;
      fields?: Record<string, FirestoreRestValue>;
    };
    if (!doc.fields) return null;
    const raw = decodeFirestoreRestFields(doc.fields) as Record<string, unknown>;
    const docId = String(doc.name || cleanId).split('/').pop() || cleanId;
    const product: Product = {
      ...(raw as unknown as Omit<Product, 'id'>),
      id: docId,
      rating: resolveHealthyRating(raw.rating),
      reviewCount: resolveHealthyReviewCount(docId || String(raw.title || ''), raw.reviewCount),
      imageUrl: normalizeFastAssetUrl(raw.imageUrl),
      gallery: Array.isArray(raw.gallery)
        ? raw.gallery.map((g) => normalizeFastAssetUrl(g))
        : [],
    };
    if (!product.id || !product.title || product.isActive === false) return null;
    return product;
  } catch {
    return null;
  }
}
