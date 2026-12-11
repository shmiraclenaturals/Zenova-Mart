import { getCategoryDefaultImage, MEGA_CATEGORIES } from '../data/catalog';
import { CategoryGroup, StockStatus, SubCategoryItem } from '../types';

export interface MarkazPricingOptions {
  profitMode: 'none' | 'fixed_pkr' | 'percent';
  profitValue: number;
  defaultDiscountPercent?: number;
  defaultCategory?: string;
}

export interface ParsedMarkazCategory {
  tempId: string;
  selected: boolean;
  name: string;
  imageUrl: string;
  subcategories: SubCategoryItem[];
  existsInStore: boolean;
  missingSubcategoriesCount: number;
  sortOrder: number;
}

export interface ParsedMarkazProduct {
  tempId: string;
  selected: boolean;
  title: string;
  brand: string;
  sku: string;
  category: string;
  subcategory: string;
  description: string;
  costPricePkr: number;
  pricePkr: number;
  originalPricePkr: number;
  discountPercent: number;
  stock: number;
  stockStatus: StockStatus;
  isAvailable: boolean;
  imageUrl: string;
  gallery: string[];
  colors: string[];
  specs: Record<string, string>;
  badgeText: string;
  isActive: boolean;
}

export interface MarkazParseSummary {
  items: ParsedMarkazProduct[];
  categories: ParsedMarkazCategory[];
  skippedCount: number;
  warnings: string[];
  detectedFormat: string;
}

const MAX_MARKAZ_FILE_BYTES = 20 * 1024 * 1024;
const MAX_MARKAZ_IMPORT_ITEMS = 500;
const DISALLOWED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function hasUnsafeKeys(val: unknown, depth = 0): boolean {
  if (depth > 14 || val === null || typeof val !== 'object') return false;
  if (Array.isArray(val)) {
    return val.some((item) => hasUnsafeKeys(item, depth + 1));
  }
  for (const key of Object.keys(val as Record<string, unknown>)) {
    if (DISALLOWED_KEYS.has(key) || key.startsWith('$')) {
      return true;
    }
    if (hasUnsafeKeys((val as Record<string, unknown>)[key], depth + 1)) {
      return true;
    }
  }
  return false;
}

function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function parseNumericPrice(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(0, Math.round(raw));
  }
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/,/g, '').match(/\d+(?:\.\d+)?/);
    if (cleaned) {
      const n = Number(cleaned[0]);
      if (Number.isFinite(n)) return Math.max(0, Math.round(n));
    }
  }
  return 0;
}

function firstNonEmptyString(obj: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return '';
}

function firstPositiveNumber(obj: Record<string, unknown>, keys: string[]): number {
  for (const key of keys) {
    if (key in obj) {
      const n = parseNumericPrice(obj[key]);
      if (n > 0) return n;
    }
  }
  return 0;
}

function normalizeCandidateImageUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (trimmed.length < 5 || trimmed.length > 245000) return '';
  if (/^https?:\/\/.+/i.test(trimmed)) return trimmed;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) return trimmed;
  if (/^(\/assets\/|\.\/assets\/|\/src\/assets\/|\.\/src\/assets\/).+/i.test(trimmed)) {
    return trimmed.startsWith('./') ? `/${trimmed.slice(2)}` : trimmed;
  }
  return '';
}

function extractImagesFromRecord(obj: Record<string, unknown>): string[] {
  const collected: string[] = [];
  const pushUrl = (candidate: unknown) => {
    if (typeof candidate === 'string') {
      const norm = normalizeCandidateImageUrl(candidate);
      if (norm && !collected.includes(norm)) {
        collected.push(norm);
      }
      return;
    }
    if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
      const rec = candidate as Record<string, unknown>;
      const nested =
        rec.url ?? rec.src ?? rec.image_url ?? rec.imageUrl ?? rec.image ?? rec.link ?? rec.path;
      const norm = normalizeCandidateImageUrl(nested);
      if (norm && !collected.includes(norm)) {
        collected.push(norm);
      }
    }
  };

  for (const singleKey of [
    'imageUrl',
    'image_url',
    'image',
    'thumbnail',
    'cover',
    'cover_image',
    'main_image',
    'featured_image',
    'photo',
    'img',
  ]) {
    pushUrl(obj[singleKey]);
  }

  for (const listKey of [
    'gallery',
    'images',
    'product_images',
    'media',
    'photos',
    'image_urls',
    'pictures',
  ]) {
    const val = obj[listKey];
    if (Array.isArray(val)) {
      val.forEach(pushUrl);
    } else if (typeof val === 'string') {
      val.split(/[,\n|]/).forEach((part) => pushUrl(part));
    }
  }

  if (Array.isArray(obj.variants)) {
    for (const v of obj.variants) {
      if (v && typeof v === 'object') {
        const vr = v as Record<string, unknown>;
        pushUrl(vr.image ?? vr.imageUrl ?? vr.image_url ?? vr.thumbnail);
      }
    }
  }

  return collected.slice(0, 6);
}

