import nodemailer from 'nodemailer';

export interface OrderEmailItem {
  productId: string;
  title: string;
  pricePkr: number;
  quantity: number;
  color: string;
}

export interface OrderEmailPayload {
  orderId: string;
  orderCode: string;
  customerName: string;
  phone: string;
  city: string;
  address: string;
  notes: string;
  paymentMethod: string;
  channel: string;
  status: string;
  items: OrderEmailItem[];
  subtotalPkr: number;
  deliveryFeePkr: number;
  totalPkr: number;
  createdAtIso?: string;
}

export interface EmailDispatchResult {
  delivered: boolean;
  duplicate?: boolean;
  provider?: 'sendgrid' | 'nodemailer';
  reason?: string;
  messageId?: string;
}

export type EmailProviderName = 'sendgrid' | 'nodemailer' | null;

const SENT_ORDER_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_SENT_CACHE_SIZE = 500;
const sentOrdersCache = new Map<string, number>();

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_PER_IP = 8;
const notifyRateBuckets = new Map<string, { count: number; resetAt: number }>();

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function hasUnsafeKeysDeep(value: unknown, depth = 0): boolean {
  if (depth > 6 || !value || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    return value.some((item) => hasUnsafeKeysDeep(item, depth + 1));
  }
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (UNSAFE_KEYS.has(k) || k.startsWith('$')) return true;
    if (hasUnsafeKeysDeep(v, depth + 1)) return true;
  }
  return false;
}

function cleanSingleLine(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\r\n\t\0]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function cleanMultiLine(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\0/g, '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, maxLen);
}

function escapeEmailHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatPkr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `Rs. ${safe.toLocaleString('en-PK')}`;
}

function formatChannelLabel(channel: string): string {
  switch (channel) {
    case 'cod_checkout':
      return 'Website COD Checkout';
    case 'whatsapp_03367887262':
      return 'WhatsApp (0336-7887262)';
    case 'whatsapp_03214883442':
      return 'WhatsApp (0321-4883442)';
    case 'whatsapp_03314425942':
      return 'WhatsApp (0331-4425942)';
    default:
      return channel || 'Website COD';
  }
}

export function isValidEmailAddress(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 254 || /[\r\n]/.test(trimmed)) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export function checkOrderNotifyRateLimit(ipKey: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const key = (ipKey || 'unknown').slice(0, 96);
  const existing = notifyRateBuckets.get(key);
  if (!existing || now >= existing.resetAt) {
    if (notifyRateBuckets.size > 1000) {
      for (const [k, v] of notifyRateBuckets.entries()) {
        if (now >= v.resetAt) notifyRateBuckets.delete(k);
      }
    }
    notifyRateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (existing.count >= RATE_MAX_PER_IP) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)) };
  }
  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

function hasRecentlySentOrder(orderId: string): boolean {
  const now = Date.now();
  const sentAt = sentOrdersCache.get(orderId);
  if (!sentAt) return false;
  if (now - sentAt > SENT_ORDER_TTL_MS) {
    sentOrdersCache.delete(orderId);
    return false;
  }
  return true;
}

function markOrderSent(orderId: string): void {
  const now = Date.now();
  if (sentOrdersCache.size >= MAX_SENT_CACHE_SIZE) {
    const oldestKey = sentOrdersCache.keys().next().value;
    if (oldestKey) sentOrdersCache.delete(oldestKey);
  }
  sentOrdersCache.set(orderId, now);
}

