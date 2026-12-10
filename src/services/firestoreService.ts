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
import { normalizeSocialUrl, safeExternalUrl, safeLogoSrc } from '../utils/whatsapp';
import {
  fetchStoreConfigFast,
  normalizeStoreConfig,
  readCachedStoreConfig,
  sanitizeAeoFaqs,
  sanitizeSeoImageUrl,
  writeCachedStoreConfig,
} from './storeConfigCache';
import {
  ADMIN_EMAIL,
  AdminRole,
  AnalyticsEvent,
  AnalyticsEventType,
  CategoryGroup,
  CategoryRecord,
  DEFAULT_STORE_CONFIG,
  Order,
  OrderChannel,
  OrderItemPayload,
  OrderStatus,
  Product,
  ProductReview,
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

async function ensureAdminWriteAccess() {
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
          imageUrl: normalizeAssetUrl(raw.imageUrl),
          gallery: Array.isArray(raw.gallery)
            ? raw.gallery.map((g) => normalizeAssetUrl(g))
            : [],
        };
      });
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
  const user = await ensureAdminWriteAccess();

  const cleanTitle = input.title.trim().slice(0, 180);
  const cleanDesc = input.description.trim().slice(0, 2000);
  if (cleanTitle.length < 2) {
    throw new Error('Product title must be at least 2 characters.');
  }
  if (cleanDesc.length < 5) {
    throw new Error('Product description must be at least 5 characters.');
  }

  const safeId = slugifyId('zm', cleanTitle).slice(0, 40) + '-' + Date.now().toString(36);

  const stockNum = Math.max(0, Math.round(Number(input.stock) || 0));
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
    .map((c) => c.trim())
    .filter(Boolean)
    .slice(0, 12);
  const priceNum = Math.max(1, Math.round(Number(input.pricePkr) || 1));
  const origPriceNum = Math.max(priceNum, Math.round(Number(input.originalPricePkr) || priceNum));

  const resolvedGallery =
    input.gallery.length > 0 ? input.gallery.slice(0, 6) : [input.imageUrl];
  const cleanColorImageIndexes = sanitizeColorImageIndexes(
    cleanColors,
    input.colorImageIndexes,
    resolvedGallery.length
  );

  const payload = {
    title: cleanTitle,
    brand: (input.brand || 'ZENOVA').trim().slice(0, 60) || 'ZENOVA',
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
    soldCount: Math.max(0, Math.round(Number(input.soldCount || 0))),
    rating: Math.min(5, Math.max(0, Number(input.rating || 4.8))),
    reviewCount: Math.max(0, Math.round(Number(input.reviewCount || 1))),
    imageUrl: input.imageUrl,
    gallery: resolvedGallery,
    colors: cleanColors,
    ...(Object.keys(cleanColorImageIndexes).length > 0
      ? { colorImageIndexes: cleanColorImageIndexes }
      : {}),
    specs: input.specs || {},
    badgeText: (input.badgeText || '').trim().slice(0, 40),
    isActive: Boolean(input.isActive),
    imageLocked: true as const,
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'products', safeId), payload);
    return safeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `products/${safeId}`);
  }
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
  const user = await ensureAdminWriteAccess();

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
    updates.stockStatus === 'out_of_stock' ? 0 : Math.max(0, Math.round(Number(updates.stock) || 0));
  const priceNum = Math.max(1, Math.round(Number(updates.pricePkr) || 1));
  const origNum = Math.max(priceNum, Math.round(Number(updates.originalPricePkr) || priceNum));
  const cleanCategory = (updates.category || 'Featured').trim().slice(0, 80);
  const cleanSubcategory = (updates.subcategory || cleanCategory).trim().slice(0, 80);
  const cleanBrand = updates.brand.trim().slice(0, 60) || product.brand || 'ZENOVA';
  const cleanColors = updates.colors.map((c) => c.trim()).filter(Boolean).slice(0, 12);

  const sourceGallery =
    updates.gallery && updates.gallery.length > 0
      ? updates.gallery
      : product.gallery && product.gallery.length > 0
      ? product.gallery
      : [updates.imageUrl || product.imageUrl];

  const cleanGallery = sourceGallery
    .filter((img): img is string => typeof img === 'string' && img.trim().length >= 5)
    .slice(0, 6);
  const resolvedGallery = cleanGallery.length > 0 ? cleanGallery : [product.imageUrl];
  const resolvedImageUrl = resolvedGallery[0] || updates.imageUrl || product.imageUrl;

  const cleanColorImageIndexes =
    updates.colorImageIndexes !== undefined
      ? sanitizeColorImageIndexes(cleanColors, updates.colorImageIndexes, resolvedGallery.length)
      : sanitizeColorImageIndexes(cleanColors, product.colorImageIndexes, resolvedGallery.length);

  try {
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
        soldCount: Math.max(0, Math.round(Number(product.soldCount || 0))),
        rating: Math.min(5, Math.max(0, Number(product.rating || 4.8))),
        reviewCount: Math.max(0, Math.round(Number(product.reviewCount || 1))),
        imageUrl: resolvedImageUrl,
        gallery: resolvedGallery,
        colors: cleanColors,
        ...(Object.keys(cleanColorImageIndexes).length > 0
          ? { colorImageIndexes: cleanColorImageIndexes }
          : {}),
        ...(product.specs && Object.keys(product.specs).length > 0 ? { specs: product.specs } : {}),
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
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateProductStockStatus(
  product: Product,
  nextStatus: StockStatus,
  nextAvailable: boolean,
  nextStock?: number
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Admin login required');

  const resolvedStock =
    nextStatus === 'out_of_stock'
      ? 0
      : nextStock !== undefined
      ? Math.max(0, Math.round(nextStock))
      : product.stock > 0
      ? product.stock
      : 25;

  const path = `products/${product.id}`;
  try {
    if (product.isSeedFallback) {
      const { isSeedFallback: _ignored, id, ...rest } = product;
      await setDoc(doc(db, 'products', id), {
        ...rest,
        stock: resolvedStock,
        stockStatus: nextStatus,
        isAvailable: nextAvailable,
        imageLocked: true,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'products', product.id), {
        stock: resolvedStock,
        stockStatus: nextStatus,
        isAvailable: nextAvailable,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateProductVisibility(
  product: Product,
  nextActive: boolean
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Admin login required');

  const path = `products/${product.id}`;
  try {
    if (product.isSeedFallback) {
      const { isSeedFallback: _ignored, id, ...rest } = product;
      await setDoc(doc(db, 'products', id), {
        ...rest,
        isActive: nextActive,
        imageLocked: true,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'products', product.id), {
        isActive: nextActive,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeProduct(productId: string): Promise<void> {
  await ensureAdminWriteAccess();
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Upserts all missing video catalog products into Firestore without overwriting
 * items already customized or stored in Firestore.
 */
export async function seedStarterCatalog(): Promise<number> {
  const user = auth.currentUser;
  if (!user) throw new Error('Admin login required');

  const existingSnap = await getDocs(collection(db, 'products'));
  const existingIds = new Set(existingSnap.docs.map((d) => d.id));
  const missing = INITIAL_SEED_PRODUCTS.filter((item) => !existingIds.has(item.id));
  if (missing.length === 0) {
    return 0;
  }

  const batch = writeBatch(db);
  for (const item of missing) {
    const { isSeedFallback: _ignored, id, ...rest } = item;
    batch.set(doc(db, 'products', id), {
      ...rest,
      imageLocked: true,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return missing.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }
}

// --- Categories CRUD with Image Upload & Locking ---

export async function seedDefaultCategories(): Promise<number> {
  const user = auth.currentUser;
  if (!user) throw new Error('Admin login required');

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

  try {
    await batch.commit();
    return changeCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'categories');
  }
}

export async function createCategoryRecord(input: {
  name: string;
  imageUrl?: string;
  subcategories: SubCategoryItem[];
  sortOrder?: number;
}): Promise<string> {
  const user = await ensureAdminWriteAccess();

  const safeId = slugifyId('cat', input.name) + '-' + Date.now().toString(36);
  const cleanName = input.name.trim().slice(0, 80);
  const hasUploadedImage = Boolean(input.imageUrl && input.imageUrl.trim().length > 0);
  const finalImageUrl = hasUploadedImage
    ? input.imageUrl!.trim()
    : getCategoryDefaultImage(cleanName);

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

  try {
    await setDoc(doc(db, 'categories', safeId), payload);
    return safeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `categories/${safeId}`);
  }
}

export async function uploadCategoryCoverImageAndLock(
  category: CategoryGroup,
  imageUrl: string,
  fallbackIndex = 0
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Admin login required');

  const catId = category.id || slugifyId('cat', category.name);
  const path = `categories/${catId}`;

  try {
    if (category.isSeedFallback) {
      await setDoc(doc(db, 'categories', catId), {
        name: category.name.slice(0, 80),
        imageUrl,
        imageLocked: false,
        subcategories: category.subcategories.slice(0, 30),
        sortOrder: category.sortOrder ?? fallbackIndex,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'categories', catId), {
        imageUrl,
        imageLocked: false,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function addOrUpdateSubcategoryImage(
  category: CategoryGroup,
  subcategory: SubCategoryItem,
  fallbackIndex = 0
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Admin login required');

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

  try {
    if (category.isSeedFallback) {
      await setDoc(doc(db, 'categories', catId), {
        name: category.name.slice(0, 80),
        ...(category.imageUrl ? { imageUrl: category.imageUrl } : {}),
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
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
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
  const user = await ensureAdminWriteAccess();

  const catId = category.id || slugifyId('cat', category.name);
  const path = `categories/${catId}`;

  const cleanName = updates.name.trim().slice(0, 80);
  if (cleanName.length < 2) {
    throw new Error('Category name must be at least 2 characters.');
  }

  const cleanSortOrder = Math.max(0, Math.min(1000, Math.round(updates.sortOrder)));
  const cleanSubcategories: SubCategoryItem[] = updates.subcategories
    .filter((s) => s.name.trim().length >= 1)
    .slice(0, 30)
    .map((s) => ({
      name: s.name.trim().slice(0, 80),
      accent: (s.accent || '#FB7701').slice(0, 24),
      ...(s.imageUrl ? { imageUrl: s.imageUrl } : {}),
      imageLocked: false,
    }));

  try {
    if (category.isSeedFallback) {
      const finalImage = updates.newImageUrl || category.imageUrl;
      await setDoc(doc(db, 'categories', catId), {
        name: cleanName,
        ...(finalImage ? { imageUrl: finalImage } : {}),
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
          ? { imageUrl: updates.newImageUrl, imageLocked: false }
          : { imageLocked: false }),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeCategoryRecord(categoryId: string): Promise<void> {
  await ensureAdminWriteAccess();
  const path = `categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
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
  status: OrderStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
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
  try {
    await updateDoc(doc(db, 'support_tickets', ticketId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `support_tickets/${ticketId}`);
  }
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
  if (!user) throw new Error('Authentication required');

  const adminRef = doc(db, 'admins', user.uid);
  const existingAdmin = await getDoc(adminRef);
  if (!existingAdmin.exists()) {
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

export async function inviteOrUpdateTeamMember(input: {
  name: string;
  email: string;
  role: AdminRole;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Admin login required');

  const cleanEmail = input.email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Please enter a valid Gmail address.');
  }
  if (cleanEmail === ADMIN_EMAIL.toLowerCase()) {
    throw new Error('Primary owner account already holds root CEO access.');
  }

  const inviteId = emailToInviteId(cleanEmail);
  const path = `team_invites/${inviteId}`;
  try {
    await setDoc(doc(db, 'team_invites', inviteId), {
      name: input.name.trim().slice(0, 100),
      email: cleanEmail.slice(0, 160),
      role: input.role,
      status: 'Active',
      grantedBy: user.uid,
      grantedByEmail: (user.email || ADMIN_EMAIL).toLowerCase(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateTeamMemberRoleOrStatus(
  invite: TeamMemberInvite,
  updates: { role?: AdminRole; status?: 'Active' | 'Suspended' }
): Promise<void> {
  const path = `team_invites/${invite.id}`;
  const nextRole = updates.role || invite.role;
  const nextStatus = updates.status || invite.status;
  try {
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
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeTeamMember(invite: TeamMemberInvite): Promise<void> {
  try {
    await deleteDoc(doc(db, 'team_invites', invite.id));
    if (invite.claimedUid) {
      await deleteDoc(doc(db, 'admins', invite.claimedUid));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `team_invites/${invite.id}`);
  }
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

export async function saveStoreConfig(input: StoreConfig): Promise<void> {
  const user = await ensureAdminWriteAccess();

  const clampStr = (val: string | undefined, fallback: string, min: number, max: number) => {
    const clean = (val || '').trim().slice(0, max);
    return clean.length >= min ? clean : fallback.slice(0, max);
  };

  const pageSize = Math.min(
    100,
    Math.max(10, Math.round(Number(input.defaultPageSize) || DEFAULT_STORE_CONFIG.defaultPageSize))
  );
  const deliveryFeePkr = Math.min(
    50000,
    Math.max(0, Math.round(Number(input.deliveryFeePkr ?? DEFAULT_STORE_CONFIG.deliveryFeePkr)))
  );
  const freeDeliveryThresholdPkr = Math.min(
    1000000,
    Math.max(
      0,
      Math.round(
        Number(input.freeDeliveryThresholdPkr ?? DEFAULT_STORE_CONFIG.freeDeliveryThresholdPkr)
      )
    )
  );

  const cleanLogo = safeLogoSrc(input.logoUrl);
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
  const cleanOgImageUrl = sanitizeSeoImageUrl(input.ogImageUrl);
  let cleanCanonical = '';
  if (input.seoCanonicalUrl && input.seoCanonicalUrl.trim()) {
    const parsedCanonical = safeExternalUrl(input.seoCanonicalUrl);
    if (!parsedCanonical) {
      throw new Error('Canonical URL must start with https:// or http://');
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

  const payload = {
    brandName: clampStr(input.brandName, DEFAULT_STORE_CONFIG.brandName, 2, 60),
    ...(cleanLogo ? { logoUrl: cleanLogo.slice(0, 250000) } : {}),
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
    ...(input.heroBannerImage && input.heroBannerImage.trim().length > 0
      ? { heroBannerImage: input.heroBannerImage.slice(0, 250000) }
      : {}),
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

  try {
    await setDoc(doc(db, 'store_config', 'main'), payload);
    writeCachedStoreConfig(normalizeStoreConfig(payload as unknown as Partial<StoreConfig>));
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error || '').toLowerCase();
    if (msg.includes('permission-denied') || msg.includes('insufficient permissions')) {
      try {
        await user.getIdToken(true);
        await setDoc(doc(db, 'store_config', 'main'), payload);
        writeCachedStoreConfig(normalizeStoreConfig(payload as unknown as Partial<StoreConfig>));
        return;
      } catch (retryError) {
        handleFirestoreError(retryError, OperationType.WRITE, 'store_config/main');
      }
    }
    handleFirestoreError(error, OperationType.WRITE, 'store_config/main');
  }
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
  try {
    await deleteDoc(doc(db, 'product_reviews', reviewId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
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
  const user = auth.currentUser;
  if (!user) throw new Error('Admin login required to export website backup.');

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
  const user = auth.currentUser;
  if (!user) throw new Error('Admin login required to restore backup.');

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

        const cleanBrand = String(prod.brand || 'ZENOVA').trim().slice(0, 60) || 'ZENOVA';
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
        const soldCount = Math.min(
          100000000,
          Math.max(0, Math.round(Number(prod.soldCount) || 0))
        );
        const rating = Math.min(5, Math.max(0, Number(prod.rating) || 4.8));
        const reviewCount = Math.min(
          10000000,
          Math.max(0, Math.round(Number(prod.reviewCount) || 1))
        );

        const rawGallery = Array.isArray(prod.gallery)
          ? prod.gallery.filter(
              (img): img is string =>
                typeof img === 'string' && img.trim().length >= 5 && img.trim().length <= 250000
            )
          : [];
        const fallbackImg =
          typeof prod.imageUrl === 'string' && prod.imageUrl.trim().length >= 5
            ? prod.imageUrl.trim().slice(0, 250000)
            : '/assets/hero-banner-studio.jpg';
        const gallery = (rawGallery.length > 0 ? rawGallery : [fallbackImg]).slice(0, 6);
        const imageUrl = gallery[0] || fallbackImg;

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

