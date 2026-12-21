import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  getCategoryDefaultImage,
  INITIAL_SEED_PRODUCTS,
  LEGACY_SEED_CATEGORY_IDS,
  MEGA_CATEGORIES,
} from '../data/catalog';
import { auth, db, getSessionId, handleFirestoreError, OperationType } from '../lib/firebase';
import { sanitizeColorImageIndexes } from '../utils/colorMapping';
import type { ParsedMarkazCategory, ParsedMarkazProduct } from '../utils/markazImport';
import { normalizeSocialUrl, safeExternalUrl, safeLogoSrc } from '../utils/whatsapp';
import {
  fetchStoreConfigFast,
  normalizeStoreConfig,
  readCachedStoreConfig,
  sanitizeAeoFaqs,
  sanitizeSeoImageUrl,
  writeCachedCatalogFast,
  writeCachedStoreConfig,
} from './storeConfigCache';
import {
  ADMIN_EMAIL,
  AdminRole,
  AnalyticsEvent,
  AnalyticsEventType,
  CategoryGroup,
  CategoryRecord,
  DEFAULT_PRODUCT_SOLD_COUNT,
  DEFAULT_STORE_CONFIG,
  Order,
  OrderChannel,
  OrderItemPayload,
  OrderStatus,
  Product,
  ProductReview,
  resolveHealthyRating,
  resolveHealthyReviewCount,
  ReviewTag,
  StockStatus,
  StoreConfig,
  SubCategoryItem,
  SupportTicket,
  TeamMemberInvite,
  TicketStatus,
} from '../types';

function slugifyId(prefix: string, name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return `${prefix}-${base || 'item'}`;
}

function getTimestampMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'object') {
    const rec = ts as { toMillis?: () => number; seconds?: number };
    if (typeof rec.toMillis === 'function') return rec.toMillis();
    if (typeof rec.seconds === 'number') return rec.seconds * 1000;
  }
  return 0;
}

function normalizeAssetUrl(url: string | undefined): string {
  if (!url) return '';
  if (url.startsWith('/src/assets/')) return `.${url}`;
  return url;
}

async function ensureAdminWriteAccess(): Promise<User> {
  const authWithReady = auth as typeof auth & { authStateReady?: () => Promise<void> };
  if (typeof authWithReady.authStateReady === 'function') {
    await authWithReady.authStateReady();
  }
  const user = auth.currentUser;
  if (!user) {
    throw new Error(
      'Permission denied: your admin session is not active. Please sign in with an authorized Google account and try again.'
    );
  }
  try {
    await user.getIdToken(true);
  } catch {
    // proceed with current token if offline token refresh is transient
  }
  const emailLower = (user.email || '').trim().toLowerCase();
  if (emailLower && emailLower !== ADMIN_EMAIL.toLowerCase()) {
    try {
      const adminSnap = await getDoc(doc(db, 'admins', user.uid));
      if (!adminSnap.exists()) {
        const invite = await findActiveInviteForEmail(emailLower);
        if (invite && invite.status === 'Active') {
          await claimInvitedAdminAccess(invite);
        }
      }
    } catch {
      // let Firestore rules enforce final authorization cleanly
    }
  }
  return user;
}

function isFirestorePermissionError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '').toLowerCase()
      : '';
  const msg =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error || '').toLowerCase();
  return (
    code.includes('permission-denied') ||
    msg.includes('permission-denied') ||
    msg.includes('insufficient permissions')
  );
}

async function withAdminPermissionRetry<T>(
  operationType: OperationType,
  path: string,
  fn: (user: User) => Promise<T>
): Promise<T> {
  const user = await ensureAdminWriteAccess();
  try {
    return await fn(user);
  } catch (error) {
    if (isFirestorePermissionError(error)) {
      try {
        await user.getIdToken(true);
        const emailLower = (user.email || '').trim().toLowerCase();
        if (emailLower && emailLower !== ADMIN_EMAIL.toLowerCase()) {
          const adminSnap = await getDoc(doc(db, 'admins', user.uid));
          if (!adminSnap.exists()) {
            const invite = await findActiveInviteForEmail(emailLower);
            if (invite && invite.status === 'Active') {
              await claimInvitedAdminAccess(invite);
            }
          }
        }
        return await fn(user);
      } catch (retryError) {
        handleFirestoreError(retryError, operationType, path);
      }
    }
    handleFirestoreError(error, operationType, path);
  }
}

function sanitizeImageCandidate(raw: unknown, fallback: string): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.length >= 5 && trimmed.length <= 245000) {
      return trimmed;
    }
  }
  return fallback;
}

