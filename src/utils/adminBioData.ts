import { AnalyticsEvent, Order, SupportTicket } from '../types';
import { formatPkr } from './whatsapp';

export type DateFilterPreset =
  | 'all_live'
  | 'today'
  | 'yesterday'
  | 'last_7'
  | 'last_30'
  | 'single_date'
  | 'custom_range';

export function extractRecordMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'object') {
    const rec = ts as {
      toMillis?: () => number;
      toDate?: () => Date;
      seconds?: number;
      _seconds?: number;
    };
    if (typeof rec.toMillis === 'function') return rec.toMillis();
    if (typeof rec.toDate === 'function') return rec.toDate().getTime();
    if (typeof rec.seconds === 'number') return rec.seconds * 1000;
    if (typeof rec._seconds === 'number') return rec._seconds * 1000;
  }
  return 0;
}

export function toLocalDateInputValue(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftLocalDateStr(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map((n) => Number(n));
  if (!y || !m || !d) return toLocalDateInputValue(new Date());
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return toLocalDateInputValue(dt);
}

export function getPresetDateBounds(
  preset: DateFilterPreset,
  singleDate: string,
  rangeStart: string,
  rangeEnd: string
): { startDate: Date | null; endDate: Date | null; label: string; isSingleDay: boolean } {
  const now = new Date();
  const todayStr = toLocalDateInputValue(now);

  if (preset === 'all_live') {
    return { startDate: null, endDate: null, label: 'All Live Records', isSingleDay: false };
  }

  let effectiveStartStr = todayStr;
  let effectiveEndStr = todayStr;
  let label = `Today (${todayStr})`;
  let isSingleDay = true;

  if (preset === 'yesterday') {
    const yStr = shiftLocalDateStr(todayStr, -1);
    effectiveStartStr = yStr;
    effectiveEndStr = yStr;
    label = `Yesterday (${yStr})`;
    isSingleDay = true;
  } else if (preset === 'last_7') {
    effectiveStartStr = shiftLocalDateStr(todayStr, -6);
    effectiveEndStr = todayStr;
    label = `Last 7 Days (${effectiveStartStr} to ${effectiveEndStr})`;
    isSingleDay = false;
  } else if (preset === 'last_30') {
    effectiveStartStr = shiftLocalDateStr(todayStr, -29);
    effectiveEndStr = todayStr;
    label = `Last 30 Days (${effectiveStartStr} to ${effectiveEndStr})`;
    isSingleDay = false;
  } else if (preset === 'single_date') {
    const target = singleDate || todayStr;
    effectiveStartStr = target;
    effectiveEndStr = target;
    label = formatHumanDateLabel(target);
    isSingleDay = true;
  } else if (preset === 'custom_range') {
    const a = rangeStart || todayStr;
    const b = rangeEnd || a;
    effectiveStartStr = a <= b ? a : b;
    effectiveEndStr = a <= b ? b : a;
    label =
      effectiveStartStr === effectiveEndStr
        ? formatHumanDateLabel(effectiveStartStr)
        : `${effectiveStartStr} to ${effectiveEndStr}`;
    isSingleDay = effectiveStartStr === effectiveEndStr;
  }

  const [sy, sm, sd] = effectiveStartStr.split('-').map(Number);
  const [ey, em, ed] = effectiveEndStr.split('-').map(Number);
  const startDate = new Date(sy, (sm || 1) - 1, sd || 1, 0, 0, 0, 0);
  const endDate = new Date(ey, (em || 1) - 1, ed || 1, 23, 59, 59, 999);

  return { startDate, endDate, label, isSingleDay };
}

export function formatHumanDateLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-PK', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatRecordTimestampPK(ts: unknown): string {
  const ms = extractRecordMillis(ts);
  if (!ms) return '—';
  return new Date(ms).toLocaleString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRecordTimeOnlyPK(ts: unknown): string {
  const ms = extractRecordMillis(ts);
  if (!ms) return '—';
  return new Date(ms).toLocaleTimeString('en-PK', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export interface CustomerBioEntry {
  key: string;
  customerName: string;
  phone: string;
  city: string;
  address: string;
  ordersCount: number;
  nonCancelledOrders: number;
  totalSpentPkr: number;
  lastOrderCode: string;
  lastOrderStatus: string;
  ticketsCount: number;
  lastActivityMs: number;
}

export function buildCustomerBioDirectory(
  orders: Order[],
  tickets: SupportTicket[]
): CustomerBioEntry[] {
  const map = new Map<string, CustomerBioEntry>();

  const normalizeKey = (phone: string, name: string) => {
    const digits = (phone || '').replace(/\D/g, '');
    if (digits.length >= 7) return `ph:${digits.slice(-10)}`;
    return `nm:${(name || 'guest').trim().toLowerCase()}`;
  };

  for (const ord of orders) {
    const key = normalizeKey(ord.phone, ord.customerName);
    const ms = extractRecordMillis(ord.createdAt);
    const existing = map.get(key);
    const validRevenue = ord.status !== 'Cancelled' ? ord.totalPkr : 0;

    if (!existing) {
      map.set(key, {
        key,
        customerName: ord.customerName,
        phone: ord.phone,
        city: ord.city,
        address: ord.address,
        ordersCount: 1,
        nonCancelledOrders: ord.status !== 'Cancelled' ? 1 : 0,
        totalSpentPkr: validRevenue,
        lastOrderCode: ord.orderCode,
        lastOrderStatus: ord.status,
        ticketsCount: 0,
        lastActivityMs: ms,
      });
    } else {
      existing.ordersCount += 1;
      if (ord.status !== 'Cancelled') {
        existing.nonCancelledOrders += 1;
        existing.totalSpentPkr += validRevenue;
      }
      if (ms >= existing.lastActivityMs) {
        existing.lastActivityMs = ms;
        existing.lastOrderCode = ord.orderCode;
        existing.lastOrderStatus = ord.status;
        if (ord.city) existing.city = ord.city;
        if (ord.address) existing.address = ord.address;
      }
    }
  }

  for (const tkt of tickets) {
    const key = normalizeKey(tkt.phone, tkt.customerName);
    const ms = extractRecordMillis(tkt.createdAt);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        key,
        customerName: tkt.customerName,
        phone: tkt.phone,
        city: 'Support Inquiry',
        address: tkt.subject,
        ordersCount: 0,
        nonCancelledOrders: 0,
        totalSpentPkr: 0,
        lastOrderCode: tkt.ticketCode,
        lastOrderStatus: `Ticket: ${tkt.status}`,
        ticketsCount: 1,
        lastActivityMs: ms,
      });
    } else {
      existing.ticketsCount += 1;
      if (ms > existing.lastActivityMs) {
        existing.lastActivityMs = ms;
      }
    }
  }

  return Array.from(map.values()).sort(
    (a, b) => b.totalSpentPkr - a.totalSpentPkr || b.lastActivityMs - a.lastActivityMs
  );
}

