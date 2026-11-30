import { Product } from '../types';

export const COMMON_COLOR_PRESETS = [
  'Black',
  'White',
  'Grey',
  'Silver',
  'Gold',
  'Blue',
  'Navy',
  'Red',
  'Pink',
  'Green',
  'Yellow',
  'Orange',
  'Brown',
  'Beige',
  'Purple',
  'Standard',
] as const;

const COLOR_HEX_MAP: Record<string, string> = {
  black: '#111111',
  'jet black': '#09090B',
  'matte black': '#18181B',
  charcoal: '#374151',
  white: '#FFFFFF',
  'pearl white': '#F8FAFC',
  ivory: '#FFFFF0',
  'cream ivory': '#FFFFF0',
  cream: '#FFFDD0',
  beige: '#E5D3B3',
  champagne: '#F7E7CE',
  grey: '#6B7280',
  gray: '#6B7280',
  'cool gray': '#94A3B8',
  'steel gray': '#64748B',
  silver: '#CBD5E1',
  gold: '#D97706',
  'rose gold': '#E0BFB8',
  blue: '#2563EB',
  'sky blue': '#38BDF8',
  'nordic blue': '#3B82F6',
  navy: '#1E3A8A',
  teal: '#0D9488',
  red: '#DC2626',
  crimson: '#991B1B',
  maroon: '#7F1D1D',
  burgundy: '#800020',
  pink: '#EC4899',
  'pastel pink': '#F9A8D4',
  rose: '#F43F5E',
  green: '#16A34A',
  mint: '#6EE7B7',
  olive: '#4D7C0F',
  yellow: '#EAB308',
  orange: '#FB7701',
  brown: '#78350F',
  tan: '#B45309',
  purple: '#7C3AED',
  violet: '#6D28D9',
  clear: '#E2E8F0',
  'clear crystal': '#E2E8F0',
  transparent: '#E2E8F0',
  standard: '#525252',
};

export function getColorHex(colorName: string): string {
  const key = colorName.trim().toLowerCase();
  if (COLOR_HEX_MAP[key]) return COLOR_HEX_MAP[key];
  for (const [token, hex] of Object.entries(COLOR_HEX_MAP)) {
    if (key.includes(token)) return hex;
  }
  return '#737373';
}

export function parseColorsCsv(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(',')) {
    const clean = part.trim().slice(0, 40);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= 12) break;
  }
  return result;
}

export function sanitizeColorImageIndexes(
  colors: string[],
  rawMap: Record<string, number> | undefined,
  galleryLength: number
): Record<string, number> {
  if (!rawMap || galleryLength <= 0) return {};
  const validColorSet = new Map(colors.map((c) => [c.trim().toLowerCase(), c.trim()]));
  const result: Record<string, number> = {};

  for (const [k, v] of Object.entries(rawMap)) {
    const cleanKey = k.trim().slice(0, 40);
    if (!cleanKey) continue;
    const canonicalColor = validColorSet.get(cleanKey.toLowerCase()) || cleanKey;
    const idx = Math.round(Number(v));
    if (Number.isFinite(idx) && idx >= 0 && idx < galleryLength) {
      result[canonicalColor] = idx;
    }
    if (Object.keys(result).length >= 12) break;
  }
  return result;
}

export function findExplicitColorGalleryIndex(
  map: Record<string, number> | undefined,
  color: string,
  galleryLength?: number
): number | undefined {
  if (!map) return undefined;
  const target = color.trim().toLowerCase();
  if (!target) return undefined;

  if (
    typeof map[color] === 'number' &&
    Number.isFinite(map[color]) &&
    map[color] >= 0 &&
    (galleryLength === undefined || map[color] < galleryLength)
  ) {
    return map[color];
  }

  for (const [k, idx] of Object.entries(map)) {
    if (
      k.trim().toLowerCase() === target &&
      typeof idx === 'number' &&
      Number.isFinite(idx) &&
      idx >= 0 &&
      (galleryLength === undefined || idx < galleryLength)
    ) {
      return idx;
    }
  }
  return undefined;
}

export function resolveColorGalleryIndex(
  product: Pick<Product, 'colors' | 'colorImageIndexes' | 'gallery'>,
  color: string,
  fallbackColorIdx?: number
): number {
  const galleryLen = Math.max(1, product.gallery?.length || 1);
  const explicit = findExplicitColorGalleryIndex(
    product.colorImageIndexes,
    color,
    galleryLen
  );
  if (explicit !== undefined) return explicit;

  const target = color.trim().toLowerCase();
  if (typeof fallbackColorIdx === 'number' && fallbackColorIdx >= 0) {
    return fallbackColorIdx % galleryLen;
  }
  const colorPos = (product.colors || []).findIndex(
    (c) => c.trim().toLowerCase() === target
  );
  if (colorPos >= 0) {
    return colorPos % galleryLen;
  }
  return 0;
}