export function subscribeProducts(
  onData: (products: Product[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'products'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Product[] = snapshot.docs.map((d) => {
        const raw = d.data() as Omit<Product, 'id'>;
        return {
          id: d.id,
          ...raw,
          soldCount: DEFAULT_PRODUCT_SOLD_COUNT,
          rating: resolveHealthyRating(raw.rating),
          reviewCount: resolveHealthyReviewCount(d.id || raw.title, raw.reviewCount),
          imageUrl: normalizeAssetUrl(raw.imageUrl),
          gallery: Array.isArray(raw.gallery)
            ? raw.gallery.map((g) => normalizeAssetUrl(g))
            : [],
        };
      });
      writeCachedCatalogFast(items, undefined);
      onData(items);
    },
    (error) => {
      console.error('Firestore subscribeProducts error:', error);
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

export function subscribeCategories(
  onData: (categories: CategoryRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'categories'), orderBy('sortOrder', 'asc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: CategoryRecord[] = snapshot.docs.map((d) => {
        const raw = d.data() as Omit<CategoryRecord, 'id'>;
        return {
          id: d.id,
          ...raw,
          imageUrl: normalizeAssetUrl(raw.imageUrl),
          subcategories: Array.isArray(raw.subcategories)
            ? raw.subcategories.map((s) => ({
                ...s,
                imageUrl: normalizeAssetUrl(s.imageUrl),
              }))
            : [],
        };
      });
      writeCachedCatalogFast(undefined, items);
      onData(items);
    },
    (error) => {
      console.error('Firestore subscribeCategories error:', error);
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

export async function createProduct(
  input: Omit<Product, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'imageLocked'>
): Promise<string> {
  const cleanTitle = input.title.trim().slice(0, 180);
  const cleanDesc = input.description.trim().slice(0, 2000);
  if (cleanTitle.length < 2) {
    throw new Error('Product title must be at least 2 characters.');
  }
  if (cleanDesc.length < 5) {
    throw new Error('Product description must be at least 5 characters.');
  }

  const safeId = slugifyId('zm', cleanTitle).slice(0, 40) + '-' + Date.now().toString(36);

  const stockNum = Math.max(0, Math.min(1000000, Math.round(Number(input.stock) || 0)));
  const resolvedStockStatus: StockStatus =
    input.stockStatus ||
    (stockNum <= 0 ? 'out_of_stock' : stockNum <= 10 ? 'low_stock' : 'in_stock');
  const resolvedAvailable =
    input.isAvailable !== undefined
      ? Boolean(input.isAvailable)
      : resolvedStockStatus !== 'out_of_stock';

  const generatedSku =
    input.sku?.trim().slice(0, 40) ||
    `ZM-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

  const cleanCategory = (input.category || 'Featured').trim().slice(0, 80);
  const cleanSubcategory = (input.subcategory || cleanCategory).trim().slice(0, 80);
  const cleanColors = (input.colors || [])
    .map((c) => c.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 12);
  const priceNum = Math.min(10000000, Math.max(1, Math.round(Number(input.pricePkr) || 1)));
  const origPriceNum = Math.min(
    20000000,
    Math.max(priceNum, Math.round(Number(input.originalPricePkr) || priceNum))
  );

  const fallbackImg = getCategoryDefaultImage(cleanCategory);
  const rawGallery = (input.gallery || [])
    .map((img) => sanitizeImageCandidate(img, ''))
    .filter(Boolean)
    .slice(0, 6);
  const safePrimaryImg = sanitizeImageCandidate(input.imageUrl, rawGallery[0] || fallbackImg);
  const resolvedGallery = rawGallery.length > 0 ? rawGallery : [safePrimaryImg];
  const cleanColorImageIndexes = sanitizeColorImageIndexes(
    cleanColors,
    input.colorImageIndexes,
    resolvedGallery.length
  );
  const cleanSpecs = sanitizeSpecsMap(input.specs);

  return withAdminPermissionRetry(OperationType.CREATE, `products/${safeId}`, async (user) => {
    const payload = {
      title: cleanTitle,
      brand:
        (input.brand || DEFAULT_STORE_CONFIG.brandName).trim().slice(0, 60) ||
        DEFAULT_STORE_CONFIG.brandName,
      category: cleanCategory.length >= 2 ? cleanCategory : 'Featured',
      subcategory: cleanSubcategory.length >= 1 ? cleanSubcategory : 'General',
      description: cleanDesc,
      pricePkr: priceNum,
      originalPricePkr: origPriceNum,
      discountPercent: Math.min(99, Math.max(0, Math.round(Number(input.discountPercent) || 0))),
      stock: resolvedStockStatus === 'out_of_stock' ? 0 : stockNum,
      stockStatus: resolvedStockStatus,
      isAvailable: resolvedAvailable,
      sku: generatedSku,
      soldCount: DEFAULT_PRODUCT_SOLD_COUNT,
      rating: resolveHealthyRating(input.rating),
      reviewCount: resolveHealthyReviewCount(safeId, input.reviewCount),
      imageUrl: safePrimaryImg,
      gallery: resolvedGallery,
      colors: cleanColors,
      ...(Object.keys(cleanColorImageIndexes).length > 0
        ? { colorImageIndexes: cleanColorImageIndexes }
        : {}),
      ...(Object.keys(cleanSpecs).length > 0 ? { specs: cleanSpecs } : {}),
      badgeText: (input.badgeText || '').trim().slice(0, 40),
      isActive: Boolean(input.isActive),
      imageLocked: true as const,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'products', safeId), payload);
    return safeId;
  });
}

/**
 * Updates editable product details, gallery images, and color-to-image mappings.
 * Supports both live Firestore products and starter catalog fallback products
 * (persisting fallback items into Firestore cleanly on first edit).
 */
export async function updateProductDetails(
  product: Product,
  updates: {
    title: string;
    brand: string;
    category: string;
    subcategory: string;
    description: string;
    pricePkr: number;
    originalPricePkr: number;
    discountPercent: number;
    stock: number;
    stockStatus: StockStatus;
    isAvailable: boolean;
    sku?: string;
    imageUrl?: string;
    gallery?: string[];
    colors: string[];
    colorImageIndexes?: Record<string, number>;
    badgeText?: string;
    isActive: boolean;
  }
): Promise<void> {
  const path = `products/${product.id}`;
  const cleanTitle = updates.title.trim().slice(0, 180);
  const cleanDesc = updates.description.trim().slice(0, 2000);
  if (cleanTitle.length < 2) {
    throw new Error('Product title must be at least 2 characters.');
  }
  if (cleanDesc.length < 5) {
    throw new Error('Product description must be at least 5 characters.');
  }

  const cleanStock =
    updates.stockStatus === 'out_of_stock'
      ? 0
      : Math.min(1000000, Math.max(0, Math.round(Number(updates.stock) || 0)));
  const priceNum = Math.min(10000000, Math.max(1, Math.round(Number(updates.pricePkr) || 1)));
  const origNum = Math.min(
    20000000,
    Math.max(priceNum, Math.round(Number(updates.originalPricePkr) || priceNum))
  );
  const cleanCategory = (updates.category || 'Featured').trim().slice(0, 80);
  const cleanSubcategory = (updates.subcategory || cleanCategory).trim().slice(0, 80);
  const cleanBrand =
    updates.brand.trim().slice(0, 60) || product.brand || DEFAULT_STORE_CONFIG.brandName;
  const cleanColors = updates.colors
    .map((c) => c.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 12);

  const fallbackImg = getCategoryDefaultImage(cleanCategory);
  const sourceGallery =
    updates.gallery && updates.gallery.length > 0
      ? updates.gallery
      : product.gallery && product.gallery.length > 0
      ? product.gallery
      : [updates.imageUrl || product.imageUrl];

  const cleanGallery = sourceGallery
    .map((img) => sanitizeImageCandidate(img, ''))
    .filter(Boolean)
    .slice(0, 6);
  const resolvedGallery =
    cleanGallery.length > 0
      ? cleanGallery
      : [sanitizeImageCandidate(updates.imageUrl || product.imageUrl, fallbackImg)];
  const resolvedImageUrl = resolvedGallery[0] || sanitizeImageCandidate(product.imageUrl, fallbackImg);

  const cleanColorImageIndexes =
    updates.colorImageIndexes !== undefined
      ? sanitizeColorImageIndexes(cleanColors, updates.colorImageIndexes, resolvedGallery.length)
      : sanitizeColorImageIndexes(cleanColors, product.colorImageIndexes, resolvedGallery.length);
  const cleanSpecs = sanitizeSpecsMap(product.specs);

  await withAdminPermissionRetry(OperationType.WRITE, path, async (user) => {
    if (product.isSeedFallback) {
      const cleanSku = updates.sku !== undefined ? updates.sku.trim().slice(0, 40) : product.sku?.trim().slice(0, 40);
      await setDoc(doc(db, 'products', product.id), {
        title: cleanTitle,
        brand: cleanBrand,
        category: cleanCategory.length >= 2 ? cleanCategory : 'Featured',
        subcategory: cleanSubcategory.length >= 1 ? cleanSubcategory : 'General',
        description: cleanDesc,
        pricePkr: priceNum,
        originalPricePkr: origNum,
        discountPercent: Math.min(99, Math.max(0, Math.round(Number(updates.discountPercent) || 0))),
        stock: cleanStock,
        soldCount: DEFAULT_PRODUCT_SOLD_COUNT,
        rating: resolveHealthyRating(product.rating),
        reviewCount: resolveHealthyReviewCount(product.id, product.reviewCount),
        imageUrl: resolvedImageUrl,
        gallery: resolvedGallery,
        colors: cleanColors,
        ...(Object.keys(cleanColorImageIndexes).length > 0
          ? { colorImageIndexes: cleanColorImageIndexes }
          : {}),
        ...(Object.keys(cleanSpecs).length > 0 ? { specs: cleanSpecs } : {}),
        badgeText: (updates.badgeText || '').trim().slice(0, 40),
        ...(cleanSku ? { sku: cleanSku } : {}),
        stockStatus: updates.stockStatus,
        isAvailable: Boolean(updates.isAvailable),
        isActive: Boolean(updates.isActive),
        imageLocked: true as const,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'products', product.id), {
        title: cleanTitle,
        brand: cleanBrand,
        category: cleanCategory.length >= 2 ? cleanCategory : 'Featured',
        subcategory: cleanSubcategory.length >= 1 ? cleanSubcategory : 'General',
        description: cleanDesc,
        pricePkr: priceNum,
        originalPricePkr: origNum,
        discountPercent: Math.min(99, Math.max(0, Math.round(Number(updates.discountPercent) || 0))),
        stock: cleanStock,
        soldCount: DEFAULT_PRODUCT_SOLD_COUNT,
        rating: resolveHealthyRating(product.rating),
        reviewCount: resolveHealthyReviewCount(product.id, product.reviewCount),
        stockStatus: updates.stockStatus,
        isAvailable: Boolean(updates.isAvailable),
        ...(updates.sku !== undefined ? { sku: updates.sku.trim().slice(0, 40) } : {}),
        imageUrl: resolvedImageUrl,
        gallery: resolvedGallery,
        colors: cleanColors,
        colorImageIndexes: cleanColorImageIndexes,
        badgeText: (updates.badgeText || '').trim().slice(0, 40),
        isActive: Boolean(updates.isActive),
        updatedAt: serverTimestamp(),
      });
    }
  });
}

function buildAllowlistedSeedProductPayload(
  item: Product,
  userUid: string,
  overrides: Partial<Product> = {}
) {
  const merged = { ...item, ...overrides };
  const cleanCategory = (merged.category || 'Featured').trim().slice(0, 80);
  const fallbackImg = getCategoryDefaultImage(cleanCategory);
  const rawGallery = Array.isArray(merged.gallery)
    ? merged.gallery
        .map((g) => sanitizeImageCandidate(g, ''))
        .filter(Boolean)
        .slice(0, 6)
    : [];
  const primaryImg = sanitizeImageCandidate(merged.imageUrl, rawGallery[0] || fallbackImg);
  const gallery = rawGallery.length > 0 ? rawGallery : [primaryImg];
  const colors = Array.isArray(merged.colors)
    ? merged.colors.map((c) => String(c || '').trim().slice(0, 40)).filter(Boolean).slice(0, 12)
    : [];
  const specs = sanitizeSpecsMap(merged.specs);
  const colorIdx = sanitizeColorImageIndexes(colors, merged.colorImageIndexes, gallery.length);
  const pricePkr = Math.min(10000000, Math.max(1, Math.round(Number(merged.pricePkr) || 1)));
  const originalPricePkr = Math.min(
    20000000,
    Math.max(pricePkr, Math.round(Number(merged.originalPricePkr) || pricePkr))
  );
  const stockStatus: StockStatus =
    merged.stockStatus === 'low_stock' ||
    merged.stockStatus === 'out_of_stock' ||
    merged.stockStatus === 'pre_order'
      ? merged.stockStatus
      : 'in_stock';
  const stock =
    stockStatus === 'out_of_stock'
      ? 0
      : Math.min(1000000, Math.max(0, Math.round(Number(merged.stock) || 0)));

  return {
    title: (merged.title || 'Zenova Item').trim().slice(0, 180),
    brand:
      (merged.brand || DEFAULT_STORE_CONFIG.brandName).trim().slice(0, 60) ||
      DEFAULT_STORE_CONFIG.brandName,
    category: cleanCategory.length >= 2 ? cleanCategory : 'Featured',
    subcategory: (merged.subcategory || cleanCategory).trim().slice(0, 80) || 'General',
    description:
      (merged.description || '').trim().length >= 5
        ? merged.description.trim().slice(0, 2000)
        : `${(merged.title || 'Zenova Item').trim()} - Cash on Delivery nationwide.`,
    pricePkr,
    originalPricePkr,
    discountPercent: Math.min(99, Math.max(0, Math.round(Number(merged.discountPercent) || 0))),
    stock,
    soldCount: DEFAULT_PRODUCT_SOLD_COUNT,
    rating: resolveHealthyRating(merged.rating),
    reviewCount: resolveHealthyReviewCount(merged.id || merged.title, merged.reviewCount),
    imageUrl: primaryImg,
    gallery,
    colors,
    ...(Object.keys(colorIdx).length > 0 ? { colorImageIndexes: colorIdx } : {}),
    ...(Object.keys(specs).length > 0 ? { specs } : {}),
    badgeText: (merged.badgeText || '').trim().slice(0, 40),
    ...(merged.sku ? { sku: String(merged.sku).trim().slice(0, 40) } : {}),
    stockStatus,
    isAvailable: Boolean(merged.isAvailable ?? stockStatus !== 'out_of_stock'),
    isActive: Boolean(merged.isActive ?? true),
    imageLocked: true as const,
    createdBy: userUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export async function updateProductStockStatus(
  product: Product,
  nextStatus: StockStatus,
  nextAvailable: boolean,
  nextStock?: number
): Promise<void> {
  const resolvedStock =
    nextStatus === 'out_of_stock'
      ? 0
      : nextStock !== undefined
      ? Math.max(0, Math.round(nextStock))
      : product.stock > 0
      ? product.stock
      : 25;

  const path = `products/${product.id}`;
  await withAdminPermissionRetry(OperationType.WRITE, path, async (user) => {
    if (product.isSeedFallback) {
      await setDoc(
        doc(db, 'products', product.id),
        buildAllowlistedSeedProductPayload(product, user.uid, {
          stock: resolvedStock,
          stockStatus: nextStatus,
          isAvailable: nextAvailable,
        })
      );
    } else {
      await updateDoc(doc(db, 'products', product.id), {
        stock: resolvedStock,
        stockStatus: nextStatus,
        isAvailable: nextAvailable,
        updatedAt: serverTimestamp(),
      });
    }
  });
}

export async function updateProductVisibility(
  product: Product,
  nextActive: boolean
): Promise<void> {
  const path = `products/${product.id}`;
  await withAdminPermissionRetry(OperationType.WRITE, path, async (user) => {
    if (product.isSeedFallback) {
      await setDoc(
        doc(db, 'products', product.id),
        buildAllowlistedSeedProductPayload(product, user.uid, {
          isActive: nextActive,
        })
      );
    } else {
      await updateDoc(doc(db, 'products', product.id), {
        isActive: nextActive,
        updatedAt: serverTimestamp(),
      });
    }
  });
}

export async function removeProduct(productId: string): Promise<void> {
  const path = `products/${productId}`;
  await withAdminPermissionRetry(OperationType.DELETE, path, async () => {
    await deleteDoc(doc(db, 'products', productId));
  });
}

export async function deleteAllProductsBatch(options?: {
  createdBeforeMs?: number;
  onProgress?: (msg: string) => void;
}): Promise<number> {
  return withAdminPermissionRetry(OperationType.DELETE, 'products', async () => {
    const snap = await getDocs(collection(db, 'products'));
    const targets = snap.docs.filter((docSnap) => {
      if (options?.createdBeforeMs === undefined) return true;
      const createdMs = getTimestampMillis(docSnap.data()?.createdAt);
      return createdMs === 0 || createdMs < options.createdBeforeMs;
    });
    if (targets.length === 0) return 0;

    let deleted = 0;
    const BATCH_SIZE = 20;
    for (let i = 0; i < targets.length; i += BATCH_SIZE) {
      const chunk = targets.slice(i, i + BATCH_SIZE);
      options?.onProgress?.(
        `Deleting products (${Math.min(i + chunk.length, targets.length)}/${targets.length})...`
      );
      const batch = writeBatch(db);
      chunk.forEach((docSnap) => batch.delete(doc(db, 'products', docSnap.id)));
      await batch.commit();
      deleted += chunk.length;
    }
    return deleted;
  });
}

export async function syncAllProductsSoldAndBrand(brandName: string): Promise<number> {
  const cleanBrand =
    brandName.trim().slice(0, 60) || DEFAULT_STORE_CONFIG.brandName;
  return withAdminPermissionRetry(OperationType.WRITE, 'products', async () => {
    const snap = await getDocs(collection(db, 'products'));
    const targets = snap.docs.filter((docSnap) => {
      const data = docSnap.data();
      const currSold = Number(data?.soldCount);
      const currBrand = typeof data?.brand === 'string' ? data.brand.trim() : '';
      const currReviews = Math.round(Number(data?.reviewCount) || 0);
      const currRating = Number(data?.rating) || 0;
      return (
        currSold !== DEFAULT_PRODUCT_SOLD_COUNT ||
        currBrand !== cleanBrand ||
        currReviews < 501 ||
        currRating < 4.5
      );
    });
    if (targets.length === 0) return 0;

    let updated = 0;
    const BATCH_SIZE = 20;
    for (let i = 0; i < targets.length; i += BATCH_SIZE) {
      const chunk = targets.slice(i, i + BATCH_SIZE);
      const batch = writeBatch(db);
      chunk.forEach((docSnap) => {
        const data = docSnap.data();
        const seedKey = docSnap.id || String(data?.title || '');
        batch.update(doc(db, 'products', docSnap.id), {
          soldCount: DEFAULT_PRODUCT_SOLD_COUNT,
          brand: cleanBrand,
          rating: resolveHealthyRating(data?.rating),
          reviewCount: resolveHealthyReviewCount(seedKey, data?.reviewCount),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      updated += chunk.length;
    }
    return updated;
  });
}

/**
 * Upserts all missing video catalog products into Firestore without overwriting
 * items already customized or stored in Firestore.
 */
export async function seedStarterCatalog(): Promise<number> {
  return withAdminPermissionRetry(OperationType.WRITE, 'products', async (user) => {
    const existingSnap = await getDocs(collection(db, 'products'));
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const missing = INITIAL_SEED_PRODUCTS.filter((item) => !existingIds.has(item.id));
    if (missing.length === 0) {
      return 0;
    }

    const batch = writeBatch(db);
    for (const item of missing) {
      batch.set(
        doc(db, 'products', item.id),
        buildAllowlistedSeedProductPayload(item, user.uid)
      );
    }
    await batch.commit();
    return missing.length;
  });
}

// --- Categories CRUD with Image Upload & Locking ---

export async function seedDefaultCategories(): Promise<number> {
  return withAdminPermissionRetry(OperationType.WRITE, 'categories', async (user) => {
    const existingSnap = await getDocs(collection(db, 'categories'));
    const existingMap = new Map(existingSnap.docs.map((d) => [d.id, d.data()]));
    const isSeedOrSvg = (url?: string) =>
      !url ||
      url.startsWith('data:image/svg+xml') ||
      url.startsWith('./src/assets/images/') ||
      url.startsWith('/src/assets/images/');

    const batch = writeBatch(db);
    let changeCount = 0;

    existingSnap.docs.forEach((docSnap) => {
      if (LEGACY_SEED_CATEGORY_IDS.has(docSnap.id)) {
        batch.delete(doc(db, 'categories', docSnap.id));
        changeCount += 1;
      }
    });

    MEGA_CATEGORIES.forEach((cat, idx) => {
      const id = cat.id || slugifyId('cat', cat.name) + `-${idx}`;
      const existing = existingMap.get(id);

      if (!existing) {
        batch.set(doc(db, 'categories', id), {
          name: cat.name.slice(0, 80),
          imageUrl: cat.imageUrl || getCategoryDefaultImage(cat.name),
          imageLocked: false,
          subcategories: cat.subcategories.slice(0, 30),
          sortOrder: cat.sortOrder ?? idx,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        changeCount += 1;
        return;
      }

      const existingSubs: SubCategoryItem[] = Array.isArray(existing.subcategories)
        ? existing.subcategories
        : [];
      const existingSubMap = new Map(
        existingSubs.map((s) => [(s.name || '').trim().toLowerCase(), s])
      );

      let subsChanged = false;
      const upgradedSubs: SubCategoryItem[] = cat.subcategories.map((seedSub) => {
        const prevSub = existingSubMap.get(seedSub.name.trim().toLowerCase());
        if (prevSub && prevSub.imageLocked && prevSub.imageUrl) {
          return prevSub;
        }
        if (!prevSub || prevSub.imageUrl !== seedSub.imageUrl) {
          subsChanged = true;
        }
        return seedSub;
      });

      const targetCatImg = cat.imageUrl || getCategoryDefaultImage(cat.name);
      const catNeedsUpgrade =
        !existing.imageLocked &&
        isSeedOrSvg(existing.imageUrl as string | undefined) &&
        existing.imageUrl !== targetCatImg;

      if (catNeedsUpgrade || subsChanged) {
        batch.update(doc(db, 'categories', id), {
          ...(catNeedsUpgrade ? { imageUrl: targetCatImg } : {}),
          ...(subsChanged ? { subcategories: upgradedSubs.slice(0, 30) } : {}),
          updatedAt: serverTimestamp(),
        });
        changeCount += 1;
      }
    });

    if (changeCount === 0) return 0;

    await batch.commit();
    return changeCount;
  });
}

export async function createCategoryRecord(input: {
  name: string;
  imageUrl?: string;
  subcategories: SubCategoryItem[];
  sortOrder?: number;
}): Promise<string> {
  const safeId = slugifyId('cat', input.name) + '-' + Date.now().toString(36);
  const cleanName = input.name.trim().slice(0, 80);
  if (cleanName.length < 2) {
    throw new Error('Category name must be at least 2 characters.');
  }
  const hasUploadedImage = Boolean(input.imageUrl && input.imageUrl.trim().length > 0);
  const finalImageUrl = hasUploadedImage
    ? input.imageUrl!.trim().slice(0, 245000)
    : getCategoryDefaultImage(cleanName);

  return withAdminPermissionRetry(OperationType.CREATE, `categories/${safeId}`, async (user) => {
    const payload = {
      name: cleanName,
      imageUrl: finalImageUrl,
      imageLocked: hasUploadedImage,
      subcategories: input.subcategories.slice(0, 30),
      sortOrder: Math.max(0, Math.min(1000, Math.round(input.sortOrder ?? 50))),
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'categories', safeId), payload);
    return safeId;
  });
}

export async function uploadCategoryCoverImageAndLock(
  category: CategoryGroup,
  imageUrl: string,
  fallbackIndex = 0
): Promise<void> {
  const catId = category.id || slugifyId('cat', category.name);
  const path = `categories/${catId}`;

  await withAdminPermissionRetry(OperationType.WRITE, path, async (user) => {
    const safeImg = sanitizeImageCandidate(imageUrl, getCategoryDefaultImage(category.name));
    if (category.isSeedFallback) {
      await setDoc(doc(db, 'categories', catId), {
        name: category.name.slice(0, 80),
        imageUrl: safeImg,
        imageLocked: false,
        subcategories: category.subcategories.slice(0, 30),
        sortOrder: category.sortOrder ?? fallbackIndex,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'categories', catId), {
        imageUrl: safeImg,
        imageLocked: false,
        updatedAt: serverTimestamp(),
      });
    }
  });
}

export async function addOrUpdateSubcategoryImage(
  category: CategoryGroup,
  subcategory: SubCategoryItem,
  fallbackIndex = 0
): Promise<void> {
  const catId = category.id || slugifyId('cat', category.name);
  const path = `categories/${catId}`;

  const existingIdx = category.subcategories.findIndex(
    (s) => s.name.toLowerCase() === subcategory.name.toLowerCase()
  );

  const sanitizedSub: SubCategoryItem = {
    ...subcategory,
    imageLocked: false,
  };

  let nextSubs: SubCategoryItem[];
  if (existingIdx >= 0) {
    nextSubs = category.subcategories.map((s, idx) =>
      idx === existingIdx ? sanitizedSub : s
    );
  } else {
    nextSubs = [...category.subcategories, sanitizedSub].slice(0, 30);
  }

  await withAdminPermissionRetry(OperationType.WRITE, path, async (user) => {
    if (category.isSeedFallback) {
      await setDoc(doc(db, 'categories', catId), {
        name: category.name.slice(0, 80),
        ...(category.imageUrl ? { imageUrl: category.imageUrl.slice(0, 245000) } : {}),
        imageLocked: false,
        subcategories: nextSubs,
        sortOrder: category.sortOrder ?? fallbackIndex,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'categories', catId), {
        subcategories: nextSubs,
        updatedAt: serverTimestamp(),
      });
    }
  });
}

export async function updateCategoryDetails(
  category: CategoryGroup,
  updates: {
    name: string;
    sortOrder: number;
    subcategories: SubCategoryItem[];
    newImageUrl?: string;
  },
  fallbackIndex = 0
): Promise<void> {
  const catId = category.id || slugifyId('cat', category.name);
  const path = `categories/${catId}`;

  const cleanName = updates.name.trim().slice(0, 80);
  if (cleanName.length < 2) {
    throw new Error('Category name must be at least 2 characters.');
  }

  const cleanSortOrder = Math.max(0, Math.min(1000, Math.round(updates.sortOrder || 0)));
  const cleanSubcategories: SubCategoryItem[] = updates.subcategories
    .filter((s) => s.name.trim().length >= 1)
    .slice(0, 30)
    .map((s) => ({
      name: s.name.trim().slice(0, 80),
      accent: (s.accent || '#FB7701').slice(0, 24),
      ...(s.imageUrl ? { imageUrl: s.imageUrl.slice(0, 245000) } : {}),
      imageLocked: false,
    }));

  await withAdminPermissionRetry(OperationType.WRITE, path, async (user) => {
    if (category.isSeedFallback) {
      const finalImage = updates.newImageUrl || category.imageUrl;
      await setDoc(doc(db, 'categories', catId), {
        name: cleanName,
        ...(finalImage ? { imageUrl: finalImage.slice(0, 245000) } : {}),
        imageLocked: false,
        subcategories: cleanSubcategories,
        sortOrder: cleanSortOrder || fallbackIndex,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'categories', catId), {
        name: cleanName,
        sortOrder: cleanSortOrder,
        subcategories: cleanSubcategories,
        ...(updates.newImageUrl
          ? { imageUrl: updates.newImageUrl.slice(0, 245000), imageLocked: false }
          : { imageLocked: false }),
        updatedAt: serverTimestamp(),
      });
    }
  });
}

export async function removeCategoryRecord(categoryId: string): Promise<void> {
  const path = `categories/${categoryId}`;
  await withAdminPermissionRetry(OperationType.DELETE, path, async () => {
    await deleteDoc(doc(db, 'categories', categoryId));
  });
}

export async function createCodOrder(input: {
  customerName: string;
  phone: string;
  city: string;
  address: string;
  notes?: string;
  channel: OrderChannel;
  items: OrderItemPayload[];
  subtotalPkr: number;
  deliveryFeePkr: number;
  totalPkr: number;
}): Promise<{ orderId: string; orderCode: string }> {
  const userId = auth.currentUser?.uid || 'guest';
  const orderCode =
    'ZM-' + Math.random().toString(36).slice(2, 8).toUpperCase();
  const orderId = 'ord-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);

  const cleanSubtotal = Math.max(1, Math.round(Number(input.subtotalPkr) || 1));
  const cleanDeliveryFee = Math.max(0, Math.round(Number(input.deliveryFeePkr) || 0));
  const cleanTotal = cleanSubtotal + cleanDeliveryFee;

  const payload = {
    orderCode,
    userId,
    customerName: input.customerName.trim().slice(0, 100),
    phone: input.phone.trim().slice(0, 24),
    city: input.city.trim().slice(0, 60),
    address: input.address.trim().slice(0, 300),
    notes: (input.notes || '').trim().slice(0, 300),
    paymentMethod: 'COD' as const,
    channel: input.channel,
    status: 'Pending' as const,
    items: input.items.slice(0, 30),
    subtotalPkr: cleanSubtotal,
    deliveryFeePkr: cleanDeliveryFee,
    totalPkr: cleanTotal,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'orders', orderId), payload);

    // Non-blocking backend email notification (never delays or fails customer checkout)
    if (typeof fetch === 'function') {
      const notifyBody = {
        orderId,
        orderCode,
        customerName: payload.customerName,
        phone: payload.phone,
        city: payload.city,
        address: payload.address,
        notes: payload.notes,
        paymentMethod: payload.paymentMethod,
        channel: payload.channel,
        status: payload.status,
        items: payload.items.map((it) => ({
          productId: it.productId,
          title: it.title,
          pricePkr: it.pricePkr,
          quantity: it.quantity,
          color: it.color,
        })),
        subtotalPkr: payload.subtotalPkr,
        deliveryFeePkr: payload.deliveryFeePkr,
        totalPkr: payload.totalPkr,
        createdAtIso: new Date().toISOString(),
      };
      void fetch('/api/orders/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(notifyBody),
        keepalive: true,
      }).catch(() => {
        // Ignore network/email misconfiguration errors so checkout remains uninterrupted
      });
    }

    return { orderId, orderCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
  }
}

export function subscribeAllOrdersAdmin(
  onData: (orders: Order[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Order, 'id'>),
        }))
      );
    },
    (error) => {
      console.error('Firestore subscribeAllOrdersAdmin error:', error);
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

export function subscribeMyOrders(
  userId: string,
  onData: (orders: Order[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'orders'),
    where('userId', '==', userId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const sorted = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Order, 'id'>),
        }))
        .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
      onData(sorted);
    },
    (error) => {
      console.error('Firestore subscribeMyOrders error:', error);
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus,
  notes?: string
): Promise<void> {
  const safeId = orderId.trim();
  if (!safeId) {
    throw new Error('Invalid order ID.');
  }
  const payload: {
    status: OrderStatus;
    notes?: string;
    updatedAt: ReturnType<typeof serverTimestamp>;
  } = {
    status,
    updatedAt: serverTimestamp(),
  };
  if (notes !== undefined) {
    payload.notes = notes.trim().slice(0, 300);
  }
  await withAdminPermissionRetry(OperationType.UPDATE, `orders/${safeId}`, async () => {
    await updateDoc(doc(db, 'orders', safeId), payload);
  });
}

export async function deleteOrder(orderId: string): Promise<void> {
  const safeId = orderId.trim();
  if (!safeId) {
    throw new Error('Invalid order ID.');
  }
  await withAdminPermissionRetry(OperationType.DELETE, `orders/${safeId}`, async () => {
    await deleteDoc(doc(db, 'orders', safeId));
  });
}

export async function logAnalyticsEvent(input: {
  eventType: AnalyticsEventType;
  productId: string;
  productTitle: string;
  category: string;
  platform?: string;
}): Promise<void> {
  const eventId = 'ev-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  try {
    await setDoc(doc(db, 'analytics_events', eventId), {
      eventType: input.eventType,
      productId: input.productId.slice(0, 128),
      productTitle: input.productTitle.slice(0, 180),
      category: input.category.slice(0, 80),
      platform: (input.platform || 'web').slice(0, 40),
      sessionId: getSessionId(),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking telemetry: avoid interrupting shopper UX if offline
  }
}

export function subscribeAnalyticsEventsAdmin(
  onData: (events: AnalyticsEvent[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'analytics_events'),
    orderBy('createdAt', 'desc'),
    limit(300)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AnalyticsEvent, 'id'>),
        }))
      );
    },
    (error) => {
      console.error('Firestore subscribeAnalyticsEventsAdmin error:', error);
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

export async function createSupportTicket(input: {
  customerName: string;
  phone: string;
  subject: string;
  message: string;
}): Promise<string> {
  const userId = auth.currentUser?.uid || 'guest';
  const ticketCode = 'SUP-' + Math.random().toString(36).slice(2, 7).toUpperCase();
  const ticketId = 'tkt-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);

  try {
    await setDoc(doc(db, 'support_tickets', ticketId), {
      ticketCode,
      userId,
      customerName: input.customerName.trim().slice(0, 100),
      phone: input.phone.trim().slice(0, 24),
      subject: input.subject.trim().slice(0, 140),
      message: input.message.trim().slice(0, 1200),
      status: 'Open' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ticketCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `support_tickets/${ticketId}`);
  }
}

export function subscribeSupportTicketsAdmin(
  onData: (tickets: SupportTicket[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'support_tickets'),
    orderBy('createdAt', 'desc'),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SupportTicket, 'id'>),
        }))
      );
    },
    (error) => {
      console.error('Firestore subscribeSupportTicketsAdmin error:', error);
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

export async function fetchAdminDateRangeBioData(
  startDate: Date,
  endDate: Date
): Promise<{
  orders: Order[];
  events: AnalyticsEvent[];
  tickets: SupportTicket[];
}> {
  const startTs = Timestamp.fromDate(startDate);
  const endTs = Timestamp.fromDate(endDate);

  const ordersQ = query(
    collection(db, 'orders'),
    where('createdAt', '>=', startTs),
    where('createdAt', '<=', endTs),
    orderBy('createdAt', 'desc'),
    limit(500)
  );
  const eventsQ = query(
    collection(db, 'analytics_events'),
    where('createdAt', '>=', startTs),
    where('createdAt', '<=', endTs),
    orderBy('createdAt', 'desc'),
    limit(1000)
  );
  const ticketsQ = query(
    collection(db, 'support_tickets'),
    where('createdAt', '>=', startTs),
    where('createdAt', '<=', endTs),
    orderBy('createdAt', 'desc'),
    limit(300)
  );

  const [ordersSnap, eventsSnap, ticketsSnap] = await Promise.all([
    getDocs(ordersQ),
    getDocs(eventsQ),
    getDocs(ticketsQ),
  ]);

  return {
    orders: ordersSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Order, 'id'>),
    })),
    events: eventsSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AnalyticsEvent, 'id'>),
    })),
    tickets: ticketsSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SupportTicket, 'id'>),
    })),
  };
}

export async function updateSupportTicketStatus(
  ticketId: string,
  status: TicketStatus
): Promise<void> {
  await withAdminPermissionRetry(
    OperationType.UPDATE,
    `support_tickets/${ticketId}`,
    async () => {
      await updateDoc(doc(db, 'support_tickets', ticketId), {
        status,
        updatedAt: serverTimestamp(),
      });
    }
  );
}

// --- Team & Role Management (CEO, Manager, Admin, Staff) ---

export function emailToInviteId(email: string): string {
  const normalized = email.trim().toLowerCase();
  const safe = normalized.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 96);
  return `inv-${safe}`;
}

export function subscribeTeamInvitesAdmin(
  onData: (invites: TeamMemberInvite[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'team_invites'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TeamMemberInvite, 'id'>),
        }))
      );
    },
    (error) => {
      console.error('Firestore subscribeTeamInvitesAdmin error:', error);
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

export async function findActiveInviteForEmail(
  email: string
): Promise<TeamMemberInvite | null> {
  const clean = email.trim().toLowerCase();
  if (!clean) return null;
  try {
    const q = query(
      collection(db, 'team_invites'),
      where('email', '==', clean),
      limit(1)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    return { id: d.id, ...(d.data() as Omit<TeamMemberInvite, 'id'>) };
  } catch {
    return null;
  }
}

export async function claimInvitedAdminAccess(
  invite: TeamMemberInvite
): Promise<AdminRole> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) throw new Error('Verified authentication required');
  if (invite.status !== 'Active' || !invite.passwordHash) {
    throw new Error('Access denied: active Admin credentials required.');
  }
  if (
    invite.grantedByEmail &&
    invite.grantedByEmail.toLowerCase() !== ADMIN_EMAIL.toLowerCase()
  ) {
    throw new Error('Access denied: authorization must come from primary store owner.');
  }

  const adminRef = doc(db, 'admins', user.uid);
  const existingAdmin = await getDoc(adminRef);
  if (existingAdmin.exists()) {
    const adminData = existingAdmin.data() as { status?: string; role?: AdminRole };
    if (adminData.status && adminData.status !== 'Active') {
      throw new Error('This team account is suspended.');
    }
  } else {
    await setDoc(adminRef, {
      email: (user.email || invite.email).toLowerCase(),
      name: invite.name,
      role: invite.role,
      status: invite.status,
      inviteId: invite.id,
      grantedBy: invite.grantedBy,
      createdAt: serverTimestamp(),
    });
  }

  if (invite.claimedUid !== user.uid) {
    await updateDoc(doc(db, 'team_invites', invite.id), {
      claimedUid: user.uid,
      updatedAt: serverTimestamp(),
    });
  }
  return invite.role;
}

export async function updateTeamMemberRoleOrStatus(
  invite: TeamMemberInvite,
  updates: { role?: AdminRole; status?: 'Active' | 'Suspended' }
): Promise<void> {
  const path = `team_invites/${invite.id}`;
  const nextRole = updates.role || invite.role;
  const nextStatus = updates.status || invite.status;
  await withAdminPermissionRetry(OperationType.UPDATE, path, async () => {
    await updateDoc(doc(db, 'team_invites', invite.id), {
      role: nextRole,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    if (invite.claimedUid) {
      await updateDoc(doc(db, 'admins', invite.claimedUid), {
        role: nextRole,
        status: nextStatus,
      });
    }
  });
}

export async function removeTeamMember(invite: TeamMemberInvite): Promise<void> {
  await withAdminPermissionRetry(
    OperationType.DELETE,
    `team_invites/${invite.id}`,
    async () => {
      await deleteDoc(doc(db, 'team_invites', invite.id));
      if (invite.claimedUid) {
        await deleteDoc(doc(db, 'admins', invite.claimedUid));
      }
    }
  );
}

// --- Storefront CMS Configuration (store_config/main) ---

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

const QUICK_TAB_ALLOWED_KEYS = new Set([
  'Recommended',
  'Best-Selling',
  '5-Star Rated',
  'New In',
]);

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

export {
  fetchStoreConfigFast,
  normalizeStoreConfig,
  readCachedStoreConfig,
  writeCachedStoreConfig,
};

export function subscribeStoreConfig(
  onData: (config: StoreConfig) => void
): () => void {
  return onSnapshot(
    doc(db, 'store_config', 'main'),
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_STORE_CONFIG);
        return;
      }
      const normalized = normalizeStoreConfig(snap.data() as Partial<StoreConfig>);
      writeCachedStoreConfig(normalized);
      onData(normalized);
    },
    () => {
      onData(readCachedStoreConfig());
    }
  );
}

const STORE_CONFIG_REQUIRED_KEYS = [
  'brandName',
  'showTopBar',
  'shippingBarTitle',
  'returnsBarTitle',
  'priceAdjustLabel',
  'showHeroBanner',
  'heroKicker',
  'heroHeadline',
  'heroSubheadline',
  'heroCtaText',
  'heroTheme',
  'primaryWhatsapp',
  'secondaryWhatsapp',
  'supportHours',
  'codEnabled',
  'defaultPageSize',
  'updatedBy',
  'updatedAt',
] as const;

const STORE_CONFIG_ALLOWED_KEYS = new Set<string>([
  'brandName',
  'logoUrl',
  'showTopBar',
  'shippingBarTitle',
  'shippingBarSubtitle',
  'returnsBarTitle',
  'priceAdjustLabel',
  'showHeroBanner',
  'heroKicker',
  'heroHeadline',
  'heroSubheadline',
  'heroCtaText',
  'heroTheme',
  'heroBannerImage',
  'heroProductIds',
  'flashDealEnabled',
  'flashDealTitle',
  'flashDealEndsAt',
  'flashDealProductIds',
  'announcementBar',
  'primaryWhatsapp',
  'secondaryWhatsapp',
  'tertiaryWhatsapp',
  'facebookUrl',
  'tiktokUrl',
  'instagramUrl',
  'supportHours',
  'codEnabled',
  'freeShippingEnabled',
  'deliveryFeePkr',
  'freeDeliveryThresholdPkr',
  'defaultPageSize',
  'quickTabImages',
  'seoTitle',
  'seoDescription',
  'seoKeywords',
  'ogSiteName',
  'ogTitle',
  'ogDescription',
  'ogImageUrl',
  'seoCanonicalUrl',
  'seoRobots',
  'gaMeasurementId',
  'aeoEnabled',
  'aeoDirectAnswerTitle',
  'aeoSummarySnippet',
  'aeoFaqs',
  'geoEnabled',
  'geoEntitySummary',
  'geoServiceRegions',
  'geoTrustSignals',
  'geoAiCitationPolicy',
  'showDiscoveryOnStorefront',
  'updatedBy',
  'updatedAt',
]);

function isValidImageOrUrlRef(val: string): boolean {
  if (val === '') return true;
  if (val.length >= 22 && val.slice(0, 11) === 'data:image/') return true;
  return (
    val.startsWith('https://') ||
    val.startsWith('http://') ||
    val.startsWith('/assets/') ||
    val.startsWith('/src/assets/') ||
    val.startsWith('./assets/') ||
    val.startsWith('./src/assets/')
  );
}

export function assertValidStoreConfigPayload(
  payload: Record<string, unknown>,
  options?: { allowSentinelTimestamp?: boolean }
): void {
  for (const key of STORE_CONFIG_REQUIRED_KEYS) {
    if (!(key in payload) || payload[key] === undefined) {
      throw new Error(`Store settings validation error: missing required field "${key}".`);
    }
  }
  for (const key of Object.keys(payload)) {
    if (!STORE_CONFIG_ALLOWED_KEYS.has(key)) {
      throw new Error(`Store settings validation error: unsupported field "${key}".`);
    }
  }

  const checkStr = (key: string, min: number, max: number, required = false) => {
    if (!(key in payload)) {
      if (required) throw new Error(`Store settings validation error: "${key}" is required.`);
      return;
    }
    const v = payload[key];
    if (typeof v !== 'string') {
      throw new Error(`Store settings validation error: "${key}" must be text.`);
    }
    if (v.length < min || v.length > max) {
      throw new Error(
        `Store settings validation error: "${key}" must be between ${min} and ${max} characters.`
      );
    }
  };

  checkStr('brandName', 2, 60, true);
  checkStr('shippingBarTitle', 2, 80, true);
  checkStr('shippingBarSubtitle', 0, 100);
  checkStr('returnsBarTitle', 2, 80, true);
  checkStr('priceAdjustLabel', 2, 80, true);
  checkStr('heroKicker', 2, 100, true);
  checkStr('heroHeadline', 5, 160, true);
  checkStr('heroSubheadline', 5, 300, true);
  checkStr('heroCtaText', 2, 40, true);
  checkStr('flashDealTitle', 0, 100);
  checkStr('flashDealEndsAt', 0, 40);
  checkStr('announcementBar', 0, 180);
  checkStr('primaryWhatsapp', 7, 20, true);
  checkStr('secondaryWhatsapp', 7, 20, true);
  checkStr('supportHours', 2, 80, true);
  checkStr('seoTitle', 0, 100);
  checkStr('seoDescription', 0, 300);
  checkStr('seoKeywords', 0, 400);
  checkStr('ogSiteName', 0, 60);
  checkStr('ogTitle', 0, 100);
  checkStr('ogDescription', 0, 300);
  checkStr('seoCanonicalUrl', 0, 200);
  checkStr('gaMeasurementId', 0, 32);
  checkStr('aeoDirectAnswerTitle', 0, 120);
  checkStr('aeoSummarySnippet', 0, 400);
  checkStr('geoEntitySummary', 0, 500);
  checkStr('geoServiceRegions', 0, 300);
  checkStr('geoTrustSignals', 0, 300);
  checkStr('updatedBy', 1, 128, true);

  if (typeof payload.logoUrl === 'string') {
    if (payload.logoUrl.length > 250000 || !isValidImageOrUrlRef(payload.logoUrl)) {
      throw new Error('Website logo must be an uploaded image (<= 245 KB), /assets/ path, or https:// URL.');
    }
  }
  if (typeof payload.heroBannerImage === 'string' && payload.heroBannerImage.length > 250000) {
    throw new Error('Hero banner image exceeds the 250 KB Firestore field limit.');
  }
  if (typeof payload.ogImageUrl === 'string') {
    if (payload.ogImageUrl.length > 250000 || !isValidImageOrUrlRef(payload.ogImageUrl)) {
      throw new Error('OpenGraph image must be an uploaded image (<= 245 KB), /assets/ path, or https:// URL.');
    }
  }
  if (typeof payload.tertiaryWhatsapp === 'string') {
    if (
      payload.tertiaryWhatsapp.length > 20 ||
      (payload.tertiaryWhatsapp !== '' && payload.tertiaryWhatsapp.length < 7)
    ) {
      throw new Error('Tertiary WhatsApp number must be between 7 and 20 characters.');
    }
  }
  for (const socialKey of ['facebookUrl', 'tiktokUrl', 'instagramUrl'] as const) {
    const socialVal = payload[socialKey];
    if (typeof socialVal === 'string' && socialVal !== '' && !/^https?:\/\//.test(socialVal)) {
      throw new Error(`${socialKey} must start with https:// or http://.`);
    }
  }
  if (
    typeof payload.seoCanonicalUrl === 'string' &&
    payload.seoCanonicalUrl !== '' &&
    !/^https?:\/\//.test(payload.seoCanonicalUrl)
  ) {
    throw new Error('Canonical URL must start with https:// or http://.');
  }
  if (
    typeof payload.gaMeasurementId === 'string' &&
    payload.gaMeasurementId !== '' &&
    !/^G-[A-Z0-9]{4,20}$/.test(payload.gaMeasurementId)
  ) {
    throw new Error('Google Analytics 4 ID must match G-XXXXXXXXXX.');
  }
  if (Array.isArray(payload.aeoFaqs)) {
    if (payload.aeoFaqs.length > 8) {
      throw new Error('At most 8 AEO FAQ items are allowed.');
    }
    for (let i = 0; i < payload.aeoFaqs.length; i += 1) {
      const faq = payload.aeoFaqs[i] as Record<string, unknown>;
      if (
        !faq ||
        typeof faq !== 'object' ||
        typeof faq.question !== 'string' ||
        typeof faq.answer !== 'string' ||
        faq.question.length > 180 ||
        faq.answer.length > 500
      ) {
        throw new Error(`AEO FAQ #${i + 1} exceeds length limits (question <= 180, answer <= 500 chars).`);
      }
    }
  }
  if (!options?.allowSentinelTimestamp && payload.updatedAt === undefined) {
    throw new Error('Store settings validation error: missing updatedAt timestamp.');
  }

  const approxJsonBytes = JSON.stringify({
    ...payload,
    updatedAt: '0000-00-00T00:00:00.000Z',
  }).length;
  if (approxJsonBytes > 950000) {
    throw new Error(
      'Combined uploaded images (Logo + Hero + OG + Tab icons) exceed Firestore 1 MB document limit. Please use smaller images.'
    );
  }
}

export async function saveStoreConfig(input: StoreConfig): Promise<void> {
  const clampStr = (val: string | undefined, fallback: string, min: number, max: number) => {
    const clean = (val || '').trim().slice(0, max);
    return clean.length >= min ? clean : fallback.slice(0, max);
  };
  const safeNum = (val: unknown, fallback: number): number => {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  };

  const pageSize = Math.min(
    100,
    Math.max(
      10,
      Math.round(safeNum(input.defaultPageSize, DEFAULT_STORE_CONFIG.defaultPageSize))
    )
  );
  const deliveryFeePkr = Math.min(
    50000,
    Math.max(
      0,
      Math.round(safeNum(input.deliveryFeePkr, DEFAULT_STORE_CONFIG.deliveryFeePkr))
    )
  );
  const freeDeliveryThresholdPkr = Math.min(
    1000000,
    Math.max(
      0,
      Math.round(
        safeNum(
          input.freeDeliveryThresholdPkr,
          DEFAULT_STORE_CONFIG.freeDeliveryThresholdPkr
        )
      )
    )
  );

  const cleanLogo = (safeLogoSrc(input.logoUrl) || '').replace(/[\r\n]+/g, '');
  if (cleanLogo && cleanLogo.length > 245000) {
    throw new Error('Uploaded website logo is too large (must be under 245 KB). Please upload a smaller logo.');
  }
  const cleanHeroBanner = (input.heroBannerImage || '').trim().replace(/[\r\n]+/g, '');
  if (cleanHeroBanner && cleanHeroBanner.length > 245000) {
    throw new Error('Uploaded hero banner image is too large (must be under 245 KB). Please use a smaller photo.');
  }
  const facebookUrl = normalizeSocialUrl(input.facebookUrl, 'facebook');
  const tiktokUrl = normalizeSocialUrl(input.tiktokUrl, 'tiktok');
  const instagramUrl = normalizeSocialUrl(input.instagramUrl, 'instagram');
  const heroProductIds = sanitizeProductIdList(input.heroProductIds, 4);
  const flashDealProductIds = sanitizeProductIdList(input.flashDealProductIds, 12);
  const quickTabImages = sanitizeQuickTabImages(input.quickTabImages);
  const rawEndsAt = (input.flashDealEndsAt || '').trim();
  const parsedEndsAt = rawEndsAt ? Date.parse(rawEndsAt) : NaN;
  const flashDealEndsAt = Number.isFinite(parsedEndsAt)
    ? new Date(parsedEndsAt).toISOString().slice(0, 40)
    : '';
  const cleanOgImageUrl = sanitizeSeoImageUrl(input.ogImageUrl).replace(/[\r\n]+/g, '');
  if (cleanOgImageUrl && cleanOgImageUrl.length > 245000) {
    throw new Error('OpenGraph share image is too large (must be under 245 KB). Please upload a smaller image.');
  }
  let cleanCanonical = '';
  if (input.seoCanonicalUrl && input.seoCanonicalUrl.trim()) {
    const rawCanonical = input.seoCanonicalUrl.trim();
    const withProtocol = /^https?:\/\//i.test(rawCanonical) ? rawCanonical : `https://${rawCanonical}`;
    const parsedCanonical = safeExternalUrl(withProtocol);
    if (!parsedCanonical) {
      throw new Error('Canonical URL must be a valid https:// or http:// URL');
    }
    cleanCanonical = parsedCanonical.slice(0, 200);
  }
  const allowedRobots = new Set([
    'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    'index, follow',
    'noindex, follow',
    'noindex, nofollow',
  ]);
  const cleanSeoRobots =
    input.seoRobots && allowedRobots.has(input.seoRobots)
      ? input.seoRobots
      : DEFAULT_STORE_CONFIG.seoRobots || 'index, follow';
  const rawGaId = (input.gaMeasurementId || '').trim().toUpperCase();
  if (rawGaId && !/^G-[A-Z0-9]{4,20}$/.test(rawGaId)) {
    throw new Error('Google Analytics 4 ID must match format G-XXXXXXXXXX (e.g. G-ABC123DEF4).');
  }
  const cleanGaMeasurementId = rawGaId.slice(0, 32);

  await withAdminPermissionRetry(OperationType.WRITE, 'store_config/main', async (user) => {
    const payload = {
      brandName: clampStr(input.brandName, DEFAULT_STORE_CONFIG.brandName, 2, 60),
      ...(cleanLogo ? { logoUrl: cleanLogo } : {}),
      showTopBar: Boolean(input.showTopBar),
      shippingBarTitle: clampStr(
        input.shippingBarTitle,
        DEFAULT_STORE_CONFIG.shippingBarTitle,
        2,
        80
      ),
      shippingBarSubtitle: (input.shippingBarSubtitle || '').trim().slice(0, 100),
      returnsBarTitle: clampStr(
        input.returnsBarTitle,
        DEFAULT_STORE_CONFIG.returnsBarTitle,
        2,
        80
      ),
      priceAdjustLabel: clampStr(
        input.priceAdjustLabel,
        DEFAULT_STORE_CONFIG.priceAdjustLabel,
        2,
        80
      ),
      showHeroBanner: Boolean(input.showHeroBanner),
      heroKicker: clampStr(input.heroKicker, DEFAULT_STORE_CONFIG.heroKicker, 2, 100),
      heroHeadline: clampStr(input.heroHeadline, DEFAULT_STORE_CONFIG.heroHeadline, 5, 160),
      heroSubheadline: clampStr(
        input.heroSubheadline,
        DEFAULT_STORE_CONFIG.heroSubheadline,
        5,
        300
      ),
      heroCtaText: clampStr(input.heroCtaText, DEFAULT_STORE_CONFIG.heroCtaText, 2, 40),
      heroTheme:
        input.heroTheme === 'dark' || input.heroTheme === 'crimson' ? input.heroTheme : 'orange',
      ...(cleanHeroBanner.length > 0 ? { heroBannerImage: cleanHeroBanner } : {}),
      heroProductIds,
      flashDealEnabled: input.flashDealEnabled !== false,
      flashDealTitle: clampStr(
        input.flashDealTitle,
        DEFAULT_STORE_CONFIG.flashDealTitle || 'LIGHTNING DEALS · Limited-Time Flash Sale',
        2,
        100
      ),
      flashDealEndsAt,
      flashDealProductIds,
      announcementBar: (input.announcementBar || '').trim().slice(0, 180),
      primaryWhatsapp: clampStr(
        input.primaryWhatsapp,
        DEFAULT_STORE_CONFIG.primaryWhatsapp,
        7,
        20
      ),
      secondaryWhatsapp: clampStr(
        input.secondaryWhatsapp,
        DEFAULT_STORE_CONFIG.secondaryWhatsapp,
        7,
        20
      ),
      tertiaryWhatsapp: clampStr(
        input.tertiaryWhatsapp,
        DEFAULT_STORE_CONFIG.tertiaryWhatsapp || '03314425942',
        7,
        20
      ),
      facebookUrl,
      tiktokUrl,
      instagramUrl,
      supportHours: clampStr(input.supportHours, DEFAULT_STORE_CONFIG.supportHours, 2, 80),
      codEnabled: Boolean(input.codEnabled),
      freeShippingEnabled: Boolean(input.freeShippingEnabled),
      deliveryFeePkr,
      freeDeliveryThresholdPkr,
      defaultPageSize: pageSize,
      quickTabImages,
      seoTitle: (input.seoTitle || '').trim().slice(0, 100),
      seoDescription: (input.seoDescription || '').trim().slice(0, 300),
      seoKeywords: (input.seoKeywords || '').trim().slice(0, 400),
      ogSiteName: (input.ogSiteName || '').trim().slice(0, 60),
      ogTitle: (input.ogTitle || '').trim().slice(0, 100),
      ogDescription: (input.ogDescription || '').trim().slice(0, 300),
      ogImageUrl: cleanOgImageUrl,
      seoCanonicalUrl: cleanCanonical,
      seoRobots: cleanSeoRobots,
      gaMeasurementId: cleanGaMeasurementId,
      aeoEnabled: input.aeoEnabled !== false,
      aeoDirectAnswerTitle: (input.aeoDirectAnswerTitle || '').trim().slice(0, 120),
      aeoSummarySnippet: (input.aeoSummarySnippet || '').trim().slice(0, 400),
      aeoFaqs: sanitizeAeoFaqs(input.aeoFaqs),
      geoEnabled: input.geoEnabled !== false,
      geoEntitySummary: (input.geoEntitySummary || '').trim().slice(0, 500),
      geoServiceRegions: (input.geoServiceRegions || '').trim().slice(0, 300),
      geoTrustSignals: (input.geoTrustSignals || '').trim().slice(0, 300),
      geoAiCitationPolicy:
        input.geoAiCitationPolicy === 'summary_only' || input.geoAiCitationPolicy === 'restrict'
          ? input.geoAiCitationPolicy
          : ('allow' as const),
      showDiscoveryOnStorefront: input.showDiscoveryOnStorefront !== false,
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    };

    assertValidStoreConfigPayload(payload, { allowSentinelTimestamp: true });

    await setDoc(doc(db, 'store_config', 'main'), payload);
    writeCachedStoreConfig(normalizeStoreConfig(payload as unknown as Partial<StoreConfig>));
  });
}

// --- Customer Product Reviews (product_reviews) ---

export function subscribeProductReviews(
  productId: string,
  onData: (reviews: ProductReview[]) => void,
  onError?: (err: Error) => void
): () => void {
  const cleanPid = productId.trim().slice(0, 128);
  if (!cleanPid) {
    onData([]);
    return () => {};
  }
  const q = query(
    collection(db, 'product_reviews'),
    where('productId', '==', cleanPid),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ProductReview, 'id'>),
        }))
        .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
      onData(items);
    },
    (error) => {
      console.error('Firestore subscribeProductReviews error:', error);
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

export async function createProductReview(input: {
  productId: string;
  authorName: string;
  city?: string;
  rating: number;
  headline?: string;
  tag: ReviewTag;
  color?: string;
  comment: string;
  images?: string[];
  recommend?: boolean;
}): Promise<string> {
  const cleanProductId = input.productId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const cleanAuthor = input.authorName.trim().slice(0, 80);
  const cleanCity = (input.city || '').trim().slice(0, 60);
  const cleanHeadline = (input.headline || '').trim().slice(0, 120);
  const cleanComment = input.comment.trim().slice(0, 1000);
  const cleanColor = (input.color || '').trim().slice(0, 40);
  const cleanRating = Math.min(5, Math.max(1, Math.round(Number(input.rating) || 5)));
  const cleanImages = (input.images || [])
    .filter((img) => typeof img === 'string' && img.length > 10 && img.length <= 135000)
    .slice(0, 3);

  if (!cleanProductId) {
    throw new Error('Invalid product reference.');
  }
  if (cleanAuthor.length < 2) {
    throw new Error('Please enter your name (at least 2 characters).');
  }
  if (cleanComment.length < 5) {
    throw new Error('Please write a review of at least 5 characters.');
  }

  const user = auth.currentUser;
  const userId = user?.uid || 'guest';
  const reviewId =
    'rev-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);

  const payload = {
    productId: cleanProductId,
    userId,
    authorName: cleanAuthor,
    ...(cleanCity ? { city: cleanCity } : {}),
    rating: cleanRating,
    ...(cleanHeadline ? { headline: cleanHeadline } : {}),
    tag: input.tag,
    ...(cleanColor ? { color: cleanColor } : {}),
    comment: cleanComment,
    ...(cleanImages.length > 0 ? { images: cleanImages } : {}),
    recommend: input.recommend !== false,
    isVerifiedBuyer: Boolean(user?.emailVerified),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'product_reviews', reviewId), payload);
    return reviewId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `product_reviews/${reviewId}`);
  }
}