export interface ProductActivityRow {
  productId: string;
  productTitle: string;
  category: string;
  views: number;
  cartAdds: number;
  whatsappClicks: number;
  shareClicks: number;
  codCheckouts: number;
  unitsSold: number;
  revenuePkr: number;
}

export function buildProductActivityRows(
  orders: Order[],
  events: AnalyticsEvent[]
): ProductActivityRow[] {
  const map = new Map<string, ProductActivityRow>();

  const ensureRow = (productId: string, productTitle: string, category = 'Catalog') => {
    const key = productId || productTitle.toLowerCase();
    let row = map.get(key);
    if (!row) {
      row = {
        productId,
        productTitle: productTitle || productId,
        category,
        views: 0,
        cartAdds: 0,
        whatsappClicks: 0,
        shareClicks: 0,
        codCheckouts: 0,
        unitsSold: 0,
        revenuePkr: 0,
      };
      map.set(key, row);
    }
    return row;
  };

  for (const ev of events) {
    const row = ensureRow(ev.productId, ev.productTitle, ev.category);
    if (ev.eventType === 'view') row.views += 1;
    else if (ev.eventType === 'cart_add') row.cartAdds += 1;
    else if (ev.eventType === 'whatsapp_click') row.whatsappClicks += 1;
    else if (ev.eventType === 'share_click') row.shareClicks += 1;
    else if (ev.eventType === 'cod_checkout') row.codCheckouts += 1;
  }

  for (const ord of orders) {
    if (ord.status === 'Cancelled') continue;
    for (const item of ord.items) {
      const row = ensureRow(item.productId, item.title, 'Order Item');
      row.unitsSold += item.quantity;
      row.revenuePkr += item.pricePkr * item.quantity;
    }
  }

  return Array.from(map.values()).sort(
    (a, b) =>
      b.revenuePkr - a.revenuePkr ||
      b.unitsSold - a.unitsSold ||
      b.views + b.whatsappClicks - (a.views + a.whatsappClicks)
  );
}