export function validateOrderEmailPayload(raw: unknown): {
  valid: boolean;
  payload?: OrderEmailPayload;
  error?: string;
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Order payload must be a JSON object.' };
  }
  if (hasUnsafeKeysDeep(raw)) {
    return { valid: false, error: 'Unsafe keys detected in payload.' };
  }

  const obj = raw as Record<string, unknown>;
  // Support both flat order objects and webhook envelopes ({ event, data / order })
  const source =
    obj.order && typeof obj.order === 'object' && !Array.isArray(obj.order)
      ? (obj.order as Record<string, unknown>)
      : obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)
      ? (obj.data as Record<string, unknown>)
      : obj;

  const orderId = cleanSingleLine(source.orderId ?? source.id, 128);
  const orderCode = cleanSingleLine(source.orderCode, 32);
  const customerName = cleanSingleLine(source.customerName, 100);
  const phone = cleanSingleLine(source.phone, 24);
  const city = cleanSingleLine(source.city, 60);
  const address = cleanMultiLine(source.address, 300);
  const notes = cleanMultiLine(source.notes, 300);
  const paymentMethod = cleanSingleLine(source.paymentMethod || 'COD', 24) || 'COD';
  const channel = cleanSingleLine(source.channel || 'cod_checkout', 48) || 'cod_checkout';
  const status = cleanSingleLine(source.status || 'Pending', 32) || 'Pending';

  if (!orderId || !/^[a-zA-Z0-9_-]{3,128}$/.test(orderId)) {
    return { valid: false, error: 'Valid orderId is required.' };
  }
  if (!orderCode || orderCode.length < 3) {
    return { valid: false, error: 'Valid orderCode is required.' };
  }
  if (customerName.length < 2) {
    return { valid: false, error: 'Valid customerName is required.' };
  }
  if (phone.length < 7) {
    return { valid: false, error: 'Valid phone number is required.' };
  }
  if (!Array.isArray(source.items) || source.items.length === 0 || source.items.length > 30) {
    return { valid: false, error: 'Order must contain 1 to 30 items.' };
  }

  const items: OrderEmailItem[] = [];
  for (const rawItem of source.items) {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
      return { valid: false, error: 'Each order item must be an object.' };
    }
    const it = rawItem as Record<string, unknown>;
    const title = cleanSingleLine(it.title, 180);
    const productId = cleanSingleLine(it.productId || it.id || 'item', 128) || 'item';
    const color = cleanSingleLine(it.color, 60);
    const quantity = Math.round(Number(it.quantity));
    const pricePkr = Math.round(Number(it.pricePkr));
    if (!title || !Number.isFinite(quantity) || quantity < 1 || quantity > 500) {
      return { valid: false, error: 'Invalid item title or quantity.' };
    }
    if (!Number.isFinite(pricePkr) || pricePkr < 0 || pricePkr > 50_000_000) {
      return { valid: false, error: 'Invalid item price.' };
    }
    items.push({ productId, title, pricePkr, quantity, color });
  }

  const computedItemsSubtotal = items.reduce((sum, it) => sum + it.pricePkr * it.quantity, 0);
  const rawSubtotal = Number(source.subtotalPkr);
  const subtotalPkr =
    Number.isFinite(rawSubtotal) && rawSubtotal > 0 && rawSubtotal <= 50_000_000
      ? Math.round(rawSubtotal)
      : computedItemsSubtotal;
  const rawDelivery = Number(source.deliveryFeePkr);
  const deliveryFeePkr =
    Number.isFinite(rawDelivery) && rawDelivery >= 0 && rawDelivery <= 100_000
      ? Math.round(rawDelivery)
      : 0;
  const rawTotal = Number(source.totalPkr);
  const totalPkr =
    Number.isFinite(rawTotal) && rawTotal > 0 && rawTotal <= 50_100_000
      ? Math.round(rawTotal)
      : subtotalPkr + deliveryFeePkr;

  const createdAtIso = cleanSingleLine(source.createdAtIso ?? source.createdAt, 64) || undefined;

  return {
    valid: true,
    payload: {
      orderId,
      orderCode,
      customerName,
      phone,
      city,
      address,
      notes,
      paymentMethod,
      channel,
      status,
      items,
      subtotalPkr,
      deliveryFeePkr,
      totalPkr,
      createdAtIso,
    },
  };
}