export async function removeProductReview(reviewId: string): Promise<void> {
  const path = `product_reviews/${reviewId}`;
  return withAdminPermissionRetry(OperationType.DELETE, path, async () => {
    await deleteDoc(doc(db, 'product_reviews', reviewId));
  });
}

export function subscribeAllReviewsAdmin(
  onData: (reviews: ProductReview[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'product_reviews'), limit(250));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ProductReview, 'id'>),
        }))
        .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
      onData(items);
    },
    (error) => {
      console.error('Firestore subscribeAllReviewsAdmin error:', error);
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

export async function updateProductReviewStatus(
  reviewId: string,
  status: 'Approved' | 'Pending' | 'Hidden' | 'Flagged'
): Promise<void> {
  const cleanId = reviewId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!cleanId) {
    throw new Error('Invalid review ID.');
  }
  const path = `product_reviews/${cleanId}`;
  return withAdminPermissionRetry(OperationType.UPDATE, path, async () => {
    await updateDoc(doc(db, 'product_reviews', cleanId), {
      status,
      updatedAt: serverTimestamp(),
    });
  });
}

// ============================================================================
// ADMIN WEBSITE BACKUP & RESTORE (Full JSON Export + Validated Recovery)
// ============================================================================

export interface ZenovaBackupStats {
  liveProductsCount: number;
  seedProductsIncluded: number;
  liveCategoriesCount: number;
  seedCategoriesIncluded: number;
  reviewsCount: number;
  ordersCount: number;
  ticketsCount: number;
}