function extractColorsFromRecord(obj: Record<string, unknown>): string[] {
  const seen = new Set<string>();
  const colors: string[] = [];
  const addColor = (raw: unknown) => {
    if (typeof raw !== 'string') return;
    raw
      .split(/[,/|]/)
      .map((c) => c.trim().slice(0, 40))
      .filter((c) => c.length >= 1)
      .forEach((c) => {
        const lower = c.toLowerCase();
        if (!seen.has(lower) && colors.length < 12) {
          seen.add(lower);
          colors.push(c);
        }
      });
  };

  addColor(obj.color);
  if (Array.isArray(obj.colors)) {
    obj.colors.forEach((item) => {
      if (typeof item === 'string') addColor(item);
      else if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        addColor(rec.name ?? rec.color ?? rec.label ?? rec.title);
      }
    });
  } else if (typeof obj.colors === 'string') {
    addColor(obj.colors);
  }

  if (Array.isArray(obj.variants)) {
    obj.variants.forEach((v) => {
      if (v && typeof v === 'object') {
        const rec = v as Record<string, unknown>;
        addColor(rec.color ?? rec.colour);
      }
    });
  }

  if (colors.length === 0) {
    colors.push('Standard');
  }
  return colors;
}

function resolveStoreCategory(
  rawCategory: string,
  rawSubcategory: string,
  title: string,
  storeCategories: CategoryGroup[],
  defaultCategoryOverride?: string
): { category: string; subcategory: string } {
  const pool = storeCategories.length > 0 ? storeCategories : MEGA_CATEGORIES;
  const pickFallbackSub = (cat: CategoryGroup): string =>
    cat.subcategories[0]?.name || cat.name;

  if (defaultCategoryOverride && defaultCategoryOverride !== 'AUTO') {
    const matchedOverride = pool.find(
      (c) => c.name.toLowerCase() === defaultCategoryOverride.toLowerCase()
    );
    if (matchedOverride) {
      return {
        category: matchedOverride.name.slice(0, 80),
        subcategory: (rawSubcategory || pickFallbackSub(matchedOverride)).slice(0, 80),
      };
    }
    return {
      category: defaultCategoryOverride.slice(0, 80),
      subcategory: (rawSubcategory || defaultCategoryOverride).slice(0, 80),
    };
  }

  const candidate = (rawCategory || '').trim();
  if (candidate) {
    const exact = pool.find((c) => c.name.toLowerCase() === candidate.toLowerCase());
    if (exact) {
      return {
        category: exact.name.slice(0, 80),
        subcategory: (rawSubcategory || pickFallbackSub(exact)).slice(0, 80),
      };
    }
    const partial = pool.find(
      (c) =>
        c.name.toLowerCase().includes(candidate.toLowerCase()) ||
        candidate.toLowerCase().includes(c.name.toLowerCase())
    );
    if (partial) {
      return {
        category: partial.name.slice(0, 80),
        subcategory: (rawSubcategory || pickFallbackSub(partial)).slice(0, 80),
      };
    }
  }

  const combinedText = `${candidate} ${rawSubcategory} ${title}`.toLowerCase();
  const rules: Array<[RegExp, string]> = [
    [/(makeup|cosmetic|lipstick|serum|cream|lotion|facial|mascara|foundation|hair dryer|trimmer)/, 'Cosmetics'],
    [/(perfume|attar|fragrance|body spray|mist)/, 'Perfumes'],
    [/(earbud|airpod|headphone|smart watch|charger|power bank|cable|tripod|ring light|speaker|handsfree|phone cover)/, 'Electronic Accessories'],
    [/(electronics|gadget|lamp|projector|massager|fan|camera)/, 'Electronics'],
    [/(kitchen|bottle|flask|chopper|blender|cookware|plate|spoon|mug|utensil|lunch box)/, 'Kitchenware'],
    [/(bedsheet|bed sheet|pillow|blanket|comforter|razai|quilt)/, 'Bedding'],
    [/(clock|decor|wall art|vase|plant|rug|curtain|lighting)/, 'Home Decor'],
    [/(shoe|sneaker|sandal|slipper|khussa|heel|chappal|loafer|boot)/, 'Shoes'],
    [/(handbag|clutch|tote|shoulder bag|purse)/, "Women's Handbags"],
    [/(backpack|luggage|travel bag|duffel|crossbody|laptop bag)/, 'Bags'],
    [/(necklace|ring|bracelet|earring|bangle|jewel|jhumka|set)/, 'Jewellery'],
    [/(watch|wallet|belt|sunglass|cap|scarf)/, 'Fashion Accessories'],
    [/(unstitched|lawn|lawn suit|3 piece|2 piece).*?(women|ladies|girl)/, "Women's Unstitched"],
    [/(kurti|maxi|abaya|frock|suit|dress|stitched).*?(women|ladies|girl)/, "Women's Stitched"],
    [/(t-shirt|shirt|hoodie|trouser|tracksuit|kurta|waistcoat|jacket).*?(men|boy|gents)/, "Men's Stitched"],
    [/(men|gents).*?(unstitched|wash and wear|boski|cotton|khaddar)/, "Men's Unstitched"],
    [/(baby|kid|toy|diaper|feeder|child)/, 'Mother & Baby'],
    [/(bike|motorcycle|car |auto|helmet|dashboard)/, 'Auto & Bike Accessories'],
    [/(prayer|tasbeeh|janamaz|quran|islamic)/, 'Islamic Accessories'],
  ];

  for (const [regex, catName] of rules) {
    if (regex.test(combinedText)) {
      const matched = pool.find((c) => c.name.toLowerCase() === catName.toLowerCase());
      if (matched) {
        return {
          category: matched.name.slice(0, 80),
          subcategory: (rawSubcategory || pickFallbackSub(matched)).slice(0, 80),
        };
      }
      return {
        category: catName.slice(0, 80),
        subcategory: (rawSubcategory || catName).slice(0, 80),
      };
    }
  }

  const fallback = pool.find((c) => c.name.toLowerCase() === 'home essentials') || pool[0];
  return {
    category: (candidate.length >= 2 ? candidate : fallback?.name || 'Home Essentials').slice(0, 80),
    subcategory: (rawSubcategory || (fallback ? pickFallbackSub(fallback) : 'General')).slice(0, 80),
  };
}

