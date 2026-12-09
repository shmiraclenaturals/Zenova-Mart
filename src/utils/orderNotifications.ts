import { DEFAULT_STORE_CONFIG, StoreConfig } from '../types';
import { formatPkr, formatWhatsAppDisplay } from './whatsapp';

export type SimulatedChannel = 'sms' | 'whatsapp';
export type DispatchStage = 'queued' | 'sending' | 'delivered';

export interface CodConfirmationNotificationPayload {
  orderCode: string;
  customerName: string;
  phone: string;
  city: string;
  address?: string;
  totalPkr: number;
  subtotalPkr?: number;
  deliveryFeePkr?: number;
  itemCount: number;
  primaryItemTitle: string;
  channelLabel?: string;
  storeConfig?: Pick<
    StoreConfig,
    'brandName' | 'primaryWhatsapp' | 'freeShippingEnabled'
  >;
}

export function formatClockTime(date: Date = new Date()): string {
  return date.toLocaleTimeString('en-PK', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function maskDisplayPhone(rawPhone: string): string {
  const trimmed = (rawPhone || '').trim();
  return trimmed || '03XX-XXXXXXX';
}

export function buildSimulatedSmsConfirmationText(
  payload: CodConfirmationNotificationPayload
): string {
  const brand = (payload.storeConfig?.brandName || DEFAULT_STORE_CONFIG.brandName).trim();
  const helpline = formatWhatsAppDisplay(
    payload.storeConfig?.primaryWhatsapp || DEFAULT_STORE_CONFIG.primaryWhatsapp
  );
  const shortTitle =
    payload.primaryItemTitle.length > 36
      ? `${payload.primaryItemTitle.slice(0, 33).trim()}...`
      : payload.primaryItemTitle;
  const itemsLabel =
    payload.itemCount > 1
      ? `${shortTitle} (+${payload.itemCount - 1} more)`
      : shortTitle;

  return `${brand}: Dear ${payload.customerName}, your COD order #${payload.orderCode} (${itemsLabel}) for ${formatPkr(
    payload.totalPkr
  )} is CONFIRMED for ${payload.city} delivery. Pay cash on parcel arrival. 7-day return & helpline: ${helpline}.`;
}

export function buildSimulatedWhatsAppConfirmationText(
  payload: CodConfirmationNotificationPayload
): string {
  const brand = (payload.storeConfig?.brandName || DEFAULT_STORE_CONFIG.brandName).trim();
  const helpline = formatWhatsAppDisplay(
    payload.storeConfig?.primaryWhatsapp || DEFAULT_STORE_CONFIG.primaryWhatsapp
  );
  const shippingText =
    typeof payload.deliveryFeePkr === 'number' && payload.deliveryFeePkr > 0
      ? formatPkr(payload.deliveryFeePkr)
      : payload.storeConfig?.freeShippingEnabled
      ? 'FREE'
      : 'Standard COD';

  const lines = [
    `*${brand} — Order Confirmed*`,
    `Assalam-o-Alaikum ${payload.customerName},`,
    `Your Cash on Delivery order *#${payload.orderCode}* has been received and queued for dispatch.`,
    ``,
    `*Summary:*`,
    `• Items: ${payload.primaryItemTitle}${
      payload.itemCount > 1 ? ` + ${payload.itemCount - 1} more item(s)` : ''
    }`,
    ...(typeof payload.subtotalPkr === 'number'
      ? [`• Subtotal: ${formatPkr(payload.subtotalPkr)}`]
      : []),
    `• Delivery: ${shippingText}`,
    `• Total Payable on Delivery: *${formatPkr(payload.totalPkr)}*`,
    `• City: ${payload.city}`,
    ...(payload.address ? [`• Address: ${payload.address}`] : []),
    ``,
    `Rider will call ${maskDisplayPhone(payload.phone)} before delivery. Support: ${helpline}`,
  ];

  return lines.join('\n');
}