export interface ZenovaBackupPayload {
  format: 'zenova-mart-backup';
  version: 1;
  exportedAt: string;
  exportedBy: string;
  brandName: string;
  storeConfig: StoreConfig;
  categories: CategoryGroup[];
  products: Product[];
  reviews?: ProductReview[];
  orders?: Order[];
  supportTickets?: SupportTicket[];
  stats: ZenovaBackupStats;
}

export interface ZenovaRestoreOptions {
  restoreConfig: boolean;
  restoreCategories: boolean;
  restoreProducts: boolean;
  restoreReviews: boolean;
  replaceExistingCatalog: boolean;
  onProgress?: (message: string) => void;
}

export interface ZenovaRestoreResult {
  restoredConfig: boolean;
  categoriesRestored: number;
  productsRestored: number;
  reviewsRestored: number;
  deletedCategoriesCount: number;
  deletedProductsCount: number;
  warnings: string[];
}

const VALID_DOC_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const DISALLOWED_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_BACKUP_FILE_BYTES = 20 * 1024 * 1024; // 20 MB safety cap

function hasDisallowedKeys(val: unknown, depth = 0): boolean {
  if (depth > 14) return true;
  if (val === null || typeof val !== 'object') return false;
  if (Array.isArray(val)) {
    for (const item of val) {
      if (hasDisallowedKeys(item, depth + 1)) return true;
    }
    return false;
  }
  const obj = val as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (DISALLOWED_JSON_KEYS.has(key) || key.startsWith('$')) {
      return true;
    }
    if (hasDisallowedKeys(obj[key], depth + 1)) return true;
  }
  return false;
}