function extractRawProductArray(parsed: unknown): {
  rawItems: Record<string, unknown>[];
  detectedFormat: string;
} {
  if (Array.isArray(parsed)) {
    return {
      rawItems: parsed.filter(
        (x): x is Record<string, unknown> => Boolean(x && typeof x === 'object' && !Array.isArray(x))
      ),
      detectedFormat: 'Markaz Product List (JSON Array)',
    };
  }

  if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (obj.format === 'zenova-mart-backup' && Array.isArray(obj.products)) {
      return {
        rawItems: obj.products.filter(
          (x): x is Record<string, unknown> => Boolean(x && typeof x === 'object' && !Array.isArray(x))
        ),
        detectedFormat: 'Zenova Catalog JSON',
      };
    }

    const containerKeys = ['products', 'items', 'data', 'results', 'catalog', 'list', 'records'];
    for (const k of containerKeys) {
      const candidate = obj[k];
      if (Array.isArray(candidate)) {
        return {
          rawItems: candidate.filter(
            (x): x is Record<string, unknown> =>
              Boolean(x && typeof x === 'object' && !Array.isArray(x))
          ),
          detectedFormat: `Markaz Export (${k}[])`,
        };
      }
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        const nested = candidate as Record<string, unknown>;
        for (const subKey of containerKeys) {
          if (Array.isArray(nested[subKey])) {
            return {
              rawItems: (nested[subKey] as unknown[]).filter(
                (x): x is Record<string, unknown> =>
                  Boolean(x && typeof x === 'object' && !Array.isArray(x))
              ),
              detectedFormat: `Markaz Nested Export (${k}.${subKey}[])`,
            };
          }
        }
        // Single product wrapped inside { data: { title/name... } }
        if (
          typeof nested.title === 'string' ||
          typeof nested.name === 'string' ||
          typeof nested.product_name === 'string'
        ) {
          return {
            rawItems: [nested],
            detectedFormat: `Markaz Single Product (${k})`,
          };
        }
      }
    }

    // Single product at JSON root
    if (
      typeof obj.title === 'string' ||
      typeof obj.name === 'string' ||
      typeof obj.product_name === 'string' ||
      typeof obj.productName === 'string' ||
      typeof obj.heading === 'string'
    ) {
      return {
        rawItems: [obj],
        detectedFormat: 'Markaz Single Product JSON',
      };
    }
  }

  return { rawItems: [], detectedFormat: 'Unknown' };
}

