import { CartItem, Product, StoreConfig } from '../types';
import { resolveColorGalleryIndex } from './colorMapping';

export function formatPkr(amount: number): string {
  return `Rs.${Math.round(amount).toLocaleString('en-PK')}`;
}

export function calculateDeliveryFee(
  subtotalPkr: number,
  storeConfig?: Pick<
    StoreConfig,
    'deliveryFeePkr' | 'freeDeliveryThresholdPkr' | 'freeShippingEnabled'
  >
): number {
  if (subtotalPkr <= 0) return 0;
  const baseFee = Math.max(0, Math.round(Number(storeConfig?.deliveryFeePkr ?? 0)));
  if (!storeConfig?.freeShippingEnabled) {
    return baseFee;
  }
  const threshold = Math.max(0, Math.round(Number(storeConfig?.freeDeliveryThresholdPkr ?? 0)));
  if (threshold > 0 && subtotalPkr >= threshold) {
    return 0;
  }
  return baseFee;
}

export function isFreeShippingActive(
  storeConfig?: Pick<StoreConfig, 'deliveryFeePkr' | 'freeShippingEnabled'>,
  computedDeliveryFee?: number
): boolean {
  if (!storeConfig?.freeShippingEnabled) return false;
  const fee =
    typeof computedDeliveryFee === 'number'
      ? computedDeliveryFee
      : Math.max(0, Math.round(Number(storeConfig?.deliveryFeePkr ?? 0)));
  return fee === 0;
}

export function formatWhatsAppDisplay(rawOrFormatted: string): string {
  const digits = rawOrFormatted.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('0')) {
    return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  }
  if (digits.length === 12 && digits.startsWith('92')) {
    const local = `0${digits.slice(2)}`;
    return `${local.slice(0, 4)}-${local.slice(4)}`;
  }
  return rawOrFormatted.trim();
}

export function toIntlWhatsApp(rawOrFormatted: string): string {
  const digits = rawOrFormatted.replace(/\D/g, '');
  if (!digits) return '923367887262';
  if (digits.startsWith('0')) return `92${digits.slice(1)}`;
  if (digits.startsWith('92')) return digits;
  return digits;
}

export function getDisplayProductId(product: Pick<Product, 'id' | 'sku'>): string {
  const customSku = product.sku?.trim();
  if (customSku) return customSku;
  const compact = product.id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase();
  return `ZM-${compact || 'ITEM'}`;
}

const PUBLIC_LIVE_ORIGIN = 'https://zenovamart.indevs.in';

export function getPublicShareOrigin(): string {
  if (typeof window === 'undefined') return PUBLIC_LIVE_ORIGIN;
  const host = (window.location.hostname || '').toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host.startsWith('ais-dev-')
  ) {
    return PUBLIC_LIVE_ORIGIN;
  }
  return window.location.origin;
}

export function getProductShareUrl(productId: string, displayPid?: string): string {
  const origin = getPublicShareOrigin();
  const url = new URL(`${origin}/`);
  url.searchParams.set('product', productId);
  if (displayPid) {
    url.searchParams.set('pid', displayPid);
  }
  return url.toString();
}

export function getProductImageApiUrl(productId: string): string {
  return `${getPublicShareOrigin()}/og/product/${encodeURIComponent(productId)}.jpg`;
}

export function getProductAbsoluteImageUrl(
  product: Pick<Product, 'id' | 'imageUrl' | 'gallery' | 'colors' | 'colorImageIndexes'>,
  color?: string
): string {
  if (typeof window === 'undefined') return '';
  const colorIdx = color ? resolveColorGalleryIndex(product, color) : 0;
  const raw = (product.gallery?.[colorIdx] || product.imageUrl || '').trim();
  if (!raw) return getProductImageApiUrl(product.id);
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith('/')) {
    return `${window.location.origin}${raw}`;
  }
  if (raw.startsWith('./')) {
    return `${window.location.origin}/${raw.slice(2)}`;
  }
  return getProductImageApiUrl(product.id);
}