function serializeFirestoreValue(val: unknown, depth = 0): unknown {
  if (val === null || val === undefined || depth > 10) return val;
  if (typeof val !== 'object') return val;
  const maybeTs = val as { toDate?: () => Date; seconds?: number; nanoseconds?: number };
  if (typeof maybeTs.toDate === 'function') {
    try {
      return maybeTs.toDate().toISOString();
    } catch {
      return undefined;
    }
  }
  if (typeof maybeTs.seconds === 'number' && typeof maybeTs.nanoseconds === 'number') {
    try {
      return new Date(maybeTs.seconds * 1000).toISOString();
    } catch {
      return undefined;
    }
  }
  if (Array.isArray(val)) {
    return val.map((item) => serializeFirestoreValue(item, depth + 1));
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    if (v !== undefined) {
      out[k] = serializeFirestoreValue(v, depth + 1);
    }
  }
  return out;
}

function safeDocIdOrSlug(rawId: unknown, prefix: string, fallbackText: string, index: number): string {
  if (typeof rawId === 'string') {
    const trimmed = rawId.trim();
    if (VALID_DOC_ID_RE.test(trimmed)) return trimmed;
  }
  return `${slugifyId(prefix, fallbackText || 'item')}-${index + 1}`.slice(0, 128);
}

