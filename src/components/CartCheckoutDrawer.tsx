import React, { useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  MapPin,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { PAKISTAN_CITIES } from '../data/catalog';
import { createCodOrder, logAnalyticsEvent } from '../services/firestoreService';
import {
  ACTIVE_PROMO_CODES,
  calculateCheckoutDiscounts,
  validatePromoCode,
} from '../utils/promoPricing';
import { saveLocalOrderReceipt } from '../utils/shopperStorage';
import {
  CartItem,
  DEFAULT_STORE_CONFIG,
  OrderChannel,
  StoreConfig,
  WHATSAPP_NUMBERS,
} from '../types';
import {
  buildWhatsAppCartOrderUrl,
  calculateDeliveryFee,
  compressOrderItemImage,
  formatPkr,
  formatWhatsAppDisplay,
  isFreeShippingActive,
  isNonReturnableElectronics,
  optimizeProductImageUrl,
  toIntlWhatsApp,
} from '../utils/whatsapp';
import { resolveColorGalleryIndex } from '../utils/colorMapping';
import { trackBeginCheckout, trackLead, trackPurchase } from '../utils/analytics';
import {
  checkClientRateLimit,
  isValidPhoneInput,
  recordClientSubmission,
} from '../utils/antiSpam';
import { CodNotificationTriggerCard } from './CodNotificationTriggerCard';
import { WhatsAppIcon } from './WhatsAppIcon';

interface CartCheckoutDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  cartBounceTick?: number;
  storeConfig?: StoreConfig;
  onClose: () => void;
  onUpdateQty: (productId: string, color: string, delta: number) => void;
  onRemoveItem: (productId: string, color: string) => void;
  onClearCart: () => void;
}