export async function compressOrderItemImage(rawUrl: string): Promise<string> {
  let trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('./src/assets/')) {
    trimmed = `/${trimmed.slice(2)}`;
  }
  if (!trimmed.startsWith('data:')) {
    return trimmed.slice(0, 500);
  }
  if (trimmed.length <= 45000) {
    return trimmed;
  }
  if (typeof document === 'undefined') {
    return trimmed.length <= 90000 ? trimmed : '';
  }
  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const passes = [
          { size: 200, quality: 0.72 },
          { size: 160, quality: 0.6 },
          { size: 120, quality: 0.5 },
          { size: 96, quality: 0.42 },
        ];
        for (const pass of passes) {
          const scale = Math.min(pass.size / img.width, pass.size / img.height, 1);
          const w = Math.max(40, Math.round(img.width * scale));
          const h = Math.max(40, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const compressed = canvas.toDataURL('image/jpeg', pass.quality);
          if (compressed.length <= 90000) {
            resolve(compressed);
            return;
          }
        }
        resolve(trimmed.length <= 95000 ? trimmed : '');
      } catch {
        resolve(trimmed.length <= 95000 ? trimmed : '');
      }
    };
    img.onerror = () => resolve(trimmed.length <= 95000 ? trimmed : '');
    img.src = trimmed;
  });
}

export interface WhatsAppCustomerInfo {
  orderCode?: string;
  name?: string;
  phone?: string;
  city?: string;
  address?: string;
  notes?: string;
}

export function buildWhatsAppProductOrderUrl(
  intlPhone: string,
  product: Product,
  quantity: number,
  color: string,
  deliveryFeePkr = 0,
  freeShippingEnabled = false,
  customer?: WhatsAppCustomerInfo
): string {
  const subtotal = product.pricePkr * quantity;
  const cleanDelivery = Math.max(0, Math.round(deliveryFeePkr));
  const total = subtotal + cleanDelivery;
  const displayPid = getDisplayProductId(product);
  const link = getProductShareUrl(product.id, displayPid);
  const photoUrl = getProductAbsoluteImageUrl(product, color);
  const shippingLine =
    cleanDelivery > 0
      ? `Delivery Charges (COD): ${formatPkr(cleanDelivery)}`
      : freeShippingEnabled
      ? `Shipping: FREE`
      : `Payment: Cash on Delivery`;

  const header = customer?.orderCode
    ? `*Zenova Mart — New COD Order #${customer.orderCode}*`
    : `*Zenova Mart — New Cash on Delivery Order*`;

  const customerBlock = customer?.name
    ? [
        ``,
        `*Customer Delivery Details:*`,
        `Name: ${customer.name}`,
        `Phone / WhatsApp: ${customer.phone || ''}`,
        `City: ${customer.city || ''}`,
        `Address: ${customer.address || ''}`,
        ...(customer.notes ? [`Notes: ${customer.notes}`] : []),
      ]
    : [``, `Please share your Name, Phone & Address:`];

  const message = [
    header,
    `Product ID: ${displayPid}`,
    `Product: ${product.title}`,
    `Color/Option: ${color || 'Standard'}`,
    `Quantity: ${quantity}`,
    `Unit Price: ${formatPkr(product.pricePkr)}`,
    `Items Subtotal: ${formatPkr(subtotal)}`,
    shippingLine,
    `*Total Payable (COD): ${formatPkr(total)}*`,
    `Product Photo: ${photoUrl}`,
    `Product Link: ${link}`,
    ...customerBlock,
  ].join('\n');

  return `https://wa.me/${intlPhone}?text=${encodeURIComponent(message)}`;
}