/**
 * Exports full website snapshot (Storefront CMS & SEO Config, Categories, Products,
 * optional Reviews, and Owner-Only Orders & Complaints archive) as clean JSON.
 */
export async function exportStoreBackup(options: {
  includeSeedDefaults?: boolean;
  includeReviews?: boolean;
  includeOrdersAndTickets?: boolean;
}): Promise<ZenovaBackupPayload> {
  const user = await ensureAdminWriteAccess();

  const includeSeedDefaults = options.includeSeedDefaults !== false;
  const includeReviews = options.includeReviews !== false;
  const includeOrdersAndTickets = Boolean(options.includeOrdersAndTickets);
  const isRootOwner =
    typeof user.email === 'string' && user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();

  // 1. Store Config
  let storeConfig: StoreConfig = { ...DEFAULT_STORE_CONFIG };
  try {
    const cfgSnap = await getDoc(doc(db, 'store_config', 'main'));
    if (cfgSnap.exists()) {
      storeConfig = normalizeStoreConfig(
        serializeFirestoreValue(cfgSnap.data()) as Partial<StoreConfig>
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'store_config/main');
  }

  // 2. Categories
  const liveCatIds = new Set<string>();
  const categories: CategoryGroup[] = [];
  try {
    const catSnap = await getDocs(collection(db, 'categories'));
    catSnap.docs.forEach((docSnap) => {
      liveCatIds.add(docSnap.id);
      const raw = serializeFirestoreValue(docSnap.data()) as Record<string, unknown>;
      categories.push({
        id: docSnap.id,
        name: String(raw.name || 'Category'),
        imageUrl: typeof raw.imageUrl === 'string' ? raw.imageUrl : undefined,
        imageLocked: Boolean(raw.imageLocked),
        subcategories: Array.isArray(raw.subcategories)
          ? (raw.subcategories as SubCategoryItem[])
          : [],
        sortOrder: typeof raw.sortOrder === 'number' ? raw.sortOrder : 0,
        isSeedFallback: false,
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'categories');
  }

  const liveCategoriesCount = categories.length;
  let seedCategoriesIncluded = 0;
  if (includeSeedDefaults) {
    MEGA_CATEGORIES.forEach((seedCat) => {
      if (seedCat.id && !liveCatIds.has(seedCat.id)) {
        seedCategoriesIncluded += 1;
        categories.push({ ...seedCat, isSeedFallback: false });
      }
    });
  }
  categories.sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));

  // 3. Products
  const liveProdIds = new Set<string>();
  const products: Product[] = [];
  try {
    const prodSnap = await getDocs(collection(db, 'products'));
    prodSnap.docs.forEach((docSnap) => {
      liveProdIds.add(docSnap.id);
      const raw = serializeFirestoreValue(docSnap.data()) as Record<string, unknown>;
      products.push({
        ...(raw as unknown as Omit<Product, 'id'>),
        id: docSnap.id,
        isSeedFallback: false,
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'products');
  }

  const liveProductsCount = products.length;
  let seedProductsIncluded = 0;
  if (includeSeedDefaults) {
    INITIAL_SEED_PRODUCTS.forEach((seedProd) => {
      if (!liveProdIds.has(seedProd.id)) {
        seedProductsIncluded += 1;
        products.push({ ...seedProd, isSeedFallback: false });
      }
    });
  }

  // 4. Reviews (optional)
  const reviews: ProductReview[] = [];
  if (includeReviews) {
    try {
      const revSnap = await getDocs(query(collection(db, 'product_reviews'), limit(500)));
      revSnap.docs.forEach((docSnap) => {
        const raw = serializeFirestoreValue(docSnap.data()) as Record<string, unknown>;
        reviews.push({
          ...(raw as unknown as Omit<ProductReview, 'id'>),
          id: docSnap.id,
        });
      });
    } catch {
      // Non-fatal if empty or blocked
    }
  }

  // 5. Orders & Support Tickets (owner-only archival copy)
  const orders: Order[] = [];
  const supportTickets: SupportTicket[] = [];
  if (includeOrdersAndTickets && isRootOwner) {
    try {
      const ordSnap = await getDocs(query(collection(db, 'orders'), limit(500)));
      ordSnap.docs.forEach((docSnap) => {
        const raw = serializeFirestoreValue(docSnap.data()) as Record<string, unknown>;
        orders.push({
          ...(raw as unknown as Omit<Order, 'id'>),
          id: docSnap.id,
        });
      });
    } catch {
      // Owner permission check safeguard
    }

    try {
      const tktSnap = await getDocs(query(collection(db, 'support_tickets'), limit(500)));
      tktSnap.docs.forEach((docSnap) => {
        const raw = serializeFirestoreValue(docSnap.data()) as Record<string, unknown>;
        supportTickets.push({
          ...(raw as unknown as Omit<SupportTicket, 'id'>),
          id: docSnap.id,
        });
      });
    } catch {
      // Owner permission check safeguard
    }
  }

  return {
    format: 'zenova-mart-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    exportedBy: user.email || user.uid,
    brandName: storeConfig.brandName || DEFAULT_STORE_CONFIG.brandName,
    storeConfig,
    categories,
    products,
    reviews,
    ...(orders.length > 0 ? { orders } : {}),
    ...(supportTickets.length > 0 ? { supportTickets } : {}),
    stats: {
      liveProductsCount,
      seedProductsIncluded,
      liveCategoriesCount,
      seedCategoriesIncluded,
      reviewsCount: reviews.length,
      ordersCount: orders.length,
      ticketsCount: supportTickets.length,
    },
  };
}

/**
 * Validates and sanitizes an uploaded Zenova Mart JSON backup file
 * against prototype pollution, schema mismatch, and oversized payloads.
 */
export function parseAndValidateBackupFile(rawText: string): ZenovaBackupPayload {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('Uploaded backup file is empty.');
  }
  if (rawText.length > MAX_BACKUP_FILE_BYTES) {
    throw new Error('Backup file exceeds 20 MB maximum size limit.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid JSON file. Please upload a valid Zenova Mart (.json) backup.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Backup root must be a JSON object.');
  }
  if (hasDisallowedKeys(parsed)) {
    throw new Error('Backup file rejected: contains disallowed or unsafe property keys.');
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.format !== 'zenova-mart-backup' || obj.version !== 1) {
    throw new Error(
      'Unrecognized backup format. Please select a backup downloaded from Zenova Mart Admin Panel.'
    );
  }

  if (!obj.storeConfig || typeof obj.storeConfig !== 'object' || Array.isArray(obj.storeConfig)) {
    throw new Error('Backup file is missing valid storeConfig data.');
  }
  if (!Array.isArray(obj.categories)) {
    throw new Error('Backup file is missing categories array.');
  }
  if (!Array.isArray(obj.products)) {
    throw new Error('Backup file is missing products array.');
  }
  if (obj.categories.length > 200) {
    throw new Error('Backup contains more than 200 categories (exceeds safety limit).');
  }
  if (obj.products.length > 1500) {
    throw new Error('Backup contains more than 1500 products (exceeds safety limit).');
  }

  const normalizedConfig = normalizeStoreConfig(obj.storeConfig as Partial<StoreConfig>);
  const categories = obj.categories
    .filter((c): c is CategoryGroup => Boolean(c && typeof c === 'object' && !Array.isArray(c)))
    .map((c) => ({
      ...c,
      name: String(c.name || '').trim().slice(0, 80),
      subcategories: Array.isArray(c.subcategories) ? c.subcategories.slice(0, 30) : [],
    }))
    .filter((c) => c.name.length >= 2);

  const products = obj.products
    .filter((p): p is Product => Boolean(p && typeof p === 'object' && !Array.isArray(p)))
    .filter((p) => typeof p.title === 'string' && p.title.trim().length >= 2);

  const reviews = Array.isArray(obj.reviews)
    ? obj.reviews.filter(
        (r): r is ProductReview =>
          Boolean(
            r &&
              typeof r === 'object' &&
              !Array.isArray(r) &&
              typeof (r as ProductReview).productId === 'string' &&
              typeof (r as ProductReview).comment === 'string'
          )
      )
    : [];

  const orders = Array.isArray(obj.orders)
    ? obj.orders.filter((o): o is Order => Boolean(o && typeof o === 'object'))
    : [];
  const supportTickets = Array.isArray(obj.supportTickets)
    ? obj.supportTickets.filter((t): t is SupportTicket => Boolean(t && typeof t === 'object'))
    : [];

  return {
    format: 'zenova-mart-backup',
    version: 1,
    exportedAt:
      typeof obj.exportedAt === 'string' && obj.exportedAt.trim()
        ? obj.exportedAt.trim()
        : new Date().toISOString(),
    exportedBy: typeof obj.exportedBy === 'string' ? obj.exportedBy.slice(0, 160) : 'Admin',
    brandName: normalizedConfig.brandName,
    storeConfig: normalizedConfig,
    categories,
    products,
    reviews,
    orders,
    supportTickets,
    stats: {
      liveProductsCount: products.length,
      seedProductsIncluded: 0,
      liveCategoriesCount: categories.length,
      seedCategoriesIncluded: 0,
      reviewsCount: reviews.length,
      ordersCount: orders.length,
      ticketsCount: supportTickets.length,
    },
  };
}

function sanitizeSpecsMap(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, string> = {};
  let count = 0;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const cleanKey = k.trim().slice(0, 60);
    if (!cleanKey || DISALLOWED_JSON_KEYS.has(cleanKey) || cleanKey.startsWith('$')) continue;
    const cleanVal = String(v ?? '').trim().slice(0, 200);
    if (!cleanVal) continue;
    result[cleanKey] = cleanVal;
    count += 1;
    if (count >= 15) break;
  }
  return result;
}

const VALID_REVIEW_TAGS = new Set<ReviewTag>(['Practical', 'Quality', 'Value', 'General']);

/**
 * Restores Storefront Config, Categories, Products, and optional missing Reviews
 * from a validated backup payload, strictly respecting firestore.rules create/update schemas.
 */
export async function restoreStoreBackup(
  payload: ZenovaBackupPayload,
  options: ZenovaRestoreOptions
): Promise<ZenovaRestoreResult> {
  const user = await ensureAdminWriteAccess();

  const warnings: string[] = [];
  let restoredConfig = false;
  let categoriesRestored = 0;
  let productsRestored = 0;
  let reviewsRestored = 0;
  let deletedCategoriesCount = 0;
  let deletedProductsCount = 0;

  // 1. Restore Store Config & SEO
  if (options.restoreConfig && payload.storeConfig) {
    options.onProgress?.('Restoring Storefront CMS & SEO settings...');
    await saveStoreConfig(payload.storeConfig);
    writeCachedStoreConfig(normalizeStoreConfig(payload.storeConfig));
    restoredConfig = true;
  }

  // 2. Restore Categories
  if (options.restoreCategories) {
    options.onProgress?.('Checking existing categories...');
    const existingCatsSnap = await getDocs(collection(db, 'categories'));
    const existingCatIds = new Set(existingCatsSnap.docs.map((d) => d.id));
    const restoredCatIds = new Set<string>();

    const catList = payload.categories;
    const CAT_BATCH_SIZE = 20;
    for (let i = 0; i < catList.length; i += CAT_BATCH_SIZE) {
      const slice = catList.slice(i, i + CAT_BATCH_SIZE);
      const batch = writeBatch(db);
      let ops = 0;

      slice.forEach((cat, offset) => {
        const idx = i + offset;
        const cleanName = String(cat.name || '').trim().slice(0, 80);
        if (cleanName.length < 2) {
          warnings.push(`Skipped category #${idx + 1}: invalid name.`);
          return;
        }
        const catId = safeDocIdOrSlug(cat.id, 'cat', cleanName, idx);
        restoredCatIds.add(catId);

        const cleanSubs: SubCategoryItem[] = (Array.isArray(cat.subcategories) ? cat.subcategories : [])
          .filter((s): s is SubCategoryItem => Boolean(s && typeof s.name === 'string' && s.name.trim()))
          .slice(0, 30)
          .map((s) => ({
            name: s.name.trim().slice(0, 60),
            accent:
              typeof s.accent === 'string' && s.accent.trim()
                ? s.accent.trim().slice(0, 40)
                : '#FB7701',
            ...(typeof s.imageUrl === 'string' && s.imageUrl.trim()
              ? { imageUrl: s.imageUrl.trim().slice(0, 250000) }
              : {}),
            imageLocked: Boolean(s.imageLocked),
          }));

        const cleanImg =
          typeof cat.imageUrl === 'string' && cat.imageUrl.trim().length > 0
            ? cat.imageUrl.trim().slice(0, 250000)
            : getCategoryDefaultImage(cleanName);
        const sortOrder = Math.max(0, Math.min(1000, Math.round(Number(cat.sortOrder) || idx)));

        const mutableFields = {
          name: cleanName,
          imageUrl: cleanImg,
          imageLocked: Boolean(cat.imageLocked),
          subcategories: cleanSubs,
          sortOrder,
          updatedAt: serverTimestamp(),
        };

        const ref = doc(db, 'categories', catId);
        if (existingCatIds.has(catId)) {
          batch.update(ref, mutableFields);
        } else {
          batch.set(ref, {
            ...mutableFields,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
          });
        }
        ops += 1;
        categoriesRestored += 1;
      });

      if (ops > 0) {
        options.onProgress?.(
          `Restoring categories (${Math.min(i + slice.length, catList.length)}/${catList.length})...`
        );
        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'categories');
        }
      }
    }

    if (options.replaceExistingCatalog) {
      const toDelete = existingCatsSnap.docs
        .map((d) => d.id)
        .filter((id) => !restoredCatIds.has(id));
      for (let i = 0; i < toDelete.length; i += 40) {
        const chunk = toDelete.slice(i, i + 40);
        const delBatch = writeBatch(db);
        chunk.forEach((id) => delBatch.delete(doc(db, 'categories', id)));
        try {
          await delBatch.commit();
          deletedCategoriesCount += chunk.length;
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, 'categories');
        }
      }
    }
  }

  // 3. Restore Products
  if (options.restoreProducts) {
    options.onProgress?.('Checking existing product catalog...');
    const existingProdsSnap = await getDocs(collection(db, 'products'));
    const existingProdMap = new Map(existingProdsSnap.docs.map((d) => [d.id, d.data()]));
    const restoredProdIds = new Set<string>();

    const prodList = payload.products;
    // Small chunks keep total batch request size well below Firestore's 10 MB RPC cap even with base64 images
    const PROD_BATCH_SIZE = 12;
    for (let i = 0; i < prodList.length; i += PROD_BATCH_SIZE) {
      const slice = prodList.slice(i, i + PROD_BATCH_SIZE);
      const batch = writeBatch(db);
      let ops = 0;

      slice.forEach((prod, offset) => {
        const idx = i + offset;
        const cleanTitle = String(prod.title || '').trim().slice(0, 180);
        if (cleanTitle.length < 2) {
          warnings.push(`Skipped product #${idx + 1}: title too short.`);
          return;
        }

        const prodId = safeDocIdOrSlug(prod.id, 'zm', cleanTitle, idx);
        restoredProdIds.add(prodId);

        const cleanBrand =
          String(prod.brand || DEFAULT_STORE_CONFIG.brandName).trim().slice(0, 60) ||
          DEFAULT_STORE_CONFIG.brandName;
        const cleanCategory =
          String(prod.category || 'Featured').trim().slice(0, 80) || 'Featured';
        const cleanSubcategory =
          String(prod.subcategory || cleanCategory).trim().slice(0, 80) || 'General';
        const rawDesc = String(prod.description || '').trim();
        const cleanDesc = (rawDesc.length >= 5 ? rawDesc : `${cleanTitle} - Cash on Delivery nationwide.`).slice(
          0,
          2000
        );

        const pricePkr = Math.min(
          10000000,
          Math.max(1, Math.round(Number(prod.pricePkr) || 1))
        );
        const originalPricePkr = Math.min(
          20000000,
          Math.max(pricePkr, Math.round(Number(prod.originalPricePkr) || pricePkr))
        );
        const computedDiscount =
          originalPricePkr > pricePkr
            ? Math.round(((originalPricePkr - pricePkr) / originalPricePkr) * 100)
            : 0;
        const discountPercent = Math.min(
          99,
          Math.max(0, Math.round(Number(prod.discountPercent ?? computedDiscount) || 0))
        );

        const stockStatus: StockStatus =
          prod.stockStatus === 'low_stock' ||
          prod.stockStatus === 'out_of_stock' ||
          prod.stockStatus === 'pre_order'
            ? prod.stockStatus
            : 'in_stock';
        const stock =
          stockStatus === 'out_of_stock'
            ? 0
            : Math.min(1000000, Math.max(0, Math.round(Number(prod.stock) || 0)));
        const soldCount = DEFAULT_PRODUCT_SOLD_COUNT;
        const rating = resolveHealthyRating(prod.rating);
        const reviewCount = resolveHealthyReviewCount(prodId, prod.reviewCount);

        const rawGallery = Array.isArray(prod.gallery)
          ? prod.gallery.map((img) => sanitizeImageCandidate(img, '')).filter(Boolean).slice(0, 6)
          : [];
        const fallbackImg = sanitizeImageCandidate(
          prod.imageUrl,
          '/assets/hero-banner-studio.jpg'
        );
        const gallery = rawGallery.length > 0 ? rawGallery : [fallbackImg];
        const imageUrl = sanitizeImageCandidate(prod.imageUrl, gallery[0] || fallbackImg);

        const colors = Array.isArray(prod.colors)
          ? prod.colors
              .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
              .map((c) => c.trim().slice(0, 40))
              .slice(0, 12)
          : [];
        const colorImageIndexes = sanitizeColorImageIndexes(
          colors,
          prod.colorImageIndexes,
          gallery.length
        );
        const specs = sanitizeSpecsMap(prod.specs);
        const badgeText = typeof prod.badgeText === 'string' ? prod.badgeText.trim().slice(0, 40) : '';
        const sku = typeof prod.sku === 'string' ? prod.sku.trim().slice(0, 40) : '';

        const existingData = existingProdMap.get(prodId);
        const mutableFields = {
          title: cleanTitle.length >= 2 ? cleanTitle : 'Zenova Item',
          brand: cleanBrand,
          category: cleanCategory.length >= 2 ? cleanCategory : 'Featured',
          subcategory: cleanSubcategory.length >= 1 ? cleanSubcategory : 'General',
          description: cleanDesc,
          pricePkr,
          originalPricePkr,
          discountPercent,
          stock,
          soldCount,
          rating,
          reviewCount,
          imageUrl,
          gallery,
          colors,
          ...(Object.keys(colorImageIndexes).length > 0
            ? { colorImageIndexes }
            : {}),
          ...(Object.keys(specs).length > 0 ? { specs } : {}),
          badgeText,
          ...(sku ? { sku } : {}),
          stockStatus,
          isAvailable: prod.isAvailable !== false && stockStatus !== 'out_of_stock',
          isActive: prod.isActive !== false,
          updatedAt: serverTimestamp(),
        };

        const ref = doc(db, 'products', prodId);
        if (existingData) {
          batch.update(ref, mutableFields);
        } else {
          batch.set(ref, {
            ...mutableFields,
            imageLocked: true as const,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
          });
        }
        ops += 1;
        productsRestored += 1;
      });

      if (ops > 0) {
        options.onProgress?.(
          `Restoring products (${Math.min(i + slice.length, prodList.length)}/${prodList.length})...`
        );
        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'products');
        }
      }
    }

    if (options.replaceExistingCatalog) {
      const toDelete = existingProdsSnap.docs
        .map((d) => d.id)
        .filter((id) => !restoredProdIds.has(id));
      for (let i = 0; i < toDelete.length; i += 40) {
        const chunk = toDelete.slice(i, i + 40);
        const delBatch = writeBatch(db);
        chunk.forEach((id) => delBatch.delete(doc(db, 'products', id)));
        try {
          await delBatch.commit();
          deletedProductsCount += chunk.length;
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, 'products');
        }
      }
    }
  }

  // 4. Restore missing Product Reviews (create-only per firestore.rules)
  if (options.restoreReviews && Array.isArray(payload.reviews) && payload.reviews.length > 0) {
    options.onProgress?.('Restoring missing customer reviews...');
    try {
      const existingRevSnap = await getDocs(collection(db, 'product_reviews'));
      const existingRevIds = new Set(existingRevSnap.docs.map((d) => d.id));
      const missingReviews = payload.reviews.filter((rev, idx) => {
        const revId = safeDocIdOrSlug(rev.id, 'rev', rev.productId || 'p', idx);
        return !existingRevIds.has(revId);
      });

      for (let i = 0; i < missingReviews.length; i += 20) {
        const slice = missingReviews.slice(i, i + 20);
        const batch = writeBatch(db);
        let ops = 0;
        slice.forEach((rev, offset) => {
          const revId = safeDocIdOrSlug(rev.id, 'rev', rev.productId || 'p', i + offset);
          const cleanPid = String(rev.productId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
          const cleanAuthor = String(rev.authorName || '').trim().slice(0, 80);
          const cleanComment = String(rev.comment || '').trim().slice(0, 1000);
          if (!VALID_DOC_ID_RE.test(cleanPid) || cleanAuthor.length < 2 || cleanComment.length < 5) {
            return;
          }
          const cleanTag: ReviewTag = VALID_REVIEW_TAGS.has(rev.tag) ? rev.tag : 'Quality';
          const cleanImages = Array.isArray(rev.images)
            ? rev.images
                .filter(
                  (img): img is string =>
                    typeof img === 'string' && img.length > 10 && img.length <= 135000
                )
                .slice(0, 3)
            : [];

          batch.set(doc(db, 'product_reviews', revId), {
            productId: cleanPid,
            userId: user.uid,
            authorName: cleanAuthor,
            ...(typeof rev.city === 'string' && rev.city.trim()
              ? { city: rev.city.trim().slice(0, 60) }
              : {}),
            rating: Math.min(5, Math.max(1, Math.round(Number(rev.rating) || 5))),
            ...(typeof rev.headline === 'string' && rev.headline.trim()
              ? { headline: rev.headline.trim().slice(0, 120) }
              : {}),
            tag: cleanTag,
            ...(typeof rev.color === 'string' && rev.color.trim()
              ? { color: rev.color.trim().slice(0, 40) }
              : {}),
            comment: cleanComment,
            ...(cleanImages.length > 0 ? { images: cleanImages } : {}),
            recommend: rev.recommend !== false,
            isVerifiedBuyer: Boolean(user.emailVerified),
            createdAt: serverTimestamp(),
          });
          ops += 1;
          reviewsRestored += 1;
        });

        if (ops > 0) {
          await batch.commit();
        }
      }
    } catch (err) {
      warnings.push(
        `Some customer reviews could not be restored (${err instanceof Error ? err.message : 'permission error'}).`
      );
    }
  }

  options.onProgress?.('Backup restore complete!');
  return {
    restoredConfig,
    categoriesRestored,
    productsRestored,
    reviewsRestored,
    deletedCategoriesCount,
    deletedProductsCount,
    warnings,
  };
}

