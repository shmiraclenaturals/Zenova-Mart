import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BadgePercent,
  BookOpen,
  GraduationCap,
  Headphones,
  Package,
  RotateCcw,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { DEFAULT_STORE_CONFIG, StoreConfig, WHATSAPP_NUMBERS } from '../types';
import {
  buildWhatsAppSupportUrl,
  formatPkr,
  formatWhatsAppDisplay,
  safeExternalUrl,
  toIntlWhatsApp,
} from '../utils/whatsapp';
import { SocialLinksRow } from './SocialLinksRow';
import { WhatsAppIcon } from './WhatsAppIcon';

interface AboutPageProps {
  storeConfig?: StoreConfig;
  onBackToStore: () => void;
  onOpenContact: () => void;
  onOpenBlog: () => void;
  onOpenCourse: () => void;
  onOpenTrackOrders: () => void;
}

export const AboutPage: React.FC<AboutPageProps> = ({
  storeConfig = DEFAULT_STORE_CONFIG,
  onBackToStore,
  onOpenContact,
  onOpenBlog,
  onOpenCourse,
  onOpenTrackOrders,
}) => {
  const brand = (storeConfig.brandName || 'Zenova Mart').trim();
  const primaryWaDisplay = formatWhatsAppDisplay(storeConfig.primaryWhatsapp);
  const primaryWaIntl = toIntlWhatsApp(storeConfig.primaryWhatsapp);
  const secondaryWaDisplay = formatWhatsAppDisplay(storeConfig.secondaryWhatsapp);
  const secondaryWaIntl = toIntlWhatsApp(storeConfig.secondaryWhatsapp);
  const tertiaryWaRaw = storeConfig.tertiaryWhatsapp || WHATSAPP_NUMBERS.tertiary.raw;
  const tertiaryWaDisplay = formatWhatsAppDisplay(tertiaryWaRaw);
  const tertiaryWaIntl = toIntlWhatsApp(tertiaryWaRaw);
  const deliveryFee = Math.max(0, Math.round(storeConfig.deliveryFeePkr ?? 0));
  const freeShipActive = Boolean(storeConfig.freeShippingEnabled && deliveryFee === 0);

  return (
    <main className="flex-1 bg-[#F6F6F6]">
      {/* Breadcrumb Bar */}
      <div className="bg-white border-b border-neutral-200">
        <div className="max-w-[1440px] mx-auto px-4 py-3 flex items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 text-neutral-500">
            <button
              type="button"
              onClick={onBackToStore}
              className="hover:text-[#FB7701] font-medium cursor-pointer"
            >
              Home
            </button>
            <span>/</span>
            <span className="font-semibold text-neutral-900">About {brand}</span>
          </div>
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-1.5 font-semibold text-neutral-800 hover:text-[#FB7701] cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Storefront
          </button>
        </div>
      </div>

      {/* Editorial Brand Hero */}
      <section className="bg-[#111111] text-white">
        <div className="max-w-[1440px] mx-auto px-4 py-10 md:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <p className="text-xs font-semibold text-orange-300">
              About {brand} Pakistan · Direct-to-Doorstep Commerce
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-balance">
              Practical everyday essentials delivered across Pakistan with Cash on Delivery trust.
            </h1>
            <p className="text-sm text-neutral-300 max-w-2xl leading-relaxed">
              {brand} curates homeware, kitchen organizers, smart tech gadgets, apparel, and daily
              family essentials priced transparently in PKR—backed by verified catalog imagery,
              real WhatsApp customer care, and hassle-free returns.
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onBackToStore}
                className="px-6 py-2.5 min-h-[44px] rounded-full bg-[#FB7701] hover:bg-[#e56a00] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                Explore Storefront
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onOpenContact}
                className="px-5 py-2.5 min-h-[44px] rounded-full border border-neutral-600 hover:border-white text-white text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
              >
                Contact Customer Care
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl overflow-hidden border border-neutral-800 bg-neutral-900">
              <img
                src="/assets/hero-banner-studio.jpg"
                alt={`${brand} Pakistan storefront essentials`}
                width={684}
                height={334}
                loading="eager"
                decoding="async"
                className="w-full h-56 sm:h-64 object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-[1440px] mx-auto px-4 py-8 sm:py-10 space-y-8">
        {/* Key Figures Strip */}
        <section className="bg-white border border-neutral-200 rounded-2xl p-6 grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="space-y-1">
            <p className="font-mono-num text-2xl sm:text-3xl font-extrabold text-neutral-950">
              100%
            </p>
            <p className="text-xs font-bold text-neutral-800">Cash on Delivery</p>
            <p className="text-xs text-neutral-500">
              {freeShipActive
                ? 'Free shipping across Pakistan'
                : deliveryFee > 0
                ? `Flat ${formatPkr(deliveryFee)} standard delivery`
                : 'Nationwide PostEx, Speedaf & TCS'}
            </p>
          </div>
          <div className="space-y-1">
            <p className="font-mono-num text-2xl sm:text-3xl font-extrabold text-neutral-950">
              7 Days
            </p>
            <p className="text-xs font-bold text-neutral-800">Free Return Window</p>
            <p className="text-xs text-neutral-500">
              Easy replacement or refund on damaged items
            </p>
          </div>
          <div className="space-y-1">
            <p className="font-mono-num text-2xl sm:text-3xl font-extrabold text-neutral-950">
              30 Days
            </p>
            <p className="text-xs font-bold text-neutral-800">Price Adjustment</p>
            <p className="text-xs text-neutral-500">
              Credit difference if listed price drops
            </p>
          </div>
          <div className="space-y-1">
            <p className="font-mono-num text-2xl sm:text-3xl font-extrabold text-neutral-950">
              2–5 Days
            </p>
            <p className="text-xs font-bold text-neutral-800">Courier Dispatch</p>
            <p className="text-xs text-neutral-500">
              Delivering to cities and towns nationwide
            </p>
          </div>
        </section>

        {/* How Zenova Mart Operates */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-white border border-neutral-200 rounded-xl p-6 space-y-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h2 className="text-base font-bold text-neutral-900">
              01. Genuine Catalog Standards
            </h2>
            <p className="text-xs sm:text-[13px] text-neutral-600 leading-relaxed">
              Every listing features verified photography managed by our catalog administrators,
              accurate color-to-image mapping, and clear specifications before you place an order.
            </p>
          </div>

          <div className="bg-white border border-neutral-200 rounded-xl p-6 space-y-2.5">
            <Truck className="w-5 h-5 text-[#FB7701]" />
            <h2 className="text-base font-bold text-neutral-900">
              02. Nationwide Courier Network
            </h2>
            <p className="text-xs sm:text-[13px] text-neutral-600 leading-relaxed">
              Orders ship securely via PostEx, Speedaf, and TCS with doorstep Cash on Delivery. No
              debit or credit card entry is required anywhere on checkout.
            </p>
          </div>

          <div className="bg-white border border-neutral-200 rounded-xl p-6 space-y-2.5">
            <RotateCcw className="w-5 h-5 text-neutral-900" />
            <h2 className="text-base font-bold text-neutral-900">
              03. Bilingual Human Support
            </h2>
            <p className="text-xs sm:text-[13px] text-neutral-600 leading-relaxed">
              Connect directly in English or اردو with our dedicated team on WhatsApp or via live
              support tickets for order confirmations, tracking, or returns.
            </p>
          </div>
        </section>

        {/* Quick Storefront Resources & Helplines */}
        <section className="bg-white border border-neutral-200 rounded-2xl p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-3">
            <h2 className="text-lg font-bold text-neutral-900">
              Explore More From {brand}
            </h2>
            <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
              Read buying guides on our Blog, build practical e-commerce and home care skills in
              Zenova Academy Courses, track an existing parcel, or talk directly with our support
              team.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onOpenBlog}
                className="min-h-[42px] px-4 py-2 rounded-lg border border-neutral-300 hover:border-neutral-900 text-xs font-semibold text-neutral-900 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-[#FB7701]" />
                Read the Blog
              </button>
              <button
                type="button"
                onClick={onOpenCourse}
                className="min-h-[42px] px-4 py-2 rounded-lg border border-neutral-300 hover:border-neutral-900 text-xs font-semibold text-neutral-900 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <GraduationCap className="w-4 h-4 text-[#FB7701]" />
                Browse Courses
              </button>
              <button
                type="button"
                onClick={onOpenTrackOrders}
                className="min-h-[42px] px-4 py-2 rounded-lg border border-neutral-300 hover:border-neutral-900 text-xs font-semibold text-neutral-900 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Package className="w-4 h-4 text-emerald-600" />
                Track COD Order
              </button>
              <button
                type="button"
                onClick={onOpenContact}
                className="min-h-[42px] px-4 py-2 rounded-lg border border-neutral-300 hover:border-neutral-900 text-xs font-semibold text-neutral-900 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Headphones className="w-4 h-4 text-neutral-800" />
                Contact Us
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-neutral-50 border border-neutral-200 rounded-xl p-5 space-y-3">
            <p className="text-xs font-bold text-neutral-900">Official Customer Care Helplines</p>
            <p className="text-[11px] text-neutral-600">
              {storeConfig.supportHours} · Nationwide Pakistan Coverage
            </p>
            <div className="space-y-2">
              <a
                href={buildWhatsAppSupportUrl(primaryWaIntl, 'About Zenova Mart Inquiry')}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <WhatsAppIcon className="w-4 h-4" />
                WhatsApp Orders · <span className="font-mono-num">{primaryWaDisplay}</span>
              </a>
              <a
                href={buildWhatsAppSupportUrl(secondaryWaIntl, 'Support & Returns Help')}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded-full bg-[#111111] hover:bg-neutral-800 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <BadgePercent className="w-4 h-4 text-[#FDE047]" />
                Complaints &amp; Returns ·{' '}
                <span className="font-mono-num">{secondaryWaDisplay}</span>
              </a>
              <a
                href={buildWhatsAppSupportUrl(tertiaryWaIntl, 'Direct Order Booking')}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <WhatsAppIcon className="w-4 h-4" />
                Direct Order Helpline ·{' '}
                <span className="font-mono-num">{tertiaryWaDisplay}</span>
              </a>
            </div>
            {(safeExternalUrl(storeConfig.facebookUrl) ||
              safeExternalUrl(storeConfig.tiktokUrl) ||
              safeExternalUrl(storeConfig.instagramUrl)) && (
              <div className="pt-2 border-t border-neutral-200">
                <SocialLinksRow
                  facebookUrl={storeConfig.facebookUrl}
                  tiktokUrl={storeConfig.tiktokUrl}
                  instagramUrl={storeConfig.instagramUrl}
                  variant="light"
                />
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
};
