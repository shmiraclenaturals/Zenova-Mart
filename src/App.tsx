/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Headphones,
  Home,
  LayoutGrid,
  Package,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Truck,
  User as UserIcon,
  Zap,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { ProductCard } from './components/ProductCard';
import { SocialLinksRow } from './components/SocialLinksRow';
import { WhatsAppIcon } from './components/WhatsAppIcon';
import { resolveHealthyRating, resolveHealthyReviewCount } from './types';

const AboutPage = lazy(() =>
  import('./components/AboutPage').then((m) => ({ default: m.AboutPage }))
);
const AccountOrdersModal = lazy(() =>
  import('./components/AccountOrdersModal').then((m) => ({ default: m.AccountOrdersModal }))
);
const AdminPanel = lazy(() =>
  import('./components/AdminPanel').then((m) => ({ default: m.AdminPanel }))
);
const BlogPage = lazy(() =>
  import('./components/BlogPage').then((m) => ({ default: m.BlogPage }))
);
const CartCheckoutDrawer = lazy(() =>
  import('./components/CartCheckoutDrawer').then((m) => ({ default: m.CartCheckoutDrawer }))
);
const ContactPage = lazy(() =>
  import('./components/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const CookieConsentBanner = lazy(() =>
  import('./components/CookieConsentBanner').then((m) => ({ default: m.CookieConsentBanner }))
);
const CoursePage = lazy(() =>
  import('./components/CoursePage').then((m) => ({ default: m.CoursePage }))
);
const LegalPages = lazy(() =>
  import('./components/LegalPages').then((m) => ({ default: m.LegalPages }))
);
const preloadProductDetailPage = () => import('./components/ProductDetailPage');
if (typeof window !== 'undefined' && /[?&](product|pid)=/.test(window.location.search)) {
  void preloadProductDetailPage();
}

const ProductDetailPage = lazy(() =>
  preloadProductDetailPage().then((m) => ({ default: m.ProductDetailPage }))
);
const ShareModal = lazy(() =>
  import('./components/ShareModal').then((m) => ({ default: m.ShareModal }))
);
const StoreDiscoveryHub = lazy(() =>
  import('./components/StoreDiscoveryHub').then((m) => ({ default: m.StoreDiscoveryHub }))
);
const SupportModal = lazy(() =>
  import('./components/SupportModal').then((m) => ({ default: m.SupportModal }))
);
const WishlistDrawer = lazy(() =>
  import('./components/WishlistDrawer').then((m) => ({ default: m.WishlistDrawer }))
);
const OrderTrackerModal = lazy(() =>
  import('./components/OrderTrackerModal').then((m) => ({ default: m.OrderTrackerModal }))
);
const RecentlyViewedBar = lazy(() =>
  import('./components/RecentlyViewedBar').then((m) => ({ default: m.RecentlyViewedBar }))
);
import {
  clearRecentlyViewedIds,
  pushRecentlyViewedId,
  readRecentlyViewedIds,
  readWishlistIds,
  removeWishlistId,
  toggleWishlistId,
} from './utils/shopperStorage';

function getCountdownParts(endsAt: string, nowMs: number) {
  const rawEnd = (endsAt || '').trim();
  const parsedEnd = rawEnd ? Date.parse(rawEnd) : NaN;
  const isExplicitDeadline = Number.isFinite(parsedEnd);

  let diffMs = 0;
  if (isExplicitDeadline) {
    diffMs = Math.max(0, parsedEnd - nowMs);
  } else {
    const endOfDay = new Date(nowMs);
    endOfDay.setHours(23, 59, 59, 999);
    diffMs = Math.max(0, endOfDay.getTime() - nowMs);
  }

  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const pad2 = (n: number) => String(n).padStart(2, '0');

  return {
    isExpired: isExplicitDeadline && diffMs <= 0,
    days,
    hh: pad2(hours),
    mm: pad2(minutes),
    ss: pad2(seconds),
  };
}

function FlashDealCountdown({ endsAt }: { endsAt: string }) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const { days, hh, mm, ss } = getCountdownParts(endsAt, nowMs);

  return (
    <div className="flex items-center gap-1 text-[11px] font-bold">
      <Clock className="w-3.5 h-3.5 text-[#FDE047] shrink-0" />
      <span className="hidden sm:inline text-neutral-300 mr-0.5">Ends in</span>
      {days > 0 && (
        <>
          <span className="px-1.5 py-0.5 rounded bg-[#C94500] text-white font-mono-num">
            {days}d
          </span>
          <span className="text-neutral-300">:</span>
        </>
      )}
      <span className="px-1.5 py-0.5 rounded bg-white text-[#111111] font-mono-num">{hh}</span>
      <span className="text-neutral-300">:</span>
      <span className="px-1.5 py-0.5 rounded bg-white text-[#111111] font-mono-num">{mm}</span>
      <span className="text-neutral-300">:</span>
      <span className="px-1.5 py-0.5 rounded bg-[#C94500] text-white font-mono-num">{ss}</span>
    </div>
  );
}

import {
  getCategoryDefaultImage,
  INITIAL_SEED_PRODUCTS,
  LEGACY_SEED_CATEGORY_IDS,
  MEGA_CATEGORIES,
  QUICK_FILTER_TABS,
} from './data/catalog';
import {
  fetchCatalogSnapshotFast,
  fetchPublicCatalogFast,
  fetchSingleProductFast,
  fetchStoreConfigFast,
  hasCachedStoreConfig,
  readCachedCatalogFast,
  readCachedStoreConfig,
} from './services/storeConfigCache';
import {
  ADMIN_EMAIL,
  AdminRole,
  CartItem,
  CategoryGroup,
  CategoryRecord,
  DEFAULT_PRODUCT_SOLD_COUNT,
  DEFAULT_STORE_CONFIG,
  Product,
  StoreConfig,
  WHATSAPP_NUMBERS,
} from './types';
import {
  CookieConsentStatus,
  getCookieConsent,
  initGa4,
  setCookieConsent,
  trackAddToCart,
  trackLead,
  trackPageView,
  trackViewItem,
} from './utils/analytics';
import {
  buildAeoFaqJsonLd,
  buildGeoKnowledgeGraphJsonLd,
  formatMetaDescription,
  resolveSafeCanonicalOrigin,
} from './utils/seoAeoGeo';
import {
  buildNavUrl,
  commitHistoryTransition,
  createZenovaHistoryState,
  isZenovaHistoryState,
  NavOverlayName,
  readCurrentUrl,
  resolveStoreFiltersFromSearch,
} from './utils/navigationHistory';
import {
  buildProductImageSrcSet,
  buildWhatsAppSupportUrl,
  formatPkr,
  formatWhatsAppDisplay,
  getDisplayProductId,
  getPublicShareOrigin,
  optimizeProductImageUrl,
  safeLogoSrc,
  toIntlWhatsApp,
} from './utils/whatsapp';

type AppViewMode =
  | 'store'
  | 'blog'
  | 'about'
  | 'course'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'admin'
  | 'not-found';
type ContactSectionType = 'contact' | 'shipping' | 'returns' | 'about';