export function buildOrderEmailContent(
  order: OrderEmailPayload,
  adminUrl = 'https://zenovamart.indevs.in/admin'
): { subject: string; text: string; html: string } {
  const safeSubjectCode = order.orderCode.replace(/[\r\n]+/g, '').slice(0, 32);
  const safeSubjectName = order.customerName.replace(/[\r\n]+/g, '').slice(0, 60);
  const subject = `New Order ${safeSubjectCode} — ${formatPkr(order.totalPkr)} (${safeSubjectName})`;

  const dateLabel = (() => {
    try {
      const d = order.createdAtIso ? new Date(order.createdAtIso) : new Date();
      if (Number.isNaN(d.getTime())) return new Date().toUTCString();
      return d.toLocaleString('en-PK', {
        timeZone: 'Asia/Karachi',
        dateStyle: 'medium',
        timeStyle: 'short',
      });
    } catch {
      return new Date().toUTCString();
    }
  })();

  const channelLabel = formatChannelLabel(order.channel);
  const totalItemCount = order.items.reduce((sum, it) => sum + it.quantity, 0);

  const textLines = [
    `NEW ORDER RECEIVED — ZENOVA MART`,
    `Order Code: ${order.orderCode}`,
    `Order ID: ${order.orderId}`,
    `Date (PKT): ${dateLabel}`,
    `Payment Method: ${order.paymentMethod}`,
    `Channel: ${channelLabel}`,
    `Status: ${order.status}`,
    ``,
    `CUSTOMER DETAILS`,
    `Name: ${order.customerName}`,
    `Phone: ${order.phone}`,
    `City: ${order.city || 'Not specified'}`,
    `Address: ${order.address || 'Not specified'}`,
    ...(order.notes ? [`Notes: ${order.notes}`] : []),
    ``,
    `ITEMS PURCHASED (${totalItemCount} unit${totalItemCount === 1 ? '' : 's'})`,
    ...order.items.map(
      (it, idx) =>
        `${idx + 1}. ${it.title}${it.color ? ` [${it.color}]` : ''} — Qty: ${it.quantity} × ${formatPkr(
          it.pricePkr
        )} = ${formatPkr(it.pricePkr * it.quantity)}`
    ),
    ``,
    `Subtotal: ${formatPkr(order.subtotalPkr)}`,
    `Delivery Fee: ${order.deliveryFeePkr === 0 ? 'FREE' : formatPkr(order.deliveryFeePkr)}`,
    `TOTAL PAYABLE: ${formatPkr(order.totalPkr)}`,
    ``,
    `Manage Order: ${adminUrl}`,
  ];

  const rowsHtml = order.items
    .map(
      (it) => `
      <tr>
        <td style="padding:10px 12px;border-bottom:1px solid #eeeeee;font-size:13px;color:#111111;">
          <strong>${escapeEmailHtml(it.title)}</strong>
          ${
            it.color
              ? `<div style="font-size:11px;color:#666666;margin-top:2px;">Variant: ${escapeEmailHtml(
                  it.color
                )}</div>`
              : ''
          }
          <div style="font-size:10px;color:#888888;margin-top:2px;">ID: ${escapeEmailHtml(
            it.productId
          )}</div>
        </td>
        <td style="padding:10px 8px;border-bottom:1px solid #eeeeee;font-size:13px;color:#111111;text-align:center;">
          ${it.quantity}
        </td>
        <td style="padding:10px 12px;border-bottom:1px solid #eeeeee;font-size:13px;color:#111111;text-align:right;white-space:nowrap;">
          ${escapeEmailHtml(formatPkr(it.pricePkr * it.quantity))}
        </td>
      </tr>`
    )
    .join('');

  const safeAdminHref = /^https?:\/\//i.test(adminUrl) ? escapeEmailHtml(adminUrl) : 'https://zenovamart.indevs.in/admin';

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:20px;background-color:#f6f6f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#111111;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e5e5e5;border-radius:12px;overflow:hidden;">
      <tr>
        <td style="background:#111111;padding:20px 24px;border-bottom:4px solid #FB7701;">
          <div style="font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#FB7701;font-weight:700;">Zenova Mart · New Order Alert</div>
          <div style="font-size:22px;font-weight:800;color:#ffffff;margin-top:4px;">${escapeEmailHtml(
            order.orderCode
          )} &nbsp;·&nbsp; ${escapeEmailHtml(formatPkr(order.totalPkr))}</div>
          <div style="font-size:12px;color:#d4d4d4;margin-top:4px;">${escapeEmailHtml(
            dateLabel
          )} PKT &nbsp;|&nbsp; ${escapeEmailHtml(channelLabel)}</div>
        </td>
      </tr>
      <tr>
        <td style="padding:20px 24px;">
          <h2 style="margin:0 0 10px 0;font-size:14px;text-transform:uppercase;letter-spacing:0.6px;color:#C94500;">Customer Details</h2>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#fafafa;border:1px solid #eeeeee;border-radius:8px;padding:12px;margin-bottom:20px;">
            <tr><td style="padding:4px 8px;font-size:13px;color:#555555;width:110px;"><strong>Name</strong></td><td style="padding:4px 8px;font-size:13px;color:#111111;">${escapeEmailHtml(order.customerName)}</td></tr>
            <tr><td style="padding:4px 8px;font-size:13px;color:#555555;"><strong>Phone</strong></td><td style="padding:4px 8px;font-size:13px;color:#111111;">${escapeEmailHtml(order.phone)}</td></tr>
            <tr><td style="padding:4px 8px;font-size:13px;color:#555555;"><strong>City</strong></td><td style="padding:4px 8px;font-size:13px;color:#111111;">${escapeEmailHtml(order.city || 'Not specified')}</td></tr>
            <tr><td style="padding:4px 8px;font-size:13px;color:#555555;vertical-align:top;"><strong>Address</strong></td><td style="padding:4px 8px;font-size:13px;color:#111111;">${escapeEmailHtml(order.address || 'Not specified').replace(/\n/g, '<br/>')}</td></tr>
            ${
              order.notes
                ? `<tr><td style="padding:4px 8px;font-size:13px;color:#555555;vertical-align:top;"><strong>Notes</strong></td><td style="padding:4px 8px;font-size:13px;color:#111111;">${escapeEmailHtml(order.notes).replace(/\n/g, '<br/>')}</td></tr>`
                : ''
            }
          </table>

          <h2 style="margin:0 0 10px 0;font-size:14px;text-transform:uppercase;letter-spacing:0.6px;color:#C94500;">Items Purchased (${totalItemCount})</h2>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #eeeeee;border-radius:8px;border-collapse:collapse;margin-bottom:18px;">
            <thead>
              <tr style="background:#f9f9f9;">
                <th style="padding:10px 12px;text-align:left;font-size:12px;color:#555555;border-bottom:1px solid #e5e5e5;">Product</th>
                <th style="padding:10px 8px;text-align:center;font-size:12px;color:#555555;border-bottom:1px solid #e5e5e5;">Qty</th>
                <th style="padding:10px 12px;text-align:right;font-size:12px;color:#555555;border-bottom:1px solid #e5e5e5;">Amount</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>

          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:20px;">
            <tr>
              <td style="padding:4px 0;font-size:13px;color:#555555;">Subtotal</td>
              <td style="padding:4px 0;font-size:13px;color:#111111;text-align:right;">${escapeEmailHtml(formatPkr(order.subtotalPkr))}</td>
            </tr>
            <tr>
              <td style="padding:4px 0;font-size:13px;color:#555555;">Delivery Fee</td>
              <td style="padding:4px 0;font-size:13px;color:#111111;text-align:right;">${
                order.deliveryFeePkr === 0 ? 'FREE' : escapeEmailHtml(formatPkr(order.deliveryFeePkr))
              }</td>
            </tr>
            <tr>
              <td style="padding:10px 0 0 0;font-size:16px;font-weight:800;color:#111111;border-top:2px solid #111111;">Total Payable (${escapeEmailHtml(order.paymentMethod)})</td>
              <td style="padding:10px 0 0 0;font-size:16px;font-weight:800;color:#C94500;text-align:right;border-top:2px solid #111111;">${escapeEmailHtml(formatPkr(order.totalPkr))}</td>
            </tr>
          </table>

          <div style="text-align:center;margin-top:8px;">
            <a href="${safeAdminHref}" style="display:inline-block;background:#C94500;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;padding:12px 24px;border-radius:8px;">Open Order in Admin Panel</a>
          </div>
        </td>
      </tr>
      <tr>
        <td style="padding:12px 24px;background:#fafafa;border-top:1px solid #eeeeee;font-size:11px;color:#777777;text-align:center;">
          Order ID: ${escapeEmailHtml(order.orderId)} &nbsp;·&nbsp; Status: ${escapeEmailHtml(order.status)}
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text: textLines.join('\n'), html };
}

