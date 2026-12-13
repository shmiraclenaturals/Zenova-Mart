import { getCategoryDefaultImage, MEGA_CATEGORIES } from '../data/catalog';
import {
  CategoryGroup,
  DEFAULT_PRODUCT_SOLD_COUNT,
  DEFAULT_STORE_CONFIG,
  StockStatus,
  SubCategoryItem,
} from '../types';

export interface MarkazPricingOptions {
  profitMode: 'none' | 'fixed_pkr' | 'percent';
  profitValue: number;
  defaultDiscountPercent?: number;
  defaultCategory?: string;
  storeBrandName?: string;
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
  soldCount: number;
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

function normalizeKeyToken(key: string): string {
  return key.trim().toLowerCase().replace(/[\s_-]+/g, '');
}

function unwrapMongoExtendedValue(val: Record<string, unknown>): unknown {
  const keys = Object.keys(val);
  if (keys.length === 1 && keys[0].startsWith('$')) {
    const inner = val[keys[0]];
    if (typeof inner === 'string' || typeof inner === 'number') {
      return inner;
    }
  }
  return undefined;
}

const EMBEDDED_JSON_CONTAINER_KEYS = new Set([
  'data',
  'd',
  'body',
  'payload',
  'result',
  'response',
  'products',
  'items',
  'categories',
  'catalog',
  'catalogue',
  'list',
  'records',
]);

function tryParseEmbeddedJsonString(raw: string): unknown | undefined {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    try {
      return JSON.parse(stripTrailingJsonCommas(trimmed));
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function sanitizeParsedJsonValue(val: unknown, depth = 0, parentKey = ''): unknown {
  if (depth > 18) return undefined;
  if (typeof val === 'string') {
    const keyTok = normalizeKeyToken(parentKey);
    if (EMBEDDED_JSON_CONTAINER_KEYS.has(keyTok) || depth === 0) {
      const embedded = tryParseEmbeddedJsonString(val);
      if (embedded !== undefined) {
        return sanitizeParsedJsonValue(embedded, depth + 1, parentKey);
      }
    }
    return val;
  }
  if (val === null || typeof val === 'number' || typeof val === 'boolean') {
    return val;
  }
  if (Array.isArray(val)) {
    const arr: unknown[] = [];
    for (const item of val) {
      const clean = sanitizeParsedJsonValue(item, depth + 1, parentKey);
      if (clean !== undefined) arr.push(clean);
    }
    return arr;
  }
  if (typeof val === 'object') {
    const src = val as Record<string, unknown>;
    const mongoScalar = unwrapMongoExtendedValue(src);
    if (mongoScalar !== undefined) return mongoScalar;

    const cleanObj: Record<string, unknown> = Object.create(null);
    for (const key of Object.keys(src)) {
      if (DISALLOWED_KEYS.has(key)) continue;
      const cleanVal = sanitizeParsedJsonValue(src[key], depth + 1, key);
      if (cleanVal !== undefined) {
        cleanObj[key] = cleanVal;
      }
    }
    return cleanObj;
  }
  return undefined;
}

function stripTrailingJsonCommas(text: string): string {
  return text.replace(/,\s*([}\]])/g, '$1');
}

function unwrapJsonTransportWrapper(raw: string): string {
  let text = raw.replace(/^\uFEFF/, '').trim();
  // Strip markdown code fences (```json ... ``` or ``` ... ```)
  const fenceMatch = text.match(/^```(?:json|json5|jsonl|ndjson|txt)?\s*\r?\n([\s\S]*?)\r?\n```\s*$/i);
  if (fenceMatch) {
    text = fenceMatch[1].trim();
  }
  // Strip trailing semicolon from JS/JSONP payloads
  if (text.endsWith(';') && !text.endsWith('";')) {
    text = text.slice(0, -1).trim();
  }
  // Strip simple JS variable assignment: e.g. `window.__DATA__ = {...}` or `export default {...}`
  const assignMatch = text.match(/^(?:(?:const|let|var)\s+[a-zA-Z0-9_$]+\s*=|window\.[a-zA-Z0-9_$.]+\s*=|export\s+default\s+)\s*([\s\S]+)$/);
  if (assignMatch && (assignMatch[1].trim().startsWith('{') || assignMatch[1].trim().startsWith('['))) {
    text = assignMatch[1].trim();
  }
  // Strip JSONP function wrapper: e.g. `callback({...})`
  const jsonpMatch = text.match(/^[a-zA-Z_$][a-zA-Z0-9_$.]*\s*\(\s*([\[{][\s\S]*[\]}])\s*\)\s*;?$/);
  if (jsonpMatch) {
    text = jsonpMatch[1].trim();
  }
  return text;
}

function detectCsvDelimiter(rawText: string): string {
  const firstLine = rawText.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0] || '';
  let inQuotes = false;
  let commas = 0;
  let semicolons = 0;
  let tabs = 0;
  for (let i = 0; i < firstLine.length; i += 1) {
    const ch = firstLine[i];
    if (ch === '"') {
      if (inQuotes && firstLine[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes) {
      if (ch === ',') commas += 1;
      else if (ch === ';') semicolons += 1;
      else if (ch === '\t') tabs += 1;
    }
  }
  if (tabs >= commas && tabs >= semicolons && tabs >= 1) return '\t';
  if (semicolons > commas && semicolons >= 1) return ';';
  return ',';
}

function parseCsvMatrix(rawText: string, delimiter: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(cell);
      if (row.some((c) => c.trim().length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      if (row.some((c) => c.trim().length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell);
  if (row.some((c) => c.trim().length > 0)) rows.push(row);
  return rows;
}

function splitImageListString(raw: string): string[] {
  return raw
    .split(/(?:,\s*(?=https?:\/\/|\/assets|\/src\/assets|data:image)|[\n|])/)
    .map((p) => p.trim())
    .filter(Boolean);
}

function parseWooCommerceAttributeFields(row: Record<string, unknown>): {
  colors: string[];
  sizes: string[];
  extraSpecs: Record<string, string>;
} {
  const colors: string[] = [];
  const sizes: string[] = [];
  const extraSpecs: Record<string, string> = {};
  const seenColors = new Set<string>();
  const seenSizes = new Set<string>();

  const pushColor = (val: string) => {
    const clean = val.trim().slice(0, 40);
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seenColors.has(key) && colors.length < 12) {
      seenColors.add(key);
      colors.push(clean);
    }
  };

  const pushSize = (val: string) => {
    const clean = val.trim().slice(0, 40);
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seenSizes.has(key) && sizes.length < 24) {
      seenSizes.add(key);
      sizes.push(clean);
    }
  };

  for (let n = 1; n <= 6; n += 1) {
    const attrNameRaw = String(
      row[`Attribute ${n} name`] ?? row[`attribute_${n}_name`] ?? ''
    ).trim();
    const attrValsRaw = String(
      row[`Attribute ${n} value(s)`] ??
        row[`Attribute ${n} values`] ??
        row[`attribute_${n}_values`] ??
        ''
    ).trim();
    if (!attrNameRaw || !attrValsRaw) continue;

    const attrNameLower = attrNameRaw.toLowerCase();
    const parts = attrValsRaw
      .split(/[,|]/)
      .map((s) => s.trim())
      .filter(Boolean);

    // Handle composite attribute names like "Suitable for height-Color" -> "100cm-Red"
    const hyphenNames = attrNameRaw.split('-').map((s) => s.trim().toLowerCase());
    const colorSubIdx = hyphenNames.findIndex((p) => p === 'color' || p === 'colour');
    if (hyphenNames.length > 1 && colorSubIdx !== -1) {
      parts.forEach((token) => {
        const segs = token.split('-').map((s) => s.trim());
        if (segs.length >= hyphenNames.length) {
          const colorVal = segs.slice(colorSubIdx).join(' ').trim();
          pushColor(colorVal);
          const otherSeg = segs.filter((_, idx) => idx < colorSubIdx).join(' ').trim();
          if (otherSeg) pushSize(otherSeg);
        } else {
          pushColor(token);
        }
      });
      continue;
    }

    if (attrNameLower.includes('color') || attrNameLower.includes('colour')) {
      parts.forEach(pushColor);
    } else if (
      attrNameLower.includes('size') ||
      attrNameLower.includes('age') ||
      attrNameLower.includes('height')
    ) {
      parts.forEach(pushSize);
    } else {
      const uniqueVals = Array.from(new Set(parts)).join(', ');
      if (uniqueVals) extraSpecs[attrNameRaw.slice(0, 40)] = uniqueVals.slice(0, 180);
    }
  }

  return { colors, sizes, extraSpecs };
}

function parseDelimitedCatalogPayload(rawText: string): unknown | null {
  const delimiter = detectCsvDelimiter(rawText);
  const matrix = parseCsvMatrix(rawText, delimiter);
  if (matrix.length < 2) return null;

  const headers = matrix[0].map((h) => h.trim());
  if (headers.filter(Boolean).length < 2) return null;

  const headerTokens = headers.map((h) => normalizeKeyToken(h));
  const looksLikeCatalogHeaders = headerTokens.some((tok) =>
    [
      'name',
      'title',
      'productname',
      'producttitle',
      'sku',
      'regularprice',
      'saleprice',
      'price',
      'sellingprice',
      'categories',
      'category',
      'images',
      'image',
    ].includes(tok)
  );
  if (!looksLikeCatalogHeaders) return null;

  const rawRows: Record<string, unknown>[] = [];
  for (let r = 1; r < matrix.length; r += 1) {
    const cells = matrix[r];
    const obj: Record<string, unknown> = Object.create(null);
    let nonEmpty = 0;
    headers.forEach((h, idx) => {
      if (!h) return;
      const val = (cells[idx] ?? '').trim();
      if (val !== '') {
        obj[h] = val;
        nonEmpty += 1;
      }
    });
    if (nonEmpty > 0) rawRows.push(obj);
  }
  if (rawRows.length === 0) return null;

  // Detect WooCommerce CSV format (`Type`: simple | variable | variation, `Parent`, `SKU`, `Categories`: `A > B`)
  const hasWooType = headerTokens.includes('type');
  const hasWooParent = headerTokens.includes('parent');

  if (!hasWooType && !hasWooParent) {
    const categoryRecords: Array<{ name: string; subcategories?: string[]; image?: string }> = [];
    const seenCats = new Map<string, { name: string; subcategories: Set<string>; image?: string }>();
    const normalizedRows = rawRows.map((row) => {
      const rec: Record<string, unknown> = { ...row };
      const rawCat = String(row.Categories ?? row.Category ?? row.categories ?? row.category ?? '').trim();
      if (rawCat) {
        const firstPath = rawCat.split(',')[0].trim();
        const segs = firstPath.split('>').map((s) => s.trim()).filter(Boolean);
        if (segs.length >= 1) {
          rec.category = segs[0];
          if (segs.length >= 2) rec.subcategory = segs.slice(1).join(' / ');
          const key = segs[0].toLowerCase();
          if (!seenCats.has(key)) {
            seenCats.set(key, { name: segs[0], subcategories: new Set<string>() });
          }
          if (segs.length >= 2) {
            seenCats.get(key)!.subcategories.add(segs.slice(1).join(' / '));
          }
        }
      }
      return rec;
    });
    seenCats.forEach((entry) => {
      categoryRecords.push({
        name: entry.name,
        subcategories: Array.from(entry.subcategories),
      });
    });
    return {
      format: 'markaz-csv-catalog',
      source: 'Markaz CSV Catalog',
      categories: categoryRecords,
      products: normalizedRows,
    };
  }

  const variationsByParent = new Map<string, Record<string, unknown>[]>();
  const parentRows: Record<string, unknown>[] = [];
  const parentSkuSet = new Set<string>();

  rawRows.forEach((row) => {
    const rowType = String(row.Type ?? row.type ?? 'simple').trim().toLowerCase();
    const rowSku = String(row.SKU ?? row.sku ?? '').trim().toUpperCase();
    const parentSku = String(row.Parent ?? row.parent ?? '').trim().toUpperCase();

    if (rowType === 'variation' && parentSku) {
      const list = variationsByParent.get(parentSku) || [];
      list.push(row);
      variationsByParent.set(parentSku, list);
      return;
    }

    if (rowSku) {
      if (parentSkuSet.has(rowSku)) return; // deduplicate identical SKU exports
      parentSkuSet.add(rowSku);
    }
    parentRows.push(row);
  });

  // Include orphan variations (when parent variable row was omitted)
  variationsByParent.forEach((children, parentSku) => {
    if (!parentSkuSet.has(parentSku) && children.length > 0) {
      parentRows.push({
        ...children[0],
        Type: 'variable',
        SKU: parentSku,
        Name:
          children[0].Name ||
          children[0].name ||
          `Markaz Product ${parentSku}`,
      });
      parentSkuSet.add(parentSku);
    }
  });

  const categoryMap = new Map<string, { name: string; subcategories: Set<string>; image?: string }>();
  const products: Record<string, unknown>[] = [];

  for (const row of parentRows) {
    const rowSku = String(row.SKU ?? row.sku ?? '').trim().toUpperCase();
    const childVariations = rowSku ? variationsByParent.get(rowSku) || [] : [];

    // Aggregate prices from parent + child variations
    const saleCandidates: number[] = [];
    const regularCandidates: number[] = [];
    const inspectPriceRow = (r: Record<string, unknown>) => {
      const saleNum = parseNumericPrice(r['Sale price'] ?? r.sale_price ?? r.salePrice);
      const regNum = parseNumericPrice(
        r['Regular price'] ?? r.regular_price ?? r.regularPrice ?? r.Price ?? r.price
      );
      if (saleNum > 0) saleCandidates.push(saleNum);
      if (regNum > 0) regularCandidates.push(regNum);
    };
    inspectPriceRow(row);
    childVariations.forEach(inspectPriceRow);

    const minSale = saleCandidates.length > 0 ? Math.min(...saleCandidates) : 0;
    const minReg = regularCandidates.length > 0 ? Math.min(...regularCandidates) : 0;
    const effectivePrice = minSale > 0 ? minSale : minReg;
    const originalPrice = minSale > 0 && minReg > minSale ? minReg : 0;

    // Aggregate images from parent + child variations
    const imgSet = new Set<string>();
    const collectImgs = (r: Record<string, unknown>) => {
      const rawImgs = String(r.Images ?? r.images ?? r.Image ?? r.image ?? '');
      if (rawImgs) {
        splitImageListString(rawImgs).forEach((u) => imgSet.add(u));
      }
    };
    collectImgs(row);
    childVariations.forEach(collectImgs);
    const images = Array.from(imgSet).slice(0, 8);

    // Aggregate colors & sizes from parent + variations
    const colorSet = new Set<string>();
    const sizeSet = new Set<string>();
    const collectAttrs = (r: Record<string, unknown>) => {
      const parsedAttrs = parseWooCommerceAttributeFields(r);
      parsedAttrs.colors.forEach((c) => colorSet.add(c));
      parsedAttrs.sizes.forEach((s) => sizeSet.add(s));
    };
    collectAttrs(row);
    childVariations.forEach(collectAttrs);

    // Fallback color extraction from description list items if attributes only listed sizes
    const rawDescHtml = String(
      row.Description ?? row.description ?? row['Short description'] ?? row.short_description ?? ''
    );
    if (colorSet.size === 0 && rawDescHtml) {
      const colorBulletMatch = rawDescHtml.match(/(?:Color|Colour)\s*:\s*([^<\n]+)/i);
      if (colorBulletMatch && colorBulletMatch[1]) {
        colorBulletMatch[1]
          .split(/[,/|]/)
          .map((c) => c.trim())
          .filter((c) => c.length >= 2 && c.length <= 32)
          .forEach((c) => colorSet.add(c));
      }
    }

    // Aggregate stock & availability
    const inStockFlags = [row, ...childVariations]
      .map((r) => String(r['In stock?'] ?? r.in_stock ?? r.InStock ?? '').trim().toLowerCase())
      .filter(Boolean);
    const hasExplicitStockTrue = inStockFlags.some((f) => f === '1' || f === 'true' || f === 'yes');
    const hasExplicitStockFalse =
      inStockFlags.length > 0 &&
      inStockFlags.every((f) => f === '0' || f === 'false' || f === 'no' || f === 'outofstock');

    const numericStocks = [row, ...childVariations]
      .map((r) => {
        const s = r.Stock ?? r.stock;
        if (s === undefined || s === null || String(s).trim() === '') return null;
        return parseNumericPrice(s);
      })
      .filter((n): n is number => n !== null);
    const totalStock =
      numericStocks.length > 0
        ? numericStocks.reduce((sum, n) => sum + n, 0)
        : hasExplicitStockFalse
        ? 0
        : hasExplicitStockTrue
        ? 30
        : 30;

    // Categories (`Cosmetics > Hair Dryers`, `Kids Clothing > Kid's Jacket`)
    const rawCatField = String(row.Categories ?? row.categories ?? row.Category ?? row.category ?? '').trim();
    let category = '';
    let subcategory = '';
    if (rawCatField) {
      const firstPath = rawCatField.split(',')[0].trim();
      const segs = firstPath
        .split('>')
        .map((s) => s.trim())
        .filter(Boolean);
      if (segs.length >= 1) {
        category = segs[0];
        if (segs.length >= 2) {
          subcategory = segs.slice(1).join(' / ');
        }
        const key = category.toLowerCase();
        if (!categoryMap.has(key)) {
          categoryMap.set(key, {
            name: category,
            subcategories: new Set<string>(),
            image: images[0],
          });
        }
        if (subcategory) {
          categoryMap.get(key)!.subcategories.add(subcategory);
        }
      }
    }

    products.push({
      title: row.Name ?? row.name ?? row.Title ?? row.title ?? '',
      sku: rowSku,
      description: rawDescHtml,
      short_description: row['Short description'] ?? '',
      category,
      subcategory,
      selling_price: effectivePrice,
      ...(originalPrice > 0 ? { original_price: originalPrice } : {}),
      stock: totalStock,
      in_stock: !hasExplicitStockFalse && totalStock > 0,
      images,
      colors: Array.from(colorSet),
      sizes: Array.from(sizeSet),
    });
  }

  const categories = Array.from(categoryMap.values()).map((c) => ({
    name: c.name,
    ...(c.image ? { image: c.image } : {}),
    subcategories: Array.from(c.subcategories),
  }));

  return {
    format: 'markaz-woocommerce-csv',
    source: 'Markaz WooCommerce CSV Export',
    categories,
    products,
  };
}

function parseFlexibleJsonInput(rawText: string): unknown {
  const cleaned = unwrapJsonTransportWrapper(rawText);
  if (!cleaned) {
    throw new Error('The uploaded file is empty.');
  }

  const attempts: Array<() => unknown> = [
    () => JSON.parse(cleaned),
    () => JSON.parse(stripTrailingJsonCommas(cleaned)),
    () => {
      // Handle NDJSON / JSON Lines (one or more JSON objects per line)
      const lines = cleaned
        .split(/\r?\n/)
        .map((line) => line.trim().replace(/,$/, ''))
        .filter((line) => line.startsWith('{') || line.startsWith('['));
      if (lines.length === 0) throw new Error('Not NDJSON');
      const parsedLines: unknown[] = [];
      for (const line of lines) {
        const obj = JSON.parse(stripTrailingJsonCommas(line));
        if (Array.isArray(obj)) parsedLines.push(...obj);
        else parsedLines.push(obj);
      }
      return parsedLines;
    },
  ];

  let parsed: unknown;
  let lastSucceeded = false;
  for (const run of attempts) {
    try {
      parsed = run();
      lastSucceeded = true;
      break;
    } catch {
      // try next strategy
    }
  }

  if (!lastSucceeded) {
    const csvPayload = parseDelimitedCatalogPayload(rawText);
    if (csvPayload) {
      return sanitizeParsedJsonValue(csvPayload);
    }
    throw new Error(
      'Invalid file format. Please select a valid Markaz App export (.csv or .json).'
    );
  }

  // Handle double-encoded JSON string: "\"[{...}]\""
  if (typeof parsed === 'string') {
    const inner = unwrapJsonTransportWrapper(parsed);
    if (inner.startsWith('{') || inner.startsWith('[')) {
      try {
        parsed = JSON.parse(stripTrailingJsonCommas(inner));
      } catch {
        // leave as string
      }
    }
  }

  return sanitizeParsedJsonValue(parsed);
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val && typeof val === 'object' && !Array.isArray(val));
}

function buildNormalizedLookup(obj: Record<string, unknown>): Map<string, unknown> {
  const map = new Map<string, unknown>();
  for (const [k, v] of Object.entries(obj)) {
    const token = normalizeKeyToken(k);
    if (token && !map.has(token)) {
      map.set(token, v);
    }
  }
  return map;
}

function readField(
  obj: Record<string, unknown>,
  normalizedMap: Map<string, unknown>,
  aliases: string[]
): unknown {
  for (const alias of aliases) {
    if (alias in obj && obj[alias] !== undefined && obj[alias] !== null && obj[alias] !== '') {
      return obj[alias];
    }
  }
  for (const alias of aliases) {
    const token = normalizeKeyToken(alias);
    if (normalizedMap.has(token)) {
      const val = normalizedMap.get(token);
      if (val !== undefined && val !== null && val !== '') {
        return val;
      }
    }
  }
  return undefined;
}

function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<p[^>]*>\s*<a[^>]*markaz\.app[^>]*>.*?<\/a>\s*<\/p>/gi, '')
    .replace(/<a[^>]*markaz\.app[^>]*>.*?<\/a>/gi, '')
    .replace(/View this product on Markaz/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&rsquo;|&lsquo;/gi, "'")
    .replace(/&ldquo;|&rdquo;/gi, '"')
    .replace(/&ndash;|&mdash;/gi, '-')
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
  if (isPlainRecord(raw)) {
    const nested =
      raw.amount ??
      raw.value ??
      raw.pkr ??
      raw.pkr_price ??
      raw.price ??
      raw.selling_price ??
      raw.selling ??
      raw.sale_price ??
      raw.sale ??
      raw.reseller_price ??
      raw.reseller ??
      raw.wholesale_price ??
      raw.wholesale ??
      raw.discounted_price ??
      raw.discounted ??
      raw.current_price ??
      raw.current ??
      raw.final ??
      raw.min ??
      raw.cost ??
      raw.regular ??
      raw.max;
    if (nested !== undefined) return parseNumericPrice(nested);
  }
  return 0;
}

