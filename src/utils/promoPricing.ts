export interface PromoCodeRule {
  code: string;
  label: string;
  type: 'percent' | 'flat';
  value: number;
  minSubtotalPkr: number;
  maxDiscountPkr?: number;
}

export const ACTIVE_PROMO_CODES: PromoCodeRule[] = [
  {
    code: 'ZENOVA10',
    label: '10% off orders Rs. 1,000+',
    type: 'percent',
    value: 10,
    minSubtotalPkr: 1000,
    maxDiscountPkr: 1500,
  },
  {
    code: 'WELCOME150',
    label: 'Rs. 150 off orders Rs. 1,200+',
    type: 'flat',
    value: 150,
    minSubtotalPkr: 1200,
  },
  {
    code: 'SAVE5',
    label: '5% off any order',
    type: 'percent',
    value: 5,
    minSubtotalPkr: 0,
    maxDiscountPkr: 1000,
  },
];

export interface PricingBreakdown {
  rawSubtotalPkr: number;
  totalUnits: number;
  bundlePercent: number;
  bundleDiscountPkr: number;
  promoCode: string | null;
  promoDiscountPkr: number;
  totalDiscountPkr: number;
  discountedSubtotalPkr: number;
  nextBundleHint: string | null;
  notesTag: string;
}

export function validatePromoCode(
  rawInput: string,
  subtotalPkr: number
): { ok: true; rule: PromoCodeRule } | { ok: false; error: string } {
  const clean = rawInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!clean) return { ok: false, error: 'Enter a promo code first.' };
  const rule = ACTIVE_PROMO_CODES.find((r) => r.code === clean);
  if (!rule) {
    return {
      ok: false,
      error: `Code "${clean}" is invalid. Try ZENOVA10, WELCOME150, or SAVE5.`,
    };
  }
  if (subtotalPkr < rule.minSubtotalPkr) {
    return {
      ok: false,
      error: `${rule.code} requires a minimum subtotal of Rs. ${rule.minSubtotalPkr.toLocaleString('en-PK')}.`,
    };
  }
  return { ok: true, rule };
}

export function calculateCheckoutDiscounts(
  rawSubtotalPkr: number,
  totalUnits: number,
  appliedPromoCode: string | null
): PricingBreakdown {
  const safeSubtotal = Math.max(0, Math.round(rawSubtotalPkr || 0));
  const units = Math.max(0, Math.round(totalUnits || 0));

  const bundlePercent = units >= 3 ? 5 : units === 2 ? 3 : 0;
  const bundleDiscountPkr =
    bundlePercent > 0 ? Math.round((safeSubtotal * bundlePercent) / 100) : 0;

  let promoCode: string | null = null;
  let promoDiscountPkr = 0;

  if (appliedPromoCode) {
    const check = validatePromoCode(appliedPromoCode, safeSubtotal);
    if (check.ok) {
      promoCode = check.rule.code;
      if (check.rule.type === 'percent') {
        const rawPct = Math.round((safeSubtotal * check.rule.value) / 100);
        promoDiscountPkr = check.rule.maxDiscountPkr
          ? Math.min(rawPct, check.rule.maxDiscountPkr)
          : rawPct;
      } else {
        promoDiscountPkr = check.rule.value;
      }
    }
  }

  // Keep discounted subtotal >= 1 PKR so Firestore subtotalPkr > 0 rule always passes
  const maxAllowedDiscount = Math.max(0, safeSubtotal - 1);
  const rawTotalDiscount = bundleDiscountPkr + promoDiscountPkr;
  const totalDiscountPkr = Math.min(rawTotalDiscount, maxAllowedDiscount);
  const discountedSubtotalPkr = Math.max(safeSubtotal > 0 ? 1 : 0, safeSubtotal - totalDiscountPkr);

  const nextBundleHint =
    units === 1
      ? 'Add 1 more item to unlock 3% automatic bundle savings!'
      : units === 2
      ? '3% bundle discount active! Add 1 more item for 5% off.'
      : null;

  const noteParts: string[] = [];
  if (bundleDiscountPkr > 0) {
    noteParts.push(`Bundle ${bundlePercent}% (-Rs.${bundleDiscountPkr})`);
  }
  if (promoCode && promoDiscountPkr > 0) {
    noteParts.push(`Promo ${promoCode} (-Rs.${promoDiscountPkr})`);
  }
  const notesTag = noteParts.length > 0 ? `[Discounts: ${noteParts.join(' | ')}]` : '';

  return {
    rawSubtotalPkr: safeSubtotal,
    totalUnits: units,
    bundlePercent,
    bundleDiscountPkr,
    promoCode,
    promoDiscountPkr,
    totalDiscountPkr,
    discountedSubtotalPkr,
    nextBundleHint,
    notesTag,
  };
}
