import { z } from 'zod';
import { DEFAULT_STORE_CONFIG, Product, StockStatus } from '../../../types';

const SAFE_IMAGE_PATTERN = /^(https?:\/\/|data:image\/(jpeg|jpg|png|webp|gif);base64,|\/)/i;

export const productImageSchema = z.object({
  id: z.string().min(1),
  url: z
    .string()
    .min(5, 'Image URL is too short')
    .max(250000, 'Image payload exceeds 250KB storage limit')
    .refine((val) => !val.trim().toLowerCase().startsWith('blob:'), {
      message: 'Temporary blob URLs cannot be persisted. Please upload the file directly.',
    })
    .refine((val) => SAFE_IMAGE_PATTERN.test(val.trim()), {
      message: 'Image must be a valid HTTPS/HTTP URL or compressed image upload.',
    }),
  alt: z.string().max(120).default(''),
  source: z.enum(['upload', 'url', 'existing']).default('upload'),
});

export const variantMatrixRowSchema = z.object({
  id: z.string().min(1),
  size: z.string().trim().min(1, 'Size is required').max(30),
  color: z.string().trim().min(1, 'Color is required').max(40),
  sku: z.string().trim().min(2, 'Variant SKU required').max(40),
  barcode: z.string().trim().max(48).default(''),
  stock: z.number().int().min(0, 'Stock cannot be negative').max(100000),
  priceOverridePkr: z.number().int().min(1).max(10000000).nullable().default(null),
});

export const addProductFormSchema = z
  .object({
    // Basic Info
    title: z
      .string()
      .trim()
      .min(2, 'Product title must be at least 2 characters.')
      .max(180, 'Product title must be 180 characters or fewer.'),
    brand: z
      .string()
      .trim()
      .min(1, 'Brand name is required.')
      .max(60, 'Brand name must be 60 characters or fewer.'),
    description: z
      .string()
      .trim()
      .min(5, 'Description must be at least 5 characters.')
      .max(2000, 'Description must be 2000 characters or fewer.'),
    pricePkr: z
      .number()
      .finite('Enter a valid selling price.')
      .min(1, 'Selling price must be at least Rs. 1.')
      .max(10000000, 'Selling price cannot exceed Rs. 10,000,000.'),
    originalPricePkr: z
      .number()
      .finite('Enter a valid original price.')
      .min(1, 'Original price must be at least Rs. 1.')
      .max(20000000, 'Original price cannot exceed Rs. 20,000,000.'),
    badgeText: z.string().trim().max(40, 'Badge must be 40 characters or fewer.').default(''),
    isActive: z.boolean().default(true),

    // Media
    images: z
      .array(productImageSchema)
      .min(1, 'Upload at least 1 product image.')
      .max(6, 'Maximum 6 product images allowed.'),
    primaryImageIndex: z.number().int().min(0).max(5).default(0),

    // Inventory & Variants
    sku: z.string().trim().max(40, 'Base SKU must be 40 characters or fewer.').default(''),
    baseStock: z.number().int().min(0).max(1000000).default(25),
    stockStatus: z.enum(['in_stock', 'low_stock', 'out_of_stock', 'pre_order']).default('in_stock'),
    isAvailable: z.boolean().default(true),
    sizeOptions: z.array(z.string().trim().min(1).max(30)).max(8).default([]),
    colorOptions: z.array(z.string().trim().min(1).max(40)).max(12).default(['Standard']),
    variants: z.array(variantMatrixRowSchema).max(60).default([]),

    // Category Taxonomy
    category: z
      .string()
      .trim()
      .min(2, 'Select a category.')
      .max(80, 'Category name must be 80 characters or fewer.'),
    subcategory: z
      .string()
      .trim()
      .min(1, 'Select or enter a subcategory.')
      .max(80, 'Subcategory name must be 80 characters or fewer.'),
    tags: z.array(z.string().trim().min(1).max(30)).max(10).default([]),

    // Shipping
    weightGrams: z.number().int().min(0, 'Weight cannot be negative').max(100000).default(350),
    deliveryChargePkr: z
      .number()
      .int()
      .min(0, 'Delivery charge cannot be negative')
      .max(50000)
      .default(200),
    codEnabled: z.boolean().default(true),
    dispatchTime: z.string().trim().max(60).default('24–48 Hours Nationwide'),

    // SEO
    seoTitle: z.string().trim().max(70, 'SEO title should stay under 70 characters.').default(''),
    seoDescription: z
      .string()
      .trim()
      .max(170, 'Meta description should stay under 170 characters.')
      .default(''),
    seoSlug: z
      .string()
      .trim()
      .max(100)
      .refine((v) => v === '' || /^[a-z0-9-]+$/.test(v), {
        message: 'Slug may only contain lowercase letters, numbers, and hyphens.',
      })
      .default(''),
  })
  .superRefine((data, ctx) => {
    if (data.originalPricePkr < data.pricePkr) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['originalPricePkr'],
        message: 'Original (MRP) price must be greater than or equal to selling price.',
      });
    }
    if (data.primaryImageIndex >= data.images.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['primaryImageIndex'],
        message: 'Primary image selection is out of range.',
      });
    }
    const seenSkus = new Set<string>();
    for (const v of data.variants) {
      const key = v.sku.toUpperCase();
      if (seenSkus.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['variants'],
          message: `Duplicate variant SKU detected: ${v.sku}`,
        });
        break;
      }
      seenSkus.add(key);
    }
  });