function firstNonEmptyString(
  obj: Record<string, unknown>,
  normalizedMap: Map<string, unknown>,
  keys: string[]
): string {
  for (const key of keys) {
    const val = readField(obj, normalizedMap, [key]);
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
    if (typeof val === 'number' && Number.isFinite(val)) {
      return String(val);
    }
  }
  return '';
}

function firstPositiveNumber(
  obj: Record<string, unknown>,
  normalizedMap: Map<string, unknown>,
  keys: string[]
): number {
  for (const key of keys) {
    const val = readField(obj, normalizedMap, [key]);
    if (val !== undefined) {
      const n = parseNumericPrice(val);
      if (n > 0) return n;
    }
  }
  return 0;
}

function normalizeCandidateImageUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let trimmed = raw.trim();
  if (trimmed.startsWith('//')) {
    trimmed = `https:${trimmed}`;
  }
  if (trimmed.length < 5 || trimmed.length > 245000) return '';
  if (/^https?:\/\/.+/i.test(trimmed)) return trimmed;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) return trimmed;
  if (/^(\/assets\/|\.\/assets\/|\/src\/assets\/|\.\/src\/assets\/).+/i.test(trimmed)) {
    return trimmed.startsWith('./') ? `/${trimmed.slice(2)}` : trimmed;
  }
  return '';
}