/**
 * Batch-imports validated Markaz App JSON categories (including new subcategories)
 * and products into Firestore `categories` and `products` with permission retry.
 */
export async function importMarkazCatalogBatch(input: {
  products: ParsedMarkazProduct[];
  categories?: ParsedMarkazCategory[];
  onProgress?: (message: string) => void;
}): Promise<{
  importedCount: number;
  importedCategoriesCount: number;
  updatedCategoriesCount: number;
  failedCount: number;
  errors: string[];
}> {
  const selectedProducts = (input.products || []).filter((item) => item.selected);
  const selectedCategories = (input.categories || []).filter((cat) => cat.selected);

  if (selectedProducts.length === 0 && selectedCategories.length === 0) {
    throw new Error('Please select at least one product or category to import.');
  }

  let importedCount = 0;
  let importedCategoriesCount = 0;
  let updatedCategoriesCount = 0;
  let failedCount = 0;
  const errors: string[] = [];

  // 1. Bulk create or merge categories + subcategories in Firestore `categories`
  if (selectedCategories.length > 0) {
    input.onProgress?.(`Checking store categories (${selectedCategories.length})...`);
    try {
      await withAdminPermissionRetry(OperationType.WRITE, 'categories', async (user) => {
        const existingSnap = await getDocs(collection(db, 'categories'));
        const existingByName = new Map<
          string,
          { id: string; subcategories: SubCategoryItem[] }
        >();
        existingSnap.docs.forEach((d) => {
          const data = d.data();
          const nameKey = String(data.name || '').trim().toLowerCase();
          if (nameKey) {
            existingByName.set(nameKey, {
              id: d.id,
              subcategories: Array.isArray(data.subcategories)
                ? (data.subcategories as SubCategoryItem[])
                : [],
            });
          }
        });

        const CAT_BATCH = 10;
        for (let i = 0; i < selectedCategories.length; i += CAT_BATCH) {
          const slice = selectedCategories.slice(i, i + CAT_BATCH);
          const batch = writeBatch(db);
          let batchOps = 0;
          let batchCreated = 0;
          let batchUpdated = 0;

          slice.forEach((cat, offset) => {
            const cleanName = (cat.name || '').trim().slice(0, 80);
            if (cleanName.length < 2) return;
            const key = cleanName.toLowerCase();
            const safeImg = sanitizeImageCandidate(
              cat.imageUrl,
              getCategoryDefaultImage(cleanName)
            );
            const cleanSubs: SubCategoryItem[] = (cat.subcategories || [])
              .filter((s) => s && typeof s.name === 'string' && s.name.trim().length > 0)
              .slice(0, 30)
              .map((s) => ({
                name: s.name.trim().slice(0, 60),
                accent: (s.accent || '#FB7701').slice(0, 24),
                ...(s.imageUrl ? { imageUrl: sanitizeImageCandidate(s.imageUrl, safeImg) } : {}),
                imageLocked: false,
              }));

            const existing = existingByName.get(key);
            if (existing) {
              const seenSubKeys = new Set(
                existing.subcategories.map((s) => s.name.trim().toLowerCase())
              );
              const newSubsToAdd = cleanSubs.filter(
                (s) => !seenSubKeys.has(s.name.trim().toLowerCase())
              );
              if (newSubsToAdd.length > 0) {
                const mergedSubs = [...existing.subcategories, ...newSubsToAdd].slice(0, 30);
                batch.update(doc(db, 'categories', existing.id), {
                  subcategories: mergedSubs,
                  updatedAt: serverTimestamp(),
                });
                existing.subcategories = mergedSubs;
                batchOps += 1;
                batchUpdated += 1;
              }
            } else {
              const newCatId =
                `${slugifyId('cat', cleanName).slice(0, 44)}-${Date.now().toString(36)}-${
                  i + offset
                }`.slice(0, 128);
              batch.set(doc(db, 'categories', newCatId), {
                name: cleanName,
                imageUrl: safeImg,
                imageLocked: false,
                subcategories: cleanSubs,
                sortOrder: Math.max(0, Math.min(1000, Math.round(Number(cat.sortOrder) || 50))),
                createdBy: user.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              existingByName.set(key, { id: newCatId, subcategories: cleanSubs });
              batchOps += 1;
              batchCreated += 1;
            }
          });

          if (batchOps > 0) {
            input.onProgress?.(
              `Syncing categories (${Math.min(i + slice.length, selectedCategories.length)}/${
                selectedCategories.length
              })...`
            );
            await batch.commit();
            importedCategoriesCount += batchCreated;
            updatedCategoriesCount += batchUpdated;
          }
        }
      });
    } catch (err) {
      errors.push(
        err instanceof Error ? err.message : 'Failed while importing Markaz categories.'
      );
    }
  }

  // 2. Bulk import selected products in Firestore `products`
  const BATCH_SIZE = 10;
  for (let i = 0; i < selectedProducts.length; i += BATCH_SIZE) {
    const slice = selectedProducts.slice(i, i + BATCH_SIZE);
    input.onProgress?.(
      `Publishing Markaz products (${Math.min(i + slice.length, selectedProducts.length)}/${
        selectedProducts.length
      })...`
    );

    try {
      await withAdminPermissionRetry(OperationType.WRITE, 'products', async (user) => {
        const batch = writeBatch(db);
        slice.forEach((item, offset) => {
          const idx = i + offset;
          const cleanTitle = (item.title || '').trim().slice(0, 180);
          const safeTitle = cleanTitle.length >= 2 ? cleanTitle : `Markaz Item ${idx + 1}`;
          const docId =
            `${slugifyId('zm-mkz', safeTitle).slice(0, 44)}-${Date.now().toString(36)}-${idx}`.slice(
              0,
              128
            );

          const cleanCategory = (item.category || 'Home Essentials').trim().slice(0, 80);
          const resolvedCategory = cleanCategory.length >= 2 ? cleanCategory : 'Home Essentials';
          const cleanSubcategory = (item.subcategory || resolvedCategory).trim().slice(0, 80);
          const resolvedSubcategory = cleanSubcategory.length >= 1 ? cleanSubcategory : 'General';
          const rawDesc = (item.description || '').trim();
          const cleanDesc = (
            rawDesc.length >= 5
              ? rawDesc
              : `${safeTitle} — Quality assured with Cash on Delivery nationwide.`
          ).slice(0, 2000);

          const pricePkr = Math.min(
            10000000,
            Math.max(1, Math.round(Number(item.pricePkr) || 1))
          );
          const originalPricePkr = Math.min(
            20000000,
            Math.max(pricePkr, Math.round(Number(item.originalPricePkr) || pricePkr))
          );
          const discountPercent =
            originalPricePkr > pricePkr
              ? Math.min(99, Math.round(((originalPricePkr - pricePkr) / originalPricePkr) * 100))
              : Math.min(99, Math.max(0, Math.round(Number(item.discountPercent) || 0)));

          const stockStatus: StockStatus =
            item.stockStatus === 'low_stock' ||
            item.stockStatus === 'out_of_stock' ||
            item.stockStatus === 'pre_order'
              ? item.stockStatus
              : 'in_stock';
          const stock =
            stockStatus === 'out_of_stock'
              ? 0
              : Math.min(1000000, Math.max(0, Math.round(Number(item.stock) || 0)));

          const fallbackImg = getCategoryDefaultImage(`${resolvedCategory} ${safeTitle}`);
          const rawGallery = Array.isArray(item.gallery)
            ? item.gallery
                .map((img) => sanitizeImageCandidate(img, ''))
                .filter(Boolean)
                .slice(0, 6)
            : [];
          const primaryImg = sanitizeImageCandidate(item.imageUrl, rawGallery[0] || fallbackImg);
          const gallery = rawGallery.length > 0 ? rawGallery : [primaryImg];

          const colors = Array.isArray(item.colors)
            ? item.colors
                .map((c) => String(c || '').trim().slice(0, 40))
                .filter(Boolean)
                .slice(0, 12)
            : [];
          const specs = sanitizeSpecsMap(item.specs);
          const sku = (item.sku || `ZM-MKZ${idx + 1}`).trim().slice(0, 40);

          batch.set(doc(db, 'products', docId), {
            title: safeTitle,
            brand:
              (item.brand || DEFAULT_STORE_CONFIG.brandName).trim().slice(0, 60) ||
              DEFAULT_STORE_CONFIG.brandName,
            category: resolvedCategory,
            subcategory: resolvedSubcategory,
            description: cleanDesc,
            pricePkr,
            originalPricePkr,
            discountPercent,
            stock,
            soldCount: DEFAULT_PRODUCT_SOLD_COUNT,
            rating: 4.9,
            reviewCount: resolveHealthyReviewCount(docId, 0),
            imageUrl: primaryImg,
            gallery,
            colors,
            ...(Object.keys(specs).length > 0 ? { specs } : {}),
            badgeText: (item.badgeText || 'Markaz Import').trim().slice(0, 40),
            ...(sku ? { sku } : {}),
            stockStatus,
            isAvailable: Boolean(item.isAvailable ?? stockStatus !== 'out_of_stock'),
            isActive: Boolean(item.isActive),
            imageLocked: true as const,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        await batch.commit();
      });

      importedCount += slice.length;
    } catch (err) {
      failedCount += slice.length;
      errors.push(
        err instanceof Error ? err.message : `Failed importing products batch starting at #${i + 1}.`
      );
    }
  }

  return {
    importedCount,
    importedCategoriesCount,
    updatedCategoriesCount,
    failedCount,
    errors,
  };
}

/**
 * Batch-imports validated Markaz App JSON products into Firestore `products`
 * with permission retry and strict schema compliance (`isValidProduct`).
 */
export async function importProductsBatch(
  items: ParsedMarkazProduct[],
  options?: { onProgress?: (message: string) => void }
): Promise<{ importedCount: number; failedCount: number; errors: string[] }> {
  const res = await importMarkazCatalogBatch({
    products: items,
    categories: [],
    onProgress: options?.onProgress,
  });
  return {
    importedCount: res.importedCount,
    failedCount: res.failedCount,
    errors: res.errors,
  };
}

