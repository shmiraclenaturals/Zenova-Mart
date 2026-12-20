import type { Product } from '../types';

export const COOKIE_CONSENT_KEY = 'zenova_cookie_consent_v1';
export type CookieConsentStatus = 'accepted' | 'essential' | null;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __zenovaGaInitializedId?: string;
  }
}

const GA_ID_REGEX = /^G-[A-Z0-9]{4,20}$/;

export function getCookieConsent(): CookieConsentStatus {
  try {
    const val = localStorage.getItem(COOKIE_CONSENT_KEY);
    if (val === 'accepted' || val === 'essential') return val;
    return null;
  } catch {
    return null;
  }
}

export function setCookieConsent(choice: 'accepted' | 'essential'): void {
  try {
    localStorage.setItem(COOKIE_CONSENT_KEY, choice);
  } catch {
    // ignore storage errors
  }

  if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
    window.gtag('consent', 'update', {
      analytics_storage: choice === 'accepted' ? 'granted' : 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
  }
}

export function resolveGaMeasurementId(configId?: string): string {
  const fromConfig = (configId || '').trim().toUpperCase();
  if (GA_ID_REGEX.test(fromConfig)) return fromConfig;
  const fromEnv = (import.meta.env.VITE_GA_MEASUREMENT_ID || '').trim().toUpperCase();
  if (GA_ID_REGEX.test(fromEnv)) return fromEnv;
  return '';
}

export function initGa4(configId?: string): string {
  if (typeof window === 'undefined' || typeof document === 'undefined') return '';
  const id = resolveGaMeasurementId(configId);
  if (!id) return '';

  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };
  }

  if (window.__zenovaGaInitializedId === id) {
    return id;
  }

  const consent = getCookieConsent();
  window.gtag('consent', 'default', {
    analytics_storage: consent === 'accepted' ? 'granted' : 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    wait_for_update: 500,
  });

  window.gtag('js', new Date());
  window.gtag('config', id, {
    send_page_view: false,
    anonymize_ip: true,
    currency: 'PKR',
  });

  const scriptId = 'zenova-ga4-gtag';
  const existingTagForId = document.querySelector(
    `script[src*="googletagmanager.com/"][src*="id=${CSS.escape(id)}"]`
  );
  if (!document.getElementById(scriptId) && !existingTagForId) {
    const script = document.createElement('script');
    script.id = scriptId;
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
    document.head.appendChild(script);
  }

  window.__zenovaGaInitializedId = id;
  return id;
}

function emitGaEvent(eventName: string, params: Record<string, unknown>): void {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
  if (!window.__zenovaGaInitializedId) return;
  window.gtag('event', eventName, params);
}

export function trackPageView(pagePath: string, pageTitle: string): void {
  emitGaEvent('page_view', {
    page_path: pagePath,
    page_title: pageTitle,
    page_location: typeof window !== 'undefined' ? window.location.href : undefined,
  });
}

export function trackViewItem(product: Product): void {
  emitGaEvent('view_item', {
    currency: 'PKR',
    value: Math.round(Number(product.pricePkr) || 0),
    items: [
      {
        item_id: product.id,
        item_name: product.title,
        item_category: product.category,
        price: Math.round(Number(product.pricePkr) || 0),
        quantity: 1,
      },
    ],
  });
}

export function trackAddToCart(product: Product, quantity: number): void {
  const unitPrice = Math.round(Number(product.pricePkr) || 0);
  const qty = Math.max(1, Math.round(quantity));
  emitGaEvent('add_to_cart', {
    currency: 'PKR',
    value: unitPrice * qty,
    items: [
      {
        item_id: product.id,
        item_name: product.title,
        item_category: product.category,
        price: unitPrice,
        quantity: qty,
      },
    ],
  });
}

export function trackBeginCheckout(
  items: Array<{ product: Product; quantity: number }>,
  totalPkr: number
): void {
  emitGaEvent('begin_checkout', {
    currency: 'PKR',
    value: Math.round(Number(totalPkr) || 0),
    items: items.map((item) => ({
      item_id: item.product.id,
      item_name: item.product.title,
      item_category: item.product.category,
      price: Math.round(Number(item.product.pricePkr) || 0),
      quantity: Math.max(1, Math.round(item.quantity)),
    })),
  });
}

export function trackPurchase(
  orderCode: string,
  items: Array<{ product: Product; quantity: number }>,
  totalPkr: number,
  deliveryFeePkr: number
): void {
  emitGaEvent('purchase', {
    transaction_id: orderCode,
    currency: 'PKR',
    value: Math.round(Number(totalPkr) || 0),
    shipping: Math.max(0, Math.round(Number(deliveryFeePkr) || 0)),
    payment_type: 'Cash on Delivery',
    items: items.map((item) => ({
      item_id: item.product.id,
      item_name: item.product.title,
      item_category: item.product.category,
      price: Math.round(Number(item.product.pricePkr) || 0),
      quantity: Math.max(1, Math.round(item.quantity)),
    })),
  });
}

export function trackLead(channel: string, label: string): void {
  emitGaEvent('generate_lead', {
    lead_source: channel,
    lead_label: label,
  });
}