function extractImagesFromRecord(
  obj: Record<string, unknown>,
  normMap: Map<string, unknown>
): string[] {
  const collected: string[] = [];
  const pushUrl = (candidate: unknown) => {
    if (typeof candidate === 'string') {
      const norm = normalizeCandidateImageUrl(candidate);
      if (norm && !collected.includes(norm)) {
        collected.push(norm);
      }
      return;
    }
    if (isPlainRecord(candidate)) {
      const nested =
        candidate.url ??
        candidate.src ??
        candidate.secure_url ??
        candidate.download_url ??
        candidate.image_url ??
        candidate.imageUrl ??
        candidate.image ??
        candidate.main ??
        candidate.cover ??
        candidate.original ??
        candidate.large ??
        candidate.medium ??
        candidate.full ??
        candidate.thumb ??
        candidate.thumbnail ??
        candidate.thumbnail_url ??
        candidate.file_url ??
        candidate.cdn_url ??
        candidate.link ??
        candidate.path;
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
    'default_image',
    'primary_image',
    'product_image',
    'productImage',
    'thumbnail',
    'thumbnail_url',
    'thumb',
    'cover',
    'cover_image',
    'main_image',
    'featured_image',
    'photo',
    'img',
    'src',
    'url',
  ]) {
    pushUrl(readField(obj, normMap, [singleKey]));
  }

  for (const listKey of [
    'gallery',
    'images',
    'product_images',
    'gallery_images',
    'variant_images',
    'media',
    'photos',
    'image_urls',
    'imageUrls',
    'pictures',
    'attachments',
    'thumbnails',
  ]) {
    const val = readField(obj, normMap, [listKey]);
    if (Array.isArray(val)) {
      val.forEach(pushUrl);
    } else if (typeof val === 'string') {
      splitImageListString(val).forEach((part) => pushUrl(part));
    } else if (isPlainRecord(val)) {
      pushUrl(val);
      if (Array.isArray(val.gallery)) val.gallery.forEach(pushUrl);
      if (Array.isArray(val.images)) val.images.forEach(pushUrl);
    }
  }

  const variantsVal = readField(obj, normMap, ['variants', 'options', 'skus']);
  if (Array.isArray(variantsVal)) {
    for (const v of variantsVal) {
      if (isPlainRecord(v)) {
        pushUrl(v.image ?? v.imageUrl ?? v.image_url ?? v.thumbnail ?? v.src ?? v.url);
        if (Array.isArray(v.images)) v.images.forEach(pushUrl);
      }
    }
  }

  return collected.slice(0, 6);
}

