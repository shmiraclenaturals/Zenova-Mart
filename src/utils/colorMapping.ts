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
  'matte black': '#18181B',
  white: '#FFFFFF',
  ivory: '#FFFFF0',
  cream: '#FFFDD0',
  beige: '#E5D3B3',
  grey: '#6B7280',
  gray: '#6B7280',
  silver: '#CBD5E1',
  gold: '#D97706',
  blue: '#2563EB',
  'sky blue': '#38BDF8',
  navy: '#1E3A8A',
  red: '#DC2626',
  crimson: '#991B1B',
  maroon: '#7F1D1D',
  pink: '#EC4899',
  rose: '#F43F5E',
  green: '#16A34A',
  olive: '#4D7C0F',
  yellow: '#EAB308',
  orange: '#FB7701',
  brown: '#78350F',
  tan: '#B45309',
  purple: '#7C3AED',
  violet: '#6D28D9',
  clear: '#E2E8F0',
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

export function resolveColorGalleryIndex(
  product: Pick<Product, 'colors' | 'colorImageIndexes' | 'gallery'>,
  color: string,
  fallbackColorIdx?: number
): number {
  const galleryLen = Math.max(1, product.gallery?.length || 1);
  const map = product.colorImageIndexes;
  const target = color.trim().toLowerCase();

  if (map && target) {
    if (typeof map[color] === 'number' && map[color] >= 0 && map[color] < galleryLen) {
      return map[color];
    }
    for (const [k, idx] of Object.entries(map)) {
      if (k.trim().toLowerCase() === target && typeof idx === 'number' && idx >= 0 && idx < galleryLen) {
        return idx;
      }
    }
  }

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