export function computeMarkazFinalPrice(
  costPricePkr: number,
  options: MarkazPricingOptions
): number {
  const base = Math.max(1, Math.round(costPricePkr));
  if (options.profitMode === 'fixed_pkr') {
    return Math.min(10000000, Math.max(1, Math.round(base + Math.max(0, options.profitValue))));
  }
  if (options.profitMode === 'percent') {
    const pct = Math.max(0, Math.min(500, options.profitValue));
    return Math.min(10000000, Math.max(1, Math.round(base * (1 + pct / 100))));
  }
  return Math.min(10000000, base);
}

function extractRawCategoriesArray(parsed: unknown): Record<string, unknown>[] {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return [];
  const obj = parsed as Record<string, unknown>;
  const candidates: unknown[] = [obj.categories];
  if (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)) {
    candidates.push((obj.data as Record<string, unknown>).categories);
  }
  for (const cand of candidates) {
    if (Array.isArray(cand)) {
      return cand.filter(
        (x): x is Record<string, unknown> => Boolean(x && typeof x === 'object' && !Array.isArray(x))
      );
    }
  }
  return [];
}

function buildParsedCategories(
  rawCategories: Record<string, unknown>[],
  parsedProducts: ParsedMarkazProduct[],
  storeCategories: CategoryGroup[]
): ParsedMarkazCategory[] {
  const existingByLower = new Map<string, CategoryGroup>();
  storeCategories.forEach((cat) => {
    const key = cat.name.trim().toLowerCase();
    if (key) existingByLower.set(key, cat);
  });

  const acc = new Map<
    string,
    {
      name: string;
      imageUrl: string;
      subcategories: Map<string, SubCategoryItem>;
      sortOrder: number;
    }
  >();

  const ensureEntry = (rawName: string, imgCandidate?: string, sortOrderHint?: number) => {
    const cleanName = stripHtmlTags(rawName).slice(0, 80);
    if (cleanName.length < 2) return null;
    const key = cleanName.toLowerCase();
    let entry = acc.get(key);
    if (!entry) {
      const storeMatch = existingByLower.get(key);
      entry = {
        name: storeMatch ? storeMatch.name : cleanName,
        imageUrl:
          normalizeCandidateImageUrl(imgCandidate) ||
          storeMatch?.imageUrl ||
          getCategoryDefaultImage(cleanName),
        subcategories: new Map<string, SubCategoryItem>(),
        sortOrder:
          typeof sortOrderHint === 'number' && Number.isFinite(sortOrderHint)
            ? Math.max(0, Math.min(1000, Math.round(sortOrderHint)))
            : storeMatch?.sortOrder ?? storeCategories.length + acc.size,
      };
      acc.set(key, entry);
    }
    return entry;
  };

  const addSubToEntry = (
    entry: NonNullable<ReturnType<typeof ensureEntry>>,
    subNameRaw: string,
    subImgRaw?: unknown,
    accentRaw?: unknown
  ) => {
    const subName = stripHtmlTags(subNameRaw).slice(0, 60);
    if (!subName || entry.subcategories.size >= 30) return;
    const subKey = subName.toLowerCase();
    if (!entry.subcategories.has(subKey)) {
      const safeImg = normalizeCandidateImageUrl(subImgRaw) || entry.imageUrl;
      entry.subcategories.set(subKey, {
        name: subName,
        accent: typeof accentRaw === 'string' && accentRaw.trim() ? accentRaw.trim().slice(0, 24) : '#FB7701',
        imageUrl: safeImg,
        imageLocked: false,
      });
    }
  };

  // 1. Explicit categories array in JSON
  rawCategories.forEach((rec, idx) => {
    const rawName = firstNonEmptyString(rec, ['name', 'title', 'category', 'category_name']);
    const rawImg =
      normalizeCandidateImageUrl(rec.imageUrl ?? rec.image_url ?? rec.image ?? rec.cover ?? rec.thumbnail) || '';
    const entry = ensureEntry(
      rawName,
      rawImg,
      typeof rec.sortOrder === 'number' ? rec.sortOrder : idx
    );
    if (!entry) return;

    const rawSubs = rec.subcategories ?? rec.sub_categories ?? rec.children;
    if (Array.isArray(rawSubs)) {
      rawSubs.forEach((s) => {
        if (typeof s === 'string') {
          addSubToEntry(entry, s);
        } else if (s && typeof s === 'object' && !Array.isArray(s)) {
          const sr = s as Record<string, unknown>;
          const sName = firstNonEmptyString(sr, ['name', 'title', 'label']);
          addSubToEntry(entry, sName, sr.imageUrl ?? sr.image_url ?? sr.image, sr.accent);
        }
      });
    }
  });

  // 2. Categories & subcategories inferred from parsed products
  parsedProducts.forEach((prod) => {
    const entry = ensureEntry(prod.category, prod.imageUrl);
    if (!entry) return;
    if (prod.subcategory && prod.subcategory.toLowerCase() !== prod.category.toLowerCase()) {
      addSubToEntry(entry, prod.subcategory, prod.imageUrl);
    }
  });

  const result: ParsedMarkazCategory[] = [];
  let idx = 0;
  acc.forEach((entry, key) => {
    const existingStoreCat = existingByLower.get(key);
    const existsInStore = Boolean(existingStoreCat && !existingStoreCat.isSeedFallback);
    const existingSubNames = new Set(
      (existingStoreCat?.subcategories || []).map((s) => s.name.trim().toLowerCase())
    );
    const subsArray = Array.from(entry.subcategories.values());
    const missingSubs = subsArray.filter(
      (s) => !existingSubNames.has(s.name.trim().toLowerCase())
    );

    result.push({
      tempId: `mkz-cat-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      selected: !existsInStore || missingSubs.length > 0,
      name: entry.name,
      imageUrl: entry.imageUrl || getCategoryDefaultImage(entry.name),
      subcategories: subsArray,
      existsInStore,
      missingSubcategoriesCount: missingSubs.length,
      sortOrder: entry.sortOrder,
    });
    idx += 1;
  });

  return result;
}

export function parseMarkazJsonCatalog(
  rawText: string,
  storeCategories: CategoryGroup[],
  options: MarkazPricingOptions
): MarkazParseSummary {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('The uploaded JSON file is empty.');
  }
  if (rawText.length > MAX_MARKAZ_FILE_BYTES) {
    throw new Error('JSON file exceeds 20 MB maximum size limit.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid JSON syntax. Please select a valid .json file from Markaz App.');
  }

  if (hasUnsafeKeys(parsed)) {
    throw new Error('JSON file rejected: contains disallowed or unsafe property keys.');
  }

  const { rawItems, detectedFormat } = extractRawProductArray(parsed);
  const rawCategories = extractRawCategoriesArray(parsed);

  if (rawItems.length === 0 && rawCategories.length === 0) {
    throw new Error(
      'Could not find products or categories in this JSON file. Expected product objects with title/name, price, and images, or a categories array.'
    );
  }

  const warnings: string[] = [];
  let skippedCount = 0;
  const items: ParsedMarkazProduct[] = [];

  const capped = rawItems.slice(0, MAX_MARKAZ_IMPORT_ITEMS);
  if (rawItems.length > MAX_MARKAZ_IMPORT_ITEMS) {
    warnings.push(
      `File contains ${rawItems.length} products. Loaded the first ${MAX_MARKAZ_IMPORT_ITEMS} products for safe batch import.`
    );
  }

  capped.forEach((rec, idx) => {
    const rawTitle = firstNonEmptyString(rec, [
      'title',
      'product_title',
      'name',
      'product_name',
      'productName',
      'item_name',
      'heading',
    ]);
    const title = stripHtmlTags(rawTitle).slice(0, 180);
    if (title.length < 2) {
      skippedCount += 1;
      return;
    }

    const rawDesc = firstNonEmptyString(rec, [
      'description',
      'product_description',
      'details',
      'detail',
      'short_description',
      'summary',
      'specs_text',
    ]);
    const cleanRawDesc = stripHtmlTags(rawDesc);
    const description = (
      cleanRawDesc.length >= 5
        ? cleanRawDesc
        : `${title} — Markaz verified quality item available with nationwide Cash on Delivery.`
    ).slice(0, 2000);

    const brand =
      firstNonEmptyString(rec, [
        'brand',
        'brand_name',
        'supplier_name',
        'supplier',
        'vendor',
        'seller_name',
      ]).slice(0, 60) || 'ZENOVA';

    const rawCategory = firstNonEmptyString(rec, [
      'category',
      'category_name',
      'main_category',
      'department',
    ]);
    const rawSubcategory = firstNonEmptyString(rec, [
      'subcategory',
      'sub_category',
      'subcategory_name',
      'type',
    ]);
    const resolvedCat = resolveStoreCategory(
      rawCategory,
      rawSubcategory,
      title,
      storeCategories,
      options.defaultCategory
    );

    const costPricePkr = Math.max(
      1,
      firstPositiveNumber(rec, [
        'selling_price',
        'sale_price',
        'reseller_price',
        'wholesale_price',
        'markaz_price',
        'pricePkr',
        'price_pkr',
        'price',
        'discounted_price',
        'cost_price',
      ]) || 999
    );

    const pricePkr = computeMarkazFinalPrice(costPricePkr, options);
    const rawOrig = firstPositiveNumber(rec, [
      'originalPricePkr',
      'original_price',
      'mrp',
      'compare_at_price',
      'regular_price',
      'market_price',
      'retail_price',
    ]);
    const fallbackOrig =
      options.defaultDiscountPercent && options.defaultDiscountPercent > 0
        ? Math.round(pricePkr / (1 - Math.min(80, options.defaultDiscountPercent) / 100))
        : Math.round(pricePkr * 1.25);
    const originalPricePkr = Math.min(20000000, Math.max(pricePkr, rawOrig || fallbackOrig));
    const discountPercent =
      originalPricePkr > pricePkr
        ? Math.min(99, Math.round(((originalPricePkr - pricePkr) / originalPricePkr) * 100))
        : 0;

    const rawSku = firstNonEmptyString(rec, [
      'sku',
      'product_code',
      'code',
      'markaz_id',
      'product_id',
      'pid',
      'id',
    ]);
    const cleanSkuToken = rawSku.replace(/[^a-zA-Z0-9_-]/g, '').toUpperCase();
    const sku = (
      cleanSkuToken
        ? cleanSkuToken.startsWith('ZM-') || cleanSkuToken.startsWith('MKZ-')
          ? cleanSkuToken
          : `ZM-${cleanSkuToken}`
        : `ZM-MKZ${String(idx + 1).padStart(3, '0')}`
    ).slice(0, 40);

    const parsedStockVal = parseNumericPrice(
      rec.stock ?? rec.quantity ?? rec.inventory ?? rec.qty ?? rec.available_stock ?? 30
    );
    const explicitOutOfStock = rec.in_stock === false || rec.isAvailable === false;
    const stock = explicitOutOfStock ? 0 : Math.min(1000000, Math.max(0, parsedStockVal || 30));
    const stockStatus: StockStatus =
      stock <= 0 ? 'out_of_stock' : stock <= 10 ? 'low_stock' : 'in_stock';
    const isAvailable = stockStatus !== 'out_of_stock';

    const extractedImages = extractImagesFromRecord(rec);
    const fallbackImg = getCategoryDefaultImage(`${resolvedCat.category} ${title}`);
    const gallery = (extractedImages.length > 0 ? extractedImages : [fallbackImg]).slice(0, 6);
    const imageUrl = gallery[0] || fallbackImg;

    const colors = extractColorsFromRecord(rec);

    const specs: Record<string, string> = {
      Source: 'Markaz Catalog',
      Payment: 'Cash on Delivery Nationwide',
    };
    const rawMaterial = firstNonEmptyString(rec, ['material', 'fabric']);
    if (rawMaterial) specs.Material = rawMaterial.slice(0, 200);
    const rawSizes = Array.isArray(rec.sizes)
      ? rec.sizes.map((s) => String(s)).join(', ')
      : firstNonEmptyString(rec, ['size', 'sizes']);
    if (rawSizes) specs.Sizes = rawSizes.slice(0, 200);
    const rawWeight = firstNonEmptyString(rec, ['weight']);
    if (rawWeight) specs.Weight = rawWeight.slice(0, 200);

    const badgeText =
      firstNonEmptyString(rec, ['badgeText', 'badge', 'tag']).slice(0, 40) || 'Markaz Import';

    items.push({
      tempId: `mkz-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      selected: true,
      title,
      brand,
      sku,
      category: resolvedCat.category,
      subcategory: resolvedCat.subcategory,
      description,
      costPricePkr,
      pricePkr,
      originalPricePkr,
      discountPercent,
      stock,
      stockStatus,
      isAvailable,
      imageUrl,
      gallery,
      colors,
      specs,
      badgeText,
      isActive: true,
    });
  });

  const parsedCategories = buildParsedCategories(rawCategories, items, storeCategories);

  if (items.length === 0 && parsedCategories.length === 0) {
    throw new Error('No valid products or categories found in the uploaded JSON file.');
  }

  return {
    items,
    categories: parsedCategories,
    skippedCount,
    warnings,
    detectedFormat:
      rawItems.length === 0 && parsedCategories.length > 0
        ? 'Markaz Categories Export'
        : detectedFormat,
  };
}

