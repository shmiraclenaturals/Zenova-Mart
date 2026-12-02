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
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, db, getSessionId, handleFirestoreError, OperationType } from '../lib/firebase';
import { sanitizeColorImageIndexes } from '../utils/colorMapping';
import { normalizeSocialUrl, safeLogoSrc } from '../utils/whatsapp';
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
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required');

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
  const user = auth.currentUser;
  if (!user) throw new Error('Admin login required');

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
  const user = auth.currentUser;
  if (!user) throw new Error('Admin login required');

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
  const user = auth.currentUser;
  if (!user) throw new Error('Admin login required');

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

const STORE_CONFIG_CACHE_KEY = 'zenova_store_config_v1';

function normalizeStoreConfig(data: Partial<StoreConfig>): StoreConfig {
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

  return {
    ...DEFAULT_STORE_CONFIG,
    ...data,
    logoUrl: safeLogoSrc(data.logoUrl) || '',
    shippingBarTitle,
    shippingBarSubtitle,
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
  };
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

export async function fetchStoreConfigFast(): Promise<StoreConfig | null> {
  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${encodeURIComponent(
      firebaseConfig.firestoreDatabaseId
    )}/documents/store_config/main`;
    const res = await fetch(endpoint, { method: 'GET' });
    if (!res.ok) return null;
    const json = (await res.json()) as { fields?: Record<string, FirestoreRestValue> };
    if (!json?.fields) return null;
    const raw = decodeFirestoreRestFields(json.fields) as Partial<StoreConfig>;
    const normalized = normalizeStoreConfig(raw);
    writeCachedStoreConfig(normalized);
    return normalized;
  } catch {
    return null;
  }
}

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
  const user = auth.currentUser;
  if (!user) throw new Error('Admin login required');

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
    updatedBy: user.uid,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'store_config', 'main'), payload);
  } catch (error) {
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