export type ProductImageItem = z.infer<typeof productImageSchema>;
export type VariantMatrixRow = z.infer<typeof variantMatrixRowSchema>;
export type AddProductFormValues = z.infer<typeof addProductFormSchema>;

export function slugifySeo(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function buildSkuToken(raw: string, fallback = 'VAR'): string {
  const token = (raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 5);
  return token || fallback;
}

export function generateVariantMatrix(
  baseSku: string,
  sizes: string[],
  colors: string[],
  existing: VariantMatrixRow[],
  defaultStock = 10
): VariantMatrixRow[] {
  const cleanSizes = sizes.length > 0 ? sizes : ['Standard'];
  const cleanColors = colors.length > 0 ? colors : ['Standard'];
  const prefix = buildSkuToken(baseSku || 'ZM', 'ZM');

  const existingByKey = new Map<string, VariantMatrixRow>();
  for (const row of existing) {
    existingByKey.set(`${row.size.toLowerCase()}__${row.color.toLowerCase()}`, row);
  }

  const next: VariantMatrixRow[] = [];
  for (const size of cleanSizes) {
    for (const color of cleanColors) {
      if (next.length >= 60) break;
      const key = `${size.toLowerCase()}__${color.toLowerCase()}`;
      const found = existingByKey.get(key);
      if (found) {
        next.push(found);
        continue;
      }
      const sku = `${prefix}-${buildSkuToken(size, 'SZ')}-${buildSkuToken(color, 'CL')}`.slice(
        0,
        40
      );
      next.push({
        id: `var-${key.replace(/[^a-z0-9_]/g, '')}-${next.length}`,
        size,
        color,
        sku,
        barcode: '',
        stock: Math.max(0, Math.round(defaultStock)),
        priceOverridePkr: null,
      });
    }
  }
  return next;
}

export function computeSyncedStock(values: AddProductFormValues): number {
  if (values.variants.length > 0) {
    return values.variants.reduce((sum, v) => sum + Math.max(0, Math.round(v.stock || 0)), 0);
  }
  return Math.max(0, Math.round(values.baseStock || 0));
}

export function deriveStockStatus(totalStock: number, requested: StockStatus): StockStatus {
  if (requested === 'pre_order') return 'pre_order';
  if (totalStock <= 0) return 'out_of_stock';
  if (totalStock <= 5) return 'low_stock';
  return requested === 'low_stock' ? 'low_stock' : 'in_stock';
}

export function createInitialProductFormValues(
  defaultBrand = DEFAULT_STORE_CONFIG.brandName,
  defaultCategory = 'Electronics',
  defaultSubcategory = 'Audio & Earbuds',
  defaultDeliveryFee = DEFAULT_STORE_CONFIG.deliveryFeePkr
): AddProductFormValues {
  const baseSku = `ZM-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  return {
    title: '',
    brand: defaultBrand,
    description: '',
    pricePkr: 0,
    originalPricePkr: 0,
    badgeText: 'Hot Deal',
    isActive: true,
    images: [],
    primaryImageIndex: 0,
    sku: baseSku,
    baseStock: 25,
    stockStatus: 'in_stock',
    isAvailable: true,
    sizeOptions: [],
    colorOptions: ['Black', 'White'],
    variants: [],
    category: defaultCategory,
    subcategory: defaultSubcategory,
    tags: [],
    weightGrams: 350,
    deliveryChargePkr: Math.max(0, Math.round(defaultDeliveryFee || 0)),
    codEnabled: true,
    dispatchTime: '24–48 Hours Nationwide',
    seoTitle: '',
    seoDescription: '',
    seoSlug: '',
  };
}

export interface EnterpriseProductApiPayload {
  endpoint: string;
  method: 'POST';
  schemaVersion: '2026-01';
  product: {
    title: string;
    brand: string;
    sku: string;
    badgeText: string;
    isActive: boolean;
    category: string;
    subcategory: string;
    tags: string[];
    description: string;
    pricing: {
      currency: 'PKR';
      pricePkr: number;
      originalPricePkr: number;
      discountPercent: number;
    };
    inventory: {
      syncedTotalStock: number;
      stockStatus: StockStatus;
      isAvailable: boolean;
      variantCount: number;
    };
    media: {
      primaryImageUrl: string;
      galleryCount: number;
      containsBlobUrls: boolean;
    };
    variants: Array<{
      size: string;
      color: string;
      sku: string;
      barcode: string | null;
      stock: number;
      priceOverridePkr: number | null;
    }>;
    shipping: {
      weightGrams: number;
      deliveryChargePkr: number;
      codEnabled: boolean;
      dispatchTime: string;
    };
    seo: {
      title: string;
      metaDescription: string;
      slug: string;
      canonicalUrl: string;
    };
  };
}

function summarizeImageForPreview(url: string): string {
  if (url.startsWith('data:image/')) {
    return `${url.slice(0, 42)}...[persisted-base64:${Math.round(url.length / 1024)}KB]`;
  }
  return url;
}

export function buildEnterpriseApiPayload(
  values: AddProductFormValues
): EnterpriseProductApiPayload {
  const totalStock = computeSyncedStock(values);
  const price = Math.max(0, Math.round(values.pricePkr || 0));
  const orig = Math.max(price, Math.round(values.originalPricePkr || price));
  const discountPercent = orig > price ? Math.round(((orig - price) / orig) * 100) : 0;
  const primaryImg = values.images[values.primaryImageIndex]?.url || values.images[0]?.url || '';
  const slug = values.seoSlug.trim() || slugifySeo(values.title || 'new-product');
  const resolvedSeoTitle = (values.seoTitle.trim() || values.title.trim() || 'Product Name').slice(
    0,
    70
  );
  const resolvedSeoDesc = (
    values.seoDescription.trim() ||
    values.description.trim() ||
    'Order online with Cash on Delivery across Pakistan at Zenova Mart.'
  ).slice(0, 170);

  return {
    endpoint: '/api/v1/admin/products',
    method: 'POST',
    schemaVersion: '2026-01',
    product: {
      title: values.title.trim(),
      brand: values.brand.trim(),
      sku: values.sku.trim(),
      badgeText: values.badgeText.trim(),
      isActive: values.isActive,
      category: values.category.trim(),
      subcategory: values.subcategory.trim(),
      tags: values.tags,
      description: values.description.trim(),
      pricing: {
        currency: 'PKR',
        pricePkr: price,
        originalPricePkr: orig,
        discountPercent,
      },
      inventory: {
        syncedTotalStock: totalStock,
        stockStatus: deriveStockStatus(totalStock, values.stockStatus),
        isAvailable: values.isAvailable && totalStock > 0,
        variantCount: values.variants.length,
      },
      media: {
        primaryImageUrl: primaryImg ? summarizeImageForPreview(primaryImg) : '',
        galleryCount: values.images.length,
        containsBlobUrls: values.images.some((i) => i.url.trim().toLowerCase().startsWith('blob:')),
      },
      variants: values.variants.map((v) => ({
        size: v.size,
        color: v.color,
        sku: v.sku,
        barcode: v.barcode.trim() || null,
        stock: Math.max(0, Math.round(v.stock || 0)),
        priceOverridePkr: v.priceOverridePkr,
      })),
      shipping: {
        weightGrams: Math.max(0, Math.round(values.weightGrams || 0)),
        deliveryChargePkr: Math.max(0, Math.round(values.deliveryChargePkr || 0)),
        codEnabled: values.codEnabled,
        dispatchTime: values.dispatchTime.trim(),
      },
      seo: {
        title: resolvedSeoTitle,
        metaDescription: resolvedSeoDesc,
        slug,
        canonicalUrl: `https://zenovamart.indevs.in/product/${slug || 'new-product'}`,
      },
    },
  };
}