function extractColorsFromRecord(
  obj: Record<string, unknown>,
  normMap: Map<string, unknown>
): string[] {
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

  addColor(readField(obj, normMap, ['color', 'colour']));
  const colorsVal = readField(obj, normMap, ['colors', 'colours', 'color_options', 'available_colors']);
  if (Array.isArray(colorsVal)) {
    colorsVal.forEach((item) => {
      if (typeof item === 'string') addColor(item);
      else if (isPlainRecord(item)) {
        addColor(item.name ?? item.color ?? item.colour ?? item.label ?? item.title);
      }
    });
  } else if (typeof colorsVal === 'string') {
    addColor(colorsVal);
  }

  const variantsVal = readField(obj, normMap, ['variants', 'options']);
  if (Array.isArray(variantsVal)) {
    variantsVal.forEach((v) => {
      if (isPlainRecord(v)) {
        addColor(v.color ?? v.colour ?? v.name);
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
  const isGenericCandidate =
    !candidate || /^(uncategorized|general|other|default|misc)$/i.test(candidate);
  if (candidate && !isGenericCandidate) {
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
    return {
      category: candidate.slice(0, 80),
      subcategory: (rawSubcategory || candidate).slice(0, 80),
    };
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

const TITLE_ALIASES = [
  'title',
  'product_title',
  'productTitle',
  'product_title_en',
  'item_title',
  'itemTitle',
  'item_title_en',
  'name',
  'product_name',
  'productName',
  'item_name',
  'itemName',
  'catalog_name',
  'deal_title',
  'goods_title',
  'listing_title',
  'offer_title',
  'heading',
  'headline',
  'label',
  'product_label',
  'display_name',
  'displayName',
  'short_name',
  'shortName',
  'full_name',
  'fullName',
  'goods_name',
  'goodsName',
  'title_en',
  'en_title',
  'model_name',
  'modelName',
  'model',
  'sku_name',
  'subject',
  'caption',
  'product',
];

const PRICE_ALIASES = [
  'selling_price',
  'sellingPrice',
  'sale_price',
  'salePrice',
  'reseller_price',
  'resellerPrice',
  'resell_price',
  'resellPrice',
  'wholesale_price',
  'wholesalePrice',
  'markaz_price',
  'markazPrice',
  'pricePkr',
  'price_pkr',
  'price_in_pkr',
  'priceInPkr',
  'product_price',
  'productPrice',
  'cod_price',
  'codPrice',
  'price',
  'discounted_price',
  'discountedPrice',
  'cost_price',
  'costPrice',
  'unit_price',
  'unitPrice',
  'final_price',
  'finalPrice',
  'current_price',
  'currentPrice',
  'offer_price',
  'offerPrice',
  'special_price',
  'specialPrice',
  'vendor_price',
  'vendorPrice',
  'supplier_price',
  'supplierPrice',
  'base_price',
  'basePrice',
  'min_price',
  'selling',
  'reseller',
  'wholesale',
  'markaz',
  'regular_price',
  'regularPrice',
  'pricing',
  'price_info',
  'rate',
  'amount',
  'pkr',
  'rs',
];

const CATEGORY_NAME_ALIASES = [
  'name',
  'title',
  'category',
  'category_name',
  'categoryName',
  'cat_name',
  'catName',
  'category_title',
  'categoryTitle',
  'label',
  'collection',
  'department',
  'heading',
  'text',
  'slug',
];

const PRODUCT_CONTAINER_TOKENS = new Set([
  'products',
  'items',
  'productlist',
  'listings',
  'deals',
  'catalog',
  'catalogue',
  'merchandise',
  'goods',
  'records',
  'results',
  'rows',
  'hits',
  'edges',
  'nodes',
  'feed',
  'offers',
  'data',
  'list',
  'entries',
  'inventory',
  'stock',
  'markazproducts',
  'markazitems',
  'markazcatalog',
  'resellerproducts',
  'supplierproducts',
  'allproducts',
  'catalogitems',
  'catalogueitems',
  'storeproducts',
  'shopproducts',
  'exportproducts',
  'exportedproducts',
  'featuredproducts',
  'trendingproducts',
  'productcatalog',
  'productcatalogue',
]);

const CATEGORY_CONTAINER_TOKENS = new Set([
  'categories',
  'categorylist',
  'collections',
  'departments',
  'sections',
  'groups',
  'categorytree',
  'markazcategories',
  'allcategories',
  'productcategories',
  'cats',
  'catlist',
  'taxonomy',
]);

const NESTED_ITEM_WRAPPER_KEYS = [
  'product',
  'node',
  'item',
  'attributes',
  'details',
  'basic_info',
  'summary',
  'info',
  'product_data',
  'productData',
  'item_data',
  'itemData',
  'fields',
  '_source',
  'source',
  'data',
];

function unwrapProductCandidate(
  rec: Record<string, unknown>,
  inheritedCategory?: string
): Record<string, unknown> {
  let merged: Record<string, unknown> = { ...rec };
  for (const wrapKey of NESTED_ITEM_WRAPPER_KEYS) {
    const inner = rec[wrapKey];
    if (isPlainRecord(inner)) {
      merged = { ...inner, ...merged };
    }
  }
  if (
    inheritedCategory &&
    !merged.category &&
    !merged.category_name &&
    !merged.categoryName
  ) {
    merged.category = inheritedCategory;
  }
  return merged;
}

function firstVariantPositivePrice(
  rec: Record<string, unknown>,
  normMap: Map<string, unknown>
): number {
  const variantsVal = readField(rec, normMap, ['variants', 'options', 'skus']);
  if (Array.isArray(variantsVal)) {
    for (const v of variantsVal) {
      if (isPlainRecord(v)) {
        const vNorm = buildNormalizedLookup(v);
        const p = firstPositiveNumber(v, vNorm, PRICE_ALIASES);
        if (p > 0) return p;
      }
    }
  }
  return 0;
}

function hasProductPriceOrSku(rec: Record<string, unknown>): boolean {
  const norm = buildNormalizedLookup(rec);
  if (firstPositiveNumber(rec, norm, PRICE_ALIASES) > 0) return true;
  if (firstVariantPositivePrice(rec, norm) > 0) return true;
  if (
    firstNonEmptyString(rec, norm, ['sku', 'product_code', 'code', 'markaz_id', 'product_id', 'pid'])
  ) {
    return true;
  }
  return false;
}

function hasAnyPriceOrImageOrSku(rec: Record<string, unknown>): boolean {
  if (hasProductPriceOrSku(rec)) return true;
  const norm = buildNormalizedLookup(rec);
  if (extractImagesFromRecord(rec, norm).length > 0) return true;
  return false;
}

function looksLikeCategoryGroupWithNestedProducts(
  rec: Record<string, unknown>
): { categoryName: string; nestedProducts: Record<string, unknown>[] } | null {
  const norm = buildNormalizedLookup(rec);
  let nestedProducts: Record<string, unknown>[] | null = null;
  for (const [k, v] of Object.entries(rec)) {
    const tok = normalizeKeyToken(k);
    if (
      (tok === 'products' || tok === 'items' || tok === 'productlist' || tok === 'list' || tok === 'listings') &&
      Array.isArray(v)
    ) {
      const objs = v.filter(isPlainRecord);
      if (objs.length > 0) {
        nestedProducts = objs;
        break;
      }
    }
  }
  if (!nestedProducts) return null;

  const catName = firstNonEmptyString(rec, norm, CATEGORY_NAME_ALIASES);
  if (!catName) return null;
  return { categoryName: catName, nestedProducts };
}

function normalizeCategoryCandidate(item: unknown): Record<string, unknown> | null {
  if (typeof item === 'string') {
    const clean = item.trim();
    return clean.length >= 2 ? { name: clean } : null;
  }
  if (isPlainRecord(item)) {
    return item;
  }
  return null;
}

function convertTabularRowsToObjects(arr: unknown[]): Record<string, unknown>[] | null {
  if (arr.length < 2 || !Array.isArray(arr[0])) return null;
  const headerRow = arr[0];
  const headers = headerRow.map((h) => (typeof h === 'string' ? h.trim() : ''));
  const nonEmptyHeaders = headers.filter(Boolean);
  if (nonEmptyHeaders.length === 0) return null;

  const hasKnownColumn = nonEmptyHeaders.some((h) =>
    /title|name|product|item|price|cost|category|sku|image|photo|stock|desc/i.test(h)
  );
  if (!hasKnownColumn && nonEmptyHeaders.length < 2) return null;

  const rows: Record<string, unknown>[] = [];
  for (let i = 1; i < arr.length; i += 1) {
    const row = arr[i];
    if (!Array.isArray(row)) continue;
    const obj: Record<string, unknown> = Object.create(null);
    let hasValue = false;
    headers.forEach((col, colIdx) => {
      if (!col) return;
      const cell = row[colIdx];
      if (cell !== undefined && cell !== null && cell !== '') {
        obj[col] = cell;
        hasValue = true;
      }
    });
    if (hasValue) rows.push(obj);
  }
  return rows.length > 0 ? rows : null;
}

function isGenericProductArrayKey(rawKey: string): boolean {
  return /(product|item|catalog|catalogue|listing|deal|good|merch|invent|result|record|row|feed|export|markaz|reseller|supplier|offer)/i.test(
    rawKey
  );
}

function isMetadataContainerKey(rawKey: string): boolean {
  return /^(meta|metadata|pagination|page|links|errors|warnings|filters|facets|settings|config|headers|analytics|summary)$/i.test(
    rawKey.trim()
  );
}

function extractCatalogEntities(parsed: unknown): {
  rawItems: Record<string, unknown>[];
  rawCategories: Record<string, unknown>[];
  detectedFormat: string;
} {
  const rawItems: Record<string, unknown>[] = [];
  const rawCategories: Record<string, unknown>[] = [];
  let detectedFormat = '';

  const pushProduct = (rec: Record<string, unknown>, inheritedCategory?: string) => {
    rawItems.push(unwrapProductCandidate(rec, inheritedCategory));
  };

  const pushCategory = (item: unknown) => {
    const cat = normalizeCategoryCandidate(item);
    if (cat) rawCategories.push(cat);
  };

  // Fast-path: Zenova backup format or parsed Markaz WooCommerce CSV format
  if (
    isPlainRecord(parsed) &&
    (parsed.format === 'zenova-mart-backup' ||
      parsed.format === 'markaz-woocommerce-csv' ||
      parsed.format === 'markaz-csv-catalog') &&
    Array.isArray(parsed.products)
  ) {
    parsed.products.filter(isPlainRecord).forEach((p) => pushProduct(p));
    if (Array.isArray(parsed.categories)) {
      parsed.categories.forEach(pushCategory);
    }
    const fastLabel =
      parsed.format === 'markaz-woocommerce-csv'
        ? 'Markaz WooCommerce CSV Export'
        : parsed.format === 'markaz-csv-catalog'
        ? 'Markaz CSV Catalog'
        : 'Zenova Catalog JSON';
    return { rawItems, rawCategories, detectedFormat: fastLabel };
  }

  const visited = new Set<object>();

  const walkArray = (
    arr: unknown[],
    inheritedCategory?: string,
    preferCategories = false,
    formatHint = '',
    parentKey = ''
  ) => {
    // Support tabular 2D array JSON exported from spreadsheet/CSV tools: [["Title","Price"], [...]]
    const tabularObjects = convertTabularRowsToObjects(arr);
    if (tabularObjects) {
      tabularObjects.forEach((rowObj) => pushProduct(rowObj, inheritedCategory));
      if (!detectedFormat) detectedFormat = 'Tabular Markaz Catalog JSON';
      return;
    }

    const hasObjects = arr.some((el) => isPlainRecord(el) || Array.isArray(el));
    const parentToken = normalizeKeyToken(parentKey);
    const parentLooksProductList =
      PRODUCT_CONTAINER_TOKENS.has(parentToken) || isGenericProductArrayKey(parentKey);

    for (const entry of arr) {
      if (typeof entry === 'string') {
        const clean = entry.trim();
        if (!clean) continue;
        if (preferCategories) {
          pushCategory(clean);
        } else if (!hasObjects) {
          if (parentLooksProductList) {
            pushProduct({ title: clean }, inheritedCategory);
            if (!detectedFormat) detectedFormat = 'Markaz Product List (Names)';
          } else {
            pushCategory(clean);
            if (!detectedFormat) detectedFormat = 'Markaz Categories List';
          }
        }
        continue;
      }
      if (!isPlainRecord(entry)) continue;

      const group = looksLikeCategoryGroupWithNestedProducts(entry);
      if (group) {
        pushCategory(entry);
        group.nestedProducts.forEach((p) => pushProduct(p, group.categoryName));
        if (!detectedFormat) detectedFormat = 'Markaz Category & Product Tree';
        continue;
      }

      if (preferCategories && !hasProductPriceOrSku(entry)) {
        pushCategory(entry);
        continue;
      }

      // Check if an array element is purely a category entry (has subcategories/children & no price/sku)
      const norm = buildNormalizedLookup(entry);
      const hasSubs = Boolean(
        readField(entry, norm, ['subcategories', 'sub_categories', 'children', 'child_categories', 'subCats'])
      );
      if (hasSubs && !hasProductPriceOrSku(entry)) {
        pushCategory(entry);
        continue;
      }

      pushProduct(entry, inheritedCategory);
      if (!detectedFormat && formatHint) detectedFormat = formatHint;
    }
  };

  const walkNode = (node: unknown, depth = 0, parentKey = '') => {
    if (depth > 10 || node === null || node === undefined) return;
    if (typeof node === 'object') {
      if (visited.has(node as object)) return;
      visited.add(node as object);
    }

    if (Array.isArray(node)) {
      const parentToken = normalizeKeyToken(parentKey);
      const isCatArr = CATEGORY_CONTAINER_TOKENS.has(parentToken);
      walkArray(
        node,
        undefined,
        isCatArr,
        isCatArr ? 'Markaz Categories Array' : 'Markaz Product List (JSON Array)',
        parentKey
      );
      return;
    }

    if (!isPlainRecord(node)) return;

    const entries = Object.entries(node);
    const handledKeys = new Set<string>();

    // 1. Check category container keys first
    for (const [k, v] of entries) {
      const token = normalizeKeyToken(k);
      if (CATEGORY_CONTAINER_TOKENS.has(token)) {
        handledKeys.add(k);
        if (Array.isArray(v)) {
          walkArray(v, undefined, true, `Markaz Export (${k}[])`, k);
        } else if (isPlainRecord(v)) {
          for (const [subK, subV] of Object.entries(v)) {
            if (typeof subV === 'string') {
              pushCategory({ name: subV });
            } else if (Array.isArray(subV)) {
              pushCategory({ name: subK });
              walkArray(subV, subK, false, `Markaz Category Export (${subK})`, subK);
            } else if (isPlainRecord(subV)) {
              const normSub = buildNormalizedLookup(subV);
              const subName = firstNonEmptyString(subV, normSub, CATEGORY_NAME_ALIASES) || subK;
              pushCategory({ ...subV, name: subName });
            }
          }
        }
      }
    }

    // 2. Check explicit product container keys
    for (const [k, v] of entries) {
      const token = normalizeKeyToken(k);
      if (PRODUCT_CONTAINER_TOKENS.has(token)) {
        handledKeys.add(k);
        if (Array.isArray(v)) {
          walkArray(v, undefined, false, `Markaz Export (${k}[])`, k);
        } else if (isPlainRecord(v)) {
          // Could be wrapper { data: { products: [...] } } or keyed map { "id1": { title... }, "id2": ... }
          const vEntries = Object.entries(v);
          const looksLikeKeyedProductMap =
            vEntries.length > 0 &&
            vEntries.every(
              ([, child]) =>
                isPlainRecord(child) &&
                (hasAnyPriceOrImageOrSku(child) ||
                  Boolean(firstNonEmptyString(child, buildNormalizedLookup(child), TITLE_ALIASES)))
            ) &&
            !vEntries.some(([childKey]) =>
              PRODUCT_CONTAINER_TOKENS.has(normalizeKeyToken(childKey)) ||
              CATEGORY_CONTAINER_TOKENS.has(normalizeKeyToken(childKey))
            );

          if (looksLikeKeyedProductMap) {
            vEntries.forEach(([mapKey, child]) => {
              if (isPlainRecord(child)) {
                pushProduct({ id: child.id ?? mapKey, ...child });
              }
            });
            if (!detectedFormat) detectedFormat = `Markaz Keyed Catalog (${k})`;
          } else {
            walkNode(v, depth + 1, k);
          }
        }
      }
    }

    // 3. Check singular product wrapper keys (`{ product: {...} }`, `{ item: {...} }`)
    for (const [k, v] of entries) {
      const token = normalizeKeyToken(k);
      if ((token === 'product' || token === 'item') && isPlainRecord(v)) {
        handledKeys.add(k);
        pushProduct(v);
        if (!detectedFormat) detectedFormat = `Markaz Single Product (${k})`;
      }
    }

    // 4. Check category-grouped or custom-keyed product arrays at current object
    if (rawItems.length === 0) {
      let foundGroupedProducts = false;
      for (const [k, v] of entries) {
        const token = normalizeKeyToken(k);
        if (
          Array.isArray(v) &&
          !handledKeys.has(k) &&
          !PRODUCT_CONTAINER_TOKENS.has(token) &&
          !CATEGORY_CONTAINER_TOKENS.has(token) &&
          !isMetadataContainerKey(k)
        ) {
          const tabular = convertTabularRowsToObjects(v);
          if (tabular) {
            foundGroupedProducts = true;
            handledKeys.add(k);
            const useInherited = !isGenericProductArrayKey(k);
            if (useInherited) pushCategory({ name: k });
            tabular.forEach((rowObj) => pushProduct(rowObj, useInherited ? k : undefined));
            if (!detectedFormat) detectedFormat = 'Tabular Markaz Catalog JSON';
            continue;
          }
          const objs = v.filter(isPlainRecord);
          if (
            objs.length > 0 &&
            objs.some(
              (o) =>
                hasAnyPriceOrImageOrSku(o) ||
                Boolean(firstNonEmptyString(o, buildNormalizedLookup(o), TITLE_ALIASES))
            )
          ) {
            foundGroupedProducts = true;
            handledKeys.add(k);
            const treatAsGenericContainer = isGenericProductArrayKey(k);
            if (!treatAsGenericContainer) {
              pushCategory({ name: k });
            }
            walkArray(
              objs,
              treatAsGenericContainer ? undefined : k,
              false,
              treatAsGenericContainer ? `Markaz Export (${k}[])` : 'Markaz Category-Grouped JSON',
              k
            );
          }
        }
      }
      if (foundGroupedProducts) return;
    }

    // 5. Keyed product dictionary at root (`{ "101": { title: ... }, "102": { title: ... } }`)
    if (rawItems.length === 0 && entries.length > 0) {
      const allChildrenAreObjects = entries.every(([, v]) => isPlainRecord(v));
      const productLikeCount = entries.filter(
        ([, v]) =>
          isPlainRecord(v) &&
          (hasAnyPriceOrImageOrSku(v) ||
            Boolean(firstNonEmptyString(v, buildNormalizedLookup(v), TITLE_ALIASES)))
      ).length;

      if (allChildrenAreObjects && productLikeCount >= 1 && !hasAnyPriceOrImageOrSku(node)) {
        entries.forEach(([mapKey, child]) => {
          if (isPlainRecord(child)) {
            pushProduct({ id: child.id ?? mapKey, ...child });
          }
        });
        if (!detectedFormat) detectedFormat = 'Markaz Product Map JSON';
        return;
      }
    }

    // 6. Deep fallback traversal across nested objects BEFORE checking if current wrapper is a single product
    if (rawItems.length === 0) {
      for (const [k, v] of entries) {
        if (handledKeys.has(k) || isMetadataContainerKey(k)) continue;
        if (isPlainRecord(v) || Array.isArray(v)) {
          walkNode(v, depth + 1, k);
        }
      }
    }

    // 7. Single product at current node (only if deep traversal found nothing and node itself isn't an empty container envelope)
    const nodeNorm = buildNormalizedLookup(node);
    const hasTitle = Boolean(firstNonEmptyString(node, nodeNorm, TITLE_ALIASES));
    const hasExplicitContainerArray = entries.some(
      ([k, v]) =>
        Array.isArray(v) &&
        (PRODUCT_CONTAINER_TOKENS.has(normalizeKeyToken(k)) ||
          CATEGORY_CONTAINER_TOKENS.has(normalizeKeyToken(k)) ||
          isGenericProductArrayKey(k))
    );
    if (
      rawItems.length === 0 &&
      !hasExplicitContainerArray &&
      (hasTitle || hasAnyPriceOrImageOrSku(node))
    ) {
      pushProduct(node);
      if (!detectedFormat) detectedFormat = 'Markaz Single Product JSON';
    }
  };

  walkNode(parsed, 0, '');

  return {
    rawItems,
    rawCategories,
    detectedFormat: detectedFormat || 'Markaz JSON Catalog',
  };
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
        accent:
          typeof accentRaw === 'string' && accentRaw.trim()
            ? accentRaw.trim().slice(0, 24)
            : '#FB7701',
        imageUrl: safeImg,
        imageLocked: false,
      });
    }
  };

  // 1. Explicit categories array in JSON
  rawCategories.forEach((rec, idx) => {
    const norm = buildNormalizedLookup(rec);
    const rawName = firstNonEmptyString(rec, norm, CATEGORY_NAME_ALIASES);
    const rawImg = extractImagesFromRecord(rec, norm)[0] || '';
    const rawOrder = readField(rec, norm, ['sortOrder', 'sort_order', 'order', 'position']);
    const entry = ensureEntry(
      rawName,
      rawImg,
      typeof rawOrder === 'number' ? rawOrder : idx
    );
    if (!entry) return;

    const rawSubs = readField(rec, norm, [
      'subcategories',
      'sub_categories',
      'subcategory',
      'sub_category',
      'children',
      'child_categories',
      'childCategories',
      'subCats',
      'sub_cats',
    ]);
    if (Array.isArray(rawSubs)) {
      rawSubs.forEach((s) => {
        if (typeof s === 'string') {
          addSubToEntry(entry, s);
        } else if (isPlainRecord(s)) {
          const sNorm = buildNormalizedLookup(s);
          const sName = firstNonEmptyString(s, sNorm, CATEGORY_NAME_ALIASES);
          const sImg = extractImagesFromRecord(s, sNorm)[0];
          addSubToEntry(entry, sName, sImg, s.accent);
        }
      });
    } else if (typeof rawSubs === 'string') {
      rawSubs
        .split(/[,/|]/)
        .map((x) => x.trim())
        .filter(Boolean)
        .forEach((sub) => addSubToEntry(entry, sub));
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
  options: MarkazPricingOptions = { profitMode: 'fixed_pkr', profitValue: 300 }
): MarkazParseSummary {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('The uploaded Markaz file is empty.');
  }
  if (rawText.length > MAX_MARKAZ_FILE_BYTES) {
    throw new Error('Uploaded file exceeds 20 MB maximum size limit.');
  }

  const parsed = parseFlexibleJsonInput(rawText);
  const { rawItems, rawCategories, detectedFormat } = extractCatalogEntities(parsed);

  if (rawItems.length === 0 && rawCategories.length === 0) {
    throw new Error(
      'Could not find products or categories in this file. Please upload a valid Markaz .csv or .json export.'
    );
  }

  const warnings: string[] = [];
  let skippedCount = 0;
  const items: ParsedMarkazProduct[] = [];
  const siteBrandName =
    (options?.storeBrandName || '').trim().slice(0, 60) || DEFAULT_STORE_CONFIG.brandName;

  const capped = rawItems.slice(0, MAX_MARKAZ_IMPORT_ITEMS);
  if (rawItems.length > MAX_MARKAZ_IMPORT_ITEMS) {
    warnings.push(
      `File contains ${rawItems.length} products. Loaded the first ${MAX_MARKAZ_IMPORT_ITEMS} products for safe batch import.`
    );
  }

  capped.forEach((rec, idx) => {
    const norm = buildNormalizedLookup(rec);

    const rawDesc = firstNonEmptyString(rec, norm, [
      'description',
      'product_description',
      'productDescription',
      'details',
      'detail',
      'short_description',
      'shortDescription',
      'summary',
      'specs_text',
      'body_html',
      'body',
      'text',
    ]);
    const cleanRawDesc = stripHtmlTags(rawDesc);

    let rawTitle = firstNonEmptyString(rec, norm, TITLE_ALIASES);
    if (!rawTitle) {
      const slugFallback = firstNonEmptyString(rec, norm, ['slug', 'handle']);
      if (slugFallback) {
        rawTitle = slugFallback.replace(/[-_]+/g, ' ').trim();
      } else if (cleanRawDesc.length >= 2) {
        rawTitle = cleanRawDesc.split(/[\n.!?]/)[0].trim().slice(0, 90);
      } else if (hasAnyPriceOrImageOrSku(rec)) {
        const skuHint = firstNonEmptyString(rec, norm, [
          'sku',
          'product_code',
          'code',
          'markaz_id',
          'product_id',
          'pid',
        ]);
        rawTitle = skuHint ? `Markaz Product ${skuHint}` : `Markaz Product #${idx + 1}`;
      }
    }

    const title = stripHtmlTags(rawTitle).slice(0, 180);
    if (title.length < 2) {
      // If entry has a category name without product details, move it to categories rather than failing
      const catOnly = firstNonEmptyString(rec, norm, CATEGORY_NAME_ALIASES);
      if (catOnly.length >= 2) {
        rawCategories.push(rec);
      } else {
        skippedCount += 1;
      }
      return;
    }

    const description = (
      cleanRawDesc.length >= 5
        ? cleanRawDesc
        : `${title} — Available at ${siteBrandName} with nationwide Cash on Delivery.`
    ).slice(0, 2000);

    const rawCategory = firstNonEmptyString(rec, norm, [
      'category',
      'category_name',
      'categoryName',
      'cat_name',
      'main_category',
      'mainCategory',
      'department',
      'collection',
      'product_type',
    ]);
    const rawSubcategory = firstNonEmptyString(rec, norm, [
      'subcategory',
      'sub_category',
      'subcategory_name',
      'subcategoryName',
      'sub_category_name',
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
      firstPositiveNumber(rec, norm, PRICE_ALIASES) || firstVariantPositivePrice(rec, norm) || 999
    );

    const pricePkr = computeMarkazFinalPrice(costPricePkr, options);
    const rawOrig = firstPositiveNumber(rec, norm, [
      'originalPricePkr',
      'original_price_pkr',
      'original_price',
      'originalPrice',
      'mrp',
      'compare_at_price',
      'compareAtPrice',
      'regular_price',
      'regularPrice',
      'market_price',
      'marketPrice',
      'retail_price',
      'retailPrice',
      'old_price',
      'oldPrice',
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

    const rawSku = firstNonEmptyString(rec, norm, [
      'sku',
      'product_code',
      'productCode',
      'code',
      'markaz_id',
      'markazId',
      'product_id',
      'productId',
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

    const stockRaw = readField(rec, norm, [
      'stock',
      'quantity',
      'inventory',
      'qty',
      'available_stock',
      'availableStock',
      'stock_qty',
      'count',
    ]);
    const hasExplicitStockQty =
      stockRaw !== undefined && stockRaw !== null && String(stockRaw).trim() !== '';
    const parsedStockVal = hasExplicitStockQty ? parseNumericPrice(stockRaw) : 30;
    const inStockField = readField(rec, norm, ['in_stock', 'inStock', 'isAvailable', 'is_available']);
    const explicitOutOfStock =
      inStockField === false ||
      inStockField === 0 ||
      inStockField === '0' ||
      String(inStockField || '').toLowerCase() === 'false' ||
      String(inStockField || '').toLowerCase() === 'no' ||
      (hasExplicitStockQty && parsedStockVal <= 0);
    const stock = explicitOutOfStock ? 0 : Math.min(1000000, Math.max(0, parsedStockVal || 30));
    const stockStatus: StockStatus =
      stock <= 0 ? 'out_of_stock' : stock <= 10 ? 'low_stock' : 'in_stock';
    const isAvailable = stockStatus !== 'out_of_stock';

    const extractedImages = extractImagesFromRecord(rec, norm);
    const fallbackImg = getCategoryDefaultImage(`${resolvedCat.category} ${title}`);
    const gallery = (extractedImages.length > 0 ? extractedImages : [fallbackImg]).slice(0, 6);
    const imageUrl = gallery[0] || fallbackImg;

    const colors = extractColorsFromRecord(rec, norm);

    const specs: Record<string, string> = {
      Source: siteBrandName,
      Payment: 'Cash on Delivery Nationwide',
    };
    const rawMaterial = firstNonEmptyString(rec, norm, ['material', 'fabric']);
    if (rawMaterial) specs.Material = rawMaterial.slice(0, 200);
    const sizesVal = readField(rec, norm, ['sizes', 'size']);
    const rawSizesList = Array.isArray(sizesVal)
      ? sizesVal.map((s) => String(s).trim()).filter(Boolean)
      : typeof sizesVal === 'string'
      ? sizesVal.split(/[,|]/).map((s) => s.trim()).filter(Boolean)
      : [];
    const rawSizes = Array.from(new Set(rawSizesList)).join(', ');
    if (rawSizes) specs.Sizes = rawSizes.slice(0, 200);
    const rawWeight = firstNonEmptyString(rec, norm, ['weight']);
    if (rawWeight) specs.Weight = rawWeight.slice(0, 200);

    const badgeText =
      firstNonEmptyString(rec, norm, ['badgeText', 'badge', 'tag']).slice(0, 40) || 'Cash on Delivery';

    items.push({
      tempId: `mkz-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      selected: true,
      title,
      brand: siteBrandName,
      sku,
      category: resolvedCat.category,
      subcategory: resolvedCat.subcategory,
      description,
      costPricePkr,
      pricePkr,
      originalPricePkr,
      discountPercent,
      stock,
      soldCount: DEFAULT_PRODUCT_SOLD_COUNT,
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
    throw new Error(
      'Could not extract products or categories from this file. Please verify your Markaz .csv or .json export contains product titles/names or category names.'
    );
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

export const SAMPLE_MARKAZ_CSV = [
  'Type,SKU,Name,Stock,Sale price,Regular price,Categories,Images,Description,"Attribute 1 name","Attribute 1 value(s)"',
  'variable,MKZ-4821,"Markaz Premium 3-Piece Lawn Embroidered Suit",35,2150,2999,"Women\'s Unstitched > Lawn Collection","/assets/categories/womens-unstitched/cover.jpg","Soft breathable printed lawn shirt with embroidered neckline, matching trouser, and chiffon dupatta.",Color,"Emerald Green, Maroon, Navy Blue"',
  'simple,MKZ-9014,"TWS Pro Wireless Earbuds with LED Charging Display",50,1650,2499,"Electronic Accessories > Wireless Earbuds","/assets/categories/electronic-accessories/cover.jpg","Bluetooth 5.3 stereo wireless earbuds with digital battery case, deep bass sound, and fast Type-C charging.",Color,"Matte Black, Pearl White"',
].join('\n');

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
        brand: DEFAULT_STORE_CONFIG.brandName,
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
        brand: DEFAULT_STORE_CONFIG.brandName,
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