function extractProductIdFromPathname(pathname: string): string {
  const match = (pathname || '').match(/^\/(?:product|p)\/([^/?#]+)\/?$/i);
  if (!match) return '';
  try {
    return decodeURIComponent(match[1]).replace(/\.html$/i, '').trim();
  } catch {
    return '';
  }
}

function resolveRouteFromLocation(): {
  viewMode: AppViewMode;
  contactSection: ContactSectionType;
  blogPostSlug: string;
} {
  if (typeof window === 'undefined') {
    return { viewMode: 'store', contactSection: 'contact', blogPostSlug: '' };
  }
  const cleanPath = (window.location.pathname || '/').replace(/\/+$/, '').toLowerCase() || '/';
  const params = new URLSearchParams(window.location.search);
  const viewParam = params.get('view')?.trim().toLowerCase();
  const postSlug = params.get('post')?.trim() || '';

  if (cleanPath === '/privacy' || viewParam === 'privacy') {
    return { viewMode: 'privacy', contactSection: 'contact', blogPostSlug: '' };
  }
  if (cleanPath === '/terms' || viewParam === 'terms') {
    return { viewMode: 'terms', contactSection: 'contact', blogPostSlug: '' };
  }
  if (cleanPath === '/admin' || viewParam === 'admin') {
    return { viewMode: 'admin', contactSection: 'contact', blogPostSlug: '' };
  }
  if (cleanPath === '/blog' || viewParam === 'blog') {
    return { viewMode: 'blog', contactSection: 'contact', blogPostSlug: postSlug };
  }
  if (cleanPath === '/about' || viewParam === 'about') {
    return { viewMode: 'about', contactSection: 'about', blogPostSlug: '' };
  }
  if (cleanPath === '/course' || cleanPath === '/courses' || viewParam === 'course') {
    return { viewMode: 'course', contactSection: 'contact', blogPostSlug: '' };
  }
  if (cleanPath === '/shipping' || viewParam === 'shipping') {
    return { viewMode: 'contact', contactSection: 'shipping', blogPostSlug: '' };
  }
  if (cleanPath === '/returns' || viewParam === 'returns') {
    return { viewMode: 'contact', contactSection: 'returns', blogPostSlug: '' };
  }
  if (cleanPath === '/contact' || viewParam === 'contact') {
    return { viewMode: 'contact', contactSection: 'contact', blogPostSlug: '' };
  }
  if (cleanPath === '/' || cleanPath === '/index.html' || extractProductIdFromPathname(window.location.pathname)) {
    return { viewMode: 'store', contactSection: 'contact', blogPostSlug: '' };
  }
  return { viewMode: 'not-found', contactSection: 'contact', blogPostSlug: '' };
}

function ZenovaMartApp() {
  const initialRoute = resolveRouteFromLocation();
  const [initialCatalogCache] = useState(() => readCachedCatalogFast());
  const [user, setUser] = useState<User | null>(null);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [adminRole, setAdminRole] = useState<AdminRole>('CEO');
  const [liveProducts, setLiveProducts] = useState<Product[]>(
    () => initialCatalogCache?.products || []
  );
  const [liveCategories, setLiveCategories] = useState<CategoryRecord[]>(
    () => initialCatalogCache?.categories || []
  );
  const [storeConfig, setStoreConfig] = useState<StoreConfig>(() => readCachedStoreConfig());
  const [configResolved, setConfigResolved] = useState<boolean>(() =>
    Boolean(readCachedStoreConfig().logoUrl || hasCachedStoreConfig())
  );
  const [productsLoaded, setProductsLoaded] = useState<boolean>(() =>
    Boolean(initialCatalogCache && initialCatalogCache.products.length > 0)
  );

  const [viewMode, setViewMode] = useState<AppViewMode>(initialRoute.viewMode);
  const [contactSection, setContactSection] = useState<ContactSectionType>(
    initialRoute.contactSection
  );
  const [blogPostSlug, setBlogPostSlug] = useState<string>(initialRoute.blogPostSlug);
  const [activeBlogPostMeta, setActiveBlogPostMeta] = useState<{
    slug: string;
    title: string;
    excerpt: string;
  } | null>(null);
  const [cookieConsent, setCookieConsentState] = useState<CookieConsentStatus>(() =>
    getCookieConsent()
  );
  const initialStoreFilters =
    typeof window !== 'undefined'
      ? resolveStoreFiltersFromSearch(window.location.search)
      : { activeTab: 'Recommended', selectedSubcategory: null, searchQuery: '' };
  const [searchQuery, setSearchQuery] = useState(initialStoreFilters.searchQuery);
  const [activeTab, setActiveTab] = useState(initialStoreFilters.activeTab);
  const [selectedSubcategory, setSelectedSubcategory] = useState<string | null>(
    initialStoreFilters.selectedSubcategory
  );
  const [sortBy, setSortBy] = useState<'relevance' | 'best_selling' | 'price_asc' | 'price_desc'>('relevance');
  const [catDirectoryExpanded, setCatDirectoryExpanded] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(10);

  const [hasProductDeepLink, setHasProductDeepLink] = useState<boolean>(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      return Boolean(
        sp.get('product') || sp.get('pid') || extractProductIdFromPathname(window.location.pathname)
      );
    } catch {
      return false;
    }
  });
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const sharedId = sp.get('product') || extractProductIdFromPathname(window.location.pathname);
      const sharedPid = sp.get('pid')?.trim().toLowerCase();
      if (!sharedId && !sharedPid) return null;
      const cached = initialCatalogCache?.products || [];
      return (
        (sharedId ? cached.find((p) => p.id === sharedId) : undefined) ||
        (sharedPid
          ? cached.find((p) => (p.sku || '').trim().toLowerCase() === sharedPid)
          : undefined) ||
        null
      );
    } catch {
      return null;
    }
  });
  const hydratedFullProductsRef = useRef<Record<string, Product>>({});
  const [hydratedFullProduct, setHydratedFullProduct] = useState<Product | null>(null);
  const [shareProduct, setShareProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [trackOrderOpen, setTrackOrderOpen] = useState(false);
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => readWishlistIds());
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() =>
    readRecentlyViewedIds()
  );
  const [mobileCategoriesOpen, setMobileCategoriesOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('zenova_cart_v1');
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const tabsRef = useRef<HTMLDivElement>(null);
  const loadLiveBackendRef = useRef<(() => void) | null>(null);
  const allProductsRef = useRef<Product[]>(initialCatalogCache?.products || []);
  const scrollPositionsRef = useRef<Map<number, number>>(new Map());
  const currentOverlayRef = useRef<NavOverlayName>(null);
  const navSnapshotRef = useRef<{
    viewMode: AppViewMode;
    contactSection: ContactSectionType;
    blogPostSlug: string;
    activeTab: string;
    selectedSubcategory: string | null;
    searchQuery: string;
    productId: string | null;
    productPid: string | null;
    overlay: NavOverlayName;
  }>({
    viewMode: initialRoute.viewMode,
    contactSection: initialRoute.contactSection,
    blogPostSlug: initialRoute.blogPostSlug,
    activeTab: initialStoreFilters.activeTab,
    selectedSubcategory: initialStoreFilters.selectedSubcategory,
    searchQuery: initialStoreFilters.searchQuery,
    productId: selectedProduct?.id || null,
    productPid: selectedProduct ? getDisplayProductId(selectedProduct) : null,
    overlay: null,
  });

  useEffect(() => {
    navSnapshotRef.current = {
      viewMode,
      contactSection,
      blogPostSlug,
      activeTab,
      selectedSubcategory,
      searchQuery,
      productId: selectedProduct?.id || null,
      productPid: selectedProduct ? getDisplayProductId(selectedProduct) : null,
      overlay: currentOverlayRef.current,
    };
  }, [
    viewMode,
    contactSection,
    blogPostSlug,
    activeTab,
    selectedSubcategory,
    searchQuery,
    selectedProduct,
  ]);

  useEffect(() => {
    try {
      localStorage.setItem('zenova_cart_v1', JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    if (selectedProduct?.id) {
      setRecentlyViewedIds(pushRecentlyViewedId(selectedProduct.id));
    }
  }, [selectedProduct?.id]);

  const handleToggleWishlist = (productId: string) => {
    setWishlistIds((prev) => {
      const existed = prev.includes(productId);
      const next = toggleWishlistId(productId);
      showToast(existed ? 'Removed from saved items' : 'Saved to wishlist');
      return next;
    });
  };

  const handleRemoveWishlist = (productId: string) => {
    setWishlistIds(removeWishlistId(productId));
  };

  const handleClearRecentlyViewed = () => {
    clearRecentlyViewedIds();
    setRecentlyViewedIds([]);
  };

  useEffect(() => {
    const prevScrollRestoration =
      'scrollRestoration' in window.history ? window.history.scrollRestoration : undefined;
    try {
      if ('scrollRestoration' in window.history) {
        window.history.scrollRestoration = 'manual';
      }
    } catch {
      // ignore
    }

    if (!isZenovaHistoryState(window.history.state)) {
      const sp = new URLSearchParams(window.location.search);
      const initialEntry = createZenovaHistoryState(0, {
        viewMode: initialRoute.viewMode,
        contactSection: initialRoute.contactSection,
        blogPostSlug: initialRoute.blogPostSlug,
        activeTab: initialStoreFilters.activeTab,
        selectedSubcategory: initialStoreFilters.selectedSubcategory,
        searchQuery: initialStoreFilters.searchQuery,
        productId:
          sp.get('product') ||
          extractProductIdFromPathname(window.location.pathname) ||
          selectedProduct?.id ||
          null,
        productPid:
          sp.get('pid') || (selectedProduct ? getDisplayProductId(selectedProduct) : null),
        overlay: null,
        scrollY: window.scrollY || 0,
      });
      window.history.replaceState(initialEntry, '', readCurrentUrl(window.location));
    }

    const restoreOverlayFromHistory = (nextOverlay: NavOverlayName) => {
      currentOverlayRef.current = nextOverlay;
      setMobileCategoriesOpen(nextOverlay === 'menu');
      setCartOpen(nextOverlay === 'cart');
      setSupportOpen(nextOverlay === 'support');
      setAccountOpen(nextOverlay === 'account');
      if (nextOverlay !== 'share') {
        setShareProduct(null);
      }
    };

    const restoreProductFromHistory = (sharedId: string | null, sharedPid: string | null) => {
      const normPid = sharedPid?.trim().toLowerCase() || '';
      if (!sharedId && !normPid) {
        setHasProductDeepLink(false);
        setSelectedProduct(null);
        return;
      }
      setHasProductDeepLink(true);
      const catalog = allProductsRef.current;
      const cached =
        (sharedId ? hydratedFullProductsRef.current[sharedId] : undefined) ||
        (sharedId ? catalog.find((p) => p.id === sharedId) : undefined) ||
        (normPid
          ? catalog.find(
              (p) =>
                (p.sku || '').trim().toLowerCase() === normPid ||
                getDisplayProductId(p).toLowerCase() === normPid
            )
          : undefined);
      if (cached) {
        setSelectedProduct(cached);
        return;
      }
      if (sharedId) {
        void fetchSingleProductFast(sharedId).then((directProd) => {
          const spNow = new URLSearchParams(window.location.search);
          if (spNow.get('product') !== sharedId) return;
          if (directProd) {
            hydratedFullProductsRef.current[directProd.id] = directProd;
            setSelectedProduct(directProd);
          } else {
            setHasProductDeepLink(false);
            setSelectedProduct(null);
          }
        });
      }
    };

    const onPopState = (event: PopStateEvent) => {
      const st = event.state;
      if (isZenovaHistoryState(st)) {
        setViewMode(st.viewMode);
        setContactSection(st.contactSection);
        setBlogPostSlug(st.blogPostSlug);
        setActiveTab(st.activeTab || 'Recommended');
        setSelectedSubcategory(st.selectedSubcategory || null);
        setSearchQuery(st.searchQuery || '');
        restoreOverlayFromHistory(st.overlay || null);
        restoreProductFromHistory(st.productId, st.productPid);

        navSnapshotRef.current = {
          viewMode: st.viewMode,
          contactSection: st.contactSection,
          blogPostSlug: st.blogPostSlug,
          activeTab: st.activeTab || 'Recommended',
          selectedSubcategory: st.selectedSubcategory || null,
          searchQuery: st.searchQuery || '',
          productId: st.productId || null,
          productPid: st.productPid || null,
          overlay: st.overlay || null,
        };

        const targetScroll =
          scrollPositionsRef.current.get(st.idx) ??
          (typeof st.scrollY === 'number' ? st.scrollY : 0);
        window.requestAnimationFrame(() => {
          window.scrollTo({ top: targetScroll, behavior: 'auto' });
        });
        return;
      }

      const next = resolveRouteFromLocation();
      const nextFilters = resolveStoreFiltersFromSearch(window.location.search);
      const sp = new URLSearchParams(window.location.search);
      setViewMode(next.viewMode);
      setContactSection(next.contactSection);
      setBlogPostSlug(next.blogPostSlug);
      setActiveTab(nextFilters.activeTab);
      setSelectedSubcategory(nextFilters.selectedSubcategory);
      setSearchQuery(nextFilters.searchQuery);
      restoreOverlayFromHistory(null);
      restoreProductFromHistory(
        sp.get('product') || extractProductIdFromPathname(window.location.pathname) || null,
        sp.get('pid')
      );
    };

    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      if (prevScrollRestoration !== undefined && 'scrollRestoration' in window.history) {
        try {
          window.history.scrollRestoration = prevScrollRestoration;
        } catch {
          // ignore
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    let liveConfigArrived = false;
    let liveProductsArrived = false;
    let liveCategoriesArrived = false;
    let unsubAuth: (() => void) | undefined;
    let unsubProducts: (() => void) | undefined;
    let unsubCategories: (() => void) | undefined;
    let unsubConfig: (() => void) | undefined;

    let refreshTimer: number | undefined;

    const runFastRestRefresh = () => {
      void fetchStoreConfigFast().then((fastCfg) => {
        if (cancelled) return;
        if (fastCfg && !liveConfigArrived) {
          setStoreConfig(fastCfg);
        }
        setConfigResolved(true);
      });

      void fetchPublicCatalogFast().then((fastCatalog) => {
        if (cancelled) return;
        if (!fastCatalog) {
          loadLiveBackend();
          return;
        }
        if (!liveProductsArrived) {
          liveProductsArrived = true;
          setLiveProducts(fastCatalog.products);
          setProductsLoaded(true);
        }
        if (!liveCategoriesArrived && fastCatalog.categories.length > 0) {
          setLiveCategories(fastCatalog.categories);
        }
      });
    };

    const hasServerApi = Boolean(
      document.querySelector('meta[name="zenova-api"][content="1"]')
    );

    if (hasServerApi) {
      runFastRestRefresh();
    } else {
      void fetchCatalogSnapshotFast().then((snap) => {
        if (cancelled) return;
        if (snap && snap.products.length > 0) {
          if (snap.storeConfig && !liveConfigArrived) {
            setStoreConfig(snap.storeConfig);
            setConfigResolved(true);
          }
          if (!liveProductsArrived) {
            setLiveProducts(snap.products);
            setProductsLoaded(true);
          }
          if (!liveCategoriesArrived && snap.categories.length > 0) {
            setLiveCategories(snap.categories);
          }
          const isProductDeepLink = /[?&](product|pid)=/.test(window.location.search);
          refreshTimer = window.setTimeout(runFastRestRefresh, isProductDeepLink ? 14000 : 12000);
        } else {
          runFastRestRefresh();
        }
      });
    }

    const logoFallbackTimer = window.setTimeout(() => {
      if (!cancelled) setConfigResolved(true);
    }, 3500);

    let backendStarted = false;
    let bootTimer: number | undefined;

    const loadLiveBackend = () => {
      if (cancelled || backendStarted) return;
      backendStarted = true;
      void Promise.all([
        import('firebase/auth'),
        import('./lib/firebase'),
        import('./services/firestoreService'),
      ]).then(([{ onAuthStateChanged }, { auth, testFirestoreConnection }, fsSvc]) => {
        if (cancelled) return;
        void testFirestoreConnection();

        unsubAuth = onAuthStateChanged(auth, async (currentUser) => {
          if (cancelled) return;
          setUser(currentUser);
          try {
            if (currentUser) {
              localStorage.setItem('zenova_has_session', '1');
            } else {
              localStorage.removeItem('zenova_has_session');
            }
          } catch {
            // ignore storage errors
          }
          if (!currentUser) {
            setIsAdminUser(false);
            return;
          }
          if (
            currentUser.emailVerified &&
            currentUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
          ) {
            setIsAdminUser(true);
            setAdminRole('CEO');
            return;
          }
          try {
            if (currentUser.emailVerified && currentUser.email) {
              const invite = await fsSvc.findActiveInviteForEmail(currentUser.email);
              if (
                invite &&
                invite.status === 'Active' &&
                Boolean(invite.passwordHash) &&
                (!invite.grantedByEmail ||
                  invite.grantedByEmail.toLowerCase() === ADMIN_EMAIL.toLowerCase())
              ) {
                const role = await fsSvc.claimInvitedAdminAccess(invite);
                if (!cancelled) {
                  setIsAdminUser(true);
                  setAdminRole(role);
                }
                return;
              }
            }
            if (!cancelled) setIsAdminUser(false);
          } catch {
            if (!cancelled) setIsAdminUser(false);
          }
        });

        unsubProducts = fsSvc.subscribeProducts((items) => {
          if (cancelled) return;
          liveProductsArrived = true;
          setLiveProducts(items);
          setProductsLoaded(true);
        });

        unsubCategories = fsSvc.subscribeCategories((items) => {
          if (cancelled) return;
          liveCategoriesArrived = true;
          setLiveCategories(items);
        });

        unsubConfig = fsSvc.subscribeStoreConfig((cfg) => {
          if (cancelled) return;
          liveConfigArrived = true;
          setStoreConfig(cfg);
          setConfigResolved(true);
        });
      });
    };

    loadLiveBackendRef.current = loadLiveBackend;

    const hasSessionHint = (() => {
      try {
        return localStorage.getItem('zenova_has_session') === '1';
      } catch {
        return false;
      }
    })();

    const triggerImmediateBackend = () => {
      window.removeEventListener('pointerdown', triggerImmediateBackend);
      window.removeEventListener('touchstart', triggerImmediateBackend);
      window.removeEventListener('keydown', triggerImmediateBackend);
      window.removeEventListener('scroll', handleSignificantScroll);
      loadLiveBackend();
    };

    const handleSignificantScroll = () => {
      if (window.scrollY > 120) {
        triggerImmediateBackend();
      }
    };

    if (hasSessionHint || initialRoute.viewMode === 'admin') {
      loadLiveBackend();
    } else {
      window.addEventListener('pointerdown', triggerImmediateBackend, { once: true, passive: true });
      window.addEventListener('touchstart', triggerImmediateBackend, { once: true, passive: true });
      window.addEventListener('keydown', triggerImmediateBackend, { once: true });
      window.addEventListener('scroll', handleSignificantScroll, { passive: true });
      const scheduleAfterPaint = () => {
        if (cancelled || backendStarted) return;
        bootTimer = window.setTimeout(loadLiveBackend, 12000);
      };
      if (document.readyState === 'complete') {
        scheduleAfterPaint();
      } else {
        window.addEventListener('load', scheduleAfterPaint, { once: true });
      }
    }

    return () => {
      cancelled = true;
      loadLiveBackendRef.current = null;
      window.clearTimeout(logoFallbackTimer);
      if (refreshTimer) window.clearTimeout(refreshTimer);
      if (bootTimer) window.clearTimeout(bootTimer);
      window.removeEventListener('pointerdown', triggerImmediateBackend);
      window.removeEventListener('touchstart', triggerImmediateBackend);
      window.removeEventListener('keydown', triggerImmediateBackend);
      window.removeEventListener('scroll', handleSignificantScroll);
      unsubAuth?.();
      unsubProducts?.();
      unsubCategories?.();
      unsubConfig?.();
    };
  }, []);

  useEffect(() => {
    if (
      viewMode === 'admin' ||
      cartOpen ||
      accountOpen ||
      supportOpen
    ) {
      loadLiveBackendRef.current?.();
    }
  }, [viewMode, cartOpen, accountOpen, supportOpen]);

  useEffect(() => {
    setVisibleLimit(Math.min(storeConfig.defaultPageSize || 10, 10));
  }, [storeConfig.defaultPageSize]);

  const mergedCategories: CategoryGroup[] = useMemo(() => {
    const usedLiveIds = new Set<string>();
    const isSeedOrSvg = (url?: string) =>
      !url ||
      url.startsWith('data:image/svg+xml') ||
      url.startsWith('./src/assets/images/') ||
      url.startsWith('/src/assets/images/');

    const mergedSeed = MEGA_CATEGORIES.map((seedCat, idx) => {
      const liveMatch = liveCategories.find(
        (c) =>
          (seedCat.id && c.id === seedCat.id) ||
          c.name.trim().toLowerCase() === seedCat.name.trim().toLowerCase()
      );
      if (!liveMatch) {
        return {
          ...seedCat,
          imageUrl: seedCat.imageUrl || getCategoryDefaultImage(seedCat.name),
          sortOrder: seedCat.sortOrder ?? idx,
          isSeedFallback: true,
        };
      }
      usedLiveIds.add(liveMatch.id);
      const seedSubMap = new Map(
        seedCat.subcategories.map((s) => [s.name.trim().toLowerCase(), s])
      );
      const mergedSubcats =
        liveMatch.subcategories && liveMatch.subcategories.length > 0
          ? liveMatch.subcategories.map((sub) => {
              const seedSub = seedSubMap.get(sub.name.trim().toLowerCase());
              const shouldUpgradeSub = !sub.imageLocked && isSeedOrSvg(sub.imageUrl);
              const resolvedSubImg = shouldUpgradeSub
                ? seedSub?.imageUrl ||
                  getCategoryDefaultImage(`${sub.name} ${liveMatch.name}`)
                : sub.imageUrl ||
                  seedSub?.imageUrl ||
                  getCategoryDefaultImage(`${sub.name} ${liveMatch.name}`);
              return {
                ...sub,
                imageUrl: resolvedSubImg,
              };
            })
          : seedCat.subcategories;

      const shouldUpgradeCat = !liveMatch.imageLocked && isSeedOrSvg(liveMatch.imageUrl);
      const resolvedCatImg = shouldUpgradeCat
        ? seedCat.imageUrl || getCategoryDefaultImage(liveMatch.name)
        : liveMatch.imageUrl || seedCat.imageUrl || getCategoryDefaultImage(liveMatch.name);

      return {
        id: liveMatch.id,
        name: liveMatch.name,
        imageUrl: resolvedCatImg,
        imageLocked: liveMatch.imageLocked,
        subcategories: mergedSubcats,
        sortOrder: liveMatch.sortOrder ?? idx,
        isSeedFallback: false,
      };
    });

    const extraCustom = liveCategories
      .filter((c) => !usedLiveIds.has(c.id) && !LEGACY_SEED_CATEGORY_IDS.has(c.id))
      .map((c) => ({
        id: c.id,
        name: c.name,
        imageUrl:
          !c.imageLocked && (!c.imageUrl || c.imageUrl.startsWith('data:image/svg+xml'))
            ? getCategoryDefaultImage(c.name)
            : c.imageUrl || getCategoryDefaultImage(c.name),
        imageLocked: c.imageLocked,
        subcategories: (c.subcategories || []).map((sub) => ({
          ...sub,
          imageUrl:
            !sub.imageLocked && (!sub.imageUrl || sub.imageUrl.startsWith('data:image/svg+xml'))
              ? getCategoryDefaultImage(`${sub.name} ${c.name}`)
              : sub.imageUrl || getCategoryDefaultImage(`${sub.name} ${c.name}`),
        })),
        sortOrder: c.sortOrder ?? 99,
        isSeedFallback: false,
      }));

    return [...mergedSeed, ...extraCustom].sort(
      (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    );
  }, [liveCategories]);

  const resolvedSiteBrand =
    storeConfig.brandName?.trim() || DEFAULT_STORE_CONFIG.brandName;

  const allProducts = useMemo(() => {
    const liveMap = new Map(liveProducts.map((p) => [p.id, p]));
    const activeLive = liveProducts
      .filter((p) => p.isActive)
      .map((p) => ({
        ...p,
        brand: resolvedSiteBrand,
        soldCount: DEFAULT_PRODUCT_SOLD_COUNT,
        rating: resolveHealthyRating(p.rating),
        reviewCount: resolveHealthyReviewCount(p.id || p.title, p.reviewCount),
      }));
    const fallbackNotInDb = INITIAL_SEED_PRODUCTS.filter((p) => !liveMap.has(p.id)).map(
      (p) => ({
        ...p,
        brand: resolvedSiteBrand,
        soldCount: DEFAULT_PRODUCT_SOLD_COUNT,
        rating: resolveHealthyRating(p.rating),
        reviewCount: resolveHealthyReviewCount(p.id || p.title, p.reviewCount),
      })
    );
    return [...activeLive, ...fallbackNotInDb];
  }, [liveProducts, resolvedSiteBrand]);

  const adminProducts = useMemo(() => {
    const liveMap = new Map(liveProducts.map((p) => [p.id, p]));
    const normalizedLive = liveProducts.map((p) => ({
      ...p,
      brand: resolvedSiteBrand,
      soldCount: DEFAULT_PRODUCT_SOLD_COUNT,
      rating: resolveHealthyRating(p.rating),
      reviewCount: resolveHealthyReviewCount(p.id || p.title, p.reviewCount),
    }));
    const fallbackNotInDb = INITIAL_SEED_PRODUCTS.filter((p) => !liveMap.has(p.id)).map(
      (p) => ({
        ...p,
        brand: resolvedSiteBrand,
        soldCount: DEFAULT_PRODUCT_SOLD_COUNT,
        rating: resolveHealthyRating(p.rating),
        reviewCount: resolveHealthyReviewCount(p.id || p.title, p.reviewCount),
      })
    );
    return [...normalizedLive, ...fallbackNotInDb];
  }, [liveProducts, resolvedSiteBrand]);

  useEffect(() => {
    const emailLower = (user?.email || '').trim().toLowerCase();
    if (!productsLoaded || !user?.emailVerified || emailLower !== ADMIN_EMAIL.toLowerCase()) {
      return;
    }

    const PURGE_FLAG_KEY = 'zm_a2z_purge_20261211_v1';
    const ONE_TIME_PURGE_CUTOFF_MS = 1796989511000;
    let cancelled = false;

    const runOneTimePurgeAndSync = async () => {
      try {
        const fsSvc = await import('./services/firestoreService');
        if (cancelled) return;

        let alreadyPurged = false;
        try {
          alreadyPurged = localStorage.getItem(PURGE_FLAG_KEY) === '1';
        } catch {
          alreadyPurged = false;
        }

        if (!alreadyPurged) {
          await fsSvc.deleteAllProductsBatch({
            createdBeforeMs: ONE_TIME_PURGE_CUTOFF_MS,
          });
          try {
            localStorage.setItem(PURGE_FLAG_KEY, '1');
          } catch {
            // ignore storage quota errors
          }
        }

        if (!cancelled) {
          await fsSvc.syncAllProductsSoldAndBrand(resolvedSiteBrand);
        }
      } catch (err) {
        console.warn('Owner catalog cleanup/sync deferred:', err);
      }
    };

    void runOneTimePurgeAndSync();
    return () => {
      cancelled = true;
    };
  }, [productsLoaded, resolvedSiteBrand, user]);

  useEffect(() => {
    if (!productsLoaded) return;
    const timer = window.setTimeout(() => {
      void preloadProductDetailPage();
    }, 450);
    return () => window.clearTimeout(timer);
  }, [productsLoaded]);

  useEffect(() => {
    allProductsRef.current = allProducts;
  }, [allProducts]);

  const activeSelectedProduct = useMemo(() => {
    if (!selectedProduct) return null;
    if (hydratedFullProduct && hydratedFullProduct.id === selectedProduct.id) {
      return hydratedFullProduct;
    }
    return (
      hydratedFullProductsRef.current[selectedProduct.id] ||
      allProducts.find((p) => p.id === selectedProduct.id) ||
      selectedProduct
    );
  }, [allProducts, hydratedFullProduct, selectedProduct]);

  useEffect(() => {
    if (!activeSelectedProduct) {
      setHydratedFullProduct(null);
      return;
    }
    const targetId = activeSelectedProduct.id;
    const cachedFull = hydratedFullProductsRef.current[targetId];
    if (cachedFull) {
      setHydratedFullProduct(cachedFull);
      return;
    }
    const alreadyHydratedFromSnapshot =
      activeSelectedProduct.specs !== undefined &&
      Array.isArray(activeSelectedProduct.gallery) &&
      activeSelectedProduct.gallery.length > 0;
    let cancelled = false;
    const delayMs = alreadyHydratedFromSnapshot ? 7500 : 0;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      void fetchSingleProductFast(targetId).then((fullProd) => {
        if (cancelled || !fullProd) return;
        hydratedFullProductsRef.current[targetId] = fullProd;
        setHydratedFullProduct(fullProd);
      });
    }, delayMs);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeSelectedProduct?.id]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sharedId = params.get('product') || extractProductIdFromPathname(window.location.pathname);
    const sharedPid = params.get('pid')?.trim().toLowerCase();
    if (!sharedId && !sharedPid) {
      setHasProductDeepLink(false);
      return;
    }
    setHasProductDeepLink(true);
    if (!productsLoaded && liveProducts.length === 0) return;

    const found =
      (sharedId ? allProducts.find((p) => p.id === sharedId) : undefined) ||
      (sharedPid
        ? allProducts.find(
            (p) =>
              (p.sku || '').trim().toLowerCase() === sharedPid ||
              getDisplayProductId(p).toLowerCase() === sharedPid
          )
        : undefined);
    if (found) {
      setSelectedProduct(found);
      return;
    }

    if (sharedId) {
      let cancelled = false;
      void fetchSingleProductFast(sharedId).then((directProd) => {
        if (cancelled) return;
        if (directProd) {
          hydratedFullProductsRef.current[directProd.id] = directProd;
          setSelectedProduct(directProd);
        } else {
          setHasProductDeepLink(false);
          loadLiveBackendRef.current?.();
        }
      });
      return () => {
        cancelled = true;
      };
    }
    setHasProductDeepLink(false);
  }, [allProducts, productsLoaded, liveProducts.length]);

  useEffect(() => {
    const brand = storeConfig.brandName || 'Zenova Mart';
    const canonicalRoot = resolveSafeCanonicalOrigin(
      storeConfig.seoCanonicalUrl,
      window.location.origin
    );
    const canonicalBase = `${canonicalRoot}/`;
    const defaultTitle =
      storeConfig.seoTitle?.trim() ||
      `${brand} — Pakistan Online Shopping & Cash on Delivery`;
    const defaultDesc =
      storeConfig.seoDescription?.trim() ||
      'Shop Zenova Mart Pakistan for homeware, smart gadgets, fashion & everyday essentials with fast nationwide Cash on Delivery and WhatsApp order support.';
    const siteKeywords =
      storeConfig.seoKeywords?.trim() ||
      'Zenova Mart, Zenova Mart Pakistan, online shopping Pakistan, Cash on Delivery Pakistan, homeware, smart gadgets, lightning deals';
    const siteName = storeConfig.ogSiteName?.trim() || brand;
    let robotsDirective =
      storeConfig.seoRobots?.trim() ||
      'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

    let pageTitle = defaultTitle;
    let pageDesc = defaultDesc;
    let ogCardTitle = storeConfig.ogTitle?.trim() || defaultTitle;
    let ogCardDesc = storeConfig.ogDescription?.trim() || defaultDesc;
    let pageUrl = canonicalBase;
    const hasServerApi = Boolean(document.querySelector('meta[name="zenova-api"][content="1"]'));
    const publicShareOrigin = getPublicShareOrigin();
    const rawConfiguredOgImg = storeConfig.ogImageUrl?.trim() || '';
    let ogImage = rawConfiguredOgImg
      ? hasServerApi && (rawConfiguredOgImg.startsWith('data:') || rawConfiguredOgImg.startsWith('/'))
        ? `${publicShareOrigin}/og/store.jpg`
        : rawConfiguredOgImg.startsWith('/')
        ? `${publicShareOrigin}${rawConfiguredOgImg}`
        : rawConfiguredOgImg
      : `${publicShareOrigin}/assets/zenova-mart-og-1200x630.jpg`;
    let isGuaranteed1200x630Jpeg =
      !rawConfiguredOgImg ||
      (hasServerApi && (rawConfiguredOgImg.startsWith('data:') || rawConfiguredOgImg.startsWith('/')));

    if (viewMode === 'not-found') {
      pageTitle = `Page Not Found (404) | ${brand} Pakistan`;
      pageDesc = `The requested page could not be found on ${brand} Pakistan. Explore lightning deals, categories, and nationwide Cash on Delivery essentials.`;
      ogCardTitle = pageTitle;
      ogCardDesc = pageDesc;
      robotsDirective = 'noindex, follow';
    } else if (viewMode === 'admin') {
      pageTitle = `Store Admin Portal | ${brand}`;
      pageDesc = `${brand} administrative catalog, order, and SEO management portal.`;
      ogCardTitle = pageTitle;
      ogCardDesc = pageDesc;
      pageUrl = `${canonicalRoot}/admin`;
      robotsDirective = 'noindex, nofollow';
    } else if (viewMode === 'privacy') {
      pageTitle = `Privacy Policy | ${brand} Pakistan`;
      pageDesc = `Read how ${brand} Pakistan protects customer Cash on Delivery details, cookies, analytics consent, and WhatsApp order privacy.`;
      ogCardTitle = pageTitle;
      ogCardDesc = pageDesc;
      pageUrl = `${canonicalRoot}/privacy`;
    } else if (viewMode === 'terms') {
      pageTitle = `Terms of Use | ${brand} Pakistan`;
      pageDesc = `Review ${brand} Pakistan terms covering PKR pricing, nationwide Cash on Delivery couriers, 7-day free returns, and 30-day price adjustment.`;
      ogCardTitle = pageTitle;
      ogCardDesc = pageDesc;
      pageUrl = `${canonicalRoot}/terms`;
    } else if (viewMode === 'blog') {
      if (activeBlogPostMeta) {
        pageTitle = `${activeBlogPostMeta.title} | ${brand} Blog`;
        pageDesc = formatMetaDescription(
          activeBlogPostMeta.excerpt,
          `Read shopping guides and Cash on Delivery tips on ${brand} Pakistan.`
        );
        pageUrl = `${canonicalRoot}/blog?post=${encodeURIComponent(activeBlogPostMeta.slug)}`;
      } else {
        pageTitle = `Blog & Shopping Guides | ${brand} Pakistan`;
        pageDesc = formatMetaDescription(
          `Explore Cash on Delivery parcel tips, home organization ideas, and smart tech setup guides on the ${brand} Pakistan Blog.`
        );
        pageUrl = `${canonicalRoot}/blog`;
      }
      ogCardTitle = pageTitle;
      ogCardDesc = pageDesc;
    } else if (viewMode === 'about') {
      pageTitle = `About ${brand} Pakistan — Our Mission & COD Standards`;
      pageDesc = formatMetaDescription(
        `Learn how ${brand} delivers homeware, smart gadgets, fashion, and everyday essentials across Pakistan with nationwide Cash on Delivery and 7-day returns.`
      );
      ogCardTitle = pageTitle;
      ogCardDesc = pageDesc;
      pageUrl = `${canonicalRoot}/about`;
    } else if (viewMode === 'course') {
      pageTitle = `Courses & Zenova Academy | ${brand} Pakistan`;
      pageDesc = formatMetaDescription(
        `Browse free practical courses on Cash on Delivery e-commerce, smart gadgets setup, and home organization at ${brand} Academy.`
      );
      ogCardTitle = pageTitle;
      ogCardDesc = pageDesc;
      pageUrl = `${canonicalRoot}/course`;
    } else if (viewMode === 'contact') {
      const sectionLabel =
        contactSection === 'shipping'
          ? 'Nationwide Cash on Delivery & Shipping'
          : contactSection === 'returns'
          ? '7-Day Return & Refund Policy'
          : contactSection === 'about'
          ? `About ${brand} Pakistan`
          : 'Contact Us & Customer Support';
      const deliveryFeeDisplay = Math.max(0, Math.round(storeConfig.deliveryFeePkr ?? 250));
      pageTitle = `${sectionLabel} | ${brand} Pakistan`;
      pageDesc =
        contactSection === 'shipping'
          ? formatMetaDescription(
              `Explore ${brand} Pakistan Cash on Delivery shipping via PostEx, Speedaf & TCS with ${
                storeConfig.freeShippingEnabled && deliveryFeeDisplay === 0
                  ? 'free nationwide shipping'
                  : `Rs. ${deliveryFeeDisplay} standard delivery`
              } and 2–5 day arrival.`
            )
          : contactSection === 'returns'
          ? formatMetaDescription(
              `Read ${brand} Pakistan’s 7-day free return, damaged-item replacement, and 30-day price adjustment policy with fast WhatsApp resolution.`
            )
          : contactSection === 'about'
          ? formatMetaDescription(
              `Learn how ${brand} delivers homeware, smart gadgets, fashion, and everyday essentials across Pakistan with nationwide Cash on Delivery and 7-day returns.`
            )
          : formatMetaDescription(
              `Contact ${brand} Pakistan via official WhatsApp helplines (0336-7887262, 0321-4883442, 0331-4425942) or support tickets for COD orders and returns.`
            );
      ogCardTitle = pageTitle;
      ogCardDesc = pageDesc;
      pageUrl =
        contactSection === 'contact'
          ? `${canonicalRoot}/contact`
          : `${canonicalRoot}/${contactSection}`;
    } else if (selectedProduct) {
      const pid = getDisplayProductId(selectedProduct);
      const priceText = `Rs.${Math.round(selectedProduct.pricePkr).toLocaleString('en-PK')}`;
      pageTitle = `${selectedProduct.title} — ${priceText} | ${brand}`;
      pageDesc = formatMetaDescription(
        `Order ${selectedProduct.title} (${pid}) for ${priceText} with Cash on Delivery in Pakistan from ${brand}. ${selectedProduct.description}`,
        'Fast nationwide delivery and 7-day free returns.'
      );
      ogCardTitle = pageTitle;
      ogCardDesc = pageDesc;
      pageUrl = `${canonicalBase}?product=${encodeURIComponent(selectedProduct.id)}&pid=${encodeURIComponent(pid)}`;
      if (hasServerApi) {
        ogImage = `${publicShareOrigin}/og/product/${encodeURIComponent(selectedProduct.id)}.jpg`;
        isGuaranteed1200x630Jpeg = true;
      } else {
        const candidateProdImg = selectedProduct.imageUrl.startsWith('http')
          ? selectedProduct.imageUrl
          : selectedProduct.imageUrl.startsWith('./')
          ? `${publicShareOrigin}/${selectedProduct.imageUrl.slice(2)}`
          : selectedProduct.imageUrl.startsWith('/')
          ? `${publicShareOrigin}${selectedProduct.imageUrl}`
          : '';
        if (candidateProdImg) {
          ogImage = candidateProdImg;
          isGuaranteed1200x630Jpeg = false;
        }
      }
    } else if (activeTab !== 'Recommended') {
      pageTitle = `${activeTab}${selectedSubcategory ? ` — ${selectedSubcategory}` : ''} | ${brand} Pakistan`;
      pageDesc = formatMetaDescription(
        `Shop ${activeTab}${selectedSubcategory ? ` — ${selectedSubcategory}` : ''} online in Pakistan at ${brand} with fast nationwide Cash on Delivery and 7-day returns.`,
        'Order now via COD or WhatsApp.'
      );
      ogCardTitle = pageTitle;
      ogCardDesc = pageDesc;
    }

    document.title = pageTitle;

    const upsertMeta = (
      attr: 'name' | 'property',
      key: string,
      content: string
    ) => {
      let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.content = content;
    };

    const removeMeta = (attr: 'name' | 'property', key: string) => {
      document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)?.remove();
    };

    const isProductPage = Boolean(selectedProduct && viewMode === 'store');
    const isArticlePage = Boolean(viewMode === 'blog' && activeBlogPostMeta);
    const ogType = isProductPage ? 'product' : isArticlePage ? 'article' : 'website';
    const ogImageAlt = selectedProduct
      ? `${selectedProduct.title} — ${brand} Pakistan`
      : `${brand} Pakistan Online Storefront`;

    const lowerImg = ogImage.toLowerCase();
    const ogImageMime = isGuaranteed1200x630Jpeg
      ? 'image/jpeg'
      : lowerImg.startsWith('data:image/png') || /\.png(\?|#|$)/.test(lowerImg)
      ? 'image/png'
      : lowerImg.startsWith('data:image/webp') || /\.webp(\?|#|$)/.test(lowerImg)
      ? 'image/webp'
      : lowerImg.startsWith('data:image/gif') || /\.gif(\?|#|$)/.test(lowerImg)
      ? 'image/gif'
      : 'image/jpeg';

    const twitterDomain = (() => {
      try {
        return new URL(pageUrl).hostname;
      } catch {
        return window.location.hostname;
      }
    })();

    upsertMeta('name', 'description', pageDesc);
    upsertMeta('name', 'keywords', siteKeywords);
    upsertMeta('name', 'robots', robotsDirective);
    upsertMeta('property', 'og:type', ogType);
    upsertMeta('property', 'og:locale', 'en_PK');
    upsertMeta('property', 'og:locale:alternate', 'ur_PK');
    upsertMeta('property', 'og:site_name', siteName);
    upsertMeta('property', 'og:title', ogCardTitle);
    upsertMeta('property', 'og:description', ogCardDesc);
    upsertMeta('property', 'og:image', ogImage);
    upsertMeta('property', 'og:image:url', ogImage);
    upsertMeta('property', 'og:image:secure_url', ogImage);
    upsertMeta('property', 'og:image:type', ogImageMime);
    upsertMeta('property', 'og:image:alt', ogImageAlt);
    if (isGuaranteed1200x630Jpeg) {
      upsertMeta('property', 'og:image:width', '1200');
      upsertMeta('property', 'og:image:height', '630');
    } else {
      removeMeta('property', 'og:image:width');
      removeMeta('property', 'og:image:height');
    }
    upsertMeta('property', 'og:url', pageUrl);
    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:domain', twitterDomain);
    upsertMeta('name', 'twitter:url', pageUrl);
    upsertMeta('name', 'twitter:title', ogCardTitle);
    upsertMeta('name', 'twitter:description', ogCardDesc);
    upsertMeta('name', 'twitter:image', ogImage);
    upsertMeta('name', 'twitter:image:alt', ogImageAlt);

    if (isProductPage && selectedProduct) {
      const pid = getDisplayProductId(selectedProduct);
      const isInStock =
        selectedProduct.isAvailable !== false && selectedProduct.stockStatus !== 'out_of_stock';
      const availability = isInStock ? 'in stock' : 'out of stock';
      upsertMeta('property', 'product:price:amount', String(Math.max(0, Math.round(selectedProduct.pricePkr))));
      upsertMeta('property', 'product:price:currency', 'PKR');
      upsertMeta('property', 'product:availability', availability);
      upsertMeta('property', 'product:condition', 'new');
      upsertMeta('property', 'product:retailer_item_id', pid);
      upsertMeta('property', 'product:brand', selectedProduct.brand || brand);
      upsertMeta('property', 'product:category', selectedProduct.category || '');
      upsertMeta('name', 'twitter:label1', 'Price');
      upsertMeta('name', 'twitter:data1', `Rs.${Math.round(selectedProduct.pricePkr).toLocaleString('en-PK')} (COD)`);
      upsertMeta('name', 'twitter:label2', 'Availability');
      upsertMeta('name', 'twitter:data2', isInStock ? 'In Stock · Nationwide COD' : 'Out of Stock');
    } else {
      removeMeta('property', 'product:price:amount');
      removeMeta('property', 'product:price:currency');
      removeMeta('property', 'product:availability');
      removeMeta('property', 'product:condition');
      removeMeta('property', 'product:retailer_item_id');
      removeMeta('property', 'product:brand');
      removeMeta('property', 'product:category');
      removeMeta('name', 'twitter:label1');
      removeMeta('name', 'twitter:data1');
      removeMeta('name', 'twitter:label2');
      removeMeta('name', 'twitter:data2');
    }

    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = pageUrl;

    initGa4(storeConfig.gaMeasurementId);
    trackPageView(`${window.location.pathname}${window.location.search}`, pageTitle);

    const ldScriptId = 'zenova-product-jsonld';
    let ldEl = document.getElementById(ldScriptId) as HTMLScriptElement | null;
    if (selectedProduct && viewMode === 'store') {
      const productSchema = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: selectedProduct.title,
        description: selectedProduct.description,
        sku: getDisplayProductId(selectedProduct),
        brand: {
          '@type': 'Brand',
          name: selectedProduct.brand || brand,
        },
        category: selectedProduct.category,
        image: ogImage,
        offers: {
          '@type': 'Offer',
          url: pageUrl,
          priceCurrency: 'PKR',
          price: String(Math.round(selectedProduct.pricePkr)),
          availability:
            selectedProduct.isAvailable === false || selectedProduct.stockStatus === 'out_of_stock'
              ? 'https://schema.org/OutOfStock'
              : 'https://schema.org/InStock',
          itemCondition: 'https://schema.org/NewCondition',
        },
        ...(selectedProduct.reviewCount > 0
          ? {
              aggregateRating: {
                '@type': 'AggregateRating',
                ratingValue: String(selectedProduct.rating || 4.8),
                reviewCount: String(selectedProduct.reviewCount),
              },
            }
          : {}),
      };

      if (!ldEl) {
        ldEl = document.createElement('script');
        ldEl.id = ldScriptId;
        ldEl.type = 'application/ld+json';
        document.head.appendChild(ldEl);
      }
      ldEl.textContent = JSON.stringify(productSchema);
    } else if (ldEl) {
      ldEl.remove();
    }

    // AEO (FAQPage JSON-LD) & GEO (OnlineStore + Regional Coverage JSON-LD + AI Citation Policy)
    const aiPolicy = storeConfig.geoAiCitationPolicy || 'allow';
    const aiPolicyDirective =
      aiPolicy === 'restrict'
        ? 'noai, noimageai'
        : aiPolicy === 'summary_only'
        ? 'allow-summary-citations'
        : 'allow-indexing-and-citations';
    upsertMeta('name', 'ai-content-declaration', aiPolicyDirective);

    const aeoScriptId = 'zenova-aeo-jsonld';
    let aeoEl = document.getElementById(aeoScriptId) as HTMLScriptElement | null;
    const aeoPayload =
      viewMode !== 'admin' && viewMode !== 'not-found'
        ? buildAeoFaqJsonLd(storeConfig, pageUrl)
        : null;
    if (aeoPayload) {
      if (!aeoEl) {
        aeoEl = document.createElement('script');
        aeoEl.id = aeoScriptId;
        aeoEl.type = 'application/ld+json';
        document.head.appendChild(aeoEl);
      }
      aeoEl.textContent = JSON.stringify(aeoPayload);
    } else if (aeoEl) {
      aeoEl.remove();
    }

    const geoScriptId = 'zenova-geo-jsonld';
    let geoEl = document.getElementById(geoScriptId) as HTMLScriptElement | null;
    const geoPayload =
      viewMode !== 'admin' && viewMode !== 'not-found'
        ? buildGeoKnowledgeGraphJsonLd(storeConfig, canonicalBase)
        : null;
    if (geoPayload) {
      if (!geoEl) {
        geoEl = document.createElement('script');
        geoEl.id = geoScriptId;
        geoEl.type = 'application/ld+json';
        document.head.appendChild(geoEl);
      }
      geoEl.textContent = JSON.stringify(geoPayload);
    } else if (geoEl) {
      geoEl.remove();
    }
  }, [
    selectedProduct,
    viewMode,
    contactSection,
    activeTab,
    selectedSubcategory,
    storeConfig,
    activeBlogPostMeta,
  ]);

  const activeCategoryGroup = useMemo(
    () =>
      mergedCategories.find(
        (c) => c.name.trim().toLowerCase() === activeTab.trim().toLowerCase()
      ) || null,
    [mergedCategories, activeTab]
  );

  const filteredProducts = useMemo(() => {
    const CATEGORY_ALIAS_MAP: Record<string, string[]> = {
      cosmetics: ['beauty & personal care', 'health & household'],
      "women's unstitched": ["women's clothing", "women's curve clothing"],
      "women's stitched": ["women's clothing", "women's curve clothing"],
      "men's unstitched": ["men's clothing"],
      'kids clothing': ["kids' fashion", "women's clothing"],
      "women's handbags": ['bags & luggage'],
      "men's stitched": ["men's clothing"],
      'kids accessories': ['toys & games', "kids' fashion", 'bags & luggage'],
      jewellery: ['jewelry & accessories'],
      kitchenware: ['home & kitchen', 'appliances', 'food & grocery'],
      'fashion accessories': ['jewelry & accessories', "men's clothing", "women's clothing"],
      'home essentials': ['home & kitchen', 'health & household', 'tools & home improvement', 'appliances'],
      bedding: ['furniture', 'home & kitchen'],
      shoes: ["men's shoes", "women's shoes", 'home & kitchen'],
      'festive collection': ["women's clothing", 'jewelry & accessories'],
      'home decor': ['home & kitchen', 'patio, lawn & garden', 'furniture', 'smart home', 'tools & home improvement'],
      'islamic accessories': ["women's clothing", 'home & kitchen'],
      'mother & baby': ['baby & maternity', 'health & household'],
      'women undergarments': ["women's clothing", 'health & household'],
      "men's undergarments": ["men's clothing"],
      'books & stationery': ['office & school supplies', 'arts, crafts & sewing'],
      'electronic accessories': ['cell phones & accessories', 'smart home', 'electronics', 'musical instruments'],
      perfumes: ['beauty & personal care'],
      "men's shawls": ["men's clothing"],
      "women's shawls": ["women's clothing"],
      bags: ['bags & luggage', 'home & kitchen'],
      'home linen': ['home & kitchen', 'furniture'],
      'auto & bike accessories': ['automotive', 'sports & outdoors', 'tools & home improvement'],
      fitness: ['sports & outdoors', 'health & household'],
      electronics: ['electronics', 'smart home', 'appliances', 'cell phones & accessories'],
      other: ['featured', 'pet supplies', 'food & grocery'],
    };

    let list = [...allProducts];

    if (activeTab === 'Best-Selling' || activeTab === 'Cyber Deals') {
      list = list.sort((a, b) => b.soldCount - a.soldCount);
    } else if (activeTab === '5-Star' || activeTab === '5-Star Rated' || activeTab === 'Holiday Gift Deals') {
      list = list.filter((p) => p.rating >= 4.7);
    } else if (activeTab === 'New In') {
      list = list.slice().reverse();
    } else if (
      activeTab !== 'Recommended' &&
      activeTab !== 'All Categories' &&
      activeTab !== 'Featured' &&
      activeTab !== 'Cash on Delivery' &&
      activeTab !== 'Free Shipping'
    ) {
      const tabLower = activeTab.trim().toLowerCase();
      const aliases = CATEGORY_ALIAS_MAP[tabLower] || [];
      const exactMatches = list.filter(
        (p) =>
          p.category.toLowerCase() === tabLower ||
          p.subcategory.toLowerCase().includes(tabLower)
      );
      const aliasMatches =
        aliases.length > 0
          ? list.filter(
              (p) =>
                !exactMatches.some((e) => e.id === p.id) &&
                aliases.includes(p.category.trim().toLowerCase())
            )
          : [];
      list = [...exactMatches, ...aliasMatches];
    }

    if (selectedSubcategory) {
      const subLower = selectedSubcategory.trim().toLowerCase();
      const subWords = subLower.split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
      const subMatch = list.filter(
        (p) =>
          p.subcategory.toLowerCase().includes(subLower) ||
          p.title.toLowerCase().includes(subLower) ||
          subWords.some((w) => p.subcategory.toLowerCase().includes(w) || p.title.toLowerCase().includes(w))
      );
      if (subMatch.length > 0) {
        list = subMatch;
      }
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.subcategory.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          getDisplayProductId(p).toLowerCase().includes(q)
      );
    }

    if (sortBy === 'best_selling') {
      list = list.slice().sort((a, b) => b.soldCount - a.soldCount);
    } else if (sortBy === 'price_asc') {
      list = list.slice().sort((a, b) => a.pricePkr - b.pricePkr);
    } else if (sortBy === 'price_desc') {
      list = list.slice().sort((a, b) => b.pricePkr - a.pricePkr);
    }

    return list;
  }, [allProducts, activeTab, selectedSubcategory, searchQuery, sortBy]);

  const displayedProducts = useMemo(
    () => filteredProducts.slice(0, visibleLimit),
    [filteredProducts, visibleLimit]
  );

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2400);
  };

  const applyOverlayVisual = (overlay: NavOverlayName, nextShareProduct?: Product | null) => {
    currentOverlayRef.current = overlay;
    setMobileCategoriesOpen(overlay === 'menu');
    setCartOpen(overlay === 'cart');
    setSupportOpen(overlay === 'support');
    setAccountOpen(overlay === 'account');
    if (overlay === 'share' && nextShareProduct) {
      setShareProduct(nextShareProduct);
    } else if (overlay !== 'share') {
      setShareProduct(null);
    }
  };

  const navigateToState = (
    patch: Partial<{
      viewMode: AppViewMode;
      contactSection: ContactSectionType;
      blogPostSlug: string;
      activeTab: string;
      selectedSubcategory: string | null;
      searchQuery: string;
      productId: string | null;
      productPid: string | null;
      overlay: NavOverlayName;
    }>,
    options?: {
      replace?: boolean;
      targetUrl?: string;
      scrollTop?: boolean;
      preserveScroll?: boolean;
    }
  ) => {
    const prev = { ...navSnapshotRef.current, overlay: currentOverlayRef.current };
    const next = {
      ...prev,
      ...patch,
      overlay: patch.overlay !== undefined ? patch.overlay : null,
    };
    const url = options?.targetUrl ?? buildNavUrl(next);

    const res = commitHistoryTransition(window.history, window.location, prev, next, url, {
      replace: options?.replace,
      currentScrollY: window.scrollY || 0,
      replaceIfOverlayOpen: true,
    });
    if (res.action === 'push' && typeof res.prevIdx === 'number' && typeof res.prevScrollY === 'number') {
      scrollPositionsRef.current.set(res.prevIdx, res.prevScrollY);
    }

    navSnapshotRef.current = next;
    currentOverlayRef.current = next.overlay;

    if (options?.scrollTop && !options?.preserveScroll) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    return res;
  };

  const openOverlay = (overlay: Exclude<NavOverlayName, null>, productToShare?: Product) => {
    const prev = { ...navSnapshotRef.current, overlay: currentOverlayRef.current };
    if (prev.overlay === overlay) {
      if (overlay === 'share' && productToShare) {
        setShareProduct(productToShare);
      }
      return;
    }
    const next = { ...prev, overlay };
    const currentUrl = readCurrentUrl(window.location);
    const shouldReplace = prev.overlay !== null;
    const res = commitHistoryTransition(window.history, window.location, prev, next, currentUrl, {
      replace: shouldReplace,
      currentScrollY: window.scrollY || 0,
      replaceIfOverlayOpen: false,
    });
    if (res.action === 'push' && typeof res.prevIdx === 'number' && typeof res.prevScrollY === 'number') {
      scrollPositionsRef.current.set(res.prevIdx, res.prevScrollY);
    }
    navSnapshotRef.current = next;
    applyOverlayVisual(overlay, productToShare);
  };

  const closeOverlay = (overlay: Exclude<NavOverlayName, null>) => {
    if (currentOverlayRef.current !== overlay) return;
    const st = window.history.state;
    if (isZenovaHistoryState(st) && st.overlay === overlay && st.idx > 0) {
      currentOverlayRef.current = null;
      navSnapshotRef.current = { ...navSnapshotRef.current, overlay: null };
      window.history.back();
      return;
    }
    if (isZenovaHistoryState(st) && st.overlay === overlay) {
      const next = { ...navSnapshotRef.current, overlay: null };
      window.history.replaceState(
        createZenovaHistoryState(st.idx, { ...next, scrollY: window.scrollY || 0 }),
        '',
        readCurrentUrl(window.location)
      );
      navSnapshotRef.current = next;
    }
    applyOverlayVisual(null);
  };

  const handleSetMobileMenuOpen = (open: boolean) => {
    if (open) {
      openOverlay('menu');
    } else if (currentOverlayRef.current === 'menu') {
      closeOverlay('menu');
    }
  };

  const handleCloseProduct = () => {
    applyOverlayVisual(null);
    const st = window.history.state;
    if (isZenovaHistoryState(st) && st.idx > 0 && st.productId) {
      window.history.back();
      return;
    }
    setViewMode('store');
    setSelectedProduct(null);
    setHasProductDeepLink(false);
    setActiveTab('Recommended');
    setSelectedSubcategory(null);
    setSearchQuery('');
    navigateToState(
      {
        viewMode: 'store',
        contactSection: 'contact',
        blogPostSlug: '',
        activeTab: 'Recommended',
        selectedSubcategory: null,
        searchQuery: '',
        productId: null,
        productPid: null,
        overlay: null,
      },
      { replace: true, targetUrl: '/', scrollTop: true }
    );
  };

  const handleSelectProduct = (product: Product) => {
    const displayPid = getDisplayProductId(product);
    const targetUrl = `/?product=${encodeURIComponent(product.id)}&pid=${encodeURIComponent(displayPid)}`;
    const alreadyViewing =
      navSnapshotRef.current.viewMode === 'store' &&
      navSnapshotRef.current.productId === product.id &&
      currentOverlayRef.current === null &&
      `${window.location.pathname}${window.location.search}` === targetUrl;
    if (alreadyViewing) return;

    applyOverlayVisual(null);
    setViewMode('store');
    setSelectedProduct(product);
    setHasProductDeepLink(true);
    navigateToState(
      {
        viewMode: 'store',
        productId: product.id,
        productPid: displayPid,
        overlay: null,
      },
      { targetUrl, scrollTop: true }
    );
    trackViewItem(product);
    window.setTimeout(() => {
      void import('./services/firestoreService').then((m) =>
        m.logAnalyticsEvent({
          eventType: 'view',
          productId: product.id,
          productTitle: product.title,
          category: product.category,
        })
      );
    }, 3000);
  };

  const handleAddToCart = (
    product: Product,
    quantity = 1,
    color = product.colors?.[0] || 'Standard'
  ) => {
    setCart((prev) => {
      const idx = prev.findIndex(
        (item) => item.product.id === product.id && item.selectedColor === color
      );
      if (idx > -1) {
        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          quantity: updated[idx].quantity + quantity,
        };
        return updated;
      }
      return [...prev, { product, quantity, selectedColor: color }];
    });

    setCartBounceTick((prev) => prev + 1);
    trackAddToCart(product, quantity);
    void import('./services/firestoreService').then((m) =>
      m.logAnalyticsEvent({
        eventType: 'cart_add',
        productId: product.id,
        productTitle: product.title,
        category: product.category,
      })
    );
    showToast('Added to Cash on Delivery cart');
  };

  const handleOrderNow = (
    product: Product,
    quantity = 1,
    color = product.colors?.[0] || 'Standard'
  ) => {
    setCart((prev) => {
      const idx = prev.findIndex(
        (item) => item.product.id === product.id && item.selectedColor === color
      );
      if (idx > -1) {
        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          quantity: Math.max(updated[idx].quantity, quantity),
        };
        return updated;
      }
      return [...prev, { product, quantity, selectedColor: color }];
    });

    setCartBounceTick((prev) => prev + 1);
    trackAddToCart(product, quantity);
    void import('./services/firestoreService').then((m) =>
      m.logAnalyticsEvent({
        eventType: 'cart_add',
        productId: product.id,
        productTitle: product.title,
        category: product.category,
      })
    );
    openOverlay('cart');
  };

  const handleUpdateCartQty = (productId: string, color: string, delta: number) => {
    if (delta > 0) {
      setCartBounceTick((prev) => prev + 1);
    }
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id === productId && item.selectedColor === color) {
            return { ...item, quantity: item.quantity + delta };
          }
          return item;
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveCartItem = (productId: string, color: string) => {
    setCart((prev) =>
      prev.filter(
        (item) => !(item.product.id === productId && item.selectedColor === color)
      )
    );
  };

  const handleSelectCategory = (
    category: string,
    subcategory?: string,
    options?: { preserveScroll?: boolean }
  ) => {
    const nextTab = category === 'Featured' ? 'Recommended' : category;
    const nextSub = subcategory || null;
    applyOverlayVisual(null);
    setViewMode('store');
    setSelectedProduct(null);
    setHasProductDeepLink(false);
    setSearchQuery('');
    setActiveTab(nextTab);
    setSelectedSubcategory(nextSub);
    setSortBy('relevance');
    setVisibleLimit(storeConfig.defaultPageSize || 25);
    navigateToState(
      {
        viewMode: 'store',
        activeTab: nextTab,
        selectedSubcategory: nextSub,
        searchQuery: '',
        productId: null,
        productPid: null,
        overlay: null,
      },
      { scrollTop: !options?.preserveScroll, preserveScroll: options?.preserveScroll }
    );
    if (!options?.preserveScroll) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleGoHome = () => {
    applyOverlayVisual(null);
    setViewMode('store');
    setSelectedProduct(null);
    setHasProductDeepLink(false);
    setSearchQuery('');
    setActiveTab('Recommended');
    setSelectedSubcategory(null);
    setSortBy('relevance');
    setVisibleLimit(storeConfig.defaultPageSize || 25);
    navigateToState(
      {
        viewMode: 'store',
        contactSection: 'contact',
        blogPostSlug: '',
        activeTab: 'Recommended',
        selectedSubcategory: null,
        searchQuery: '',
        productId: null,
        productPid: null,
        overlay: null,
      },
      { targetUrl: '/' }
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openBlogView = (slug = '') => {
    applyOverlayVisual(null);
    setSelectedProduct(null);
    setHasProductDeepLink(false);
    setBlogPostSlug(slug);
    setViewMode('blog');
    navigateToState(
      {
        viewMode: 'blog',
        blogPostSlug: slug,
        productId: null,
        productPid: null,
        overlay: null,
      },
      { targetUrl: slug ? `/blog?post=${encodeURIComponent(slug)}` : '/blog' }
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenBlogPost = (slug: string) => {
    setBlogPostSlug(slug);
    navigateToState(
      {
        viewMode: 'blog',
        blogPostSlug: slug,
        overlay: null,
      },
      { targetUrl: `/blog?post=${encodeURIComponent(slug)}` }
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCloseBlogPost = () => {
    const st = window.history.state;
    if (isZenovaHistoryState(st) && st.viewMode === 'blog' && st.blogPostSlug && st.idx > 0) {
      window.history.back();
      return;
    }
    setBlogPostSlug('');
    navigateToState(
      { viewMode: 'blog', blogPostSlug: '', overlay: null },
      { replace: true, targetUrl: '/blog' }
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAboutView = () => {
    applyOverlayVisual(null);
    setSelectedProduct(null);
    setHasProductDeepLink(false);
    setViewMode('about');
    navigateToState(
      { viewMode: 'about', productId: null, productPid: null, overlay: null },
      { targetUrl: '/about' }
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openCourseView = () => {
    applyOverlayVisual(null);
    setSelectedProduct(null);
    setHasProductDeepLink(false);
    setViewMode('course');
    navigateToState(
      { viewMode: 'course', productId: null, productPid: null, overlay: null },
      { targetUrl: '/course' }
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openContactView = (section: ContactSectionType = 'contact') => {
    applyOverlayVisual(null);
    setContactSection(section);
    setSelectedProduct(null);
    setHasProductDeepLink(false);
    setViewMode('contact');
    const targetPath = section === 'contact' ? '/contact' : `/${section}`;
    navigateToState(
      {
        viewMode: 'contact',
        contactSection: section,
        productId: null,
        productPid: null,
        overlay: null,
      },
      { targetUrl: targetPath }
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openLegalView = (section: 'privacy' | 'terms') => {
    applyOverlayVisual(null);
    setSelectedProduct(null);
    setHasProductDeepLink(false);
    setViewMode(section);
    navigateToState(
      { viewMode: section, productId: null, productPid: null, overlay: null },
      { targetUrl: `/${section}` }
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenAdmin = () => {
    loadLiveBackendRef.current?.();
    applyOverlayVisual(null);
    setSelectedProduct(null);
    setHasProductDeepLink(false);
    setViewMode('admin');
    navigateToState(
      { viewMode: 'admin', productId: null, productPid: null, overlay: null },
      { targetUrl: '/admin' }
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackFromAdmin = () => {
    const st = window.history.state;
    if (isZenovaHistoryState(st) && st.viewMode === 'admin' && st.idx > 0) {
      window.history.back();
      return;
    }
    handleGoHome();
  };

  const totalCartCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const [cartBounceTick, setCartBounceTick] = useState(0);
  const primaryWaDisplay = formatWhatsAppDisplay(storeConfig.primaryWhatsapp);
  const primaryWaIntl = toIntlWhatsApp(storeConfig.primaryWhatsapp);
  const secondaryWaDisplay = formatWhatsAppDisplay(storeConfig.secondaryWhatsapp);
  const secondaryWaIntl = toIntlWhatsApp(storeConfig.secondaryWhatsapp);
  const tertiaryWaRaw = storeConfig.tertiaryWhatsapp || WHATSAPP_NUMBERS.tertiary.raw;
  const tertiaryWaDisplay = formatWhatsAppDisplay(tertiaryWaRaw);
  const tertiaryWaIntl = toIntlWhatsApp(tertiaryWaRaw);

  const flashDealProducts = useMemo(() => {
    const productById = new Map(allProducts.map((p) => [p.id, p]));
    const picked: Product[] = [];
    const pickedIds = new Set<string>();
    for (const id of storeConfig.flashDealProductIds || []) {
      const match = productById.get(id);
      if (match && !pickedIds.has(match.id)) {
        picked.push(match);
        pickedIds.add(match.id);
      }
      if (picked.length >= 10) break;
    }
    if (picked.length === 0) {
      const discounted = [...allProducts]
        .sort((a, b) => (b.discountPercent || 0) - (a.discountPercent || 0) || b.soldCount - a.soldCount)
        .slice(0, 10);
      return discounted;
    }
    return picked;
  }, [allProducts, storeConfig.flashDealProductIds]);

  const flashDealMeta = useMemo(() => {
    const enabled = storeConfig.flashDealEnabled !== false;
    const { isExpired } = getCountdownParts(storeConfig.flashDealEndsAt || '', Date.now());
    return { enabled, isExpired };
  }, [storeConfig.flashDealEnabled, storeConfig.flashDealEndsAt]);

  if (viewMode === 'admin') {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-neutral-50 text-sm font-semibold text-neutral-600">
            Loading Admin Panel...
          </div>
        }
      >
        <AdminPanel
          user={user}
          isAdminUser={isAdminUser}
          adminRole={adminRole}
          products={adminProducts}
          categories={mergedCategories}
          storeConfig={storeConfig}
          onBackToStore={handleBackFromAdmin}
        />
      </Suspense>
    );
  }

  const quickTabNames = new Set(QUICK_FILTER_TABS.map((t) => t.label.toLowerCase()));
  const customStripCategories = mergedCategories.filter(
    (c) => c.name !== 'Featured' && !quickTabNames.has(c.name.toLowerCase())
  );

  const showHomeHero =
    !searchQuery.trim() &&
    activeTab === 'Recommended' &&
    !selectedSubcategory &&
    (storeConfig.showHeroBanner ||
      (flashDealMeta.enabled &&
        !flashDealMeta.isExpired &&
        (flashDealProducts.length > 0 || !productsLoaded)));

  const codDeliveryFee = Math.max(0, Math.round(Number(storeConfig.deliveryFeePkr ?? 0)));
  const freeShipActive = Boolean(storeConfig.freeShippingEnabled && codDeliveryFee === 0);
  const effectiveShippingBarTitle =
    !storeConfig.freeShippingEnabled &&
    storeConfig.shippingBarTitle.toLowerCase().includes('free shipping')
      ? 'Cash on Delivery Nationwide'
      : storeConfig.shippingBarTitle;

  const heroGradientClass =
    storeConfig.heroTheme === 'dark'
      ? 'from-[#111111] via-[#1F1F1F] to-[#2B2B2B]'
      : storeConfig.heroTheme === 'crimson'
      ? 'from-[#B91C1C] via-[#991B1B] to-[#7F1D1D]'
      : 'from-[#C94500] via-[#BD3F00] to-[#A63400]';

  return (
    <div className="min-h-screen flex flex-col bg-white overflow-x-clip">
      {toastMsg && (
        <div className="fixed bottom-16 sm:bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-[#111111] text-white text-xs font-semibold shadow-lg whitespace-nowrap">
          {toastMsg}
        </div>
      )}

      <Header
        categories={mergedCategories}
        storeConfig={storeConfig}
        configResolved={configResolved}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          if (q.trim()) {
            if (viewMode !== 'store' || selectedProduct) {
              setViewMode('store');
              setSelectedProduct(null);
              setHasProductDeepLink(false);
              navigateToState(
                {
                  viewMode: 'store',
                  searchQuery: q,
                  productId: null,
                  productPid: null,
                  overlay: null,
                },
                { replace: true }
              );
            }
          }
        }}
        activeNavFilter={activeTab}
        onSelectNavFilter={(f) => handleSelectCategory(f)}
        onSelectCategory={handleSelectCategory}
        onGoHome={handleGoHome}
        cartCount={totalCartCount}
        cartBounceTick={cartBounceTick}
        wishlistCount={wishlistIds.length}
        onOpenCart={() => openOverlay('cart')}
        onOpenWishlist={() => setWishlistOpen(true)}
        onOpenTrackOrder={() => setTrackOrderOpen(true)}
        onOpenAccount={() => openOverlay('account')}
        onOpenSupport={() => openOverlay('support')}
        onOpenBlog={() => openBlogView()}
        onOpenAbout={openAboutView}
        onOpenCourse={openCourseView}
        onOpenContact={() => openContactView('contact')}
        activeView={
          viewMode === 'blog' ||
          viewMode === 'about' ||
          viewMode === 'course' ||
          viewMode === 'contact'
            ? viewMode
            : 'store'
        }
        userEmail={user?.email}
        mobileMenuOpen={mobileCategoriesOpen}
        onSetMobileMenuOpen={handleSetMobileMenuOpen}
      />

      {viewMode === 'not-found' ? (
        <main className="flex-1 bg-[#F6F6F6] py-12 px-4 flex items-center justify-center">
          <div className="max-w-lg w-full bg-white border border-neutral-200 rounded-2xl p-6 sm:p-8 text-center space-y-4 shadow-2xs">
            <span className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-orange-50 border border-orange-200 text-[#C94500] font-display text-xl font-extrabold">
              404
            </span>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-neutral-950">
              Page Not Found
            </h1>
            <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
              The link you followed may have moved or expired. Browse our top-rated Cash on Delivery
              deals or return to the Zenova Mart homepage.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleGoHome}
                className="px-6 py-2.5 min-h-[44px] rounded-full bg-[#C94500] hover:bg-[#B43C00] text-white text-xs sm:text-sm font-bold cursor-pointer transition-colors"
              >
                Back to Homepage
              </button>
              <button
                type="button"
                onClick={() => openContactView('contact')}
                className="px-5 py-2.5 min-h-[44px] rounded-full border border-neutral-300 hover:border-neutral-900 text-xs sm:text-sm font-bold text-neutral-900 cursor-pointer transition-colors"
              >
                Customer Support
              </button>
            </div>
            <div className="pt-3 border-t border-neutral-100 flex flex-wrap items-center justify-center gap-2 text-[11px]">
              {['Best-Selling', '5-Star Rated', 'New In'].map((quickTab) => (
                <button
                  key={quickTab}
                  type="button"
                  onClick={() => handleSelectCategory(quickTab)}
                  className="px-3 py-1.5 rounded-lg bg-neutral-100 hover:bg-orange-50 hover:text-[#B43C00] font-semibold text-neutral-800 cursor-pointer"
                >
                  {quickTab}
                </button>
              ))}
            </div>
          </div>
        </main>
      ) : viewMode === 'privacy' || viewMode === 'terms' ? (
        <Suspense
          fallback={
            <div className="min-h-[60vh] flex items-center justify-center text-sm font-semibold text-neutral-600">
              Loading Legal Information...
            </div>
          }
        >
          <LegalPages
            section={viewMode}
            storeConfig={storeConfig}
            onBackToStore={handleGoHome}
            onOpenContact={() => openContactView('contact')}
            onSwitchSection={(next) => openLegalView(next)}
          />
        </Suspense>
      ) : viewMode === 'blog' ? (
        <Suspense
          fallback={
            <div className="min-h-[60vh] flex items-center justify-center text-sm font-semibold text-neutral-600">
              Loading Blog...
            </div>
          }
        >
          <BlogPage
            storeConfig={storeConfig}
            initialPostSlug={blogPostSlug}
            onBackToStore={handleGoHome}
            onShopCategory={(cat) => handleSelectCategory(cat)}
            onOpenContact={() => openContactView('contact')}
            onActivePostChange={setActiveBlogPostMeta}
            onOpenPost={handleOpenBlogPost}
            onClosePost={handleCloseBlogPost}
          />
        </Suspense>
      ) : viewMode === 'about' ? (
        <Suspense
          fallback={
            <div className="min-h-[60vh] flex items-center justify-center text-sm font-semibold text-neutral-600">
              Loading About Page...
            </div>
          }
        >
          <AboutPage
            storeConfig={storeConfig}
            onBackToStore={handleGoHome}
            onOpenContact={() => openContactView('contact')}
            onOpenBlog={() => openBlogView()}
            onOpenCourse={openCourseView}
            onOpenTrackOrders={() => openOverlay('account')}
          />
        </Suspense>
      ) : viewMode === 'course' ? (
        <Suspense
          fallback={
            <div className="min-h-[60vh] flex items-center justify-center text-sm font-semibold text-neutral-600">
              Loading Courses...
            </div>
          }
        >
          <CoursePage
            storeConfig={storeConfig}
            onBackToStore={handleGoHome}
            onShopCategory={(cat) => handleSelectCategory(cat)}
            onOpenContact={() => openContactView('contact')}
          />
        </Suspense>
      ) : viewMode === 'contact' ? (
        <Suspense
          fallback={
            <div className="min-h-[60vh] flex items-center justify-center text-sm font-semibold text-neutral-600">
              Loading Support Page...
            </div>
          }
        >
          <ContactPage
            initialSection={contactSection}
            storeConfig={storeConfig}
            onBackToStore={handleGoHome}
            onOpenTrackOrders={() => openOverlay('account')}
          />
        </Suspense>
      ) : activeSelectedProduct ? (
        <main className="flex-1">
          <Suspense
            fallback={
              <div className="bg-white min-h-screen">
                <div className="max-w-[1440px] mx-auto px-3 sm:px-4 py-4 grid grid-cols-1 lg:grid-cols-12 gap-8">
                  <div className="lg:col-span-7 aspect-square max-h-[600px] bg-neutral-100 rounded-md animate-pulse" />
                  <div className="lg:col-span-5 space-y-4 py-2">
                    <div className="h-5 bg-neutral-100 rounded w-5/6 animate-pulse" />
                    <div className="h-8 bg-neutral-100 rounded w-1/3 animate-pulse" />
                    <div className="h-12 bg-neutral-100 rounded-full w-full animate-pulse" />
                  </div>
                </div>
              </div>
            }
          >
            <ProductDetailPage
              product={activeSelectedProduct}
              relatedProducts={allProducts.filter((p) => p.id !== activeSelectedProduct.id)}
              storeConfig={storeConfig}
              defaultReviewerName={user?.displayName || ''}
              canModerateReviews={isAdminUser}
              onBack={handleCloseProduct}
              onAddToCart={handleAddToCart}
              onOrderNow={handleOrderNow}
              onOpenShare={(p) => openOverlay('share', p)}
              isWishlisted={wishlistIds.includes(activeSelectedProduct.id)}
              onToggleWishlist={handleToggleWishlist}
              onSelectRelated={(p) => handleSelectProduct(p)}
              onWhatsAppClick={(p, phoneRaw) => {
                trackLead('whatsapp_product', p.title);
                void import('./services/firestoreService').then((m) =>
                  m.logAnalyticsEvent({
                    eventType: 'whatsapp_click',
                    productId: p.id,
                    productTitle: p.title,
                    category: p.category,
                    platform: `whatsapp_${phoneRaw}`,
                  })
                );
              }}
            />
          </Suspense>
        </main>
      ) : hasProductDeepLink ? (
        <main className="flex-1 bg-white min-h-screen">
          <div className="max-w-[1440px] mx-auto px-3 sm:px-4 py-4 grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 aspect-square max-h-[600px] bg-neutral-100 rounded-md animate-pulse" />
            <div className="lg:col-span-5 space-y-4 py-2">
              <div className="h-5 bg-neutral-100 rounded w-5/6 animate-pulse" />
              <div className="h-8 bg-neutral-100 rounded w-1/3 animate-pulse" />
              <div className="h-12 bg-neutral-100 rounded-full w-full animate-pulse" />
            </div>
          </div>
        </main>
      ) : (
        <main className="flex-1">
          {/* Mobile-Only Non-Sticky Value Strip & Quick Orders/WhatsApp Row */}
          {storeConfig.showTopBar && (
            <div className="sm:hidden bg-[#111111] text-white px-3 py-1.5 flex items-center justify-between gap-2 text-[10px] font-semibold">
              <span className="inline-flex items-center gap-1.5 text-[#A3E635] truncate">
                <Truck className="w-3.5 h-3.5 shrink-0" />
                {effectiveShippingBarTitle}
              </span>
              <span className="text-[#FDE047] shrink-0">
                {storeConfig.returnsBarTitle.toLowerCase().includes('7')
                  ? storeConfig.returnsBarTitle
                  : `${storeConfig.returnsBarTitle} · Up to 7 days`}
              </span>
            </div>
          )}

          <div className="sm:hidden bg-white border-b border-neutral-200 px-3 py-2 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => openOverlay('account')}
              className="zm-3d-btn-light min-h-[44px] px-3 py-2 rounded-xl border border-neutral-300 bg-neutral-50 hover:border-[#C94500] text-neutral-900 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <UserIcon className="w-4 h-4 text-[#C2410C] shrink-0" />
              <span>My Orders</span>
            </button>
            <a
              href={buildWhatsAppSupportUrl(primaryWaIntl)}
              target="_blank"
              rel="noopener noreferrer"
              className="zm-3d-btn-green min-h-[44px] px-3 py-2 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs font-extrabold flex items-center justify-center gap-2"
            >
              <WhatsAppIcon className="w-4 h-4 text-white shrink-0" />
              <span>Order on WhatsApp</span>
            </a>
          </div>

          {/* Full-Bleed Orange Studio Hero Banner matching Screenshot_2026-11-30_161845_150a492d.png */}
          {showHomeHero && (
            <section className="bg-[#FFF7F0] border-b border-orange-100">
              {storeConfig.showHeroBanner && (
                <div className={`bg-gradient-to-r ${heroGradientClass} text-white`}>
                  <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 sm:py-9 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
                    <div className="lg:col-span-5 space-y-3 sm:space-y-4 min-h-[218px] sm:min-h-[232px]">
                      <p className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-orange-100">
                        {storeConfig.heroKicker || 'SEASONAL DEALS · UP TO 65% OFF'}
                      </p>
                      <h1 className="zm-3d-text font-display text-2xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight leading-[1.1] text-balance">
                        {storeConfig.heroHeadline || 'Shop like a billionaire at factory-direct prices'}
                      </h1>
                      <p className="text-xs sm:text-[15px] text-orange-50/95 max-w-lg leading-relaxed">
                        {storeConfig.heroSubheadline ||
                          'Cash on Delivery nationwide with transparent delivery charges, 7-day free returns, and 30-day price adjustments across everyday finds.'}
                      </p>

                      <div className="flex flex-wrap items-center gap-3 pt-1.5">
                        <button
                          type="button"
                          onClick={() => handleSelectCategory('Best-Selling')}
                          className="zm-3d-btn-dark min-h-[44px] inline-flex items-center gap-1.5 px-5 sm:px-6 py-2.5 rounded-full bg-[#111111] hover:bg-neutral-800 text-white text-xs sm:text-sm font-bold cursor-pointer"
                        >
                          <span>{storeConfig.heroCtaText || 'Shop Lightning Deals'}</span>
                          <ChevronRight className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSelectCategory('All Categories')}
                          className="zm-3d-btn-light min-h-[44px] inline-flex items-center px-5 sm:px-6 py-2.5 rounded-full bg-white hover:bg-orange-50 text-[#C94500] text-xs sm:text-sm font-bold cursor-pointer"
                        >
                          Explore All Deals
                        </button>
                      </div>
                    </div>

                    <div className="lg:col-span-7 zm-3d-stage py-1">
                      <div className="zm-3d-hero-frame rounded-2xl overflow-hidden bg-orange-950/10 border border-white/25 aspect-[684/334] max-h-[340px] w-full">
                        {!storeConfig.heroBannerImage?.trim() ||
                        storeConfig.heroBannerImage.trim() === '/assets/hero-banner-studio.jpg' ? (
                          <picture className="block w-full h-full">
                            <source srcSet="/assets/hero-banner-studio.webp" type="image/webp" />
                            <img
                              src="/assets/hero-banner-studio.jpg"
                              alt="Featured home essentials, smart electronics, and everyday deals showcase"
                              width={684}
                              height={334}
                              loading="eager"
                              decoding="async"
                              fetchPriority="high"
                              draggable={false}
                              className="w-full h-full object-cover"
                            />
                          </picture>
                        ) : (
                          <img
                            src={storeConfig.heroBannerImage.trim()}
                            alt="Featured home essentials, smart electronics, and everyday deals showcase"
                            width={684}
                            height={334}
                            loading="eager"
                            decoding="async"
                            fetchPriority="high"
                            draggable={false}
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (!img.dataset.fallbackApplied) {
                                img.dataset.fallbackApplied = '1';
                                img.src = '/assets/hero-banner-studio.jpg';
                              }
                            }}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="max-w-[1440px] mx-auto px-3 sm:px-4 py-3.5 sm:py-4 space-y-4">

                {/* Timed Flash / Lightning Deal Showcase Strip */}
                {flashDealMeta.enabled &&
                  !flashDealMeta.isExpired &&
                  (flashDealProducts.length > 0 || !productsLoaded) && (
                    <div className="zm-3d-panel bg-white rounded-xl sm:rounded-2xl border border-orange-200 overflow-hidden">
                      <div className="bg-gradient-to-r from-[#111111] via-[#1F1F1F] to-[#2B1707] text-white px-3.5 sm:px-5 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="zm-3d-icon w-7 h-7 rounded-lg bg-[#C94500] text-white inline-flex items-center justify-center shrink-0">
                            <Zap className="w-4 h-4 fill-white" />
                          </span>
                          <div className="min-w-0">
                            <h2 className="font-display text-xs sm:text-sm font-extrabold tracking-tight truncate">
                              {storeConfig.flashDealTitle ||
                                'LIGHTNING DEALS · Limited-Time Flash Sale'}
                            </h2>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 sm:gap-3 ml-auto">
                          <FlashDealCountdown endsAt={storeConfig.flashDealEndsAt || ''} />

                          <button
                            type="button"
                            onClick={() => handleSelectCategory('Cyber Deals')}
                            className="hidden sm:inline-flex items-center gap-1 text-[11px] font-bold text-[#FDE047] hover:text-white cursor-pointer"
                          >
                            All Deals →
                          </button>
                        </div>
                      </div>

                      {flashDealProducts.length > 0 ? (
                        <div className="p-2.5 sm:p-3.5 grid grid-flow-col auto-cols-[148px] sm:auto-cols-[176px] lg:grid-flow-row lg:grid-cols-5 gap-2.5 overflow-x-auto lg:overflow-visible no-scrollbar">
                          {flashDealProducts.slice(0, 5).map((item, idx) => {
                            const isLocalFlashJpg =
                              item.imageUrl.startsWith('/src/assets/images/') &&
                              item.imageUrl.endsWith('.jpg');
                            const optimizedFlashUrl = optimizeProductImageUrl(item.imageUrl, 240);
                            const flashSrcSet = buildProductImageSrcSet(item.imageUrl);
                            const isFlashEager = idx < 2;
                            return (
                              <article
                                key={`flash-${item.id}`}
                                onMouseEnter={() => { void preloadProductDetailPage(); }}
                                onTouchStart={() => { void preloadProductDetailPage(); }}
                                onClick={() => handleSelectProduct(item)}
                                className="group zm-3d-card rounded-xl p-2 bg-white cursor-pointer flex flex-col justify-between gap-2"
                              >
                                <div>
                                  <div className="relative zm-3d-card-media aspect-square rounded-lg overflow-hidden bg-neutral-100">
                                    {isLocalFlashJpg ? (
                                      <picture>
                                        <source
                                          srcSet={item.imageUrl.replace(/\.jpg$/, '.webp')}
                                          type="image/webp"
                                        />
                                        <img
                                          src={item.imageUrl}
                                          alt={`Photo of ${item.title}`}
                                          width={180}
                                          height={180}
                                          loading={isFlashEager ? 'eager' : 'lazy'}
                                          decoding="async"
                                          fetchPriority="auto"
                                          referrerPolicy="no-referrer"
                                          draggable={false}
                                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                        />
                                      </picture>
                                    ) : (
                                      <img
                                        src={optimizedFlashUrl}
                                        srcSet={flashSrcSet}
                                        sizes={flashSrcSet ? '(max-width: 639px) 148px, 180px' : undefined}
                                        alt={`Photo of ${item.title}`}
                                        width={180}
                                        height={180}
                                        loading={isFlashEager ? 'eager' : 'lazy'}
                                        decoding="async"
                                        fetchPriority="auto"
                                        referrerPolicy="no-referrer"
                                        draggable={false}
                                        onError={(e) => {
                                          const img = e.currentTarget;
                                          if (!img.dataset.rawFallback && img.src !== item.imageUrl) {
                                            img.dataset.rawFallback = '1';
                                            img.removeAttribute('srcset');
                                            img.src = item.imageUrl;
                                          }
                                        }}
                                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                      />
                                    )}
                                    {item.discountPercent > 0 && (
                                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#DC2626] text-white text-[10px] font-extrabold font-mono-num shadow-xs">
                                        -{item.discountPercent}% FLASH
                                      </span>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleSelectProduct(item);
                                    }}
                                    className="mt-1.5 w-full text-left text-[11px] sm:text-xs font-semibold text-neutral-900 line-clamp-1 h-4 leading-4 hover:text-[#C94500] cursor-pointer"
                                  >
                                    {item.title}
                                  </button>
                                </div>

                              <div className="space-y-1.5 min-h-[58px]">
                                <div className="flex items-center justify-between gap-1">
                                  <div className="flex items-baseline gap-1 min-w-0">
                                    <span className="font-mono-num text-xs sm:text-sm font-extrabold text-[#B91C1C]">
                                      {formatPkr(item.pricePkr)}
                                    </span>
                                    {item.originalPricePkr > item.pricePkr && (
                                      <span className="font-mono-num text-[10px] text-neutral-600 line-through truncate">
                                        {formatPkr(item.originalPricePkr)}
                                      </span>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleAddToCart(item, 1);
                                    }}
                                    aria-label={`Add ${item.title} to cart`}
                                    className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] sm:w-9 sm:h-9 rounded-full bg-[#111111] hover:bg-[#C94500] text-white inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                                  >
                                    <ShoppingCart className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <div className="flex items-center justify-between text-[10px] text-neutral-600">
                                  <span className="text-[#C2410C] font-bold">
                                    🔥 {item.soldCount}+ sold
                                  </span>
                                  <span className="font-semibold text-emerald-800">
                                    {freeShipActive ? 'Free Ship' : 'Cash on Delivery'}
                                  </span>
                                </div>
                              </div>
                            </article>
                          );
                        })}
                        </div>
                      ) : (
                        <div className="p-2.5 sm:p-3.5 grid grid-flow-col auto-cols-[148px] sm:auto-cols-[176px] lg:grid-flow-row lg:grid-cols-5 gap-2.5 overflow-x-auto lg:overflow-visible no-scrollbar">
                          {[0, 1, 2, 3, 4].map((slot) => (
                            <div
                              key={`flash-skel-${slot}`}
                              className="border border-neutral-200 rounded-xl p-2 bg-white flex flex-col justify-between gap-2 animate-pulse"
                            >
                              <div>
                                <div className="aspect-square rounded-lg bg-neutral-100" />
                                <div className="mt-1.5 h-4 rounded bg-neutral-100 w-4/5" />
                              </div>
                              <div className="space-y-1.5 min-h-[58px]">
                                <div className="h-4 rounded bg-neutral-100 w-2/3" />
                                <div className="h-2 rounded-full bg-neutral-100 w-full" />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

              </div>
            </section>
          )}

          {/* Horizontal Category Strip — Category-Wise Image Above Every Category Name */}
          <div className="bg-white border-b border-neutral-100">
            <div className="max-w-[1440px] mx-auto px-3 sm:px-4 py-2.5 sm:py-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => openOverlay('menu')}
                className="zm-3d-btn-orange xl:hidden px-3 py-2 min-h-[44px] rounded-xl bg-[#C94500] text-white text-xs font-bold inline-flex flex-col items-center justify-center gap-1 shrink-0 cursor-pointer"
              >
                <LayoutGrid className="w-4 h-4" />
                <span>All</span>
              </button>
              <button
                type="button"
                onClick={() => tabsRef.current?.scrollBy({ left: -280, behavior: 'smooth' })}
                aria-label="Scroll categories left"
                className="hidden sm:flex w-8 h-8 rounded-full border border-neutral-200 bg-white shadow-xs hover:bg-neutral-50 items-center justify-center shrink-0 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div
                ref={tabsRef}
                className="flex items-stretch gap-2 overflow-x-auto no-scrollbar flex-1 py-0.5"
              >
                {QUICK_FILTER_TABS.map((tab) => {
                  const active = activeTab === tab.label && !selectedSubcategory;
                  const catMatch = mergedCategories.find(
                    (c) => c.name.toLowerCase() === tab.label.toLowerCase()
                  );
                  const quickTabImg =
                    storeConfig.quickTabImages?.[tab.label] ||
                    catMatch?.imageUrl ||
                    (tab.label === 'Recommended'
                      ? '/assets/categories/home-essentials/cover.jpg'
                      : tab.label === 'Best-Selling'
                      ? '/assets/categories/electronic-accessories/cover.jpg'
                      : tab.label === '5-Star Rated'
                      ? '/assets/categories/jewellery/cover.jpg'
                      : tab.label === 'New In'
                      ? '/assets/categories/cosmetics/cover.jpg'
                      : getCategoryDefaultImage(tab.label));
                  return (
                    <button
                      key={tab.label}
                      type="button"
                      onClick={() => handleSelectCategory(tab.label, undefined, { preserveScroll: true })}
                      className={`group zm-3d-cat-tile flex flex-col items-center justify-start gap-1.5 w-[78px] sm:w-[88px] py-1.5 px-1.5 rounded-xl shrink-0 border cursor-pointer ${
                        active
                          ? 'bg-[#FFF5EB] text-[#B43C00] border-[#C94500]'
                          : 'bg-white text-neutral-800 border-neutral-200 hover:border-[#C94500]/60 hover:bg-neutral-50'
                      }`}
                    >
                      <div
                        className={`zm-3d-medallion w-11 h-11 sm:w-12 sm:h-12 rounded-full overflow-hidden border shrink-0 bg-neutral-100 ${
                          active
                            ? 'border-[#C94500] ring-2 ring-[#C94500]/20'
                            : 'border-neutral-200'
                        }`}
                      >
                        <img
                          src={optimizeProductImageUrl(quickTabImg, 160)}
                          alt=""
                          width={48}
                          height={48}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          draggable={false}
                          className="w-full h-full object-cover transition-transform duration-150 group-hover:scale-105"
                        />
                      </div>
                      <span className="text-[11px] font-semibold leading-tight text-center line-clamp-2 w-full">
                        {tab.label}
                      </span>
                    </button>
                  );
                })}

                {customStripCategories.map((cat) => {
                  const active = activeTab === cat.name && !selectedSubcategory;
                  const catImgSrc =
                    cat.imageUrl && !cat.imageUrl.startsWith('data:image/svg+xml')
                      ? cat.imageUrl
                      : getCategoryDefaultImage(cat.name);
                  return (
                    <button
                      key={cat.id || cat.name}
                      type="button"
                      onClick={() => handleSelectCategory(cat.name, undefined, { preserveScroll: true })}
                      className={`group zm-3d-cat-tile flex flex-col items-center justify-start gap-1.5 w-[78px] sm:w-[88px] py-1.5 px-1.5 rounded-xl shrink-0 border cursor-pointer ${
                        active
                          ? 'bg-[#FFF5EB] text-[#B43C00] border-[#C94500]'
                          : 'bg-white text-neutral-800 border-neutral-200 hover:border-[#C94500]/60 hover:bg-neutral-50'
                      }`}
                    >
                      <div
                        className={`zm-3d-medallion w-11 h-11 sm:w-12 sm:h-12 rounded-full overflow-hidden border shrink-0 bg-neutral-100 ${
                          active
                            ? 'border-[#C94500] ring-2 ring-[#C94500]/20'
                            : 'border-neutral-200'
                        }`}
                      >
                        <img
                          src={optimizeProductImageUrl(catImgSrc, 160)}
                          alt=""
                          width={48}
                          height={48}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          draggable={false}
                          className="w-full h-full object-cover transition-transform duration-150 group-hover:scale-105"
                        />
                      </div>
                      <span className="text-[11px] font-semibold leading-tight text-center line-clamp-2 w-full">
                        {cat.name}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => tabsRef.current?.scrollBy({ left: 280, behavior: 'smooth' })}
                aria-label="Scroll categories right"
                className="hidden sm:flex w-8 h-8 rounded-full border border-neutral-200 bg-white shadow-xs hover:bg-neutral-50 items-center justify-center shrink-0 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Immediate Categories/Subcategories Showcase + 5-Column Product Grid matching Temu & Markaz Videos */}
          <div className="max-w-[1440px] w-full mx-auto px-3 sm:px-4 py-3.5 sm:py-5 space-y-5 sm:space-y-6">
            {/* CASE A: Clicking "Categories" shows ALL 31 Categories above + Products below */}
            {activeTab === 'All Categories' && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#111111]">
                      All Shop Categories ({mergedCategories.length})
                    </h2>
                    <p className="text-xs text-neutral-600">
                      Select any category to explore subcategories & matching Cash on Delivery products below
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCatDirectoryExpanded((prev) => !prev)}
                      className="px-3.5 py-2 min-h-[44px] rounded-full border border-neutral-300 hover:border-[#C94500] bg-white text-xs font-bold text-neutral-800 cursor-pointer transition-colors"
                    >
                      {catDirectoryExpanded
                        ? 'Compact Circular View'
                        : 'Expand All 239 Subcategories'}
                    </button>
                    <button
                      type="button"
                      onClick={handleGoHome}
                      className="px-3.5 py-2 min-h-[44px] rounded-full bg-neutral-100 hover:bg-neutral-200 text-xs font-semibold text-neutral-800 cursor-pointer"
                    >
                      Back to Home
                    </button>
                  </div>
                </div>

                {!catDirectoryExpanded ? (
                  <div className="bg-white border border-neutral-200 rounded-2xl p-4 sm:p-5">
                    <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-9 xl:grid-cols-10 gap-3 sm:gap-4">
                      {mergedCategories.map((cat) => {
                        const catThumb =
                          cat.imageUrl && !cat.imageUrl.startsWith('data:image/svg+xml')
                            ? cat.imageUrl
                            : getCategoryDefaultImage(cat.name);
                        return (
                          <button
                            key={cat.id || cat.name}
                            type="button"
                            onClick={() => handleSelectCategory(cat.name)}
                            className="group flex flex-col items-center text-center gap-1.5 p-1.5 rounded-xl hover:bg-orange-50/60 transition-colors cursor-pointer"
                          >
                            <div className="w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-full overflow-hidden border border-neutral-200 group-hover:border-[#C94500] bg-[#F6F6F6] shadow-2xs transition-transform duration-150 group-hover:scale-105">
                              <img
                                src={optimizeProductImageUrl(catThumb, 160)}
                                alt=""
                                width={74}
                                height={74}
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                draggable={false}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <span className="text-[11px] sm:text-xs font-semibold text-neutral-900 group-hover:text-[#C2410C] leading-tight line-clamp-2">
                              {cat.name}
                            </span>
                            <span className="text-[10px] text-neutral-600">
                              {cat.subcategories.length} items
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="bg-[#F7F6F2] rounded-2xl p-3 sm:p-5 border border-neutral-200/80">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {mergedCategories.map((cat) => {
                        const catThumb =
                          cat.imageUrl && !cat.imageUrl.startsWith('data:image/svg+xml')
                            ? cat.imageUrl
                            : getCategoryDefaultImage(cat.name);
                        return (
                          <div
                            key={cat.id || cat.name}
                            className="bg-white rounded-2xl border border-neutral-200/90 overflow-hidden flex flex-col"
                          >
                            <button
                              type="button"
                              onClick={() => handleSelectCategory(cat.name)}
                              className="w-full px-5 py-4 border-b border-neutral-100 flex items-center justify-between gap-3 hover:bg-neutral-50 transition-colors cursor-pointer text-left"
                            >
                              <div className="flex items-center gap-3.5 min-w-0">
                                <img
                                  src={optimizeProductImageUrl(catThumb, 160)}
                                  alt=""
                                  width={48}
                                  height={48}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  draggable={false}
                                  className="w-12 h-12 rounded-full object-cover border border-neutral-200 bg-[#F6F6F6] shrink-0"
                                />
                                <div className="min-w-0">
                                  <h3 className="font-display text-sm sm:text-base font-bold text-[#0F172A] truncate">
                                    {cat.name}
                                  </h3>
                                  <p className="text-xs text-neutral-600">
                                    {cat.subcategories.length}{' '}
                                    {cat.subcategories.length === 1 ? 'subcategory' : 'subcategories'}
                                  </p>
                                </div>
                              </div>
                              <ChevronRight className="w-4 h-4 text-neutral-500 shrink-0" />
                            </button>

                            <div className="p-4 grid grid-cols-4 gap-2.5 sm:gap-3">
                              {cat.subcategories.map((sub) => {
                                const subThumb =
                                  sub.imageUrl && !sub.imageUrl.startsWith('data:image/svg+xml')
                                    ? sub.imageUrl
                                    : getCategoryDefaultImage(`${sub.name} ${cat.name}`);
                                return (
                                  <button
                                    key={sub.name}
                                    type="button"
                                    onClick={() => handleSelectCategory(cat.name, sub.name)}
                                    className="group flex flex-col items-center text-center gap-1.5 cursor-pointer"
                                  >
                                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full overflow-hidden border border-neutral-200/90 group-hover:border-[#C94500] bg-[#F7F7F7] transition-transform duration-150 group-hover:scale-105">
                                      <img
                                        src={optimizeProductImageUrl(subThumb, 160)}
                                        alt=""
                                        width={64}
                                        height={64}
                                        loading="lazy"
                                        decoding="async"
                                        referrerPolicy="no-referrer"
                                        draggable={false}
                                        className="w-full h-full object-cover"
                                      />
                                    </div>
                                    <span className="text-[11px] font-medium text-neutral-700 group-hover:text-[#C2410C] leading-tight line-clamp-2">
                                      {sub.name}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* CASE B: Temu-Style Selected Category Circular Subcategories Showcase Above Products */}
            {activeCategoryGroup && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5 text-neutral-600">
                    <button
                      type="button"
                      onClick={handleGoHome}
                      className="hover:text-[#C2410C] font-medium cursor-pointer"
                    >
                      Home
                    </button>
                    <ChevronRight className="w-3.5 h-3.5" />
                    <button
                      type="button"
                      onClick={() => handleSelectCategory('All Categories')}
                      className="hover:text-[#C2410C] font-medium cursor-pointer"
                    >
                      Categories
                    </button>
                    <ChevronRight className="w-3.5 h-3.5" />
                    <button
                      type="button"
                      onClick={() => handleSelectCategory(activeCategoryGroup.name)}
                      className={`font-bold cursor-pointer ${
                        !selectedSubcategory ? 'text-[#111111]' : 'hover:text-[#C2410C]'
                      }`}
                    >
                      {activeCategoryGroup.name}
                    </button>
                    {selectedSubcategory && (
                      <>
                        <ChevronRight className="w-3.5 h-3.5" />
                        <span className="font-bold text-[#C2410C]">{selectedSubcategory}</span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSelectCategory('All Categories')}
                    className="text-xs font-bold text-[#C2410C] hover:underline cursor-pointer"
                  >
                    View All {mergedCategories.length} Categories →
                  </button>
                </div>

                {/* Circular Subcategories Row/Grid just like Recording_2026-12-01_124043_41b94e7e.mp4 */}
                <div className="bg-white border border-neutral-200 rounded-2xl p-4 sm:p-5">
                  <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-9 xl:grid-cols-10 gap-3 sm:gap-4">
                    {/* All {Category} Tile */}
                    <button
                      type="button"
                      onClick={() => handleSelectCategory(activeTab, undefined, { preserveScroll: true })}
                      className="group flex flex-col items-center text-center gap-2 p-1 rounded-xl cursor-pointer"
                    >
                      <div
                        className={`w-16 h-16 sm:w-[76px] sm:h-[76px] rounded-full overflow-hidden border-2 bg-[#F6F6F6] transition-transform duration-150 group-hover:scale-105 ${
                          !selectedSubcategory
                            ? 'border-[#111111] ring-2 ring-[#C94500]/25'
                            : 'border-neutral-200 group-hover:border-[#C94500]'
                        }`}
                      >
                        <img
                          src={
                            activeCategoryGroup.imageUrl &&
                            !activeCategoryGroup.imageUrl.startsWith('data:image/svg+xml')
                              ? activeCategoryGroup.imageUrl
                              : getCategoryDefaultImage(activeCategoryGroup.name)
                          }
                          alt=""
                          width={76}
                          height={76}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          draggable={false}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <span
                        className={`text-[11px] sm:text-xs leading-tight line-clamp-2 ${
                          !selectedSubcategory
                            ? 'font-bold text-[#111111]'
                            : 'font-medium text-neutral-700 group-hover:text-[#C2410C]'
                        }`}
                      >
                        All {activeCategoryGroup.name}
                      </span>
                    </button>

                    {activeCategoryGroup.subcategories.map((sub) => {
                      const isSubActive =
                        selectedSubcategory?.toLowerCase() === sub.name.toLowerCase();
                      const subImg =
                        sub.imageUrl && !sub.imageUrl.startsWith('data:image/svg+xml')
                          ? sub.imageUrl
                          : getCategoryDefaultImage(`${sub.name} ${activeCategoryGroup.name}`);
                      return (
                        <button
                          key={sub.name}
                          type="button"
                          onClick={() =>
                            handleSelectCategory(
                              activeTab,
                              isSubActive ? undefined : sub.name,
                              { preserveScroll: true }
                            )
                          }
                          className="group flex flex-col items-center text-center gap-2 p-1 rounded-xl cursor-pointer"
                        >
                          <div
                            className={`w-16 h-16 sm:w-[76px] sm:h-[76px] rounded-full overflow-hidden border-2 bg-[#F6F6F6] transition-transform duration-150 group-hover:scale-105 ${
                              isSubActive
                                ? 'border-[#C94500] ring-2 ring-[#C94500]/25'
                                : 'border-neutral-200 group-hover:border-[#C94500]'
                            }`}
                          >
                            <img
                              src={subImg}
                              alt=""
                              width={76}
                              height={76}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              draggable={false}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <span
                            className={`text-[11px] sm:text-xs leading-tight line-clamp-2 ${
                              isSubActive
                                ? 'font-bold text-[#C2410C]'
                                : 'font-medium text-neutral-700 group-hover:text-[#C2410C]'
                            }`}
                          >
                            {sub.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>
            )}

            {/* Filter & Sort Bar (Temu Style right above product grid) */}
            {(activeCategoryGroup ||
              activeTab === 'All Categories' ||
              selectedSubcategory ||
              searchQuery.trim() ||
              activeTab !== 'Recommended') && (
              <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs text-neutral-700 bg-neutral-50 px-3 sm:px-4 py-2.5 rounded-xl border border-neutral-200">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-neutral-900">
                    Showing <strong className="font-mono-num">{filteredProducts.length}</strong>{' '}
                    products
                    {activeTab !== 'Recommended' && activeTab !== 'All Categories'
                      ? ` in ${activeTab}`
                      : ''}
                    {selectedSubcategory ? ` › ${selectedSubcategory}` : ''}
                    {searchQuery ? ` for "${searchQuery}"` : ''}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 ml-auto">
                  <label className="inline-flex items-center gap-1.5 text-neutral-600">
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <select
                      value={sortBy}
                      onChange={(e) =>
                        setSortBy(
                          e.target.value as 'relevance' | 'best_selling' | 'price_asc' | 'price_desc'
                        )
                      }
                      aria-label="Sort products"
                      className="px-2.5 py-1.5 rounded-full border border-neutral-300 bg-white text-xs font-semibold text-neutral-800 cursor-pointer"
                    >
                      <option value="relevance">Sort by Relevance</option>
                      <option value="best_selling">Best-Selling First</option>
                      <option value="price_asc">Price: Low to High</option>
                      <option value="price_desc">Price: High to Low</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={handleGoHome}
                    className="font-semibold text-[#C2410C] hover:underline cursor-pointer px-1.5 min-h-[36px]"
                  >
                    Reset Filters
                  </button>
                </div>
              </div>
            )}

            {displayedProducts.length === 0 ? (
              allProducts.length === 0 && !productsLoaded ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-3.5">
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((slot) => (
                    <div
                      key={`prod-skel-${slot}`}
                      className="bg-white border border-neutral-200 rounded-[4px] overflow-hidden animate-pulse flex flex-col justify-between"
                    >
                      <div className="aspect-square w-full bg-neutral-100" />
                      <div className="p-2.5 space-y-2 min-h-[108px]">
                        <div className="h-3.5 bg-neutral-100 rounded w-5/6" />
                        <div className="h-3 bg-neutral-100 rounded w-1/2" />
                        <div className="h-7 bg-neutral-100 rounded w-full mt-2" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : allProducts.length === 0 ? (
                <div className="border border-neutral-200 rounded-xl p-10 sm:p-12 text-center space-y-3 bg-white">
                  <Package className="w-10 h-10 text-[#FB7701] mx-auto" />
                  <p className="text-sm font-bold text-neutral-900">
                    New products are being added to {resolvedSiteBrand}
                  </p>
                  <p className="text-xs text-neutral-600 max-w-md mx-auto">
                    Our fresh catalog is getting updated. Please check back shortly or message us directly on WhatsApp to place an order.
                  </p>
                  <a
                    href={buildWhatsAppSupportUrl(primaryWaIntl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold"
                  >
                    <WhatsAppIcon className="w-4 h-4" />
                    Order via WhatsApp
                  </a>
                </div>
              ) : (
                <div className="border border-neutral-200 rounded-xl p-10 sm:p-12 text-center space-y-3">
                  <Package className="w-10 h-10 text-neutral-400 mx-auto" />
                  <p className="text-sm font-bold text-neutral-900">No matching products found</p>
                  <p className="text-xs text-neutral-600">
                    Try clearing your search or selecting another category from {resolvedSiteBrand}.
                  </p>
                  <button
                    type="button"
                    onClick={handleGoHome}
                    className="px-5 py-2.5 min-h-[44px] rounded-full bg-[#C94500] hover:bg-[#B43C00] text-white text-xs font-bold cursor-pointer"
                  >
                    View All Products
                  </button>
                </div>
              )
            ) : (
              <>
                <h2 className="sr-only">Featured Cash on Delivery Products</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5 sm:gap-3.5">
                  {displayedProducts.map((product, idx) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      priority={idx === 0 && !showHomeHero}
                      eagerLoad={idx < 4}
                      onPreload={preloadProductDetailPage}
                      onSelect={handleSelectProduct}
                      onAddToCart={(p) => handleAddToCart(p, 1)}
                      onOrderNow={(p) => handleOrderNow(p, 1)}
                      isWishlisted={wishlistIds.includes(product.id)}
                      onToggleWishlist={handleToggleWishlist}
                    />
                  ))}
                </div>
              </>
            )}

            {/* Centered Orange Pill "View more" matching Video 00:38 */}
            {filteredProducts.length > displayedProducts.length && (
              <div className="flex justify-center pt-2 pb-4">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + 15)}
                  className="zm-3d-btn-orange inline-flex items-center gap-1.5 px-12 py-3 min-h-[44px] rounded-full bg-[#C94500] hover:bg-[#B43C00] text-white text-sm font-bold cursor-pointer"
                >
                  View more
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <Suspense fallback={null}>
            <StoreDiscoveryHub
              storeConfig={storeConfig}
              onSearchTopic={(kw) => {
                setActiveTab('Recommended');
                setSelectedSubcategory(null);
                setSearchQuery(kw);
              }}
              onOpenBlog={() => openBlogView()}
              onOpenAbout={openAboutView}
              onOpenCourse={openCourseView}
              onOpenContact={openContactView}
            />
          </Suspense>
        </main>
      )}

      {/* Floating Right Quick Utility Dock positioned clear of bottom-right host badges */}
      <div className="zm-3d-dock fixed right-3 bottom-24 z-30 hidden sm:flex flex-col bg-white border border-neutral-200 rounded-xl overflow-hidden text-[10px] font-semibold text-neutral-700">
        <a
          href={buildWhatsAppSupportUrl(primaryWaIntl)}
          target="_blank"
          rel="noopener noreferrer"
          title={`WhatsApp ${primaryWaDisplay}`}
          className="p-2.5 flex flex-col items-center gap-1 hover:bg-emerald-50 hover:text-emerald-700 border-b border-neutral-100"
        >
          <WhatsAppIcon className="w-4 h-4 text-[#25D366]" />
          <span>WA 1</span>
        </a>
        <a
          href={buildWhatsAppSupportUrl(secondaryWaIntl)}
          target="_blank"
          rel="noopener noreferrer"
          title={`WhatsApp ${secondaryWaDisplay}`}
          className="p-2.5 flex flex-col items-center gap-1 hover:bg-emerald-50 hover:text-emerald-700 border-b border-neutral-100"
        >
          <WhatsAppIcon className="w-4 h-4 text-neutral-800" />
          <span>WA 2</span>
        </a>
        <a
          href={buildWhatsAppSupportUrl(tertiaryWaIntl, 'Direct Order Inquiry')}
          target="_blank"
          rel="noopener noreferrer"
          title={`WhatsApp ${tertiaryWaDisplay}`}
          className="p-2.5 flex flex-col items-center gap-1 hover:bg-emerald-50 hover:text-emerald-700 border-b border-neutral-100"
        >
          <WhatsAppIcon className="w-4 h-4 text-[#15803D]" />
          <span>WA 3</span>
        </a>
        <button
          type="button"
          onClick={() => openContactView('contact')}
          className="p-2.5 flex flex-col items-center gap-1 hover:bg-neutral-50 border-b border-neutral-100 cursor-pointer"
        >
          <Headphones className="w-4 h-4" />
          <span>Contact</span>
        </button>
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="p-2.5 flex flex-col items-center gap-1 hover:bg-neutral-50 cursor-pointer"
        >
          <ArrowUp className="w-4 h-4" />
          <span>Top</span>
        </button>
      </div>

      {/* Professional Mobile App Bottom Navigation Bar — Spacious, Larger & Clear */}
      {!selectedProduct && (
        <nav
          aria-label="Mobile navigation"
          className="zm-3d-bottom-nav sm:hidden fixed bottom-0 inset-x-0 z-40 h-[66px] bg-white/98 backdrop-blur-md border-t border-neutral-200 grid grid-cols-5 items-center px-1.5"
        >
          <button
            type="button"
            onClick={handleGoHome}
            className={`min-h-[52px] flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer ${
              viewMode === 'store' && activeTab === 'Recommended'
                ? 'text-[#C2410C]'
                : 'text-neutral-800'
            }`}
          >
            <Home className="w-5 h-5" />
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={() => openOverlay('account')}
            className="min-h-[52px] flex flex-col items-center justify-center gap-1 text-[11px] font-bold text-neutral-800 hover:text-[#C2410C] cursor-pointer"
          >
            <UserIcon className="w-5 h-5" />
            <span>Orders</span>
          </button>

          <div className="flex items-center justify-center px-0.5">
            <a
              href={buildWhatsAppSupportUrl(primaryWaIntl)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Order or Chat on WhatsApp"
              className="zm-3d-btn-green w-full max-w-[84px] py-2 px-2 rounded-full bg-[#15803D] hover:bg-[#166534] text-white flex flex-col items-center justify-center gap-0.5"
            >
              <WhatsAppIcon className="w-5 h-5 shrink-0 text-white" />
              <span className="text-[10.5px] font-extrabold leading-none tracking-tight">
                WhatsApp
              </span>
            </a>
          </div>

          <button
            type="button"
            onClick={() => openOverlay('cart')}
            className="relative min-h-[52px] flex flex-col items-center justify-center gap-1 text-[11px] font-bold text-neutral-800 cursor-pointer"
          >
            <span className="relative">
              <ShoppingCart className="w-5 h-5" />
              {totalCartCount > 0 && (
                <span
                  key={cartBounceTick}
                  className={`absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C94500] text-white text-[10px] font-bold font-mono-num flex items-center justify-center ${
                    cartBounceTick > 0 ? 'animate-cart-pulse' : ''
                  }`}
                >
                  {totalCartCount}
                </span>
              )}
            </span>
            <span>Cart</span>
          </button>

          <button
            type="button"
            onClick={() => openOverlay('menu')}
            className={`min-h-[52px] flex flex-col items-center justify-center gap-1 text-[11px] font-bold cursor-pointer ${
              mobileCategoriesOpen ? 'text-[#C2410C]' : 'text-neutral-800'
            }`}
          >
            <LayoutGrid className="w-5 h-5" />
            <span>Categories</span>
          </button>
        </nav>
      )}

      {/* Dark Storefront Footer matching Temu.com */}
      <footer className="bg-[#111111] text-neutral-300 mt-8 pb-28 sm:pb-0">
        <div className="max-w-[1440px] mx-auto px-4 py-8 sm:py-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8 text-xs">
          <div className="space-y-3">
            {safeLogoSrc(storeConfig.logoUrl) && (
              <img
                src={safeLogoSrc(storeConfig.logoUrl) || ''}
                alt={`${storeConfig.brandName} store badge`}
                width={150}
                height={36}
                loading="lazy"
                decoding="async"
                draggable={false}
                className="h-9 w-auto max-w-[150px] object-contain rounded bg-white/95 p-1"
              />
            )}
            <p className="font-bold text-white text-sm">Company &amp; Learning</p>
            <ul className="space-y-1 text-neutral-400">
              <li>
                <button
                  type="button"
                  onClick={openAboutView}
                  className="min-h-[38px] py-1.5 inline-flex items-center text-left hover:text-white cursor-pointer"
                >
                  About Zenova Mart
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openBlogView()}
                  className="min-h-[38px] py-1.5 inline-flex items-center text-left hover:text-white cursor-pointer"
                >
                  Blog &amp; Shopping Guides
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={openCourseView}
                  className="min-h-[38px] py-1.5 inline-flex items-center text-left hover:text-white cursor-pointer"
                >
                  Zenova Academy Courses
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openContactView('contact')}
                  className="min-h-[38px] py-1.5 inline-flex items-center text-left hover:text-white cursor-pointer"
                >
                  Contact Us &amp; Support Center
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openContactView('shipping')}
                  className="min-h-[38px] py-1.5 inline-flex items-center text-left hover:text-white cursor-pointer"
                >
                  Cash on Delivery Nationwide
                </button>
              </li>
              <li className="py-1.5">Courier Partners: PostEx · Speedaf · TCS</li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <p className="font-bold text-white text-sm">Customer service & Complaints</p>
            <p className="text-neutral-400" dir="rtl">
              آرڈر یا کسی بھی شکایت / مسئلے کے لیے ان دونوں واٹس ایپ نمبرز پر رابطہ کریں:
            </p>
            <div className="space-y-1 pt-1">
              <a
                href={buildWhatsAppSupportUrl(primaryWaIntl)}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] py-1.5 flex items-center gap-2 text-emerald-400 hover:text-emerald-300 font-mono-num font-semibold"
              >
                <WhatsAppIcon className="w-4 h-4 text-[#25D366]" />
                WhatsApp Order & Support: {primaryWaDisplay}
              </a>
              <a
                href={buildWhatsAppSupportUrl(secondaryWaIntl)}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] py-1.5 flex items-center gap-2 text-emerald-400 hover:text-emerald-300 font-mono-num font-semibold"
              >
                <WhatsAppIcon className="w-4 h-4 text-[#25D366]" />
                WhatsApp Support & Complaints: {secondaryWaDisplay}
              </a>
              <a
                href={buildWhatsAppSupportUrl(tertiaryWaIntl, 'Direct Order Booking')}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] py-1.5 flex items-center gap-2 text-emerald-400 hover:text-emerald-300 font-mono-num font-semibold"
              >
                <WhatsAppIcon className="w-4 h-4 text-[#25D366]" />
                WhatsApp Direct Orders: {tertiaryWaDisplay}
              </a>
            </div>
            <div className="flex flex-wrap items-center gap-4 pt-1">
              <button
                type="button"
                onClick={() => openContactView('contact')}
                className="min-h-[38px] py-1.5 inline-flex items-center text-white underline hover:text-orange-300 cursor-pointer font-semibold"
              >
                Open Contact Us Page
              </button>
              <button
                type="button"
                onClick={() => openOverlay('support')}
                className="min-h-[38px] py-1.5 inline-flex items-center text-neutral-300 underline hover:text-orange-300 cursor-pointer"
              >
                Quick Complaint Form
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="font-bold text-white text-sm">Help & Purchase Protection</p>
            <ul className="space-y-1 text-neutral-400">
              <li>
                <button
                  type="button"
                  onClick={() => openContactView('shipping')}
                  className="min-h-[38px] py-1.5 flex items-center gap-2 text-left hover:text-white cursor-pointer"
                >
                  <Truck className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                  {effectiveShippingBarTitle}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openContactView('returns')}
                  className="min-h-[38px] py-1.5 flex items-center gap-2 text-left hover:text-white cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  7-day Return & Refund policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openContactView('contact')}
                  className="min-h-[38px] py-1.5 inline-flex items-center text-left hover:text-white cursor-pointer"
                >
                  {storeConfig.priceAdjustLabel} within 30 days
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openOverlay('account')}
                  className="min-h-[38px] py-1.5 inline-flex items-center text-left hover:text-white cursor-pointer"
                >
                  Track Your COD Order
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <p className="font-bold text-white text-sm">Shop with Confidence</p>
            <ul className="space-y-1.5 text-neutral-400">
              <li>100% Cash on Delivery across Pakistan</li>
              <li>Verified quality &amp; locked product photos</li>
              <li>Quick WhatsApp order confirmation</li>
              <li>Safe packaging via PostEx, Speedaf &amp; TCS</li>
            </ul>
            <div className="pt-1">
              <SocialLinksRow
                facebookUrl={storeConfig.facebookUrl}
                tiktokUrl={storeConfig.tiktokUrl}
                instagramUrl={storeConfig.instagramUrl}
                variant="dark"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-neutral-800">
          <div className="max-w-[1440px] mx-auto px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-neutral-400">
            <span>© {new Date().getFullYear()} {storeConfig.brandName} Pakistan. All rights reserved.</span>
            <div className="flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => openLegalView('privacy')}
                className="min-h-[36px] py-1.5 px-1.5 text-neutral-300 hover:text-white underline cursor-pointer"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => openLegalView('terms')}
                className="min-h-[36px] py-1.5 px-1.5 text-neutral-300 hover:text-white underline cursor-pointer"
              >
                Terms of Use
              </button>
              <span className="font-mono-num text-neutral-300">
                Helpline: {primaryWaDisplay} · {secondaryWaDisplay} · {tertiaryWaDisplay}
              </span>
              <button
                type="button"
                onClick={handleOpenAdmin}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] rounded text-neutral-300 hover:text-white hover:bg-neutral-900 transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-3 h-3" />
                Admin Panel
              </button>
            </div>
          </div>
        </div>
      </footer>

      {cartOpen && (
        <Suspense fallback={null}>
          <CartCheckoutDrawer
            isOpen={cartOpen}
            items={cart}
            cartBounceTick={cartBounceTick}
            storeConfig={storeConfig}
            onClose={() => closeOverlay('cart')}
            onUpdateQty={handleUpdateCartQty}
            onRemoveItem={handleRemoveCartItem}
            onClearCart={() => setCart([])}
          />
        </Suspense>
      )}

      {shareProduct && (
        <Suspense fallback={null}>
          <ShareModal product={shareProduct} onClose={() => closeOverlay('share')} />
        </Suspense>
      )}

      {supportOpen && (
        <Suspense fallback={null}>
          <SupportModal isOpen={supportOpen} onClose={() => closeOverlay('support')} />
        </Suspense>
      )}

      {accountOpen && (
        <Suspense fallback={null}>
          <AccountOrdersModal
            isOpen={accountOpen}
            user={user}
            onClose={() => closeOverlay('account')}
          />
        </Suspense>
      )}

      {wishlistOpen && (
        <Suspense fallback={null}>
          <WishlistDrawer
            isOpen={wishlistOpen}
            products={wishlistIds
              .map((id) => allProducts.find((p) => p.id === id))
              .filter((p): p is Product => Boolean(p))}
            onClose={() => setWishlistOpen(false)}
            onSelectProduct={(p) => {
              setWishlistOpen(false);
              handleSelectProduct(p);
            }}
            onAddToCart={(p) => handleAddToCart(p, 1)}
            onRemove={handleRemoveWishlist}
          />
        </Suspense>
      )}

      {trackOrderOpen && (
        <Suspense fallback={null}>
          <OrderTrackerModal
            isOpen={trackOrderOpen}
            user={user}
            storeConfig={storeConfig}
            onClose={() => setTrackOrderOpen(false)}
          />
        </Suspense>
      )}

      {!cartOpen &&
        !wishlistOpen &&
        !trackOrderOpen &&
        !accountOpen &&
        !supportOpen &&
        !shareProduct &&
        recentlyViewedIds.length > 0 && (
          <Suspense fallback={null}>
            <RecentlyViewedBar
              products={recentlyViewedIds
                .filter((id) => id !== selectedProduct?.id)
                .map((id) => allProducts.find((p) => p.id === id))
                .filter((p): p is Product => Boolean(p))}
              onSelectProduct={(p) => handleSelectProduct(p)}
              onClear={handleClearRecentlyViewed}
            />
          </Suspense>
        )}

      {cookieConsent === null && (
        <Suspense fallback={null}>
          <CookieConsentBanner
            onAcceptAll={() => {
              setCookieConsent('accepted');
              setCookieConsentState('accepted');
            }}
            onEssentialOnly={() => {
              setCookieConsent('essential');
              setCookieConsentState('essential');
            }}
            onOpenPrivacy={() => openLegalView('privacy')}
          />
        </Suspense>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ZenovaMartApp />
    </ErrorBoundary>
  );
}