export const CartCheckoutDrawer: React.FC<CartCheckoutDrawerProps> = ({
  isOpen,
  items,
  cartBounceTick = 0,
  storeConfig = DEFAULT_STORE_CONFIG,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
}) => {
  const primaryWaDisplay = formatWhatsAppDisplay(storeConfig.primaryWhatsapp);
  const primaryWaIntl = toIntlWhatsApp(storeConfig.primaryWhatsapp);
  const secondaryWaDisplay = formatWhatsAppDisplay(storeConfig.secondaryWhatsapp);
  const secondaryWaIntl = toIntlWhatsApp(storeConfig.secondaryWhatsapp);
  const tertiaryWaRaw = storeConfig.tertiaryWhatsapp || WHATSAPP_NUMBERS.tertiary.raw;
  const tertiaryWaDisplay = formatWhatsAppDisplay(tertiaryWaRaw);
  const tertiaryWaIntl = toIntlWhatsApp(tertiaryWaRaw);
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('Lahore');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromoCode, setAppliedPromoCode] = useState<string | null>(null);
  const [promoMsg, setPromoMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [honeypot, setHoneypot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<{
    orderCode: string;
    subtotalPkr: number;
    deliveryFeePkr: number;
    totalPkr: number;
    items: CartItem[];
    name: string;
    phone: string;
    city: string;
    address: string;
    notes?: string;
    whatsappUrl?: string;
  } | null>(null);
  const prevItemQtyRef = React.useRef<Record<string, number>>({});
  const [highlightedItems, setHighlightedItems] = useState<Record<string, boolean>>({});
  const totalUnits = items.reduce((sum, item) => sum + item.quantity, 0);
  const prevTotalUnitsRef = React.useRef<number>(totalUnits);
  const [badgePulseTick, setBadgePulseTick] = useState(0);

  React.useEffect(() => {
    if (totalUnits > prevTotalUnitsRef.current) {
      setBadgePulseTick((t) => t + 1);
    }
    prevTotalUnitsRef.current = totalUnits;
  }, [totalUnits]);

  React.useEffect(() => {
    const nextQtyMap: Record<string, number> = {};
    const changedKeys: string[] = [];
    for (const item of items) {
      const k = `${item.product.id}::${item.selectedColor}`;
      nextQtyMap[k] = item.quantity;
      const prevQ = prevItemQtyRef.current[k] ?? 0;
      if (item.quantity > prevQ) {
        changedKeys.push(k);
      }
    }
    prevItemQtyRef.current = nextQtyMap;
    if (changedKeys.length > 0 && cartBounceTick > 0) {
      setHighlightedItems((prev) => {
        const next = { ...prev };
        for (const k of changedKeys) {
          next[k] = true;
        }
        return next;
      });
      const timer = window.setTimeout(() => {
        setHighlightedItems((prev) => {
          const next = { ...prev };
          for (const k of changedKeys) {
            delete next[k];
          }
          return next;
        });
      }, 620);
      return () => window.clearTimeout(timer);
    }
  }, [items, cartBounceTick]);

  const hasElectronicsInCart = items.some((it) => isNonReturnableElectronics(it.product));

  if (!isOpen) return null;

  const rawSubtotal = items.reduce(
    (sum, item) => sum + item.product.pricePkr * item.quantity,
    0
  );
  const pricing = calculateCheckoutDiscounts(rawSubtotal, totalUnits, appliedPromoCode);
  const subtotal = pricing.discountedSubtotalPkr;
  const deliveryFee = calculateDeliveryFee(subtotal, storeConfig);
  const freeShipActive = isFreeShippingActive(storeConfig, deliveryFee);
  const grandTotal = subtotal + deliveryFee;

  const handleApplyPromo = (codeOverride?: string) => {
    const candidate = (codeOverride ?? promoInput).trim().toUpperCase();
    const res = validatePromoCode(candidate, rawSubtotal);
    if (!res.ok) {
      setPromoMsg({ ok: false, text: res.error });
      return;
    }
    setPromoInput(res.rule.code);
    setAppliedPromoCode(res.rule.code);
    setPromoMsg({ ok: true, text: `${res.rule.code} applied! (${res.rule.label})` });
  };

  const handleRemovePromo = () => {
    setAppliedPromoCode(null);
    setPromoInput('');
    setPromoMsg(null);
  };

  const handleCloseDrawer = () => {
    setConfirmedOrder(null);
    onClose();
  };

  const buildOrderItemsWithImages = async () => {
    return Promise.all(
      items.map(async (item) => {
        const colorIdx = resolveColorGalleryIndex(item.product, item.selectedColor);
        const rawColorImg = item.product.gallery?.[colorIdx] || item.product.imageUrl;
        const preferredImg =
          rawColorImg.startsWith('data:image/svg+xml') &&
          item.product.imageUrl &&
          !item.product.imageUrl.startsWith('data:image/svg+xml')
            ? item.product.imageUrl
            : rawColorImg;
        let safeImg = await compressOrderItemImage(preferredImg);
        if (!safeImg && item.product.imageUrl && preferredImg !== item.product.imageUrl) {
          safeImg = await compressOrderItemImage(item.product.imageUrl);
        }
        return {
          productId: item.product.id,
          title: item.product.title.slice(0, 120),
          pricePkr: item.product.pricePkr,
          quantity: item.quantity,
          color: item.selectedColor,
          imageUrl: safeImg,
        };
      })
    );
  };

  const validateCustomerFields = (): boolean => {
    if (honeypot.trim().length > 0) {
      setErrorMsg('Order submission blocked by anti-spam check.');
      return false;
    }
    if (items.length === 0) {
      setErrorMsg('Your cart is empty.');
      return false;
    }
    if (customerName.trim().length < 2) {
      setErrorMsg('Please enter your full name.');
      return false;
    }
    if (!isValidPhoneInput(phone)) {
      setErrorMsg('Please enter a valid mobile / WhatsApp number (e.g. 03XX-XXXXXXX).');
      return false;
    }
    if (address.trim().length < 5) {
      setErrorMsg('Please enter your complete delivery street address.');
      return false;
    }
    const rl = checkClientRateLimit('cod_order', 5, 10 * 60_000, 15_000);
    if (!rl.allowed) {
      setErrorMsg(rl.reason || 'Please wait a moment before placing another order.');
      return false;
    }
    return true;
  };

  const submitCartOrder = async (
    channel: OrderChannel,
    openWhatsAppIntl?: string
  ) => {
    setErrorMsg('');
    if (!validateCustomerFields()) return;

    setSubmitting(true);
    trackBeginCheckout(items, grandTotal);
    try {
      const orderItems = await buildOrderItemsWithImages();
      const mergedNotes = [notes.trim(), pricing.notesTag]
        .filter(Boolean)
        .join(' ')
        .slice(0, 300);
      const { orderId, orderCode } = await createCodOrder({
        customerName,
        phone,
        city,
        address,
        notes: mergedNotes,
        channel,
        items: orderItems,
        subtotalPkr: subtotal,
        deliveryFeePkr: deliveryFee,
        totalPkr: grandTotal,
      });

      saveLocalOrderReceipt({
        orderId,
        orderCode,
        phone: phone.trim(),
        customerName: customerName.trim(),
        city,
        address: address.trim(),
        totalPkr: grandTotal,
        status: 'Pending',
        itemCount: totalUnits,
        itemsSummary: items.map((it) => ({
          title: it.product.title.slice(0, 100),
          quantity: it.quantity,
          pricePkr: it.product.pricePkr,
          color: it.selectedColor,
        })),
        notes: mergedNotes,
        createdAtMs: Date.now(),
      });

      for (const item of items) {
        void logAnalyticsEvent({
          eventType: channel === 'checkout_cod' ? 'cod_checkout' : 'whatsapp_click',
          productId: item.product.id,
          productTitle: item.product.title,
          category: item.product.category,
          platform: channel,
        });
      }

      const customerPayload = {
        orderCode,
        name: customerName.trim(),
        phone: phone.trim(),
        city,
        address: address.trim(),
        notes: notes.trim() || undefined,
      };
      const waUrl = openWhatsAppIntl
        ? buildWhatsAppCartOrderUrl(
            openWhatsAppIntl,
            items,
            subtotal,
            customerPayload,
            deliveryFee,
            Boolean(storeConfig.freeShippingEnabled)
          )
        : undefined;

      recordClientSubmission('cod_order');
      trackPurchase(orderCode, items, grandTotal, deliveryFee);
      if (openWhatsAppIntl) {
        trackLead('whatsapp_cart_order', orderCode);
      }
      setConfirmedOrder({
        orderCode,
        subtotalPkr: subtotal,
        deliveryFeePkr: deliveryFee,
        totalPkr: grandTotal,
        items: [...items],
        name: customerPayload.name,
        phone: customerPayload.phone,
        city: customerPayload.city,
        address: customerPayload.address,
        notes: customerPayload.notes,
        whatsappUrl: waUrl,
      });
      onClearCart();

      if (waUrl) {
        window.open(waUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to submit order. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitCod = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitCartOrder('checkout_cod');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-heading"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex justify-end"
      onClick={handleCloseDrawer}
    >
      <div
        className="w-full max-w-lg bg-white h-full flex flex-col shadow-2xl animate-cart-drawer-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="relative inline-flex items-center justify-center">
              <ShoppingBag className="w-5 h-5 text-[#C94500]" />
            </span>
            <h2 id="cart-drawer-heading" className="text-base font-bold text-neutral-900">
              {confirmedOrder ? 'Order Confirmed' : 'Cart & Cash on Delivery'}
            </h2>
            {!confirmedOrder && totalUnits > 0 && (
              <span
                key={`drawer-badge-${badgePulseTick}-${cartBounceTick}`}
                className={`min-w-[24px] h-6 px-2 rounded-full bg-[#C94500] text-white text-xs font-bold font-mono-num inline-flex items-center justify-center ${
                  badgePulseTick > 0 || cartBounceTick > 0 ? 'animate-cart-pulse' : ''
                }`}
              >
                {totalUnits}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleCloseDrawer}
            aria-label="Close cart"
            className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center text-neutral-600 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {confirmedOrder ? (
            <div className="space-y-5">
              <div className="p-5 rounded-xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                <h3 className="text-lg font-bold text-emerald-950">
                  Order #{confirmedOrder.orderCode} Confirmed
                </h3>
                <p className="text-xs text-emerald-800">
                  Preparing shipment via Cash on Delivery. Pay{' '}
                  <strong className="font-mono-num">{formatPkr(confirmedOrder.totalPkr)}</strong>{' '}
                  when your parcel arrives in {confirmedOrder.city}.
                </p>
              </div>

              <CodNotificationTriggerCard
                payload={{
                  orderCode: confirmedOrder.orderCode,
                  customerName: confirmedOrder.name,
                  phone: confirmedOrder.phone,
                  city: confirmedOrder.city,
                  address: confirmedOrder.address,
                  subtotalPkr: confirmedOrder.subtotalPkr,
                  deliveryFeePkr: confirmedOrder.deliveryFeePkr,
                  totalPkr: confirmedOrder.totalPkr,
                  itemCount: confirmedOrder.items.reduce((sum, it) => sum + it.quantity, 0),
                  primaryItemTitle:
                    confirmedOrder.items[0]?.product.title || 'Zenova Mart Order',
                  storeConfig,
                }}
              />

              <div className="p-4 rounded-xl border border-neutral-200 bg-neutral-50 space-y-2 text-xs">
                <p className="font-bold text-neutral-900">Delivery Details</p>
                <p className="text-neutral-700">
                  {confirmedOrder.name} · {confirmedOrder.phone}
                </p>
                <p className="text-neutral-600">
                  {confirmedOrder.address}, {confirmedOrder.city}
                </p>
                <div className="border-t border-neutral-200 pt-2 mt-2 space-y-1">
                  {confirmedOrder.items.map((it) => {
                    const colorIdx = resolveColorGalleryIndex(it.product, it.selectedColor);
                    const imgSrc = it.product.gallery?.[colorIdx] || it.product.imageUrl;
                    return (
                    <div key={`${it.product.id}-${it.selectedColor}`} className="flex items-center justify-between gap-2.5 py-1">
                      <div className="flex items-center gap-2 min-w-0">
                        {imgSrc && (
                          <img
                            src={optimizeProductImageUrl(imgSrc, 180)}
                            alt={it.product.title}
                            width={36}
                            height={36}
                            decoding="async"
                            referrerPolicy="no-referrer"
                            draggable={false}
                            className="w-9 h-9 rounded-md object-cover border border-neutral-200 bg-white shrink-0"
                          />
                        )}
                        <span className="truncate">
                          {it.quantity}x {it.product.title} ({it.selectedColor})
                        </span>
                      </div>
                      <span className="font-mono-num font-semibold shrink-0">
                        {formatPkr(it.product.pricePkr * it.quantity)}
                      </span>
                    </div>
                    );
                  })}
                  <div className="border-t border-neutral-200 pt-1.5 mt-1.5 space-y-1 text-neutral-600">
                    <div className="flex justify-between">
                      <span>Items Subtotal</span>
                      <span className="font-mono-num font-semibold text-neutral-900">
                        {formatPkr(confirmedOrder.subtotalPkr)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>{confirmedOrder.deliveryFeePkr > 0 ? 'Delivery Charges (COD)' : 'Payment Method'}</span>
                      <span className="font-mono-num font-semibold text-neutral-900">
                        {confirmedOrder.deliveryFeePkr > 0
                          ? formatPkr(confirmedOrder.deliveryFeePkr)
                          : storeConfig.freeShippingEnabled
                          ? 'FREE'
                          : 'Cash on Delivery'}
                      </span>
                    </div>
                    <div className="flex justify-between font-bold text-neutral-900 pt-0.5">
                      <span>Total Payable on Delivery</span>
                      <span className="font-mono-num text-[#FB7701]">
                        {formatPkr(confirmedOrder.totalPkr)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/70 space-y-3">
                <p className="text-xs font-bold text-emerald-950">
                  Send Your Order Receipt on WhatsApp for Priority Dispatch
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <a
                    href={buildWhatsAppCartOrderUrl(
                      primaryWaIntl,
                      confirmedOrder.items,
                      confirmedOrder.subtotalPkr,
                      confirmedOrder,
                      confirmedOrder.deliveryFeePkr,
                      Boolean(storeConfig.freeShippingEnabled)
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <WhatsAppIcon className="w-4 h-4" />
                    <span className="font-mono-num">{primaryWaDisplay}</span>
                  </a>
                  <a
                    href={buildWhatsAppCartOrderUrl(
                      secondaryWaIntl,
                      confirmedOrder.items,
                      confirmedOrder.subtotalPkr,
                      confirmedOrder,
                      confirmedOrder.deliveryFeePkr,
                      Boolean(storeConfig.freeShippingEnabled)
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2.5 rounded-lg bg-[#111111] hover:bg-neutral-800 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <WhatsAppIcon className="w-4 h-4 text-[#25D366]" />
                    <span className="font-mono-num">{secondaryWaDisplay}</span>
                  </a>
                  <a
                    href={buildWhatsAppCartOrderUrl(
                      tertiaryWaIntl,
                      confirmedOrder.items,
                      confirmedOrder.subtotalPkr,
                      confirmedOrder,
                      confirmedOrder.deliveryFeePkr,
                      Boolean(storeConfig.freeShippingEnabled)
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <WhatsAppIcon className="w-4 h-4" />
                    <span className="font-mono-num">{tertiaryWaDisplay}</span>
                  </a>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setConfirmedOrder(null);
                  onClose();
                }}
                className="w-full py-3 rounded-full bg-[#FB7701] hover:bg-[#e56a00] text-white text-sm font-bold cursor-pointer"
              >
                Continue Shopping on Zenova Mart
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <ShoppingBag className="w-12 h-12 text-neutral-300 mx-auto" />
              <p className="text-sm font-semibold text-neutral-800">Your shopping cart is empty</p>
              <p className="text-xs text-neutral-500">
                Browse Zenova Mart deals and pay Cash on Delivery nationwide.
              </p>
              <div className="pt-4 border-t border-neutral-200 max-w-sm mx-auto space-y-2">
                <p className="text-xs font-semibold text-neutral-700">Need help ordering? Message us:</p>
                <div className="flex flex-wrap justify-center gap-2">
                  <a
                    href={buildWhatsAppCartOrderUrl(primaryWaIntl, [], 0)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold font-mono-num"
                  >
                    {primaryWaDisplay}
                  </a>
                  <a
                    href={buildWhatsAppCartOrderUrl(secondaryWaIntl, [], 0)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 rounded-lg bg-neutral-900 text-white text-xs font-semibold font-mono-num"
                  >
                    {secondaryWaDisplay}
                  </a>
                  <a
                    href={buildWhatsAppCartOrderUrl(tertiaryWaIntl, [], 0)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold font-mono-num"
                  >
                    {tertiaryWaDisplay}
                  </a>
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Cash on Delivery & Delivery Charges Banner */}
              <div className="px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-xs font-medium text-emerald-950">
                <Truck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-bold">
                    {deliveryFee > 0
                      ? `Cash on Delivery (COD) Nationwide · Delivery Charges: ${formatPkr(deliveryFee)}`
                      : freeShipActive
                      ? 'Free Shipping & Cash on Delivery (COD) unlocked for your order!'
                      : 'Cash on Delivery (COD) Nationwide · Standard Courier Delivery'}
                  </p>
                  {storeConfig.freeShippingEnabled &&
                    deliveryFee > 0 &&
                    storeConfig.freeDeliveryThresholdPkr > 0 && (
                      <p className="text-[11px] text-emerald-800">
                        Add {formatPkr(storeConfig.freeDeliveryThresholdPkr - subtotal)} more for free delivery.
                      </p>
                    )}
                </div>
              </div>

              {/* Cart Item List */}
              <div className="space-y-3">
                {items.map((item) => {
                  const colorIdx = resolveColorGalleryIndex(item.product, item.selectedColor);
                  const thumbUrl = item.product.gallery?.[colorIdx] || item.product.imageUrl;
                  const itemKey = `${item.product.id}::${item.selectedColor}`;
                  const isHighlighted = Boolean(highlightedItems[itemKey]);
                  return (
                  <div
                    key={`${item.product.id}-${item.selectedColor}`}
                    className={`flex gap-3 p-3 rounded-xl border border-neutral-200 bg-white ${
                      isHighlighted ? 'animate-cart-item-pop' : ''
                    }`}
                  >
                    <img
                      src={optimizeProductImageUrl(thumbUrl, 180)}
                      alt={item.product.title}
                      width={80}
                      height={80}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      draggable={false}
                      className="w-20 h-20 rounded-lg object-cover bg-neutral-100 shrink-0"
                    />
                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-neutral-900 line-clamp-2">
                          {item.product.title}
                        </p>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.product.id, item.selectedColor)}
                          aria-label="Remove item"
                          className="text-neutral-400 hover:text-red-600 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-[11px] text-neutral-500">Option: {item.selectedColor}</p>
                      <div className="flex items-center justify-between pt-1">
                        <span className="font-mono-num text-sm font-bold text-[#111111]">
                          {formatPkr(item.product.pricePkr * item.quantity)}
                        </span>
                        <div className="inline-flex items-center border border-neutral-300 rounded-md">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQty(item.product.id, item.selectedColor, -1)
                            }
                            aria-label="Decrease quantity"
                            className="w-9 h-9 sm:w-7 sm:h-7 flex items-center justify-center hover:bg-neutral-100 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                          </button>
                          <span
                            key={isHighlighted ? `${itemKey}-${item.quantity}` : itemKey}
                            className={`w-8 sm:w-7 text-center font-mono-num text-xs font-semibold ${
                              isHighlighted ? 'animate-cart-qty-pulse' : ''
                            }`}
                          >
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQty(item.product.id, item.selectedColor, 1)
                            }
                            aria-label="Increase quantity"
                            className="w-9 h-9 sm:w-7 sm:h-7 flex items-center justify-center hover:bg-neutral-100 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                  );
                })}
              </div>

              {/* Customer Delivery Details Form (shared for COD & WhatsApp Orders so Admin Panel + WhatsApp receive Photo, Name, Phone & Address) */}
              <form onSubmit={handleSubmitCod} className="space-y-3 border-t border-neutral-200 pt-4">
                <input
                  type="text"
                  name="companyWebsite"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                  className="hidden"
                />
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-neutral-900">
                    Delivery Details (Name, Phone &amp; Address)
                  </h3>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <Banknote className="w-4 h-4" />
                    Pay at Doorstep
                  </span>
                </div>

                {errorMsg && (
                  <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                    {errorMsg}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g. Ali Raza"
                      className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#FB7701]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Mobile / WhatsApp *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="03XX-XXXXXXX"
                      className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono-num focus:outline-none focus:border-[#FB7701]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    City *
                  </label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs bg-white focus:outline-none focus:border-[#FB7701]"
                  >
                    {PAKISTAN_CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Complete Delivery Address *
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="House #, Street, Sector / Block, Nearest Landmark"
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#FB7701]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Order Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Call before delivery, evening time preferred..."
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#FB7701]"
                  />
                </div>

                {/* Promo Code & Bundle Savings */}
                <div className="p-3 rounded-xl border border-orange-200 bg-orange-50/50 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#111111]">
                      <Tag className="w-3.5 h-3.5 text-[#C94500]" />
                      Promo Code &amp; Bundle Deals
                    </span>
                    {pricing.bundlePercent > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        {pricing.bundlePercent}% Bundle Off
                      </span>
                    )}
                  </div>
                  {pricing.nextBundleHint && (
                    <p className="text-[10.5px] font-semibold text-[#C94500]">
                      {pricing.nextBundleHint}
                    </p>
                  )}
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                      placeholder="Enter code (e.g. ZENOVA10)"
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white text-xs font-mono-num uppercase focus:outline-none focus:border-[#FB7701]"
                    />
                    {appliedPromoCode ? (
                      <button
                        type="button"
                        onClick={handleRemovePromo}
                        className="px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-[11px] font-bold cursor-pointer"
                      >
                        Remove
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleApplyPromo()}
                        className="px-3 py-1.5 rounded-lg bg-[#111111] hover:bg-[#C94500] text-white text-[11px] font-bold cursor-pointer"
                      >
                        Apply
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ACTIVE_PROMO_CODES.map((rule) => (
                      <button
                        key={rule.code}
                        type="button"
                        onClick={() => handleApplyPromo(rule.code)}
                        className={`px-2 py-0.5 rounded border text-[10px] font-bold font-mono-num cursor-pointer transition-colors ${
                          appliedPromoCode === rule.code
                            ? 'border-emerald-400 bg-emerald-100 text-emerald-900'
                            : 'border-orange-200 bg-white hover:bg-orange-100 text-neutral-800'
                        }`}
                      >
                        {rule.code}
                      </button>
                    ))}
                  </div>
                  {promoMsg && (
                    <p
                      className={`text-[10.5px] font-semibold ${
                        promoMsg.ok ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {promoMsg.text}
                    </p>
                  )}
                </div>

                <div className="pt-2 border-t border-neutral-200 space-y-2">
                  <div className="flex items-center justify-between text-xs text-neutral-600">
                    <span>Items Subtotal</span>
                    <span className="font-mono-num font-semibold text-neutral-900">
                      {formatPkr(rawSubtotal)}
                    </span>
                  </div>
                  {pricing.bundleDiscountPkr > 0 && (
                    <div className="flex items-center justify-between text-xs text-emerald-700 font-semibold">
                      <span>Bundle Discount ({pricing.bundlePercent}% off)</span>
                      <span className="font-mono-num">
                        -{formatPkr(pricing.bundleDiscountPkr)}
                      </span>
                    </div>
                  )}
                  {pricing.promoDiscountPkr > 0 && pricing.promoCode && (
                    <div className="flex items-center justify-between text-xs text-emerald-700 font-semibold">
                      <span>Promo Code ({pricing.promoCode})</span>
                      <span className="font-mono-num">
                        -{formatPkr(pricing.promoDiscountPkr)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-xs text-neutral-600">
                    <span>{deliveryFee > 0 ? 'Delivery Charges (COD)' : 'Payment Mode'}</span>
                    <span
                      className={`font-mono-num font-semibold ${
                        deliveryFee > 0 ? 'text-neutral-900' : 'text-emerald-700'
                      }`}
                    >
                      {deliveryFee > 0
                        ? formatPkr(deliveryFee)
                        : freeShipActive
                        ? 'FREE'
                        : 'Cash on Delivery'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-sm font-bold text-neutral-900 pt-1 border-t border-neutral-100">
                    <span>Total Cash on Delivery</span>
                    <span className="font-mono-num text-base text-[#FB7701]">
                      {formatPkr(grandTotal)}
                    </span>
                  </div>
                  {hasElectronicsInCart && (
                    <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 leading-relaxed">
                      <strong>No Return Policy (Electronics):</strong> Electronic items in your cart are non-returnable after delivery (الیکٹرانکس آئٹمز کی واپسی نہیں ہے).
                    </p>
                  )}
                </div>

                {storeConfig.codEnabled && (
                  <button
                    type="submit"
                    disabled={submitting}
                    className={`w-full py-3.5 px-4 rounded-full bg-[#FB7701] hover:bg-[#e56a00] disabled:opacity-70 text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:cursor-wait ${
                      submitting ? 'zm-3d-btn-orange' : 'zm-3d-btn-orange zm-cta-animate'
                    }`}
                  >
                    {submitting ? (
                      <>
                        <span className="zm-cta-spinner" aria-hidden="true" />
                        <span>Confirming COD Order...</span>
                      </>
                    ) : (
                      <span>{`Place Cash on Delivery Order · ${formatPkr(grandTotal)}`}</span>
                    )}
                  </button>
                )}

                <div className="zm-3d-panel p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/70 space-y-2">
                  <p className="text-xs font-bold text-emerald-950">
                    Or Confirm &amp; Send Order on WhatsApp (Includes Photo, Name &amp; Address)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        void submitCartOrder('whatsapp_03367887262', primaryWaIntl)
                      }
                      className="zm-3d-btn-green px-2.5 py-2.5 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <WhatsAppIcon className="w-3.5 h-3.5 text-white shrink-0" />
                      <span className="font-mono-num">WA 1 · {primaryWaDisplay}</span>
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        void submitCartOrder('whatsapp_03214883442', secondaryWaIntl)
                      }
                      className="zm-3d-btn-dark px-2.5 py-2.5 rounded-xl bg-[#111111] hover:bg-neutral-800 disabled:opacity-60 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <WhatsAppIcon className="w-3.5 h-3.5 text-[#25D366] shrink-0" />
                      <span className="font-mono-num">WA 2 · {secondaryWaDisplay}</span>
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        void submitCartOrder('whatsapp_03314425942', tertiaryWaIntl)
                      }
                      className="zm-3d-btn-green px-2.5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <WhatsAppIcon className="w-3.5 h-3.5 text-white shrink-0" />
                      <span className="font-mono-num">WA 3 · {tertiaryWaDisplay}</span>
                    </button>
                  </div>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
