export const COURIER_OPTIONS = [
  'PostEx',
  'Speedaf',
  'TCS',
  'Leopards',
  'M&P',
  'Trax',
  'Other',
] as const;

export type CourierName = (typeof COURIER_OPTIONS)[number];

export interface ParsedOrderNotes {
  cleanNotes: string;
  courier: string;
  trackingId: string;
}

const TRACK_REGEX = /\[\[TRACK:([^|\]]*)\|([^\]]*)\]\]/i;

export function parseOrderTrackingFromNotes(rawNotes: string | undefined): ParsedOrderNotes {
  const text = (rawNotes || '').trim();
  const match = TRACK_REGEX.exec(text);
  if (!match) {
    return { cleanNotes: text, courier: '', trackingId: '' };
  }
  const cleanNotes = text.replace(TRACK_REGEX, '').replace(/\s+/g, ' ').trim();
  return {
    cleanNotes,
    courier: match[1].trim(),
    trackingId: match[2].trim(),
  };
}

export function mergeOrderTrackingIntoNotes(
  existingRawNotes: string | undefined,
  courier: string,
  trackingId: string
): string {
  const { cleanNotes } = parseOrderTrackingFromNotes(existingRawNotes);
  const safeCourier = courier.replace(/[|\[\]\r\n]+/g, ' ').trim().slice(0, 30);
  const safeTracking = trackingId.replace(/[|\[\]\r\n]+/g, '').trim().slice(0, 48);

  if (!safeCourier && !safeTracking) {
    return cleanNotes.slice(0, 300);
  }
  const tag = `[[TRACK:${safeCourier}|${safeTracking}]]`;
  if (!cleanNotes) return tag.slice(0, 300);
  const maxCleanLen = Math.max(0, 300 - tag.length - 1);
  return `${cleanNotes.slice(0, maxCleanLen)} ${tag}`.trim();
}

export function buildWhatsAppTrackingMessage(opts: {
  customerName: string;
  orderCode: string;
  status: string;
  totalPkr: number;
  courier?: string;
  trackingId?: string;
}): string {
  const amount = `Rs.${Math.round(opts.totalPkr).toLocaleString('en-PK')}`;
  const lines = [
    `Assalam-o-Alaikum ${opts.customerName},`,
    `Your Zenova Mart COD Order *#${opts.orderCode}* (${amount}) status is now: *${opts.status}*.`,
  ];
  if (opts.courier || opts.trackingId) {
    lines.push(
      `Courier: *${opts.courier || 'Partner Courier'}*${
        opts.trackingId ? `\nTracking ID: *${opts.trackingId}*` : ''
      }`
    );
  }
  lines.push('Thank you for shopping with Zenova Mart Pakistan!');
  return lines.join('\n');
}
