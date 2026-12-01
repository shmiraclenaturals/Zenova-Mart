import { CartItem, Product, StoreConfig } from '../types';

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

export function getProductShareUrl(productId: string, displayPid?: string): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set('product', productId);
  if (displayPid) {
    url.searchParams.set('pid', displayPid);
  }
  return url.toString();
}

export function getProductImageApiUrl(productId: string): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}/api/product-image/${encodeURIComponent(productId)}`;
}

export function buildWhatsAppProductOrderUrl(
  intlPhone: string,
  product: Product,
  quantity: number,
  color: string,
  deliveryFeePkr = 0,
  freeShippingEnabled = false
): string {
  const subtotal = product.pricePkr * quantity;
  const cleanDelivery = Math.max(0, Math.round(deliveryFeePkr));
  const total = subtotal + cleanDelivery;
  const displayPid = getDisplayProductId(product);
  const link = getProductShareUrl(product.id, displayPid);
  const shippingLine =
    cleanDelivery > 0
      ? `Delivery Charges (COD): ${formatPkr(cleanDelivery)}`
      : freeShippingEnabled
      ? `Shipping: FREE`
      : `Payment: Cash on Delivery (Standard Delivery Applies)`;
  const message = [
    `*Zenova Mart — New Cash on Delivery Order*`,
    `Product ID: ${displayPid}`,
    `Product: ${product.title}`,
    `Color/Option: ${color || 'Standard'}`,
    `Quantity: ${quantity}`,
    `Unit Price: ${formatPkr(product.pricePkr)}`,
    `Items Subtotal: ${formatPkr(subtotal)}`,
    shippingLine,
    `*Total Payable (COD): ${formatPkr(total)}*`,
    `Product Link: ${link}`,
    ``,
    `Please confirm my Cash on Delivery order. Name / Address:`,
  ].join('\n');

  return `https://wa.me/${intlPhone}?text=${encodeURIComponent(message)}`;
}

export function buildWhatsAppCartOrderUrl(
  intlPhone: string,
  items: CartItem[],
  subtotalPkr: number,
  customer?: {
    orderCode?: string;
    name?: string;
    phone?: string;
    city?: string;
    address?: string;
  },
  deliveryFeePkr = 0,
  freeShippingEnabled = false
): string {
  const lines = items.map(
    (item, idx) =>
      `${idx + 1}. [${getDisplayProductId(item.product)}] ${item.product.title} (${item.selectedColor || 'Default'}) x${item.quantity} — ${formatPkr(
        item.product.pricePkr * item.quantity
      )}`
  );

  const cleanDelivery = items.length > 0 ? Math.max(0, Math.round(deliveryFeePkr)) : 0;
  const grandTotal = subtotalPkr + cleanDelivery;

  const header = customer?.orderCode
    ? `*Zenova Mart — COD Order #${customer.orderCode}*`
    : `*Zenova Mart — Cart Order (Cash on Delivery)*`;

  const customerBlock = customer?.name
    ? [
        ``,
        `Customer: ${customer.name}`,
        `Phone: ${customer.phone || ''}`,
        `City: ${customer.city || ''}`,
        `Address: ${customer.address || ''}`,
      ]
    : [``, `Please share your Name, Phone & Delivery Address below:`];

  const shippingLine =
    cleanDelivery > 0
      ? `Delivery Charges (COD): ${formatPkr(cleanDelivery)}`
      : freeShippingEnabled
      ? `Shipping: FREE`
      : `Payment: Cash on Delivery (Standard Delivery Applies)`;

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
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  return safeExternalUrl(trimmed);
}