export function buildWhatsAppCartOrderUrl(
  intlPhone: string,
  items: CartItem[],
  subtotalPkr: number,
  customer?: WhatsAppCustomerInfo,
  deliveryFeePkr = 0,
  freeShippingEnabled = false
): string {
  const lines = items.map((item, idx) => {
    const pid = getDisplayProductId(item.product);
    const photoUrl = getProductAbsoluteImageUrl(item.product, item.selectedColor);
    const productUrl = getProductShareUrl(item.product.id, pid);
    return [
      `${idx + 1}. [${pid}] ${item.product.title} (${item.selectedColor || 'Default'}) x${item.quantity} — ${formatPkr(
        item.product.pricePkr * item.quantity
      )}`,
      `   Photo: ${photoUrl}`,
      `   Link: ${productUrl}`,
    ].join('\n');
  });

  const cleanDelivery = items.length > 0 ? Math.max(0, Math.round(deliveryFeePkr)) : 0;
  const grandTotal = subtotalPkr + cleanDelivery;

  const header = customer?.orderCode
    ? `*Zenova Mart — COD Order #${customer.orderCode}*`
    : `*Zenova Mart — Cart Order (Cash on Delivery)*`;

  const customerBlock = customer?.name
    ? [
        ``,
        `*Customer Delivery Details:*`,
        `Name: ${customer.name}`,
        `Phone / WhatsApp: ${customer.phone || ''}`,
        `City: ${customer.city || ''}`,
        `Address: ${customer.address || ''}`,
        ...(customer.notes ? [`Notes: ${customer.notes}`] : []),
      ]
    : [``, `Please share your Name, Phone & Delivery Address below:`];

  const shippingLine =
    cleanDelivery > 0
      ? `Delivery Charges (COD): ${formatPkr(cleanDelivery)}`
      : freeShippingEnabled
      ? `Shipping: FREE`
      : `Payment: Cash on Delivery`;

  const message = [
    header,
    ...lines,
    ``,
    `Items Subtotal: ${formatPkr(subtotalPkr)}`,
    shippingLine,
    `*Total Payable (COD): ${formatPkr(grandTotal)}*`,
    ...customerBlock,
  ].join('\n');

  return `https://wa.me/${intlPhone}?text=${encodeURIComponent(message)}`;
}

export function buildWhatsAppSupportUrl(intlPhone: string, subject?: string): string {
  const message = [
    `*Zenova Mart — Customer Support & Complaints*`,
    subject ? `Topic: ${subject}` : `Assalam-o-Alaikum, I need assistance with my order / inquiry.`,
  ].join('\n');
  return `https://wa.me/${intlPhone}?text=${encodeURIComponent(message)}`;
}

export function buildSocialShareLinks(product: Product) {
  const displayPid = getDisplayProductId(product);
  const url = getProductShareUrl(product.id, displayPid);
  const imageUrl = getProductImageApiUrl(product.id);
  const text = `[Product ID: ${displayPid}] ${product.title} — ${formatPkr(product.pricePkr)}${product.discountPercent > 0 ? ` (${product.discountPercent}% OFF)` : ''} · Cash on Delivery on Zenova Mart!`;

  return {
    displayPid,
    url,
    imageUrl,
    text,
    whatsapp: `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}&quote=${encodeURIComponent(text)}`,
    twitter: `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
  };
}

export function normalizeSocialUrl(
  raw: string | undefined,
  platform: 'facebook' | 'tiktok' | 'instagram'
): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    throw new Error(`Invalid ${platform} URL.`);
  }

  let candidate = trimmed;
  if (candidate.startsWith('@')) {
    const handle = candidate.slice(1).replace(/^\/+/, '');
    if (platform === 'tiktok') candidate = `https://www.tiktok.com/@${handle}`;
    else if (platform === 'instagram') candidate = `https://www.instagram.com/${handle}`;
    else candidate = `https://www.facebook.com/${handle}`;
  } else if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error(`Please enter a valid ${platform} link (e.g. https://${platform}.com/...).`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Please use an https:// link for ${platform}.`);
  }

  return parsed.toString().slice(0, 300);
}

export function safeExternalUrl(raw: string | undefined): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function safeLogoSrc(raw: string | undefined): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (/^(\/assets\/|\/src\/assets\/|\.\/assets\/|\.\/src\/assets\/)[a-zA-Z0-9_./-]+$/.test(trimmed)) {
    return trimmed;
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  return safeExternalUrl(trimmed);
}