export interface TimelineBucket {
  key: string;
  label: string;
  ordersCount: number;
  revenuePkr: number;
  eventsCount: number;
}

export function buildTimelineBuckets(
  orders: Order[],
  events: AnalyticsEvent[],
  isSingleDay: boolean
): TimelineBucket[] {
  if (isSingleDay) {
    const buckets: TimelineBucket[] = Array.from({ length: 24 }, (_, hour) => ({
      key: String(hour).padStart(2, '0'),
      label: `${String(hour).padStart(2, '0')}:00`,
      ordersCount: 0,
      revenuePkr: 0,
      eventsCount: 0,
    }));
    for (const ord of orders) {
      const ms = extractRecordMillis(ord.createdAt);
      if (!ms) continue;
      const hr = new Date(ms).getHours();
      const b = buckets[hr];
      if (b) {
        b.ordersCount += 1;
        if (ord.status !== 'Cancelled') b.revenuePkr += ord.totalPkr;
      }
    }
    for (const ev of events) {
      const ms = extractRecordMillis(ev.createdAt);
      if (!ms) continue;
      const hr = new Date(ms).getHours();
      const b = buckets[hr];
      if (b) b.eventsCount += 1;
    }
    return buckets;
  }

  const dayMap = new Map<string, TimelineBucket>();
  const ensureDay = (ms: number) => {
    const d = new Date(ms);
    const key = toLocalDateInputValue(d);
    let b = dayMap.get(key);
    if (!b) {
      b = {
        key,
        label: d.toLocaleDateString('en-PK', { day: '2-digit', month: 'short' }),
        ordersCount: 0,
        revenuePkr: 0,
        eventsCount: 0,
      };
      dayMap.set(key, b);
    }
    return b;
  };

  for (const ord of orders) {
    const ms = extractRecordMillis(ord.createdAt);
    if (!ms) continue;
    const b = ensureDay(ms);
    b.ordersCount += 1;
    if (ord.status !== 'Cancelled') b.revenuePkr += ord.totalPkr;
  }

  for (const ev of events) {
    const ms = extractRecordMillis(ev.createdAt);
    if (!ms) continue;
    const b = ensureDay(ms);
    b.eventsCount += 1;
  }

  return Array.from(dayMap.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(-14);
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '').replace(/\r?\n/g, ' ');
  if (/[",]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadDateBioCsv(params: {
  periodLabel: string;
  orders: Order[];
  customers: CustomerBioEntry[];
  tickets: SupportTicket[];
  productRows: ProductActivityRow[];
}): void {
  const lines: string[] = [];

  lines.push(`ZENOVA MART — DATE BIO-DATA REPORT,${escapeCsvCell(params.periodLabel)}`);
  lines.push(`Generated At,${escapeCsvCell(new Date().toLocaleString('en-PK'))}`);
  lines.push('');

  lines.push('=== CUSTOMER ORDERS BIO-DATA ===');
  lines.push(
    [
      'Order Code',
      'Date & Time',
      'Customer Name',
      'Phone / WhatsApp',
      'City',
      'Delivery Address',
      'Items Ordered',
      'Subtotal PKR',
      'Delivery Fee PKR',
      'Total PKR',
      'Channel',
      'Status',
      'Notes',
    ].join(',')
  );
  for (const ord of params.orders) {
    const itemSummary = ord.items
      .map((i) => `${i.quantity}x ${i.title} (${i.color || 'Std'})`)
      .join(' | ');
    lines.push(
      [
        escapeCsvCell(ord.orderCode),
        escapeCsvCell(formatRecordTimestampPK(ord.createdAt)),
        escapeCsvCell(ord.customerName),
        escapeCsvCell(ord.phone),
        escapeCsvCell(ord.city),
        escapeCsvCell(ord.address),
        escapeCsvCell(itemSummary),
        escapeCsvCell(ord.subtotalPkr ?? ord.totalPkr),
        escapeCsvCell(ord.deliveryFeePkr ?? 0),
        escapeCsvCell(ord.totalPkr),
        escapeCsvCell(ord.channel),
        escapeCsvCell(ord.status),
        escapeCsvCell(ord.notes || ''),
      ].join(',')
    );
  }

  lines.push('');
  lines.push('=== UNIQUE CUSTOMERS DIRECTORY ===');
  lines.push(
    [
      'Customer Name',
      'Phone / WhatsApp',
      'City',
      'Address',
      'Total Orders',
      'Total Spend PKR',
      'Last Order / Ref',
      'Status',
      'Support Tickets',
    ].join(',')
  );
  for (const cust of params.customers) {
    lines.push(
      [
        escapeCsvCell(cust.customerName),
        escapeCsvCell(cust.phone),
        escapeCsvCell(cust.city),
        escapeCsvCell(cust.address),
        escapeCsvCell(cust.ordersCount),
        escapeCsvCell(cust.totalSpentPkr),
        escapeCsvCell(cust.lastOrderCode),
        escapeCsvCell(cust.lastOrderStatus),
        escapeCsvCell(cust.ticketsCount),
      ].join(',')
    );
  }

  lines.push('');
  lines.push('=== SUPPORT TICKETS & COMPLAINTS ===');
  lines.push(['Ticket Code', 'Date & Time', 'Customer Name', 'Phone', 'Subject', 'Message', 'Status'].join(','));
  for (const tkt of params.tickets) {
    lines.push(
      [
        escapeCsvCell(tkt.ticketCode),
        escapeCsvCell(formatRecordTimestampPK(tkt.createdAt)),
        escapeCsvCell(tkt.customerName),
        escapeCsvCell(tkt.phone),
        escapeCsvCell(tkt.subject),
        escapeCsvCell(tkt.message),
        escapeCsvCell(tkt.status),
      ].join(',')
    );
  }

  lines.push('');
  lines.push('=== PRODUCT TRAFFIC & SALES SUMMARY ===');
  lines.push(
    ['Product ID', 'Title', 'Category', 'Views', 'Cart Adds', 'WhatsApp Clicks', 'Shares', 'Units Sold', 'Revenue PKR'].join(',')
  );
  for (const row of params.productRows) {
    lines.push(
      [
        escapeCsvCell(row.productId),
        escapeCsvCell(row.productTitle),
        escapeCsvCell(row.category),
        escapeCsvCell(row.views),
        escapeCsvCell(row.cartAdds),
        escapeCsvCell(row.whatsappClicks),
        escapeCsvCell(row.shareClicks),
        escapeCsvCell(row.unitsSold),
        escapeCsvCell(row.revenuePkr),
      ].join(',')
    );
  }

  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const slug = params.periodLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `zenova-biodata-${slug || 'report'}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadDateBioJson(params: {
  periodLabel: string;
  summary: Record<string, unknown>;
  orders: Order[];
  customers: CustomerBioEntry[];
  tickets: SupportTicket[];
  productRows: ProductActivityRow[];
}): void {
  const payload = {
    report: 'Zenova Mart Date Bio-Data Export',
    period: params.periodLabel,
    exportedAt: new Date().toISOString(),
    summary: params.summary,
    orders: params.orders.map((o) => ({
      ...o,
      timestampFormatted: formatRecordTimestampPK(o.createdAt),
    })),
    customers: params.customers,
    tickets: params.tickets.map((t) => ({
      ...t,
      timestampFormatted: formatRecordTimestampPK(t.createdAt),
    })),
    productPerformance: params.productRows,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const slug = params.periodLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `zenova-biodata-${slug || 'report'}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildDateSummaryReportText(params: {
  periodLabel: string;
  revenuePkr: number;
  ordersCount: number;
  pendingOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  uniqueCustomers: number;
  views: number;
  whatsappClicks: number;
  ticketsCount: number;
  topCity: string;
}): string {
  return [
    `Zenova Mart — Date Bio-Data Summary`,
    `Period: ${params.periodLabel}`,
    `COD Revenue: ${formatPkr(params.revenuePkr)}`,
    `Total Orders: ${params.ordersCount} (Pending: ${params.pendingOrders}, Delivered: ${params.deliveredOrders}, Cancelled: ${params.cancelledOrders})`,
    `Unique Customers: ${params.uniqueCustomers} · Top City: ${params.topCity || 'N/A'}`,
    `Product Views: ${params.views} · WhatsApp Leads: ${params.whatsappClicks}`,
    `Support Tickets: ${params.ticketsCount}`,
  ].join('\n');
}