export function getEmailNotifierStatus(): {
  configured: boolean;
  provider: EmailProviderName;
  missingVars: string[];
} {
  const notifyTo = (process.env.ORDER_NOTIFY_EMAIL || '').trim();
  const fromAddr = (process.env.EMAIL_FROM || '').trim();
  const preferred = (process.env.EMAIL_PROVIDER || '').trim().toLowerCase();
  const sendgridKey = (process.env.SENDGRID_API_KEY || '').trim();
  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();

  const hasSendgrid = Boolean(sendgridKey);
  const hasSmtp = Boolean(smtpHost && smtpUser && smtpPass);

  let provider: EmailProviderName = null;
  if (preferred === 'sendgrid' && hasSendgrid) provider = 'sendgrid';
  else if (preferred === 'nodemailer' && hasSmtp) provider = 'nodemailer';
  else if (hasSendgrid) provider = 'sendgrid';
  else if (hasSmtp) provider = 'nodemailer';

  const missingVars: string[] = [];
  if (!isValidEmailAddress(notifyTo)) missingVars.push('ORDER_NOTIFY_EMAIL');
  if (!isValidEmailAddress(fromAddr || smtpUser)) missingVars.push('EMAIL_FROM');
  if (!provider) missingVars.push('SENDGRID_API_KEY (or SMTP_HOST + SMTP_USER + SMTP_PASS)');

  return {
    configured: Boolean(provider && isValidEmailAddress(notifyTo) && isValidEmailAddress(fromAddr || smtpUser)),
    provider,
    missingVars,
  };
}