export function buildFirestoreProductInput(
  values: AddProductFormValues
): Omit<Product, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'imageLocked'> {
  const orderedImages = [...values.images];
  const safePrimaryIdx = Math.min(
    Math.max(0, values.primaryImageIndex),
    Math.max(0, orderedImages.length - 1)
  );
  if (safePrimaryIdx > 0 && orderedImages[safePrimaryIdx]) {
    const [primary] = orderedImages.splice(safePrimaryIdx, 1);
    orderedImages.unshift(primary);
  }
  const gallery = orderedImages.map((i) => i.url).slice(0, 6);
  const pricePkr = Math.max(1, Math.round(values.pricePkr));
  const originalPricePkr = Math.max(pricePkr, Math.round(values.originalPricePkr));
  const discountPercent =
    originalPricePkr > pricePkr
      ? Math.min(99, Math.round(((originalPricePkr - pricePkr) / originalPricePkr) * 100))
      : 0;
  const totalStock = computeSyncedStock(values);
  const stockStatus = deriveStockStatus(totalStock, values.stockStatus);

  // Pack compact shipping, SEO & variant summary into Firestore specs map (<= 15 keys limit)
  const specs: Record<string, string> = {};
  if (values.weightGrams > 0) specs['Weight'] = `${values.weightGrams} g`;
  specs['Delivery Charge'] =
    values.deliveryChargePkr > 0 ? `Rs. ${values.deliveryChargePkr}` : 'Free Delivery';
  specs['COD Available'] = values.codEnabled ? 'Yes' : 'No';
  if (values.dispatchTime.trim()) specs['Dispatch'] = values.dispatchTime.trim().slice(0, 60);
  if (values.sizeOptions.length > 0) specs['Sizes'] = values.sizeOptions.join(', ').slice(0, 120);
  if (values.tags.length > 0) specs['Tags'] = values.tags.join(', ').slice(0, 120);
  if (values.seoTitle.trim()) specs['SEO Title'] = values.seoTitle.trim().slice(0, 70);
  if (values.seoDescription.trim())
    specs['SEO Description'] = values.seoDescription.trim().slice(0, 170);
  if (values.seoSlug.trim()) specs['SEO Slug'] = values.seoSlug.trim().slice(0, 100);
  if (values.variants.length > 0) {
    specs['Variants'] = `${values.variants.length} SKUs (${totalStock} pcs total)`;
    const matrixSummary = values.variants
      .slice(0, 8)
      .map((v) => `${v.sku}:${v.stock}`)
      .join(', ');
    specs['Variant SKUs'] = matrixSummary.slice(0, 180);
    const barcodeList = values.variants
      .filter((v) => v.barcode.trim())
      .slice(0, 6)
      .map((v) => `${v.sku}=${v.barcode.trim()}`)
      .join(', ');
    if (barcodeList) specs['Barcodes'] = barcodeList.slice(0, 180);
  }

  return {
    title: values.title.trim().slice(0, 180),
    brand: values.brand.trim().slice(0, 60) || DEFAULT_STORE_CONFIG.brandName,
    category: values.category.trim().slice(0, 80),
    subcategory: values.subcategory.trim().slice(0, 80),
    description: values.description.trim().slice(0, 2000),
    pricePkr,
    originalPricePkr,
    discountPercent,
    stock: stockStatus === 'out_of_stock' ? 0 : totalStock,
    stockStatus,
    isAvailable: values.isAvailable && stockStatus !== 'out_of_stock',
    sku: values.sku.trim().slice(0, 40) || undefined,
    soldCount: 25000,
    rating: 4.9,
    reviewCount: 0,
    imageUrl: gallery[0] || '',
    gallery,
    colors:
      values.colorOptions.length > 0 ? values.colorOptions.slice(0, 12) : ['Standard'],
    specs,
    badgeText: values.badgeText.trim().slice(0, 40),
    isActive: values.isActive,
  };
}
