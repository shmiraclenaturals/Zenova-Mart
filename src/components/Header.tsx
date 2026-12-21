import React, { useState, useRef, useEffect } from 'react';
import {
  BadgePercent,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Flame,
  GraduationCap,
  Headphones,
  Heart,
  Info,
  LayoutGrid,
  Menu,
  Package,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Star,
  ThumbsUp,
  Truck,
  User,
  X,
} from 'lucide-react';
import { CategoryGroup, DEFAULT_STORE_CONFIG, StoreConfig, WHATSAPP_NUMBERS } from '../types';
import { getCategoryDefaultImage } from '../data/catalog';
import {
  buildWhatsAppSupportUrl,
  formatWhatsAppDisplay,
  safeLogoSrc,
  toIntlWhatsApp,
} from '../utils/whatsapp';
import { SocialLinksRow } from './SocialLinksRow';
import { WhatsAppIcon } from './WhatsAppIcon';

interface HeaderProps {
  categories: CategoryGroup[];
  storeConfig?: StoreConfig;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  activeNavFilter: string;
  onSelectNavFilter: (filter: string) => void;
  onSelectCategory: (category: string, subcategory?: string) => void;
  onGoHome?: () => void;
  cartCount: number;
  cartBounceTick?: number;
  wishlistCount?: number;
  onOpenCart: () => void;
  onOpenWishlist?: () => void;
  onOpenTrackOrder?: () => void;
  onOpenAccount: () => void;
  onOpenSupport: () => void;
  onOpenBlog: () => void;
  onOpenAbout: () => void;
  onOpenCourse: () => void;
  onOpenContact: () => void;
  activeView?: 'store' | 'blog' | 'about' | 'course' | 'contact' | 'admin';
  userEmail?: string | null;
  mobileMenuOpen?: boolean;
  onSetMobileMenuOpen?: (open: boolean) => void;
  configResolved?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  categories,
  storeConfig = DEFAULT_STORE_CONFIG,
  searchQuery,
  onSearchChange,
  activeNavFilter,
  onSelectNavFilter,
  onSelectCategory,
  onGoHome,
  cartCount,
  cartBounceTick = 0,
  wishlistCount = 0,
  onOpenCart,
  onOpenWishlist,
  onOpenTrackOrder,
  onOpenAccount,
  onOpenSupport,
  onOpenBlog,
  onOpenAbout,
  onOpenCourse,
  onOpenContact,
  activeView = 'store',
  userEmail,
  mobileMenuOpen: controlledMobileMenuOpen,
  onSetMobileMenuOpen,
  configResolved = true,
}) => {
  const [megaOpen, setMegaOpen] = useState(false);
  const [hoveredCatIndex, setHoveredCatIndex] = useState(0);
  const [supportOpen, setSupportOpen] = useState(false);
  const [regionOpen, setRegionOpen] = useState(false);
  const [internalMobileMenuOpen, setInternalMobileMenuOpen] = useState(false);
  const [expandedMobileCat, setExpandedMobileCat] = useState<string>(
    categories[1]?.name || categories[0]?.name || ''
  );

  const mobileMenuOpen =
    controlledMobileMenuOpen !== undefined ? controlledMobileMenuOpen : internalMobileMenuOpen;
  const setMobileMenuOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(mobileMenuOpen) : next;
    if (onSetMobileMenuOpen) {
      onSetMobileMenuOpen(resolved);
    } else {
      setInternalMobileMenuOpen(resolved);
    }
  };

  const primaryWaDisplay = formatWhatsAppDisplay(storeConfig.primaryWhatsapp);
  const primaryWaIntl = toIntlWhatsApp(storeConfig.primaryWhatsapp);
  const secondaryWaDisplay = formatWhatsAppDisplay(storeConfig.secondaryWhatsapp);
  const secondaryWaIntl = toIntlWhatsApp(storeConfig.secondaryWhatsapp);
  const tertiaryWaRaw = storeConfig.tertiaryWhatsapp || WHATSAPP_NUMBERS.tertiary.raw;
  const tertiaryWaDisplay = formatWhatsAppDisplay(tertiaryWaRaw);
  const tertiaryWaIntl = toIntlWhatsApp(tertiaryWaRaw);
  const logoSrc = safeLogoSrc(storeConfig.logoUrl);
  const effectiveShippingBarTitle =
    !storeConfig.freeShippingEnabled &&
    storeConfig.shippingBarTitle.toLowerCase().includes('free shipping')
      ? 'Cash on Delivery Nationwide'
      : storeConfig.shippingBarTitle;
  const effectiveShippingSubtitle =
    !storeConfig.freeShippingEnabled &&
    (storeConfig.shippingBarSubtitle.toLowerCase().includes('limited-time offer') ||
      storeConfig.shippingBarSubtitle.toLowerCase().includes('delivery rs.'))
      ? 'Standard Delivery · PostEx, Speedaf & TCS'
      : storeConfig.shippingBarSubtitle;

  const megaRef = useRef<HTMLDivElement>(null);
  const supportRef = useRef<HTMLDivElement>(null);
  const regionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (megaRef.current && !megaRef.current.contains(e.target as Node)) {
        setMegaOpen(false);
      }
      if (supportRef.current && !supportRef.current.contains(e.target as Node)) {
        setSupportOpen(false);
      }
      if (regionRef.current && !regionRef.current.contains(e.target as Node)) {
        setRegionOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const currentMegaGroup = categories[hoveredCatIndex] || categories[0];

  const activeCategoryMatch = categories.find(
    (c) => c.name.toLowerCase() === activeNavFilter.toLowerCase()
  );
  const isCategoriesNavActive =
    activeView === 'store' &&
    (activeNavFilter === 'All Categories' || Boolean(activeCategoryMatch));
  const categoriesNavLabel =
    activeView === 'store' && activeCategoryMatch
      ? activeCategoryMatch.name
      : 'Categories';

  const handleLogoGoHome = () => {
    setMegaOpen(false);
    setSupportOpen(false);
    setRegionOpen(false);
    setMobileMenuOpen(false);
    if (onGoHome) {
      onGoHome();
    } else {
      onSelectNavFilter('Recommended');
      onSearchChange('');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <header className="sticky top-0 z-40 zm-3d-header bg-white border-b border-neutral-200">
      {/* Announcement Banner (Admin Controlled) */}
      {storeConfig.announcementBar.trim() && (
        <div className="bg-[#C94500] text-white text-center text-[10px] sm:text-[11px] font-bold px-3 py-1 tracking-wide truncate">
          {storeConfig.announcementBar}
        </div>
      )}

      {/* Top Black Guarantee Bar matching reference marketplace (hidden on ultra-compact mobile to respect 15% sticky height cap) */}
      {storeConfig.showTopBar && (
        <div className="hidden sm:block bg-[#000000] text-white">
          <div className="max-w-[1440px] mx-auto px-4 py-1.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-6 lg:gap-10 overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-2 shrink-0">
                <Truck className="w-4 h-4 text-[#A3E635] shrink-0" />
                <div className="leading-tight">
                  <p className="text-[11px] font-bold text-[#A3E635] whitespace-nowrap">
                    {effectiveShippingBarTitle}
                  </p>
                  {effectiveShippingSubtitle && (
                    <p className="text-[10px] text-neutral-300 hidden sm:block whitespace-nowrap">
                      {effectiveShippingSubtitle}
                    </p>
                  )}
                </div>
              </div>

              <span className="hidden md:block h-5 w-px bg-neutral-700 shrink-0" />

              <div className="hidden md:flex items-center gap-2 shrink-0">
                <RotateCcw className="w-4 h-4 text-[#FDE047] shrink-0" />
                <div className="leading-tight">
                  <p className="text-[11px] font-bold text-[#FDE047] whitespace-nowrap">
                    {storeConfig.returnsBarTitle}
                  </p>
                  <p className="text-[10px] text-neutral-300 whitespace-nowrap">Up to 7 days</p>
                </div>
              </div>

              <span className="hidden lg:block h-5 w-px bg-neutral-700 shrink-0" />

              <div className="hidden lg:flex items-center gap-2 shrink-0">
                <BadgePercent className="w-4 h-4 text-[#FDE047] shrink-0" />
                <div className="leading-tight">
                  <p className="text-[11px] font-bold text-white whitespace-nowrap">
                    {storeConfig.priceAdjustLabel}
                  </p>
                  <p className="text-[10px] text-neutral-300 whitespace-nowrap">Within 30 days</p>
                </div>
              </div>

              <span className="hidden xl:block h-5 w-px bg-neutral-700 shrink-0" />

              <div className="hidden xl:flex items-center gap-2 shrink-0">
                <ShieldCheck className="w-4 h-4 text-[#FDE047] shrink-0" />
                <div className="leading-tight">
                  <p className="text-[11px] font-bold text-white whitespace-nowrap">
                    Delivery guarantee
                  </p>
                  <p className="text-[10px] text-neutral-300 whitespace-nowrap">
                    Refund for any issues
                  </p>
                </div>
              </div>
            </div>

            <div className="hidden sm:flex items-center gap-2.5 shrink-0 whitespace-nowrap text-[11px]">
              <WhatsAppIcon className="w-3.5 h-3.5 text-[#25D366]" />
              <a
                href={buildWhatsAppSupportUrl(primaryWaIntl)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-400 hover:text-emerald-300 font-semibold font-mono-num"
              >
                {primaryWaDisplay}
              </a>
              <span className="text-neutral-600">/</span>
              <a
                href={buildWhatsAppSupportUrl(secondaryWaIntl)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-400 hover:text-emerald-300 font-semibold font-mono-num"
              >
                {secondaryWaDisplay}
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Main White Header (Compact h-12 on mobile, h-16 on desktop) */}
      <div className="max-w-[1440px] mx-auto px-3 sm:px-4 h-12 sm:h-16 flex items-center justify-between gap-2 sm:gap-3 lg:gap-5">
        {/* Zenova Mart Brand Badge / Uploaded Store Logo */}
        <button
          type="button"
          onClick={handleLogoGoHome}
          title="Return to Zenova Mart Homepage"
          aria-label={`${storeConfig.brandName || 'Zenova Mart'} Home`}
          className="flex items-center justify-center w-9 sm:w-10 h-9 sm:h-10 shrink-0 cursor-pointer group min-h-[44px]"
        >
          {logoSrc ? (
            <img
              src={logoSrc}
              alt=""
              width={40}
              height={40}
              loading="eager"
              decoding="async"
              fetchPriority="auto"
              draggable={false}
              className="w-9 h-9 sm:w-10 sm:h-10 object-contain rounded-lg zm-3d-medallion"
            />
          ) : !configResolved ? (
            <span
              className="inline-block w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-neutral-100 animate-pulse"
              aria-hidden="true"
            />
          ) : (
            <img
              src="/assets/zenova-official-logo.webp"
              alt=""
              width={40}
              height={40}
              loading="eager"
              decoding="async"
              fetchPriority="auto"
              draggable={false}
              className="w-9 h-9 sm:w-10 sm:h-10 object-contain rounded-lg zm-3d-medallion"
            />
          )}
        </button>

        {/* Primary Nav Links */}
        <nav aria-label="Primary navigation" className="hidden xl:flex items-center gap-2.5 2xl:gap-3.5 text-[12.5px] 2xl:text-[13px] font-semibold text-neutral-800 shrink-0">
          <button
            type="button"
            onClick={() => onSelectNavFilter('Best-Selling')}
            className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 hover:text-[#C2410C] transition-colors cursor-pointer ${
              activeView === 'store' && activeNavFilter === 'Best-Selling' ? 'text-[#C2410C]' : ''
            }`}
          >
            <ThumbsUp className="w-3.5 h-3.5" />
            Best-Selling
          </button>

          <button
            type="button"
            onClick={() => onSelectNavFilter('5-Star')}
            className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 hover:text-[#C2410C] transition-colors cursor-pointer ${
              activeView === 'store' && activeNavFilter === '5-Star' ? 'text-[#C2410C]' : ''
            }`}
          >
            <Star className="w-3.5 h-3.5" />
            5-Star
          </button>

          <button
            type="button"
            onClick={() => onSelectNavFilter('New In')}
            className={`whitespace-nowrap shrink-0 hover:text-[#C2410C] transition-colors cursor-pointer ${
              activeView === 'store' && activeNavFilter === 'New In' ? 'text-[#C2410C]' : ''
            }`}
          >
            New In
          </button>

          {/* 2-Pane Categories Mega Menu matching Temu.com */}
          <div
            ref={megaRef}
            className="relative"
            onMouseEnter={() => setMegaOpen(true)}
            onMouseLeave={() => setMegaOpen(false)}
          >
            <button
              type="button"
              onClick={() => {
                onSelectCategory('All Categories');
                setMegaOpen(false);
              }}
              className={`inline-flex items-center gap-1 py-2 whitespace-nowrap shrink-0 hover:text-[#C2410C] transition-colors cursor-pointer ${
                isCategoriesNavActive
                  ? 'text-[#C2410C] font-bold'
                  : 'text-neutral-900'
              }`}
            >
              <span className="max-w-[155px] truncate">{categoriesNavLabel}</span>
              <ChevronDown
                className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                  megaOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {megaOpen && currentMegaGroup && (
              <div className="absolute left-0 top-full pt-1 z-50">
                <div className="w-[880px] h-[520px] bg-white border border-neutral-200 rounded-xl shadow-2xl flex overflow-hidden">
                  {/* Left Categories Rail */}
                  <div className="w-64 bg-[#F8F8F8] border-r border-neutral-200 overflow-y-auto py-2">
                    {categories.map((cat, idx) => {
                      const catThumb =
                        cat.imageUrl && !cat.imageUrl.startsWith('data:image/svg+xml')
                          ? cat.imageUrl
                          : getCategoryDefaultImage(cat.name);
                      return (
                        <button
                          key={cat.id || cat.name}
                          type="button"
                          onMouseEnter={() => setHoveredCatIndex(idx)}
                          onClick={() => {
                            onSelectCategory(cat.name);
                            setMegaOpen(false);
                          }}
                          className={`w-full px-3.5 py-2 text-left text-[13px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            hoveredCatIndex === idx
                              ? 'bg-white text-[#111111] font-bold'
                              : 'text-neutral-700 hover:bg-neutral-100'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={catThumb}
                              alt=""
                              width={28}
                              height={28}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              draggable={false}
                              className="w-7 h-7 rounded-full object-cover border border-neutral-200 bg-white shrink-0"
                            />
                            <span className="truncate">{cat.name}</span>
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
                        </button>
                      );
                    })}
                  </div>

                  {/* Right Subcategories Circular Thumbnails Grid (4 columns) matching Video 1 */}
                  <div className="flex-1 p-6 overflow-y-auto">
                    <div className="flex items-center justify-between mb-5">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectCategory(currentMegaGroup.name);
                          setMegaOpen(false);
                        }}
                        className="inline-flex items-center gap-2.5 text-base font-bold text-neutral-900 hover:text-[#FB7701] cursor-pointer"
                      >
                        <img
                          src={
                            currentMegaGroup.imageUrl &&
                            !currentMegaGroup.imageUrl.startsWith('data:image/svg+xml')
                              ? currentMegaGroup.imageUrl
                              : getCategoryDefaultImage(currentMegaGroup.name)
                          }
                          alt=""
                          width={36}
                          height={36}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          draggable={false}
                          className="w-9 h-9 rounded-full object-cover border border-neutral-200 bg-neutral-100 shrink-0"
                        />
                        <span>All {currentMegaGroup.name}</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-4 gap-4">
                      {currentMegaGroup.subcategories.map((sub) => {
                        const subThumb =
                          sub.imageUrl && !sub.imageUrl.startsWith('data:image/svg+xml')
                            ? sub.imageUrl
                            : getCategoryDefaultImage(`${sub.name} ${currentMegaGroup.name}`);
                        return (
                          <button
                            key={sub.name}
                            type="button"
                            onClick={() => {
                              onSelectCategory(currentMegaGroup.name, sub.name);
                              setMegaOpen(false);
                            }}
                            className="group flex flex-col items-center text-center gap-2 p-2 rounded-lg hover:bg-neutral-50 transition-colors cursor-pointer"
                          >
                            <div className="w-20 h-20 rounded-full overflow-hidden border border-neutral-200 bg-[#F6F6F6] flex items-center justify-center transition-transform duration-150 group-hover:scale-105">
                              <img
                                src={subThumb}
                                alt=""
                                width={80}
                                height={80}
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                draggable={false}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <span className="text-xs font-medium text-neutral-800 group-hover:text-[#FB7701] leading-snug">
                              {sub.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenBlog}
            className={`whitespace-nowrap shrink-0 hover:text-[#C2410C] transition-colors cursor-pointer ${
              activeView === 'blog' ? 'text-[#C2410C] font-bold' : ''
            }`}
          >
            Blog
          </button>

          <button
            type="button"
            onClick={onOpenAbout}
            className={`whitespace-nowrap shrink-0 hover:text-[#C2410C] transition-colors cursor-pointer ${
              activeView === 'about' ? 'text-[#C2410C] font-bold' : ''
            }`}
          >
            About
          </button>

          <button
            type="button"
            onClick={onOpenCourse}
            className={`whitespace-nowrap shrink-0 hover:text-[#C2410C] transition-colors cursor-pointer ${
              activeView === 'course' ? 'text-[#C2410C] font-bold' : ''
            }`}
          >
            Course
          </button>

          <button
            type="button"
            onClick={onOpenContact}
            className={`whitespace-nowrap shrink-0 hover:text-[#C2410C] transition-colors cursor-pointer ${
              activeView === 'contact' ? 'text-[#C2410C] font-bold' : ''
            }`}
          >
            Contact
          </button>
        </nav>

        {/* Rounded Search Bar */}
        <div className="flex-1 min-w-[160px] max-w-md 2xl:max-w-xl">
          <div className="relative flex items-center">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search Zenova Mart..."
              aria-label="Search products"
              className="w-full h-9 sm:h-10 pl-3.5 sm:pl-4 pr-16 sm:pr-20 rounded-full border-2 border-[#111111] bg-white text-xs sm:text-sm text-neutral-900 placeholder:text-neutral-600 focus:outline-none focus:border-[#C94500] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="absolute right-10 sm:right-11 min-w-[32px] min-h-[32px] p-1 text-neutral-600 hover:text-neutral-900 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              aria-label="Search"
              className="absolute right-0.5 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#111111] hover:bg-[#C94500] text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>
        </div>

        {/* Right Utility Icons matching Video */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenAccount}
            className="hidden md:inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg hover:bg-neutral-100 text-xs font-semibold text-neutral-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <User className="w-4 h-4" />
            <div className="text-left leading-tight">
              <span className="block text-[10px] font-normal text-neutral-600">
                {userEmail ? 'Signed in' : 'Orders &'}
              </span>
              <span className="block">{userEmail ? 'My Orders' : 'Account'}</span>
            </div>
          </button>

          {/* Support Dropdown */}
          <div ref={supportRef} className="relative hidden md:block">
            <button
              type="button"
              onClick={() => setSupportOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg hover:bg-neutral-100 text-xs font-semibold text-neutral-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Headphones className="w-4 h-4" />
              <span>Support</span>
            </button>

            {supportOpen && (
              <div className="absolute right-0 top-full mt-1 w-72 bg-white border border-neutral-200 rounded-xl shadow-xl p-2 z-50">
                <button
                  type="button"
                  onClick={() => {
                    setSupportOpen(false);
                    onOpenContact();
                  }}
                  className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-neutral-50 text-xs font-semibold text-neutral-900 flex items-center justify-between cursor-pointer"
                >
                  <span>Contact Us & Help Center</span>
                  <ChevronRight className="w-3.5 h-3.5 text-neutral-500" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSupportOpen(false);
                    onOpenSupport();
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-neutral-50 text-xs font-medium text-neutral-700 flex items-center justify-between cursor-pointer"
                >
                  <span>Quick Complaint Popup</span>
                  <ChevronRight className="w-3.5 h-3.5 text-neutral-500" />
                </button>
                <a
                  href={buildWhatsAppSupportUrl(primaryWaIntl, 'Customer Support')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full px-3 py-2 rounded-lg hover:bg-emerald-50 text-xs text-neutral-800 flex items-center justify-between"
                >
                  <span className="font-medium font-mono-num">
                    WA 1: {primaryWaDisplay}
                  </span>
                  <WhatsAppIcon className="w-4 h-4 text-[#15803D]" />
                </a>
                <a
                  href={buildWhatsAppSupportUrl(
                    secondaryWaIntl,
                    'Order Complaint / Help'
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full px-3 py-2 rounded-lg hover:bg-emerald-50 text-xs text-neutral-800 flex items-center justify-between"
                >
                  <span className="font-medium font-mono-num">
                    WA 2: {secondaryWaDisplay}
                  </span>
                  <WhatsAppIcon className="w-4 h-4 text-[#15803D]" />
                </a>
                <a
                  href={buildWhatsAppSupportUrl(
                    tertiaryWaIntl,
                    'Direct Order Inquiry'
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full px-3 py-2 rounded-lg hover:bg-emerald-50 text-xs text-neutral-800 flex items-center justify-between"
                >
                  <span className="font-medium font-mono-num">
                    WA 3: {tertiaryWaDisplay}
                  </span>
                  <WhatsAppIcon className="w-4 h-4 text-[#15803D]" />
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setSupportOpen(false);
                    onOpenSupport();
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-neutral-50 text-xs text-neutral-700 cursor-pointer"
                >
                  Zenova Purchase Protection
                </button>
              </div>
            )}
          </div>

          {/* Pakistan Language/Currency Popover matching Video 00:43 & 01:22 */}
          <div ref={regionRef} className="relative hidden lg:block">
            <button
              type="button"
              onClick={() => setRegionOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg hover:bg-neutral-100 text-xs font-semibold text-neutral-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="w-5 h-5 rounded-full bg-emerald-800 text-white text-[9px] font-bold flex items-center justify-center">
                PK
              </span>
              <span>English</span>
            </button>

            {regionOpen && (
              <div className="absolute right-0 top-full mt-1 w-64 bg-white border border-neutral-200 rounded-xl shadow-xl p-4 z-50 text-xs space-y-3">
                <div>
                  <p className="font-bold text-neutral-900 mb-1">Language</p>
                  <p className="text-neutral-700 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#111111]" />
                    English / اردو Support
                  </p>
                </div>
                <div className="border-t border-neutral-100 pt-2.5">
                  <p className="font-bold text-neutral-900 mb-0.5">Currency</p>
                  <p className="font-mono-num font-semibold text-neutral-700">PKR: Rs.</p>
                </div>
                <div className="border-t border-neutral-100 pt-2.5 flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-emerald-800 text-white text-[9px] font-bold flex items-center justify-center shrink-0">
                    PK
                  </span>
                  <p className="text-neutral-600">
                    You are shopping on <strong>Zenova Mart Pakistan</strong>.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Track Order Icon (Desktop/Tablet) */}
          {onOpenTrackOrder && (
            <button
              type="button"
              onClick={onOpenTrackOrder}
              aria-label="Track my order"
              title="Track my order"
              className="hidden sm:inline-flex items-center justify-center min-w-[40px] min-h-[40px] px-2 rounded-full hover:bg-neutral-100 text-neutral-800 transition-colors cursor-pointer"
            >
              <Package className="w-5 h-5" />
            </button>
          )}

          {/* Wishlist Heart Icon */}
          {onOpenWishlist && (
            <button
              type="button"
              onClick={onOpenWishlist}
              aria-label="Open saved wishlist items"
              title="Saved items"
              className="relative inline-flex items-center justify-center min-w-[40px] min-h-[40px] px-1.5 rounded-full hover:bg-neutral-100 text-neutral-900 transition-colors cursor-pointer"
            >
              <Heart
                className={`w-5 h-5 ${
                  wishlistCount > 0 ? 'text-[#C94500] fill-[#C94500]' : ''
                }`}
              />
              {wishlistCount > 0 && (
                <span className="absolute top-1 right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#111111] text-white text-[9.5px] font-bold font-mono-num flex items-center justify-center">
                  {wishlistCount}
                </span>
              )}
            </button>
          )}

          {/* Cart Icon */}
          <button
            type="button"
            onClick={onOpenCart}
            aria-label="Open shopping cart"
            className="relative inline-flex items-center justify-center gap-1 min-w-[44px] min-h-[44px] px-2 sm:px-2.5 sm:py-2 rounded-full hover:bg-neutral-100 text-neutral-900 transition-colors cursor-pointer"
          >
            <ShoppingCart
              className={`w-5 h-5 transition-transform duration-300 ${
                cartBounceTick > 0 ? 'scale-105' : ''
              }`}
            />
            {cartCount > 0 && (
              <span
                key={cartBounceTick}
                className={`min-w-[18px] h-[18px] px-1 rounded-full bg-[#C94500] text-white text-[10px] font-bold font-mono-num flex items-center justify-center ${
                  cartBounceTick > 0 ? 'animate-cart-pulse' : ''
                }`}
              >
                {cartCount}
              </span>
            )}
          </button>

          {/* Mobile Categories & Menu Drawer Trigger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open categories and menu"
            className="xl:hidden inline-flex items-center justify-center gap-1 min-w-[44px] min-h-[44px] px-2 rounded-lg hover:bg-neutral-100 text-neutral-800 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Full Interactive Mobile Categories & Menu Drawer */}
      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Categories and Menu"
          className="fixed inset-0 z-50 xl:hidden bg-black/50 backdrop-blur-[2px] flex justify-end"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-white h-full flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="px-4 py-3 border-b border-neutral-200 flex items-center justify-between bg-[#111111] text-white shrink-0">
              <div className="flex items-center gap-2">
                <LayoutGrid className="w-4 h-4 text-[#FB7701]" />
                <div>
                  <p className="text-sm font-bold leading-tight">Categories & Menu</p>
                  <p className="text-[10px] text-neutral-300">
                    {effectiveShippingBarTitle} · PKR COD
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close mobile menu"
                className="w-11 h-11 rounded-full hover:bg-neutral-800 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {/* Quick Discover Feeds */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                  Featured Feeds
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'Recommended', label: 'Recommended', icon: Sparkles },
                    { id: 'Best-Selling', label: 'Best-Selling', icon: Flame },
                    { id: '5-Star', label: '5-Star Rated', icon: Star },
                    { id: 'New In', label: 'New Arrivals', icon: Package },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const isActive = activeView === 'store' && activeNavFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          onSelectNavFilter(tab.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#111111] text-white border-[#111111]'
                            : 'bg-neutral-50 text-neutral-800 border-neutral-200 hover:border-[#C94500]'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? 'text-[#FDE047]' : 'text-[#C2410C]'
                          }`}
                        />
                        <span className="truncate">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* All Categories + Expandable Subcategory Grid */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                    All Categories ({categories.length})
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCategory('All Categories');
                      setMobileMenuOpen(false);
                    }}
                    className="text-[11px] font-bold text-[#C2410C] hover:underline cursor-pointer"
                  >
                    View Categories + Products →
                  </button>
                </div>

                <div className="divide-y divide-neutral-200 border border-neutral-200 rounded-xl overflow-hidden bg-white">
                  {categories.map((cat) => {
                    const isExpanded = expandedMobileCat === cat.name;
                    const isSelectedCat = activeNavFilter === cat.name;
                    return (
                      <div key={cat.id || cat.name}>
                        <div className="flex items-center justify-between bg-white">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedMobileCat(isExpanded ? '' : cat.name)
                            }
                            className={`flex-1 min-h-[48px] px-3 py-2 flex items-center gap-2.5 text-left cursor-pointer ${
                              isExpanded || isSelectedCat
                                ? 'bg-orange-50/70 font-bold text-[#111111]'
                                : 'text-neutral-800 hover:bg-neutral-50'
                            }`}
                          >
                            <img
                              src={
                                cat.imageUrl && !cat.imageUrl.startsWith('data:image/svg+xml')
                                  ? cat.imageUrl
                                  : getCategoryDefaultImage(cat.name)
                              }
                              alt=""
                              width={36}
                              height={36}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              draggable={false}
                              className="w-9 h-9 rounded-full object-cover border border-neutral-200 shrink-0 bg-neutral-100"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold truncate">{cat.name}</p>
                              <p className="text-[10px] text-neutral-600">
                                {cat.subcategories.length} subcategories
                              </p>
                            </div>
                            <ChevronDown
                              className={`w-4 h-4 text-neutral-600 shrink-0 transition-transform ${
                                isExpanded ? 'rotate-180 text-[#C2410C]' : ''
                              }`}
                            />
                          </button>
                        </div>

                        {isExpanded && (
                          <div className="p-3 bg-[#FAFAFA] border-t border-neutral-100 space-y-3">
                            <button
                              type="button"
                              onClick={() => {
                                onSelectCategory(cat.name);
                                setMobileMenuOpen(false);
                              }}
                              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#C94500] hover:bg-[#B43C00] text-white text-xs font-bold flex items-center justify-between cursor-pointer"
                            >
                              <span>Shop All {cat.name}</span>
                              <ChevronRight className="w-4 h-4" />
                            </button>

                            {cat.subcategories.length > 0 && (
                              <div className="grid grid-cols-3 gap-2">
                                {cat.subcategories.map((sub) => {
                                  const subImgSrc =
                                    sub.imageUrl && !sub.imageUrl.startsWith('data:image/svg+xml')
                                      ? sub.imageUrl
                                      : getCategoryDefaultImage(`${sub.name} ${cat.name}`);
                                  return (
                                    <button
                                      key={sub.name}
                                      type="button"
                                      onClick={() => {
                                        onSelectCategory(cat.name, sub.name);
                                        setMobileMenuOpen(false);
                                      }}
                                      className="flex flex-col items-center text-center gap-1.5 p-1.5 rounded-lg bg-white border border-neutral-200 hover:border-[#C94500] cursor-pointer"
                                    >
                                      <div className="w-12 h-12 rounded-full overflow-hidden border border-neutral-200 bg-[#F6F6F6] flex items-center justify-center">
                                        <img
                                          src={subImgSrc}
                                          alt=""
                                          width={48}
                                          height={48}
                                          loading="lazy"
                                          decoding="async"
                                          referrerPolicy="no-referrer"
                                          draggable={false}
                                          className="w-full h-full object-cover"
                                        />
                                      </div>
                                      <span className="text-[10px] font-medium text-neutral-800 line-clamp-2 leading-tight">
                                        {sub.name}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Pages & Guides */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                  Pages &amp; Learning
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onOpenBlog();
                      setMobileMenuOpen(false);
                    }}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                      activeView === 'blog'
                        ? 'bg-[#111111] text-white border-[#111111]'
                        : 'bg-neutral-50 text-neutral-800 border-neutral-200 hover:border-[#C94500]'
                    }`}
                  >
                    <BookOpen className="w-4 h-4 text-[#C2410C] shrink-0" />
                    <span>Blog</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenAbout();
                      setMobileMenuOpen(false);
                    }}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                      activeView === 'about'
                        ? 'bg-[#111111] text-white border-[#111111]'
                        : 'bg-neutral-50 text-neutral-800 border-neutral-200 hover:border-[#C94500]'
                    }`}
                  >
                    <Info className="w-4 h-4 text-[#C2410C] shrink-0" />
                    <span>About</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenCourse();
                      setMobileMenuOpen(false);
                    }}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                      activeView === 'course'
                        ? 'bg-[#111111] text-white border-[#111111]'
                        : 'bg-neutral-50 text-neutral-800 border-neutral-200 hover:border-[#C94500]'
                    }`}
                  >
                    <GraduationCap className="w-4 h-4 text-[#C2410C] shrink-0" />
                    <span>Course</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenContact();
                      setMobileMenuOpen(false);
                    }}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                      activeView === 'contact'
                        ? 'bg-[#111111] text-white border-[#111111]'
                        : 'bg-neutral-50 text-neutral-800 border-neutral-200 hover:border-[#C94500]'
                    }`}
                  >
                    <Headphones className="w-4 h-4 text-[#C2410C] shrink-0" />
                    <span>Contact</span>
                  </button>
                </div>
              </div>

              {/* Account, Support & Language Shortcuts */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                  Account & Help Center
                </p>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onOpenAccount();
                      setMobileMenuOpen(false);
                    }}
                    className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-neutral-200 bg-white hover:border-neutral-900 text-xs font-semibold text-neutral-800 flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <User className="w-4 h-4 text-[#C2410C]" />
                      {userEmail ? `My Orders (${userEmail})` : 'Orders & Account'}
                    </span>
                    <ChevronRight className="w-4 h-4 text-neutral-500" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenContact();
                      setMobileMenuOpen(false);
                    }}
                    className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-neutral-200 bg-white hover:border-neutral-900 text-xs font-semibold text-neutral-800 flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Headphones className="w-4 h-4 text-[#C2410C]" />
                      Contact Us & Help Center
                    </span>
                    <ChevronRight className="w-4 h-4 text-neutral-500" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenSupport();
                      setMobileMenuOpen(false);
                    }}
                    className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-neutral-200 bg-white hover:border-neutral-900 text-xs font-semibold text-neutral-800 flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-700" />
                      Submit Complaint / Ticket
                    </span>
                    <ChevronRight className="w-4 h-4 text-neutral-500" />
                  </button>
                </div>
              </div>
            </div>

            {/* Footer WhatsApp Strip */}
            <div className="p-3 border-t border-neutral-200 bg-neutral-50 space-y-2 shrink-0">
              <div className="flex items-center justify-between text-[11px] text-neutral-600">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <span className="w-4 h-4 rounded-full bg-emerald-800 text-white text-[8px] font-bold flex items-center justify-center">
                    PK
                  </span>
                  Pakistan · English / اردو · PKR
                </span>
                <span className="text-emerald-700 font-semibold">COD Active</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={buildWhatsAppSupportUrl(primaryWaIntl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-2.5 py-2 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-[11px] font-bold font-mono-num flex items-center justify-center gap-1.5 shadow-2xs"
                >
                  <WhatsAppIcon className="w-4 h-4 shrink-0 text-white" />
                  {primaryWaDisplay}
                </a>
                <a
                  href={buildWhatsAppSupportUrl(secondaryWaIntl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] px-2.5 py-2 rounded-xl bg-[#111111] text-white text-[11px] font-bold font-mono-num flex items-center justify-center gap-1.5"
                >
                  <WhatsAppIcon className="w-4 h-4 text-[#25D366] shrink-0" />
                  {secondaryWaDisplay}
                </a>
                <a
                  href={buildWhatsAppSupportUrl(tertiaryWaIntl, 'Direct Order Inquiry')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="col-span-2 min-h-[42px] px-2.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-900 text-[11px] font-bold font-mono-num flex items-center justify-center gap-1.5"
                >
                  <WhatsAppIcon className="w-4 h-4 text-[#15803D] shrink-0" />
                  Order Helpline: {tertiaryWaDisplay}
                </a>
              </div>
              <SocialLinksRow
                facebookUrl={storeConfig.facebookUrl}
                tiktokUrl={storeConfig.tiktokUrl}
                instagramUrl={storeConfig.instagramUrl}
                variant="compact"
              />
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