async function sendViaSendGrid(opts: {
  apiKey: string;
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<EmailDispatchResult> {
  const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${opts.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: opts.to }] }],
      from: { email: opts.from, name: 'Zenova Mart Orders' },
      subject: opts.subject,
      content: [
        { type: 'text/plain', value: opts.text },
        { type: 'text/html', value: opts.html },
      ],
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    return {
      delivered: false,
      provider: 'sendgrid',
      reason: `SendGrid returned HTTP ${res.status}`,
    };
  }

  return {
    delivered: true,
    provider: 'sendgrid',
    messageId: res.headers.get('x-message-id') || undefined,
  };
}

async function sendViaNodemailer(opts: {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<EmailDispatchResult> {
  const transporter = nodemailer.createTransport({
    host: opts.host,
    port: opts.port,
    secure: opts.secure,
    auth: {
      user: opts.user,
      pass: opts.pass,
    },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  });

  const info = await transporter.sendMail({
    from: `"Zenova Mart Orders" <${opts.from}>`,
    to: opts.to,
    subject: opts.subject,
    text: opts.text,
    html: opts.html,
  });

  return {
    delivered: true,
    provider: 'nodemailer',
    messageId: info.messageId || undefined,
  };
}

export async function dispatchNewOrderEmail(
  order: OrderEmailPayload,
  adminUrl?: string
): Promise<EmailDispatchResult> {
  if (hasRecentlySentOrder(order.orderId)) {
    return { delivered: true, duplicate: true, reason: 'Order notification already sent.' };
  }

  const status = getEmailNotifierStatus();
  if (!status.configured || !status.provider) {
    return {
      delivered: false,
      reason: `Email service not configured (missing: ${status.missingVars.join(', ')})`,
    };
  }

  const notifyTo = (process.env.ORDER_NOTIFY_EMAIL || '').trim();
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const fromAddr = (process.env.EMAIL_FROM || smtpUser).trim();
  const { subject, text, html } = buildOrderEmailContent(order, adminUrl);

  try {
    let result: EmailDispatchResult;
    if (status.provider === 'sendgrid') {
      result = await sendViaSendGrid({
        apiKey: (process.env.SENDGRID_API_KEY || '').trim(),
        from: fromAddr,
        to: notifyTo,
        subject,
        text,
        html,
      });
    } else {
      const portRaw = Number(process.env.SMTP_PORT || 465);
      const port = Number.isFinite(portRaw) && portRaw > 0 && portRaw <= 65535 ? Math.round(portRaw) : 465;
      const secureEnv = (process.env.SMTP_SECURE || '').trim().toLowerCase();
      const secure = secureEnv === 'true' ? true : secureEnv === 'false' ? false : port === 465;
      result = await sendViaNodemailer({
        host: (process.env.SMTP_HOST || '').trim(),
        port,
        secure,
        user: smtpUser,
        pass: (process.env.SMTP_PASS || '').trim(),
        from: fromAddr,
        to: notifyTo,
        subject,
        text,
        html,
      });
    }

    if (result.delivered) {
      markOrderSent(order.orderId);
    }
    return result;
  } catch (err) {
    // Log only non-secret summary message server-side
    const safeMsg = err instanceof Error ? err.message.slice(0, 120) : 'Email dispatch failed';
    console.error(`[order-email] Delivery failed via ${status.provider}:`, safeMsg);
    return {
      delivered: false,
      provider: status.provider,
      reason: 'Email delivery failed on the mail provider.',
    };
  }
}