const OPTIMIZABLE_IMAGE_HOSTS = new Set([
  'www.markaz.app',
  'static.markaz.app',
  'markaz.app',
  'firebasestorage.googleapis.com',
]);

export function optimizeProductImageUrl(rawUrl: string | undefined, width = 400): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || typeof document === 'undefined') return trimmed;
  const hasApi = Boolean(document.querySelector('meta[name="zenova-api"][content="1"]'));
  if (!hasApi) {
    const resolveStaticWidth = (optPath: string): string => {
      if (width > 500 && optPath.endsWith('-400.webp')) {
        return optPath.replace(/-400\.webp$/, '-600.webp');
      }
      if (width <= 260 && optPath.endsWith('-400.webp')) {
        return optPath.replace(/-400\.webp$/, '-240.webp');
      }
      return optPath;
    };
    if (trimmed.startsWith('/assets/opt/')) {
      return resolveStaticWidth(trimmed);
    }
    if (typeof window !== 'undefined') {
      const optMap = (window as Window & { __zenovaOptImageMap?: Record<string, string> })
        .__zenovaOptImageMap;
      const mapped = optMap?.[trimmed];
      if (mapped && mapped.startsWith('/assets/opt/')) {
        return resolveStaticWidth(mapped);
      }
    }
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' &&
      OPTIMIZABLE_IMAGE_HOSTS.has(parsed.hostname.toLowerCase())
    ) {
      const safeW = Math.min(900, Math.max(120, Math.round(width)));
      return `/api/opt-image?url=${encodeURIComponent(parsed.toString())}&w=${safeW}`;
    }
  } catch {
    // non-HTTP or relative path
  }
  return trimmed;
}

export function buildProductImageSrcSet(rawUrl: string | undefined): string | undefined {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || typeof document === 'undefined') return undefined;
  const hasApi = Boolean(document.querySelector('meta[name="zenova-api"][content="1"]'));
  if (!hasApi) {
    let baseOpt = '';
    if (trimmed.startsWith('/assets/opt/') && /-400\.webp$/.test(trimmed)) {
      baseOpt = trimmed;
    } else if (typeof window !== 'undefined') {
      const optMap = (window as Window & { __zenovaOptImageMap?: Record<string, string> })
        .__zenovaOptImageMap;
      const mapped = optMap?.[trimmed];
      if (mapped && mapped.startsWith('/assets/opt/') && /-400\.webp$/.test(mapped)) {
        baseOpt = mapped;
      }
    }
    if (!baseOpt) return undefined;
    const w240 = baseOpt.replace(/-400\.webp$/, '-240.webp');
    const w600 = baseOpt.replace(/-400\.webp$/, '-600.webp');
    return `${w240} 240w, ${baseOpt} 400w, ${w600} 600w`;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' &&
      OPTIMIZABLE_IMAGE_HOSTS.has(parsed.hostname.toLowerCase())
    ) {
      const encoded = encodeURIComponent(parsed.toString());
      return `/api/opt-image?url=${encoded}&w=240 240w, /api/opt-image?url=${encoded}&w=400 400w, /api/opt-image?url=${encoded}&w=600 600w`;
    }
  } catch {
    // non-HTTP or relative path
  }
  return undefined;
}

export function isNonReturnableElectronics(
  product?: { category?: string; subcategory?: string; title?: string } | null
): boolean {
  if (!product) return false;
  const cat = (product.category || '').toLowerCase();
  const sub = (product.subcategory || '').toLowerCase();
  const combined = `${cat} ${sub}`;
  if (
    /\b(electronic|electronics|electronic accessories|electrical|smart home|appliances|mobile phones)\b/.test(
      combined
    )
  ) {
    return true;
  }
  return /\b(headphones|headsets|smart watches|speakers|chargers|cables|power banks|ring lights|cameras|massager|handsfree|mobile accessories|computer accessories)\b/.test(
    sub
  );
}