export const SAMPLE_MARKAZ_JSON = JSON.stringify(
  {
    source: 'Markaz App Export',
    categories: [
      {
        name: "Women's Unstitched",
        image: '/assets/categories/womens-unstitched/cover.jpg',
        subcategories: ['Lawn Collection', 'Embroidered 3-Piece'],
      },
      {
        name: 'Electronic Accessories',
        image: '/assets/categories/electronic-accessories/cover.jpg',
        subcategories: ['Wireless Earbuds', 'Fast Chargers'],
      },
    ],
    products: [
      {
        title: 'Markaz Premium 3-Piece Lawn Embroidered Suit',
        sku: 'MKZ-4821',
        brand: 'Zenova Ethnic',
        category: "Women's Unstitched",
        subcategory: 'Lawn Collection',
        selling_price: 2150,
        original_price: 2999,
        stock: 35,
        colors: ['Emerald Green', 'Maroon', 'Navy Blue'],
        description:
          'Soft breathable printed lawn shirt with embroidered neckline, matching trouser, and chiffon dupatta. Quality checked and packed for Cash on Delivery.',
        images: ['/assets/categories/womens-unstitched/cover.jpg'],
      },
      {
        title: 'TWS Pro Wireless Earbuds with LED Charging Display',
        sku: 'MKZ-9014',
        brand: 'Zenova Tech',
        category: 'Electronic Accessories',
        subcategory: 'Wireless Earbuds',
        selling_price: 1650,
        original_price: 2499,
        stock: 50,
        colors: ['Matte Black', 'Pearl White'],
        description:
          'Bluetooth 5.3 stereo wireless earbuds with digital battery case, deep bass sound, and fast Type-C charging.',
        images: ['/assets/categories/electronic-accessories/cover.jpg'],
      },
    ],
  },
  null,
  2
);
