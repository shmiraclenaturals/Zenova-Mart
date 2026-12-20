import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Heart,
  HelpCircle,
  MapPin,
  Share2,
  Star,
  Truck,
  X,
  Zap,
} from 'lucide-react';
import { PAKISTAN_CITIES } from '../data/catalog';
import {
  DEFAULT_STORE_CONFIG,
  OrderChannel,
  Product,
  resolveHealthyRating,
  resolveHealthyReviewCount,
  StoreConfig,
  WHATSAPP_NUMBERS,
} from '../types';
import { getColorHex, resolveColorGalleryIndex } from '../utils/colorMapping';
import {
  buildWhatsAppProductOrderUrl,
  calculateDeliveryFee,
  compressOrderItemImage,
  formatPkr,
  formatWhatsAppDisplay,
  getDisplayProductId,
  isFreeShippingActive,
  isNonReturnableElectronics,
  optimizeProductImageUrl,
  toIntlWhatsApp,
} from '../utils/whatsapp';
const CodNotificationTriggerCard = lazy(() =>
  import('./CodNotificationTriggerCard').then((m) => ({
    default: m.CodNotificationTriggerCard,
  }))
);
import { ProductCard } from './ProductCard';
import { ReviewSection } from './ReviewSection';
import { WhatsAppIcon } from './WhatsAppIcon';
import { trackBeginCheckout, trackLead, trackPurchase } from '../utils/analytics';
import {
  checkClientRateLimit,
  isValidPhoneInput,
  recordClientSubmission,
} from '../utils/antiSpam';
import { saveLocalOrderReceipt } from '../utils/shopperStorage';

interface ProductDetailPageProps {
  product: Product;
  relatedProducts: Product[];
  storeConfig?: StoreConfig;
  defaultReviewerName?: string;
  canModerateReviews?: boolean;
  onBack: () => void;
  onAddToCart: (product: Product, quantity: number, color: string) => void;
  onOrderNow?: (product: Product, quantity: number, color: string) => void;
  onOpenShare: (product: Product) => void;
  isWishlisted?: boolean;
  onToggleWishlist?: (productId: string) => void;
  onSelectRelated: (product: Product) => void;
  onWhatsAppClick: (product: Product, phoneRaw: string) => void;
}



