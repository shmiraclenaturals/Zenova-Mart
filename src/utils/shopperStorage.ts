import { OrderStatus } from '../types';

const WISHLIST_KEY = 'zenova_wishlist_v1';
const RECENTLY_VIEWED_KEY = 'zenova_recently_viewed_v1';
const SAVED_ORDERS_KEY = 'zenova_my_orders_v1';

export const MAX_WISHLIST_ITEMS = 50;
export const MAX_RECENTLY_VIEWED = 12;
export const MAX_SAVED_ORDERS = 30;

export interface SavedLocalOrder {
  orderId?: string;
  orderCode: string;
  phone: string;
  customerName: string;
  city: string;
  address: string;
  totalPkr: number;
  status: OrderStatus;
  itemCount: number;
  itemsSummary: Array<{ title: string; quantity: number; pricePkr: number; color?: string }>;
  notes?: string;
  createdAtMs: number;
}

function readJsonArray<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeJsonArray<T>(key: string, value: T[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function readWishlistIds(): string[] {
  return readJsonArray<string>(WISHLIST_KEY)
    .filter((id) => typeof id === 'string' && id.trim().length > 0)
    .slice(0, MAX_WISHLIST_ITEMS);
}

export function toggleWishlistId(productId: string): string[] {
  const clean = productId.trim();
  if (!clean) return readWishlistIds();
  const current = readWishlistIds();
  const next = current.includes(clean)
    ? current.filter((id) => id !== clean)
    : [clean, ...current].slice(0, MAX_WISHLIST_ITEMS);
  writeJsonArray(WISHLIST_KEY, next);
  return next;
}

export function removeWishlistId(productId: string): string[] {
  const next = readWishlistIds().filter((id) => id !== productId);
  writeJsonArray(WISHLIST_KEY, next);
  return next;
}

export function readRecentlyViewedIds(): string[] {
  return readJsonArray<string>(RECENTLY_VIEWED_KEY)
    .filter((id) => typeof id === 'string' && id.trim().length > 0)
    .slice(0, MAX_RECENTLY_VIEWED);
}

export function pushRecentlyViewedId(productId: string): string[] {
  const clean = productId.trim();
  if (!clean) return readRecentlyViewedIds();
  const current = readRecentlyViewedIds().filter((id) => id !== clean);
  const next = [clean, ...current].slice(0, MAX_RECENTLY_VIEWED);
  writeJsonArray(RECENTLY_VIEWED_KEY, next);
  return next;
}

export function clearRecentlyViewedIds(): void {
  writeJsonArray(RECENTLY_VIEWED_KEY, []);
}

export function readSavedLocalOrders(): SavedLocalOrder[] {
  return readJsonArray<SavedLocalOrder>(SAVED_ORDERS_KEY)
    .filter((o) => o && typeof o.orderCode === 'string' && typeof o.phone === 'string')
    .slice(0, MAX_SAVED_ORDERS);
}

export function saveLocalOrderReceipt(receipt: SavedLocalOrder): SavedLocalOrder[] {
  const current = readSavedLocalOrders().filter(
    (o) => o.orderCode.toUpperCase() !== receipt.orderCode.toUpperCase()
  );
  const next = [receipt, ...current].slice(0, MAX_SAVED_ORDERS);
  writeJsonArray(SAVED_ORDERS_KEY, next);
  return next;
}

export function normalizePhoneForMatch(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.startsWith('92') && digits.length >= 12) return `0${digits.slice(2)}`;
  return digits;
}
