import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  MessageCircle,
  Share2,
  ShieldCheck,
  Star,
  Store,
  Truck,
  Zap,
} from 'lucide-react';
import { DEFAULT_STORE_CONFIG, Product, StoreConfig } from '../types';
import {
  buildWhatsAppProductOrderUrl,
  calculateDeliveryFee,
  formatPkr,
  formatWhatsAppDisplay,
  getDisplayProductId,
  toIntlWhatsApp,
} from '../utils/whatsapp';
import { ProductCard } from './ProductCard';

interface ProductDetailPageProps {
  product: Product;
  relatedProducts: Product[];
  storeConfig?: StoreConfig;
  onBack: () => void;
  onAddToCart: (product: Product, quantity: number, color: string) => void;
  onOpenShare: (product: Product) => void;
  onSelectRelated: (product: Product) => void;
  onWhatsAppClick: (product: Product, phoneRaw: string) => void;
}

const SAMPLE_REVIEWS = [
  {
    id: 'r1',
    author: 'Muhammad Muneeb',
    tag: 'Practical',
    rating: 5,
    date: 'Oct 31, 2026',
    comment:
      'Looks well made and sturdy. Soft microfiber inside, great build quality and fits comfortably. Cash on Delivery arrived fast.',
  },
  {
    id: 'r2',
    author: 'Us***a',
    tag: 'Quality',
    rating: 5,
    date: 'Oct 11, 2026',
    comment: 'Bro, just get it trust me. Exact match to photos.',
  },
  {
    id: 'r3',
    author: 'Ali Raza',
    tag: 'Value',
    rating: 5,
    date: 'Feb 27, 2026',
    comment: 'Good product, very satisfied with quality and packaging.',
  },
  {
    id: 'r4',
    author: 'Im***y7',
    tag: 'Practical',
    rating: 5,
    date: 'Aug 23, 2026',
    comment: 'Amazing! Ordered via WhatsApp and paid Cash on Delivery.',
  },
];

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({
  product,
  relatedProducts,
  storeConfig = DEFAULT_STORE_CONFIG,
  onBack,
  onAddToCart,
  onOpenShare,
  onSelectRelated,
  onWhatsAppClick,
}) => {
  const primaryWaDisplay = formatWhatsAppDisplay(storeConfig.primaryWhatsapp);
  const primaryWaIntl = toIntlWhatsApp(storeConfig.primaryWhatsapp);
  const secondaryWaDisplay = formatWhatsAppDisplay(storeConfig.secondaryWhatsapp);
  const secondaryWaIntl = toIntlWhatsApp(storeConfig.secondaryWhatsapp);
  const gallery =
    product.gallery && product.gallery.length > 0 ? product.gallery : [product.imageUrl];
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedColor, setSelectedColor] = useState(
    product.colors?.[0] || 'Standard'
  );
  const [quantity, setQuantity] = useState(1);
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [showAllDetails, setShowAllDetails] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<string>('All');
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(33 * 3600 + 8 * 60 + 15);
  const [copiedPid, setCopiedPid] = useState(false);

  const displayPid = getDisplayProductId(product);
  const deliveryFee = calculateDeliveryFee(product.pricePkr * quantity, storeConfig);

  useEffect(() => {
    setActiveIndex(0);
    setSelectedColor(product.colors?.[0] || 'Standard');
    setQuantity(1);
    setAddedFeedback(false);
    setReviewFilter('All');
    setShowAllReviews(false);
    setCopiedPid(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [product]);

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

  const handlePrev = () => {
    setActiveIndex((prev) => (prev === 0 ? gallery.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev === gallery.length - 1 ? 0 : prev + 1));
  };

  const handleAdd = () => {
    onAddToCart(product, quantity, selectedColor);
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 1800);
  };

  const visibleReviews = SAMPLE_REVIEWS.filter(
    (r) => reviewFilter === 'All' || r.tag === reviewFilter
  );

  const soldLabel =
    product.soldCount >= 1000000
      ? `${(product.soldCount / 1000000).toFixed(1)}M+`
      : product.soldCount >= 1000
      ? `${(product.soldCount / 1000).toFixed(1)}K+`
      : `${product.soldCount}+`;

  const specEntries = product.specs ? Object.entries(product.specs) : [];

  const isOutOfStock =
    product.isAvailable === false ||
    product.stockStatus === 'out_of_stock' ||
    product.stock <= 0;
  const isPreOrder = !isOutOfStock && product.stockStatus === 'pre_order';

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
    <div className="bg-white min-h-screen pb-16 lg:pb-0">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-4 py-3 sm:py-3.5 space-y-6 sm:space-y-8">
        {/* Top Breadcrumb matching Video 00:03 */}
        <div className="flex items-center justify-between gap-4 text-xs text-neutral-500 pb-1">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar whitespace-nowrap">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1 min-h-[36px] text-neutral-700 hover:text-[#FB7701] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Home
            </button>
            <span>&gt;</span>
            <span>{product.category}</span>
            <span>&gt;</span>
            <span>{product.subcategory}</span>
            <span>&gt;</span>
            <span className="text-neutral-900 truncate max-w-[180px] sm:max-w-md">{product.title}</span>
          </div>
        </div>

        {/* Main 2-Column Product Layout matching 00:00 - 00:31 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
          {/* LEFT COLUMN: Hover Thumbnail Rail + Main Viewer + Reviews + Seller + Specs */}
          <div className="lg:col-span-7 space-y-6 sm:space-y-7">
            <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3">
              {/* Responsive Thumbnail Strip: Horizontal on mobile, Vertical left rail on sm+ */}
              <div className="flex flex-row sm:flex-col gap-2 overflow-x-auto sm:overflow-visible no-scrollbar sm:w-16 shrink-0 pb-1 sm:pb-0">
                {gallery.map((imgSrc, idx) => (
                  <button
                    key={`${product.id}-thumb-${idx}`}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => setActiveIndex(idx)}
                    className={`w-14 h-14 sm:w-full sm:h-auto aspect-square rounded-[4px] overflow-hidden border-2 transition-colors cursor-pointer bg-[#F5F5F5] shrink-0 ${
                      activeIndex === idx
                        ? 'border-[#111111]'
                        : 'border-transparent hover:border-neutral-300'
                    }`}
                  >
                    <img
                      src={imgSrc}
                      alt={`${product.title} angle ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      draggable={false}
                      onContextMenu={(e) => e.preventDefault()}
                      className="w-full h-full object-cover pointer-events-none"
                    />
                  </button>
                ))}
              </div>

              {/* Large Main Product Photo (Immutable / Protected, No Clutter) */}
              <div className="relative flex-1 aspect-square max-h-[540px] sm:max-h-[600px] bg-[#F8F8F8] rounded-md overflow-hidden select-none">
                <img
                  src={gallery[activeIndex] || product.imageUrl}
                  alt={product.title}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  onContextMenu={(e) => e.preventDefault()}
                  className="w-full h-full object-contain pointer-events-none"
                />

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
                      {activeIndex + 1} / {gallery.length}
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Verified Reviews Section matching Video 00:06 & 00:25 */}
            <div className="border-t border-neutral-200 pt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono-num text-base font-bold text-[#111111]">
                    {product.reviewCount.toLocaleString()} reviews
                  </span>
                  <span className="text-neutral-300">|</span>
                  <span className="font-mono-num text-base font-bold text-[#111111]">
                    {product.rating.toFixed(1)}
                  </span>
                  <div className="flex items-center text-[#111111]">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className="w-3.5 h-3.5 fill-[#111111]" />
                    ))}
                  </div>
                </div>

                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                  <ShieldCheck className="w-4 h-4" />
                  All reviews are from verified purchases
                </span>
              </div>

              {/* Review Filter Tags */}
              <div className="flex flex-wrap gap-2 text-xs">
                {[
                  { id: 'All', label: 'All Reviews' },
                  { id: 'Practical', label: 'Practical (1,192)' },
                  { id: 'Quality', label: 'Quality (206)' },
                  { id: 'Value', label: 'Great Value (253)' },
                ].map((tag) => (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => setReviewFilter(tag.id)}
                    className={`px-3 py-1 rounded-full border transition-colors cursor-pointer ${
                      reviewFilter === tag.id
                        ? 'border-[#111111] bg-[#111111] text-white font-semibold'
                        : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400'
                    }`}
                  >
                    {tag.label}
                  </button>
                ))}
              </div>

              <div className="divide-y divide-neutral-100">
                {(showAllReviews ? visibleReviews : visibleReviews.slice(0, 3)).map((rev) => (
                  <div key={rev.id} className="py-3.5 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-neutral-200 text-neutral-700 font-bold text-[10px] flex items-center justify-center">
                          {rev.author.slice(0, 2).toUpperCase()}
                        </span>
                        <span className="font-semibold text-neutral-900">{rev.author}</span>
                        <span className="text-neutral-400">in PK on {rev.date}</span>
                      </div>
                      <div className="flex items-center text-[#111111]">
                        {Array.from({ length: rev.rating }).map((_, i) => (
                          <Star key={i} className="w-3 h-3 fill-[#111111]" />
                        ))}
                      </div>
                    </div>
                    <p className="text-xs text-neutral-800 pl-8">{rev.comment}</p>
                  </div>
                ))}
              </div>

              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => setShowAllReviews((prev) => !prev)}
                  className="px-6 py-2 rounded-full border border-neutral-300 hover:border-neutral-900 text-xs font-semibold text-neutral-800 cursor-pointer"
                >
                  {showAllReviews ? 'Show fewer reviews' : 'See all reviews'}
                </button>
              </div>
            </div>

            {/* Store Seller Banner matching Video 00:26 */}
            <div className="border-t border-neutral-200 pt-5">
              <div className="flex items-center justify-between p-4 rounded-xl border border-neutral-200 bg-white">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-[#111111] text-white flex items-center justify-center shrink-0">
                    <Store className="w-5 h-5" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-neutral-900">
                        Zenova {product.brand} Official
                      </p>
                      <span className="px-1.5 py-0.5 rounded bg-purple-700 text-white text-[10px] font-bold">
                        5 star seller
                      </span>
                    </div>
                    <p className="text-xs text-neutral-500">
                      687K Followers · {soldLabel} Sold · {product.rating.toFixed(1)} ★
                    </p>
                  </div>
                </div>
                <span className="hidden sm:inline-block text-xs font-semibold text-emerald-700">
                  Cash on Delivery Verified
                </span>
              </div>
            </div>

            {/* Product Specs & Details matching Video 00:27 */}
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
            </div>
          </div>

          {/* RIGHT COLUMN: Sticky Purchase Module matching Video 00:00 - 00:31 */}
          <div className="lg:col-span-5">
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
                      {storeConfig.shippingBarTitle}
                    </span>
                    <span className="hidden sm:inline font-mono-num text-emerald-700">
                      {deliveryFee > 0 ? `COD · +${formatPkr(deliveryFee)} Delivery` : 'Free Shipping · COD'}
                    </span>
                  </div>
                </div>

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

              {/* Brand + Temu-Style Product ID + Sold + Star Seller + Rating */}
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

                  <div className="flex items-center gap-1 font-bold text-neutral-900">
                    <span>{product.rating.toFixed(1)}</span>
                    <div className="flex items-center text-[#111111]">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} className="w-3 h-3 fill-[#111111]" />
                      ))}
                    </div>
                  </div>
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

              {/* LIGHTNING DEAL Countdown Bar matching Temu 100% */}
              <div className="rounded-[4px] bg-gradient-to-r from-[#E62E04] via-[#FF4D00] to-[#FB7701] text-white px-3.5 py-2 flex items-center justify-between text-xs font-bold shadow-2xs">
                <span className="inline-flex items-center gap-1.5 tracking-wide uppercase">
                  <Zap className="w-3.5 h-3.5 fill-amber-300 text-amber-300 shrink-0" />
                  LIGHTNING DEAL
                </span>
                <span className="font-mono-num">
                  Ends in {days}:{hrs}:{mins}:{secs}
                </span>
              </div>

              {/* Photo Color Swatch Cards matching Temu 100% */}
              {product.colors && product.colors.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-neutral-800">
                    Color: <span className="font-bold text-[#111111]">{selectedColor}</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {product.colors.map((color, idx) => {
                      const swatchThumb = gallery[idx % gallery.length] || product.imageUrl;
                      const isSelected = selectedColor === color;
                      const isHot = idx < 2;
                      return (
                        <button
                          key={color}
                          type="button"
                          onClick={() => {
                            setSelectedColor(color);
                            setActiveIndex(idx % gallery.length);
                          }}
                          className={`group relative flex items-center gap-2 pr-3 pl-1 py-1 rounded-[5px] border text-left transition-all cursor-pointer ${
                            isSelected
                              ? 'border-[#111111] bg-neutral-50 ring-1 ring-[#111111]'
                              : 'border-neutral-300 bg-white hover:border-neutral-500'
                          }`}
                        >
                          <div className="w-9 h-9 rounded-[3px] overflow-hidden bg-neutral-100 shrink-0 border border-neutral-200">
                            <img
                              src={swatchThumb}
                              alt={color}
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
                const isOutOfStock =
                  product.isAvailable === false ||
                  product.stockStatus === 'out_of_stock' ||
                  product.stock <= 0;
                const isPreOrder = !isOutOfStock && product.stockStatus === 'pre_order';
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

                    {/* Giant Orange Pill CTA matching Video */}
                    <button
                      type="button"
                      disabled={isOutOfStock}
                      onClick={handleAdd}
                      className="w-full py-3.5 px-6 rounded-full bg-[#FB7701] hover:bg-[#e56a00] disabled:bg-neutral-300 disabled:text-neutral-600 text-white font-bold text-base flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer disabled:cursor-not-allowed"
                    >
                      {isOutOfStock ? (
                        'Out of Stock — Contact WhatsApp to Restock'
                      ) : addedFeedback ? (
                        <>
                          <Check className="w-5 h-5" />
                          Added to cart!
                        </>
                      ) : isPreOrder ? (
                        'Pre-Order Now!'
                      ) : (
                        <>
                          {product.discountPercent > 0
                            ? `-${product.discountPercent}% now! Add to cart!`
                            : 'Add to cart!'}
                        </>
                      )}
                    </button>
                  </>
                );
              })()}

              {/* Direct WhatsApp Order (Both Numbers) & Cash on Delivery */}
              <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/70 space-y-2">
                <p className="text-xs font-bold text-emerald-950">
                  Order on WhatsApp (Cash on Delivery Pakistan)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <a
                    href={buildWhatsAppProductOrderUrl(
                      primaryWaIntl,
                      product,
                      quantity,
                      selectedColor,
                      deliveryFee
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onWhatsAppClick(product, storeConfig.primaryWhatsapp)}
                    className="px-3 py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span className="font-mono-num">{primaryWaDisplay}</span>
                  </a>
                  <a
                    href={buildWhatsAppProductOrderUrl(
                      secondaryWaIntl,
                      product,
                      quantity,
                      selectedColor,
                      deliveryFee
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onWhatsAppClick(product, storeConfig.secondaryWhatsapp)}
                    className="px-3 py-2.5 rounded-lg bg-[#111111] hover:bg-neutral-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0 text-emerald-400" />
                    <span className="font-mono-num">{secondaryWaDisplay}</span>
                  </a>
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

              {/* Shipping & Courier Footer matching Video 00:01 / 00:31 */}
              <div className="border-t border-neutral-200 pt-3.5 space-y-1.5 text-xs text-neutral-600">
                <p className="flex items-center gap-2 font-semibold text-emerald-700">
                  <Truck className="w-4 h-4 shrink-0" />
                  <span>
                    {deliveryFee > 0
                      ? `Cash on Delivery · Delivery Charges: ${formatPkr(deliveryFee)}`
                      : 'Free shipping on all orders >'}
                    {deliveryFee > 0 && storeConfig.freeDeliveryThresholdPkr > 0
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
              </div>
            </div>
          </div>
        </div>

        {/* Explore Your Interests Section matching Video 00:32 - 00:36 */}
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
                />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Mobile Sticky Bottom Purchase Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white/95 backdrop-blur-xs border-t border-neutral-200 px-3 flex items-center gap-2 shadow-[0_-2px_10px_rgba(0,0,0,0.08)]">
        <div className="min-w-0 pr-1">
          <p className="font-mono-num text-sm font-extrabold text-[#111111] leading-none truncate">
            {formatPkr(product.pricePkr)}
          </p>
          <p className="text-[10px] text-emerald-700 font-semibold mt-0.5 truncate font-mono-num">
            {deliveryFee > 0 ? `COD · +${formatPkr(deliveryFee)} Delivery` : 'Free Shipping · COD'}
          </p>
        </div>

        <a
          href={buildWhatsAppProductOrderUrl(
            primaryWaIntl,
            product,
            quantity,
            selectedColor,
            deliveryFee
          )}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => onWhatsAppClick(product, storeConfig.primaryWhatsapp)}
          aria-label="Order via WhatsApp"
          className="min-w-[44px] h-11 px-3 rounded-full bg-[#16A34A] text-white text-xs font-bold inline-flex items-center justify-center gap-1 shrink-0"
        >
          <MessageCircle className="w-4 h-4" />
          <span className="hidden xs:inline">WA</span>
        </a>

        <button
          type="button"
          disabled={isOutOfStock}
          onClick={handleAdd}
          className="flex-1 h-11 px-4 rounded-full bg-[#FB7701] hover:bg-[#e56a00] disabled:bg-neutral-300 disabled:text-neutral-600 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer"
        >
          {isOutOfStock ? (
            'Out of Stock'
          ) : addedFeedback ? (
            <>
              <Check className="w-4 h-4" />
              Added!
            </>
          ) : isPreOrder ? (
            'Pre-Order Now!'
          ) : (
            'Add to cart!'
          )}
        </button>
      </div>
    </div>
  );
};