export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({
  product,
  relatedProducts,
  storeConfig = DEFAULT_STORE_CONFIG,
  defaultReviewerName = '',
  canModerateReviews = false,
  onBack,
  onAddToCart,
  onOrderNow,
  onOpenShare,
  isWishlisted = false,
  onToggleWishlist,
  onSelectRelated,
  onWhatsAppClick,
}) => {
  const primaryWaDisplay = formatWhatsAppDisplay(storeConfig.primaryWhatsapp);
  const primaryWaIntl = toIntlWhatsApp(storeConfig.primaryWhatsapp);
  const secondaryWaDisplay = formatWhatsAppDisplay(storeConfig.secondaryWhatsapp);
  const secondaryWaIntl = toIntlWhatsApp(storeConfig.secondaryWhatsapp);
  const tertiaryWaRaw = storeConfig.tertiaryWhatsapp || WHATSAPP_NUMBERS.tertiary.raw;
  const tertiaryWaDisplay = formatWhatsAppDisplay(tertiaryWaRaw);
  const tertiaryWaIntl = toIntlWhatsApp(tertiaryWaRaw);
  const gallery =
    product.gallery && product.gallery.length > 0 ? product.gallery : [product.imageUrl];
  const initialColor = product.colors?.[0] || 'Standard';
  const isElectronicsNoReturn = isNonReturnableElectronics(product);

  const [selectedColor, setSelectedColor] = useState(initialColor);
  const [activeIndex, setActiveIndex] = useState(() =>
    resolveColorGalleryIndex(product, initialColor, 0)
  );
  const [quantity, setQuantity] = useState(1);
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [showAllDetails, setShowAllDetails] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(33 * 3600 + 8 * 60 + 15);
  const [copiedPid, setCopiedPid] = useState(false);
  const [reviewStats, setReviewStats] = useState({
    rating: resolveHealthyRating(product.rating),
    count: resolveHealthyReviewCount(product.id || product.title, product.reviewCount),
  });
  const [openAllReviewsTrigger, setOpenAllReviewsTrigger] = useState(0);
  const [waModalTarget, setWaModalTarget] = useState<{
    intl: string;
    display: string;
    rawPhone: string;
    channel: OrderChannel;
  } | null>(null);
  const [waName, setWaName] = useState(defaultReviewerName || '');
  const [waPhone, setWaPhone] = useState('');
  const [waCity, setWaCity] = useState('Lahore');
  const [waAddress, setWaAddress] = useState('');
  const [waNotes, setWaNotes] = useState('');
  const [waHoneypot, setWaHoneypot] = useState('');
  const [waSubmitting, setWaSubmitting] = useState(false);
  const [waError, setWaError] = useState('');
  const [waConfirmed, setWaConfirmed] = useState<{
    orderCode: string;
    url: string;
    totalPkr: number;
    subtotalPkr: number;
    deliveryFeePkr: number;
    customerName: string;
    phone: string;
    city: string;
    address: string;
  } | null>(null);

  const displayPid = getDisplayProductId(product);
  const deliveryFee = calculateDeliveryFee(product.pricePkr * quantity, storeConfig);
  const freeShipActive = isFreeShippingActive(storeConfig, deliveryFee);
  const effectiveShippingBarTitle =
    !storeConfig.freeShippingEnabled &&
    storeConfig.shippingBarTitle.toLowerCase().includes('free shipping')
      ? 'Cash on Delivery Nationwide'
      : storeConfig.shippingBarTitle;

  useEffect(() => {
    const nextColor = product.colors?.[0] || 'Standard';
    setSelectedColor(nextColor);
    setActiveIndex(resolveColorGalleryIndex(product, nextColor, 0));
    setQuantity(1);
    setAddedFeedback(false);
    setCopiedPid(false);
    setReviewStats({
      rating: resolveHealthyRating(product.rating),
      count: resolveHealthyReviewCount(product.id || product.title, product.reviewCount),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [product.id]);

  useEffect(() => {
    const colors = product.colors || [];
    const matched = colors.find(
      (c) => c.trim().toLowerCase() === selectedColor.trim().toLowerCase()
    );
    const effectiveColor = matched || colors[0] || 'Standard';
    if (effectiveColor !== selectedColor) {
      setSelectedColor(effectiveColor);
    }
    setActiveIndex(resolveColorGalleryIndex(product, effectiveColor, 0));
  }, [product.gallery, product.colors, product.colorImageIndexes]);

  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 33 * 3600 + 8 * 60 + 15));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const days = String(Math.floor(secondsLeft / 86400)).padStart(2, '0');
  const hrs = String(Math.floor((secondsLeft % 86400) / 3600)).padStart(2, '0');
  const mins = String(Math.floor((secondsLeft % 3600) / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  const safeActiveIndex = Math.min(activeIndex, Math.max(0, gallery.length - 1));

  const handlePrev = () => {
    setActiveIndex((prev) => (prev <= 0 ? gallery.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev >= gallery.length - 1 ? 0 : prev + 1));
  };

  const handleAdd = () => {
    onAddToCart(product, quantity, selectedColor);
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 1800);
  };

  const handleDirectOrderNow = () => {
    if (onOrderNow) {
      onOrderNow(product, quantity, selectedColor);
    } else {
      onAddToCart(product, quantity, selectedColor);
    }
  };

  const handleReviewStatsChange = useCallback(
    (next: { rating: number; count: number }) => {
      setReviewStats(next);
    },
    []
  );

  const handleSelectColorFromReview = useCallback(
    (colorName: string) => {
      const idx = (product.colors || []).findIndex(
        (c) => c.trim().toLowerCase() === colorName.trim().toLowerCase()
      );
      if (idx >= 0) {
        const matched = product.colors[idx];
        setSelectedColor(matched);
        setActiveIndex(resolveColorGalleryIndex(product, matched, idx));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [product]
  );

  const effectiveRating = reviewStats.rating;

  const soldLabel = `${product.soldCount}+`;

  const specEntries = product.specs ? Object.entries(product.specs) : [];

  const isOutOfStock =
    product.isAvailable === false ||
    product.stockStatus === 'out_of_stock' ||
    product.stock <= 0;
  const isPreOrder = !isOutOfStock && product.stockStatus === 'pre_order';

  const handleOpenWaModal = (rawPhone: string, intl: string, display: string, channel: OrderChannel) => {
    setWaError('');
    setWaConfirmed(null);
    if (!waName && defaultReviewerName) {
      setWaName(defaultReviewerName);
    }
    setWaModalTarget({ rawPhone, intl, display, channel });
  };

  const handleSubmitWhatsAppOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waModalTarget) return;
    setWaError('');

    if (waHoneypot.trim().length > 0) {
      setWaError('Order submission blocked by anti-spam check.');
      return;
    }

    const cleanName = waName.trim();
    const cleanPhone = waPhone.trim();
    const cleanAddress = waAddress.trim();
    const cleanNotes = waNotes.trim();

    if (cleanName.length < 2) {
      setWaError('Please enter your full name.');
      return;
    }
    if (!isValidPhoneInput(cleanPhone)) {
      setWaError('Please enter a valid mobile / WhatsApp number.');
      return;
    }
    if (cleanAddress.length < 5) {
      setWaError('Please enter your complete delivery street address.');
      return;
    }

    const rl = checkClientRateLimit('cod_order', 5, 10 * 60_000, 15_000);
    if (!rl.allowed) {
      setWaError(rl.reason || 'Please wait a moment before placing another order.');
      return;
    }

    setWaSubmitting(true);
    trackBeginCheckout([{ product, quantity }], product.pricePkr * quantity + deliveryFee);
    try {
      const rawSelectedImg = gallery[safeActiveIndex] || product.imageUrl;
      const preferredImg =
        rawSelectedImg.startsWith('data:image/svg+xml') &&
        product.imageUrl &&
        !product.imageUrl.startsWith('data:image/svg+xml')
          ? product.imageUrl
          : rawSelectedImg;
      let savedImg = await compressOrderItemImage(preferredImg);
      if (!savedImg && product.imageUrl && preferredImg !== product.imageUrl) {
        savedImg = await compressOrderItemImage(product.imageUrl);
      }
      const subtotal = product.pricePkr * quantity;
      const total = subtotal + deliveryFee;

      const { createCodOrder } = await import('../services/firestoreService');
      const { orderId, orderCode } = await createCodOrder({
        customerName: cleanName,
        phone: cleanPhone,
        city: waCity,
        address: cleanAddress,
        notes: cleanNotes,
        channel: waModalTarget.channel,
        items: [
          {
            productId: product.id,
            title: product.title.slice(0, 120),
            pricePkr: product.pricePkr,
            quantity,
            color: selectedColor,
            imageUrl: savedImg,
          },
        ],
        subtotalPkr: subtotal,
        deliveryFeePkr: deliveryFee,
        totalPkr: total,
      });

      saveLocalOrderReceipt({
        orderId,
        orderCode,
        phone: cleanPhone,
        customerName: cleanName,
        city: waCity,
        address: cleanAddress,
        totalPkr: total,
        status: 'Pending',
        itemCount: quantity,
        itemsSummary: [
          {
            title: product.title.slice(0, 120),
            quantity,
            pricePkr: product.pricePkr,
            color: selectedColor,
          },
        ],
        notes: cleanNotes || undefined,
        createdAtMs: Date.now(),
      });

      recordClientSubmission('cod_order');
      trackPurchase(orderCode, [{ product, quantity }], total, deliveryFee);
      trackLead('whatsapp_cod_modal', product.title);
      onWhatsAppClick(product, waModalTarget.rawPhone);

      const url = buildWhatsAppProductOrderUrl(
        waModalTarget.intl,
        product,
        quantity,
        selectedColor,
        deliveryFee,
        Boolean(storeConfig.freeShippingEnabled),
        {
          orderCode,
          name: cleanName,
          phone: cleanPhone,
          city: waCity,
          address: cleanAddress,
          notes: cleanNotes || undefined,
        }
      );

      setWaConfirmed({
        orderCode,
        url,
        totalPkr: total,
        subtotalPkr: subtotal,
        deliveryFeePkr: deliveryFee,
        customerName: cleanName,
        phone: cleanPhone,
        city: waCity,
        address: cleanAddress,
      });
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setWaError(
        err instanceof Error ? err.message : 'Unable to save order right now. Please try again.'
      );
    } finally {
      setWaSubmitting(false);
    }
  };

  const handleCopyPid = async () => {
    try {
      await navigator.clipboard?.writeText(displayPid);
      setCopiedPid(true);
      setTimeout(() => setCopiedPid(false), 1800);
    } catch {
      setCopiedPid(false);
    }
  };

  return (
    <div className="bg-white min-h-screen pb-36 lg:pb-0">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-4 py-3 sm:py-3.5 space-y-6 sm:space-y-8">
        {/* Top Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="flex items-center justify-between gap-4 text-xs text-neutral-500 pb-1"
        >
          <ol className="flex items-center gap-1.5 overflow-x-auto no-scrollbar whitespace-nowrap">
            <li>
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1 min-h-[36px] text-neutral-700 hover:text-[#FB7701] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                Home
              </button>
            </li>
            <li aria-hidden="true">&gt;</li>
            <li>{product.category}</li>
            <li aria-hidden="true">&gt;</li>
            <li>{product.subcategory}</li>
            <li aria-hidden="true">&gt;</li>
            <li aria-current="page" className="text-neutral-900 truncate max-w-[180px] sm:max-w-md">
              {product.title}
            </li>
          </ol>
        </nav>

        {/* Main 2-Column Product Layout (Mobile shows Gallery -> Purchase CTA -> Reviews; Desktop shows Left Col + Sticky Right Col) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
          {/* GALLERY COLUMN */}
          <div className="lg:col-span-7 lg:col-start-1">
            <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3">
              {/* Responsive Thumbnail Strip */}
              <div className="flex flex-row sm:flex-col gap-2 overflow-x-auto sm:overflow-visible no-scrollbar sm:w-16 shrink-0 pb-1 sm:pb-0">
                {gallery.map((imgSrc, idx) => (
                  <button
                    key={`${product.id}-thumb-${idx}`}
                    type="button"
                    aria-label={`View image ${idx + 1} of ${gallery.length}`}
                    aria-current={safeActiveIndex === idx ? 'true' : undefined}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => setActiveIndex(idx)}
                    className={`w-14 h-14 sm:w-full sm:h-auto aspect-square rounded-[4px] overflow-hidden border-2 transition-colors cursor-pointer bg-[#F5F5F5] shrink-0 ${
                      safeActiveIndex === idx
                        ? 'border-[#111111]'
                        : 'border-transparent hover:border-neutral-300'
                    }`}
                  >
                    <img
                      src={optimizeProductImageUrl(imgSrc, 180)}
                      alt=""
                      width={64}
                      height={64}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      draggable={false}
                      onContextMenu={(e) => e.preventDefault()}
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (!img.dataset.rawFallback && img.src !== imgSrc) {
                          img.dataset.rawFallback = '1';
                          img.src = imgSrc;
                        }
                      }}
                      className="w-full h-full object-cover pointer-events-none"
                    />
                  </button>
                ))}
              </div>

              {/* Large Main Product Photo (Automatically updates on Color Click) */}
              <div className="relative zm-3d-panel flex-1 aspect-square max-h-[540px] sm:max-h-[600px] bg-[#F8F8F8] border border-neutral-200/80 rounded-xl overflow-hidden select-none">
                <img
                  src={optimizeProductImageUrl(gallery[safeActiveIndex] || product.imageUrl, 600)}
                  alt={`${product.title}${selectedColor ? ` - ${selectedColor}` : ''}`}
                  width={600}
                  height={600}
                  loading="eager"
                  decoding="async"
                  fetchPriority="high"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  onContextMenu={(e) => e.preventDefault()}
                  onError={(e) => {
                    const rawMain = gallery[safeActiveIndex] || product.imageUrl;
                    const img = e.currentTarget;
                    if (!img.dataset.rawFallback && img.src !== rawMain) {
                      img.dataset.rawFallback = '1';
                      img.src = rawMain;
                    }
                  }}
                  className="w-full h-full object-contain pointer-events-none"
                />

                {product.colors && product.colors.length > 0 && selectedColor && (
                  <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/90 border border-neutral-200 shadow-2xs text-[11px] font-bold text-[#111111]">
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-neutral-300 shrink-0"
                      style={{ backgroundColor: getColorHex(selectedColor) }}
                    />
                    {selectedColor}
                  </span>
                )}

                {gallery.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={handlePrev}
                      aria-label="Previous image"
                      className="absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-9 sm:h-9 rounded-full bg-black/30 hover:bg-black/50 text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleNext}
                      aria-label="Next image"
                      className="absolute right-2.5 sm:right-3 top-1/2 -translate-y-1/2 w-10 h-10 sm:w-9 sm:h-9 rounded-full bg-black/30 hover:bg-black/50 text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                    <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-black/60 text-white text-[11px] font-mono-num font-bold tracking-wide">
                      {safeActiveIndex + 1} / {gallery.length}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN (Second in Mobile DOM so Add to Cart & WhatsApp appear right below Gallery): Sticky Purchase Module */}
          <div className="lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:row-span-2">
            <div className="lg:sticky lg:top-24 space-y-3.5">
              {/* Top Deal Strip + Share Button */}
              <div className="flex items-center gap-2">
                <div className="flex-1 rounded-[4px] overflow-hidden flex items-center text-xs border border-emerald-200">
                  <span className="bg-[#DC2626] text-white px-2.5 py-1.5 font-extrabold whitespace-nowrap">
                    Zenova Sale
                  </span>
                  <div className="flex-1 bg-emerald-50 text-emerald-800 px-3 py-1.5 flex items-center justify-between font-medium">
                    <span className="inline-flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" />
                      {effectiveShippingBarTitle}
                    </span>
                    <span className="hidden sm:inline font-semibold text-emerald-700">
                      {freeShipActive ? 'Free Shipping · COD' : 'Cash on Delivery'}
                    </span>
                  </div>
                </div>

                {onToggleWishlist && (
                  <button
                    type="button"
                    onClick={() => onToggleWishlist(product.id)}
                    title={isWishlisted ? 'Remove from saved items' : 'Save to wishlist'}
                    aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                    aria-pressed={isWishlisted}
                    className={`p-2 rounded-full border shrink-0 cursor-pointer transition-colors ${
                      isWishlisted
                        ? 'border-[#C94500] bg-orange-50 text-[#C94500]'
                        : 'border-neutral-200 hover:border-[#FB7701] hover:text-[#FB7701] text-neutral-700'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-[#C94500]' : ''}`} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onOpenShare(product)}
                  title="Share product on WhatsApp, Facebook & Social Media"
                  aria-label="Share product"
                  className="p-2 rounded-full border border-neutral-200 hover:border-[#FB7701] hover:text-[#FB7701] text-neutral-700 shrink-0 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                </button>
              </div>

              {/* Title */}
              <h1 className="text-[15px] sm:text-base font-normal text-[#222222] leading-snug">
                {product.title}
              </h1>

              {/* Brand + Product ID + Sold + Star Seller + Rating */}
              <div className="space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-neutral-100 text-neutral-700 font-medium">
                    Brand: <strong className="text-neutral-900">{product.brand}</strong> &gt;
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyPid()}
                    title="Copy Product ID"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-neutral-100 hover:bg-orange-50 border border-neutral-200 hover:border-[#FB7701] text-neutral-700 font-mono-num text-[11px] transition-colors cursor-pointer"
                  >
                    <span>Product ID: <strong className="text-neutral-900">{displayPid}</strong></span>
                    {copiedPid ? (
                      <Check className="w-3 h-3 text-emerald-600" />
                    ) : (
                      <Copy className="w-3 h-3 text-neutral-500" />
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between text-neutral-600">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono-num font-semibold text-neutral-900">
                      {soldLabel} sold
                    </span>
                    <span>| Sold by</span>
                    <span className="px-1.5 py-0.5 rounded bg-purple-700 text-white text-[10px] font-bold">
                      5 star seller
                    </span>
                  </div>

                  <button
                    type="button"
                    aria-label={`Rated ${effectiveRating.toFixed(1)} out of 5 stars, view all customer reviews`}
                    onClick={() => setOpenAllReviewsTrigger((n) => n + 1)}
                    className="flex items-center gap-1.5 font-bold text-[#111111] hover:text-[#FB7701] transition-colors cursor-pointer"
                  >
                    <span className="font-mono-num">{effectiveRating.toFixed(1)}</span>
                    <div className="flex items-center text-[#111111]" aria-hidden="true">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} className="w-3.5 h-3.5 fill-[#111111] text-[#111111]" />
                      ))}
                    </div>
                  </button>
                </div>

                {product.badgeText && (
                  <div className="px-2.5 py-1.5 rounded bg-[#FFF7ED] text-xs flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-[#FB7701] shrink-0" />
                    <span className="font-bold text-[#9A3412]">{product.badgeText}</span>
                    <span className="text-neutral-600 truncate">in {product.subcategory} &gt;</span>
                  </div>
                )}
              </div>

              {/* Price Line */}
              <div className="flex items-baseline flex-wrap gap-2 pt-1">
                {product.originalPricePkr > product.pricePkr && (
                  <span className="font-mono-num text-sm text-neutral-400 line-through">
                    {Math.round(product.originalPricePkr).toLocaleString('en-PK')}
                  </span>
                )}
                <span className="font-mono-num text-[26px] font-extrabold text-[#111111] leading-none">
                  {formatPkr(product.pricePkr)}
                </span>
                {product.discountPercent > 0 && (
                  <span className="text-xs font-bold text-[#FB7701] border border-[#FB7701] px-1.5 py-0.5 rounded-[3px]">
                    {product.discountPercent}% OFF limited time
                  </span>
                )}
              </div>

              {/* LIGHTNING DEAL Countdown Bar */}
              <div className="rounded-[4px] bg-gradient-to-r from-[#E62E04] via-[#FF4D00] to-[#FB7701] text-white px-3.5 py-2 flex items-center justify-between text-xs font-bold shadow-2xs">
                <span className="inline-flex items-center gap-1.5 tracking-wide uppercase">
                  <Zap className="w-3.5 h-3.5 fill-amber-300 text-amber-300 shrink-0" />
                  LIGHTNING DEAL
                </span>
                <span className="font-mono-num">
                  Ends in {days}:{hrs}:{mins}:{secs}
                </span>
              </div>

              {/* Color Swatches Connected to Exact Product Images */}
              {product.colors && product.colors.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-neutral-800 flex items-center gap-1.5">
                    Color:{' '}
                    <span className="inline-flex items-center gap-1 font-bold text-[#111111]">
                      <span
                        className="w-3 h-3 rounded-full border border-neutral-300 inline-block"
                        style={{ backgroundColor: getColorHex(selectedColor) }}
                      />
                      {selectedColor}
                    </span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {product.colors.map((color, idx) => {
                      const mappedIndex = resolveColorGalleryIndex(product, color, idx);
                      const swatchThumb = gallery[mappedIndex] || product.imageUrl;
                      const isSelected = selectedColor === color;
                      const isHot = idx < 2;
                      return (
                        <button
                          key={color}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => {
                            setSelectedColor(color);
                            setActiveIndex(mappedIndex);
                          }}
                          className={`group relative flex items-center gap-2 pr-3 pl-1 py-1 rounded-[5px] border text-left transition-all cursor-pointer ${
                            isSelected
                              ? 'border-[#111111] bg-neutral-50 ring-1 ring-[#111111]'
                              : 'border-neutral-300 bg-white hover:border-neutral-500'
                          }`}
                        >
                          <div className="w-9 h-9 rounded-[3px] overflow-hidden bg-neutral-100 shrink-0 border border-neutral-200">
                            <img
                              src={optimizeProductImageUrl(swatchThumb, 160)}
                              alt=""
                              width={36}
                              height={36}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              draggable={false}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="flex items-center gap-1.5">
                            {isHot && (
                              <span className="px-1 py-0.5 rounded-[2px] bg-[#FB7701] text-white text-[9px] font-extrabold leading-none uppercase">
                                HOT
                              </span>
                            )}
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-neutral-300 shrink-0"
                              style={{ backgroundColor: getColorHex(color) }}
                            />
                            <span
                              className={`text-xs ${
                                isSelected
                                  ? 'font-bold text-[#111111]'
                                  : 'font-medium text-neutral-700'
                              }`}
                            >
                              {color}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Qty & Live Stock Status */}
              {(() => {
                const isLowStock =
                  !isOutOfStock &&
                  !isPreOrder &&
                  (product.stockStatus === 'low_stock' || product.stock <= 10);

                return (
                  <>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <span className="text-xs font-semibold text-neutral-800">Qty</span>
                      <select
                        value={quantity}
                        disabled={isOutOfStock}
                        onChange={(e) => setQuantity(Number(e.target.value))}
                        aria-label="Quantity"
                        className="px-3 py-1.5 rounded-[4px] border border-neutral-300 bg-white text-xs font-mono-num font-bold text-neutral-900 focus:outline-none focus:border-[#111111] disabled:bg-neutral-100 disabled:text-neutral-400"
                      >
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>

                      {isOutOfStock ? (
                        <span className="px-2.5 py-1 rounded bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
                          Out of Stock · Currently Unavailable
                        </span>
                      ) : isPreOrder ? (
                        <span className="px-2.5 py-1 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold">
                          Pre-Order · {product.stock} slots
                        </span>
                      ) : isLowStock ? (
                        <span className="px-2.5 py-1 rounded bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold font-mono-num">
                          Low Stock · Only {product.stock} left
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold font-mono-num">
                          In Stock · {product.stock} available
                        </span>
                      )}
                    </div>

                    {/* Primary Action Row: Order Now + Add to Cart */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={isOutOfStock}
                        onClick={handleDirectOrderNow}
                        className={`w-full py-3.5 px-5 rounded-full bg-[#C94500] hover:bg-[#B43C00] disabled:bg-neutral-300 disabled:text-neutral-600 text-white font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed ${
                          isOutOfStock ? '' : 'zm-3d-btn-orange zm-cta-animate'
                        }`}
                      >
                        {isOutOfStock
                          ? 'Out of Stock'
                          : isPreOrder
                          ? 'Pre-Order Now!'
                          : 'Order Now (COD)'}
                      </button>

                      <button
                        type="button"
                        disabled={isOutOfStock}
                        onClick={handleAdd}
                        className={`w-full py-3.5 px-5 rounded-full border-2 border-[#111111] bg-white hover:bg-[#111111] hover:text-white disabled:border-neutral-300 disabled:bg-neutral-100 disabled:text-neutral-500 text-[#111111] font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed ${
                          isOutOfStock ? '' : 'zm-3d-btn-light'
                        }`}
                      >
                        {isOutOfStock ? (
                          'Unavailable'
                        ) : addedFeedback ? (
                          <>
                            <Check className="w-5 h-5" />
                            Added to cart!
                          </>
                        ) : (
                          <>
                            {product.discountPercent > 0
                              ? `-${product.discountPercent}% · Add to cart`
                              : 'Add to cart!'}
                          </>
                        )}
                      </button>
                    </div>
                  </>
                );
              })()}

              {/* Direct WhatsApp Order (All 3 Official Numbers) & Cash on Delivery */}
              <div className="zm-3d-panel p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/70 space-y-2">
                <p className="text-xs font-bold text-emerald-950">
                  Order on WhatsApp (Cash on Delivery Pakistan)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenWaModal(
                        storeConfig.primaryWhatsapp,
                        primaryWaIntl,
                        primaryWaDisplay,
                        'whatsapp_03367887262'
                      )
                    }
                    className="px-3 py-3 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                  >
                    <WhatsAppIcon className="w-4 h-4 shrink-0 text-white" />
                    <span className="font-mono-num">WA 1 · {primaryWaDisplay}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenWaModal(
                        storeConfig.secondaryWhatsapp,
                        secondaryWaIntl,
                        secondaryWaDisplay,
                        'whatsapp_03214883442'
                      )
                    }
                    className="px-3 py-3 rounded-xl bg-[#111111] hover:bg-neutral-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <WhatsAppIcon className="w-4 h-4 shrink-0 text-[#25D366]" />
                    <span className="font-mono-num">WA 2 · {secondaryWaDisplay}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenWaModal(
                        tertiaryWaRaw,
                        tertiaryWaIntl,
                        tertiaryWaDisplay,
                        'whatsapp_03314425942'
                      )
                    }
                    className="px-3 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                  >
                    <WhatsAppIcon className="w-4 h-4 shrink-0 text-white" />
                    <span className="font-mono-num">WA 3 · {tertiaryWaDisplay}</span>
                  </button>
                </div>
              </div>

              {/* Share Button */}
              <button
                type="button"
                onClick={() => onOpenShare(product)}
                className="w-full py-2.5 px-4 rounded-full border border-neutral-300 hover:border-neutral-900 bg-white text-xs font-semibold text-neutral-800 flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                Share on WhatsApp, Facebook & Social Media
              </button>

              {/* Shipping & Courier Footer */}
              <div className="border-t border-neutral-200 pt-3.5 space-y-1.5 text-xs text-neutral-600">
                <p className="flex items-center gap-2 font-semibold text-emerald-700">
                  <Truck className="w-4 h-4 shrink-0" />
                  <span>
                    {deliveryFee > 0
                      ? `Cash on Delivery · Delivery Charges: ${formatPkr(deliveryFee)}`
                      : freeShipActive
                      ? 'Free shipping on all orders >'
                      : 'Cash on Delivery · Nationwide Standard Delivery'}
                    {storeConfig.freeShippingEnabled &&
                    deliveryFee > 0 &&
                    storeConfig.freeDeliveryThresholdPkr > 0
                      ? ` (Free on Rs.${Math.round(storeConfig.freeDeliveryThresholdPkr).toLocaleString('en-PK')}+)`
                      : ''}
                  </span>
                </p>
                <p>Delivery: Cash on Delivery (2–4 Working Days)</p>
                <p>
                  Courier company: <strong className="text-neutral-900">PostEx</strong> ·{' '}
                  <strong className="text-neutral-900">SPEEDAF</strong> ·{' '}
                  <strong className="text-neutral-900">TCS</strong>
                </p>
                {isElectronicsNoReturn ? (
                  <p className="text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 font-medium leading-relaxed">
                    <strong className="font-bold">No Return Policy:</strong> Electronics items are non-returnable after delivery (الیکٹرانکس آئٹمز کی واپسی نہیں ہے).
                  </p>
                ) : (
                  <p className="text-neutral-600">
                    Return policy: <strong className="text-neutral-900">7-day eligible returns</strong> (Electronics items are non-returnable).
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* REVIEWS, SELLER BADGE & SPECS (Below Gallery on Desktop, Below Purchase Controls on Mobile) */}
          <div className="lg:col-span-7 lg:col-start-1 space-y-6 sm:space-y-7">
            <ReviewSection
              product={product}
              selectedColor={selectedColor}
              defaultReviewerName={defaultReviewerName}
              canModerateReviews={canModerateReviews}
              onSelectColor={handleSelectColorFromReview}
              onReviewStatsChange={handleReviewStatsChange}
              openAllReviewsTrigger={openAllReviewsTrigger}
            />

            {/* Store Seller Banner */}
            <div className="border-t border-neutral-200 pt-5">
              <div className="flex items-center justify-between p-4 rounded-xl border border-neutral-200 bg-white">
                <div className="flex items-center gap-3">
                  <img
                    src="/assets/zenova-official-logo.webp"
                    alt=""
                    width={48}
                    height={48}
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    className="w-12 h-12 rounded-full object-cover bg-white border border-neutral-200 shrink-0"
                  />
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-neutral-900">
                        {product.brand || storeConfig.brandName} Official
                      </p>
                      <span className="px-1.5 py-0.5 rounded bg-purple-700 text-white text-[10px] font-bold">
                        5 star seller
                      </span>
                    </div>
                    <p className="text-xs text-neutral-500">
                      687K Followers · {soldLabel} Sold · {effectiveRating.toFixed(1)} ★
                    </p>
                  </div>
                </div>
                <span className="hidden sm:inline-block text-xs font-semibold text-emerald-700">
                  Cash on Delivery Verified
                </span>
              </div>
            </div>

            {/* Product Specs & Details */}
            <div className="border-t border-neutral-200 pt-5 space-y-4">
              {specEntries.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                  {specEntries.slice(0, showAllDetails ? specEntries.length : 3).map(([k, v]) => (
                    <div key={k} className="space-y-0.5">
                      <p className="text-neutral-500">{k}</p>
                      <p className="font-semibold text-neutral-900">{v}</p>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowAllDetails((p) => !p)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-700 hover:text-[#FB7701] cursor-pointer"
              >
                {showAllDetails ? 'Hide details' : 'See all details and dimensions'}
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    showAllDetails ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed">
                {product.description}
              </p>

              {/* Compact Product-Level AEO & GEO Quick Answers */}
              {storeConfig.showDiscoveryOnStorefront !== false && (
                <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 space-y-2 text-xs">
                  <p className="font-bold text-neutral-900 flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5 text-[#C94500]" />
                    Quick Answers &amp; Nationwide COD Coverage (AEO · GEO)
                  </p>
                  <div className="space-y-1.5 text-neutral-700 leading-relaxed">
                    <p>
                      <strong className="text-neutral-900">Price &amp; Payment:</strong>{' '}
                      {formatPkr(product.pricePkr)} payable via Cash on Delivery (COD) on arrival
                      {freeShipActive
                        ? ' with Free Shipping active.'
                        : ` plus ${formatPkr(deliveryFee)} standard delivery.`}
                    </p>
                    <p>
                      <strong className="text-neutral-900">Delivery Areas:</strong>{' '}
                      {storeConfig.geoServiceRegions ||
                        DEFAULT_STORE_CONFIG.geoServiceRegions}{' '}
                      via PostEx, Speedaf &amp; TCS.
                    </p>
                    {isElectronicsNoReturn ? (
                      <p>
                        <strong className="text-neutral-900">Return Policy:</strong> No return or
                        exchange on electronics items (Non-returnable category · الیکٹرانکس آئٹمز کی واپسی نہیں ہے). Support via WhatsApp ({primaryWaDisplay},{' '}
                        {secondaryWaDisplay}, {tertiaryWaDisplay}).
                      </p>
                    ) : (
                      <p>
                        <strong className="text-neutral-900">Return Guarantee:</strong> Covered by
                        7-day free returns and 30-day price adjustment via WhatsApp ({primaryWaDisplay},{' '}
                        {secondaryWaDisplay}, {tertiaryWaDisplay}). Note: Electronics items are
                        non-returnable.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Explore Your Interests Section */}
        {relatedProducts.length > 0 && (
          <section className="border-t border-neutral-200 pt-6 sm:pt-8 space-y-4">
            <h2 className="text-base sm:text-lg font-bold text-[#111111]">
              Explore your interests
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-3.5">
              {relatedProducts.slice(0, 15).map((rel) => (
                <ProductCard
                  key={rel.id}
                  product={rel}
                  onSelect={onSelectRelated}
                  onAddToCart={(p) => onAddToCart(p, 1, p.colors?.[0] || 'Standard')}
                  onOrderNow={(p) =>
                    onOrderNow
                      ? onOrderNow(p, 1, p.colors?.[0] || 'Standard')
                      : onAddToCart(p, 1, p.colors?.[0] || 'Standard')
                  }
                />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Mobile Floating Purchase Bar — Positioned clear above bottom-right host badge */}
      <div className="lg:hidden fixed bottom-[56px] inset-x-2.5 z-40 h-[62px] bg-white/98 backdrop-blur-md border border-neutral-200 rounded-2xl px-3 flex items-center gap-2 shadow-[0_8px_28px_rgba(0,0,0,0.16)]">
        <div className="min-w-0 pr-0.5">
          <p className="font-mono-num text-[14px] sm:text-[15px] font-extrabold text-[#111111] leading-none truncate">
            {formatPkr(product.pricePkr)}
          </p>
          <p className="text-[10px] text-emerald-700 font-bold mt-1 truncate">
            {freeShipActive ? 'Free Ship · COD' : 'Cash on Delivery'}
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            handleOpenWaModal(
              tertiaryWaRaw,
              tertiaryWaIntl,
              tertiaryWaDisplay,
              'whatsapp_03314425942'
            )
          }
          aria-label="Order via WhatsApp"
          className="zm-3d-btn-green h-11 px-3.5 rounded-full bg-[#15803D] hover:bg-[#166534] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
        >
          <WhatsAppIcon className="w-4 h-4 shrink-0 text-white" />
          <span>WhatsApp</span>
        </button>

        <button
          type="button"
          disabled={isOutOfStock}
          onClick={handleDirectOrderNow}
          className={`flex-1 h-11 px-3.5 rounded-full bg-[#C94500] hover:bg-[#B43C00] disabled:bg-neutral-300 disabled:text-neutral-600 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed ${
            isOutOfStock ? '' : 'zm-3d-btn-orange zm-cta-animate'
          }`}
        >
          {isOutOfStock ? 'Out of Stock' : isPreOrder ? 'Pre-Order!' : 'Order Now'}
        </button>
      </div>

      {/* WhatsApp Direct Order Modal — Saves Photo + Customer Details to Admin Panel & Sends to WhatsApp */}
      {waModalTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="wa-order-modal-title"
          onClick={() => setWaModalTarget(null)}
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-neutral-200 flex items-center justify-between bg-[#111111] text-white">
              <div className="flex items-center gap-2">
                <WhatsAppIcon className="w-5 h-5 text-[#25D366]" />
                <div>
                  <h3 id="wa-order-modal-title" className="text-sm font-bold leading-tight">
                    Order on WhatsApp ({waModalTarget.display})
                  </h3>
                  <p className="text-[10.5px] text-neutral-300">
                    Cash on Delivery · Includes Product Photo &amp; Address
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWaModalTarget(null)}
                aria-label="Close WhatsApp order modal"
                className="w-9 h-9 rounded-full hover:bg-neutral-800 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4">
              {/* Ordered Item Photo Preview */}
              <div className="flex items-center gap-3 p-3 rounded-xl bg-neutral-50 border border-neutral-200">
                <img
                  src={optimizeProductImageUrl(gallery[safeActiveIndex] || product.imageUrl, 160)}
                  alt={product.title}
                  width={64}
                  height={64}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="w-16 h-16 rounded-lg object-cover border border-neutral-200 bg-white shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-xs font-bold text-neutral-900 line-clamp-2">
                    {product.title}
                  </p>
                  <p className="text-[11px] text-neutral-600">
                    Color: <strong className="text-neutral-900">{selectedColor}</strong> · Qty:{' '}
                    <strong className="text-neutral-900 font-mono-num">{quantity}</strong>
                  </p>
                  <p className="text-xs font-extrabold text-[#FB7701] font-mono-num">
                    Total: {formatPkr(product.pricePkr * quantity + deliveryFee)} (COD)
                  </p>
                </div>
              </div>

              {waConfirmed ? (
                <div className="space-y-4 text-center py-1">
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5">
                    <CheckCircle2 className="w-9 h-9 text-emerald-600 mx-auto" />
                    <p className="text-sm font-extrabold text-emerald-950">
                      Order #{waConfirmed.orderCode} Saved!
                    </p>
                    <p className="text-xs text-emerald-800">
                      Your name, phone, address, and product photo have been saved. Tap below to
                      complete sending on WhatsApp:
                    </p>
                  </div>

                  <Suspense fallback={null}>
                    <CodNotificationTriggerCard
                      compact
                      payload={{
                        orderCode: waConfirmed.orderCode,
                        customerName: waConfirmed.customerName,
                        phone: waConfirmed.phone,
                        city: waConfirmed.city,
                        address: waConfirmed.address,
                        subtotalPkr: waConfirmed.subtotalPkr,
                        deliveryFeePkr: waConfirmed.deliveryFeePkr,
                        totalPkr: waConfirmed.totalPkr,
                        itemCount: quantity,
                        primaryItemTitle: product.title,
                        storeConfig,
                      }}
                    />
                  </Suspense>

                  <a
                    href={waConfirmed.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="zm-3d-btn-green zm-cta-green w-full py-3.5 px-4 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white text-sm font-extrabold flex items-center justify-center gap-2"
                  >
                    <WhatsAppIcon className="w-5 h-5 text-white" />
                    Send Order on WhatsApp Now
                  </a>

                  <button
                    type="button"
                    onClick={() => setWaModalTarget(null)}
                    className="text-xs font-semibold text-neutral-500 hover:text-neutral-800 cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmitWhatsAppOrder} className="space-y-3">
                  <input
                    type="text"
                    name="companyWebsite"
                    value={waHoneypot}
                    onChange={(e) => setWaHoneypot(e.target.value)}
                    tabIndex={-1}
                    autoComplete="off"
                    aria-hidden="true"
                    className="hidden"
                  />
                  {waError && (
                    <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                      {waError}
                    </p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="wa-order-name" className="block text-xs font-semibold text-neutral-700 mb-1">
                        Full Name *
                      </label>
                      <input
                        id="wa-order-name"
                        type="text"
                        required
                        value={waName}
                        onChange={(e) => setWaName(e.target.value)}
                        placeholder="e.g. Ali Raza"
                        className="w-full px-3 py-2.5 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#25D366]"
                      />
                    </div>
                    <div>
                      <label htmlFor="wa-order-phone" className="block text-xs font-semibold text-neutral-700 mb-1">
                        Mobile / WhatsApp *
                      </label>
                      <input
                        id="wa-order-phone"
                        type="tel"
                        required
                        value={waPhone}
                        onChange={(e) => setWaPhone(e.target.value)}
                        placeholder="03XX-XXXXXXX"
                        className="w-full px-3 py-2.5 rounded-lg border border-neutral-300 text-xs font-mono-num focus:outline-none focus:border-[#25D366]"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="wa-order-city" className="block text-xs font-semibold text-neutral-700 mb-1">
                      City *
                    </label>
                    <select
                      id="wa-order-city"
                      value={waCity}
                      onChange={(e) => setWaCity(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-neutral-300 text-xs bg-white focus:outline-none focus:border-[#25D366]"
                    >
                      {PAKISTAN_CITIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="wa-order-address" className="block text-xs font-semibold text-neutral-700 mb-1">
                      Complete Delivery Address *
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5" aria-hidden="true" />
                      <input
                        id="wa-order-address"
                        type="text"
                        required
                        value={waAddress}
                        onChange={(e) => setWaAddress(e.target.value)}
                        placeholder="House #, Street, Sector / Mohalla, Landmark"
                        className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#25D366]"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="wa-order-notes" className="block text-xs font-semibold text-neutral-700 mb-1">
                      Notes (Optional)
                    </label>
                    <input
                      id="wa-order-notes"
                      type="text"
                      value={waNotes}
                      onChange={(e) => setWaNotes(e.target.value)}
                      placeholder="Call before delivery..."
                      className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#25D366]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={waSubmitting}
                    className="w-full py-3.5 px-4 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] disabled:opacity-60 text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                  >
                    <WhatsAppIcon className="w-5 h-5 text-white" />
                    {waSubmitting ? 'Saving Order...' : 'Confirm & Send on WhatsApp'}
                  </button>

                  <div className="text-center pt-1">
                    <a
                      href={buildWhatsAppProductOrderUrl(
                        waModalTarget.intl,
                        product,
                        quantity,
                        selectedColor,
                        deliveryFee,
                        Boolean(storeConfig.freeShippingEnabled)
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => onWhatsAppClick(product, waModalTarget.rawPhone)}
                      className="text-[11px] font-medium text-neutral-500 hover:text-neutral-800 underline"
                    >
                      Just have a question? Open WhatsApp directly
                    </a>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
