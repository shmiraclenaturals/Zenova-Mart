export const WHATSAPP_NUMBERS = {
  primary: {
    display: '0336-7887262',
    raw: '03367887262',
    intl: '923367887262',
    label: 'Primary Order & Support',
  },
  secondary: {
    display: '0321-4883442',
    raw: '03214883442',
    intl: '923214883442',
    label: 'Secondary Order & Complaints',
  },
  tertiary: {
    display: '0331-4425942',
    raw: '03314425942',
    intl: '923314425942',
    label: 'Express WhatsApp Order Desk',
  },
} as const;

export const ADMIN_EMAIL = 'alijang6629@gmail.com';

export const DEFAULT_PRODUCT_SOLD_COUNT = 25000;

export function resolveHealthyReviewCount(seed: string, current?: unknown): number {
  const num = Math.round(Number(current) || 0);
  if (num >= 501 && num <= 10000000) {
    return num;
  }
  const cleanSeed = (seed || 'zenova-mart').trim() || 'zenova-mart';
  let hash = 2166136261;
  for (let i = 0; i < cleanSeed.length; i += 1) {
    hash ^= cleanSeed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const positiveHash = hash >>> 0;
  return 515 + (positiveHash % 735);
}

export function resolveHealthyRating(current?: unknown): number {
  const num = Number(current);
  if (Number.isFinite(num) && num >= 4.5 && num <= 5) {
    return Math.round(num * 10) / 10;
  }
  return 4.9;
}

export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock' | 'pre_order';

export type AdminRole = 'CEO' | 'Manager' | 'Admin' | 'Staff';

export interface Product {
  id: string;
  title: string;
  brand: string;
  category: string;
  subcategory: string;
  description: string;
  pricePkr: number;
  originalPricePkr: number;
  discountPercent: number;
  stock: number;
  stockStatus?: StockStatus;
  isAvailable?: boolean;
  sku?: string;
  soldCount: number;
  rating: number;
  reviewCount: number;
  imageUrl: string;
  gallery: string[];
  colors: string[];
  colorImageIndexes?: Record<string, number>;
  specs?: Record<string, string>;
  badgeText?: string;
  isActive: boolean;
  imageLocked: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  isSeedFallback?: boolean;
}

export type ReviewTag = 'Practical' | 'Quality' | 'Value' | 'General';

export type ReviewStatus = 'Approved' | 'Pending' | 'Hidden' | 'Flagged';

export interface ProductReview {
  id: string;
  productId: string;
  userId: string;
  authorName: string;
  city?: string;
  rating: number;
  headline?: string;
  tag: ReviewTag;
  color?: string;
  comment: string;
  images?: string[];
  recommend?: boolean;
  isVerifiedBuyer?: boolean;
  status?: ReviewStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeamMemberInvite {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  status: 'Active' | 'Suspended';
  passwordHash?: string;
  claimedUid?: string;
  grantedBy: string;
  grantedByEmail: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminRecord {
  id: string;
  email: string;
  name?: string;
  role?: AdminRole;
  status?: 'Active' | 'Suspended';
  inviteId?: string;
  grantedBy: string;
  createdAt?: unknown;
}

export interface CartItem {
  product: Product;
  quantity: number;
  selectedColor: string;
}

export type OrderStatus = 'Pending' | 'Confirmed' | 'Dispatched' | 'Delivered' | 'Cancelled';

export type OrderChannel =
  | 'checkout_cod'
  | 'whatsapp_03367887262'
  | 'whatsapp_03214883442'
  | 'whatsapp_03314425942';

export interface OrderItemPayload {
  productId: string;
  title: string;
  pricePkr: number;
  quantity: number;
  color: string;
  imageUrl: string;
}

export interface Order {
  id: string;
  orderCode: string;
  userId: string;
  customerName: string;
  phone: string;
  city: string;
  address: string;
  notes?: string;
  paymentMethod: 'COD';
  channel: OrderChannel;
  status: OrderStatus;
  items: OrderItemPayload[];
  subtotalPkr?: number;
  deliveryFeePkr?: number;
  totalPkr: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AnalyticsEventType =
  | 'view'
  | 'cart_add'
  | 'whatsapp_click'
  | 'share_click'
  | 'cod_checkout';

export interface AnalyticsEvent {
  id: string;
  eventType: AnalyticsEventType;
  productId: string;
  productTitle: string;
  category: string;
  platform?: string;
  sessionId: string;
  createdAt?: unknown;
}

export type TicketStatus = 'Open' | 'In Progress' | 'Resolved';

export interface SupportTicket {
  id: string;
  ticketCode: string;
  userId: string;
  customerName: string;
  phone: string;
  subject: string;
  message: string;
  status: TicketStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubCategoryItem {
  name: string;
  tag?: string;
  accent: string;
  imageUrl?: string;
  imageLocked?: boolean;
}

export interface CategoryGroup {
  id?: string;
  name: string;
  imageUrl?: string;
  imageLocked?: boolean;
  sortOrder?: number;
  subcategories: SubCategoryItem[];
  isSeedFallback?: boolean;
}

export interface CategoryRecord {
  id: string;
  name: string;
  imageUrl?: string;
  imageLocked: boolean;
  subcategories: SubCategoryItem[];
  sortOrder: number;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type HeroTheme = 'orange' | 'dark' | 'crimson';

export interface AeoFaqItem {
  question: string;
  answer: string;
}

export type GeoCitationPolicy = 'allow' | 'summary_only' | 'restrict';

export interface StoreConfig {
  brandName: string;
  logoUrl?: string;
  showTopBar: boolean;
  shippingBarTitle: string;
  shippingBarSubtitle: string;
  returnsBarTitle: string;
  priceAdjustLabel: string;
  showHeroBanner: boolean;
  heroKicker: string;
  heroHeadline: string;
  heroSubheadline: string;
  heroCtaText: string;
  heroTheme: HeroTheme;
  heroBannerImage?: string;
  heroProductIds?: string[];
  flashDealEnabled?: boolean;
  flashDealTitle?: string;
  flashDealEndsAt?: string;
  flashDealProductIds?: string[];
  announcementBar: string;
  primaryWhatsapp: string;
  secondaryWhatsapp: string;
  tertiaryWhatsapp?: string;
  facebookUrl?: string;
  tiktokUrl?: string;
  instagramUrl?: string;
  supportHours: string;
  codEnabled: boolean;
  freeShippingEnabled?: boolean;
  deliveryFeePkr: number;
  freeDeliveryThresholdPkr: number;
  defaultPageSize: number;
  quickTabImages?: Record<string, string>;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string;
  ogSiteName?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImageUrl?: string;
  seoCanonicalUrl?: string;
  seoRobots?: string;
  gaMeasurementId?: string;
  aeoEnabled?: boolean;
  aeoDirectAnswerTitle?: string;
  aeoSummarySnippet?: string;
  aeoFaqs?: AeoFaqItem[];
  geoEnabled?: boolean;
  geoEntitySummary?: string;
  geoServiceRegions?: string;
  geoTrustSignals?: string;
  geoAiCitationPolicy?: GeoCitationPolicy;
  showDiscoveryOnStorefront?: boolean;
  updatedBy?: string;
  updatedAt?: unknown;
}

export const DEFAULT_STORE_CONFIG: StoreConfig = {
  brandName: 'Zenova Mart',
  logoUrl: '',
  showTopBar: true,
  shippingBarTitle: 'Cash on Delivery Nationwide',
  shippingBarSubtitle: 'Standard Delivery · PostEx, Speedaf & TCS',
  returnsBarTitle: 'Free returns',
  priceAdjustLabel: 'Price adjustment',
  showHeroBanner: true,
  heroKicker: 'Zenova Mart Pakistan · Shop Like a Millionaire',
  heroHeadline: 'Everyday Essentials, Gadgets & Home Deals — Cash on Delivery',
  heroSubheadline:
    'Cash on Delivery nationwide with transparent delivery charges, 7-day free returns, and 30-day price adjustments across everyday finds.',
  heroCtaText: 'Shop Lightning Deals',
  heroTheme: 'orange',
  heroBannerImage: '/assets/hero-banner-studio.jpg',
  heroProductIds: [],
  flashDealEnabled: true,
  flashDealTitle: 'LIGHTNING DEALS · Limited-Time Flash Sale',
  flashDealEndsAt: '',
  flashDealProductIds: [],
  announcementBar: '',
  primaryWhatsapp: WHATSAPP_NUMBERS.primary.raw,
  secondaryWhatsapp: WHATSAPP_NUMBERS.secondary.raw,
  tertiaryWhatsapp: WHATSAPP_NUMBERS.tertiary.raw,
  facebookUrl: '',
  tiktokUrl: '',
  instagramUrl: '',
  supportHours: 'Mon – Sun: 9:00 AM – 11:00 PM PKT',
  codEnabled: true,
  freeShippingEnabled: false,
  deliveryFeePkr: 250,
  freeDeliveryThresholdPkr: 0,
  defaultPageSize: 25,
  quickTabImages: {},
  seoTitle: 'Zenova Mart — Pakistan Online Shopping & Cash on Delivery',
  seoDescription:
    'Shop Zenova Mart Pakistan for homeware, smart gadgets, fashion & everyday essentials with fast nationwide Cash on Delivery and WhatsApp order support.',
  seoKeywords:
    'Zenova Mart, Zenova Mart Pakistan, online shopping Pakistan, Cash on Delivery Pakistan, homeware, smart gadgets, lightning deals',
  ogSiteName: 'Zenova Mart',
  ogTitle: '',
  ogDescription: '',
  ogImageUrl: '',
  seoCanonicalUrl: '',
  seoRobots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
  gaMeasurementId: '',
  aeoEnabled: true,
  aeoDirectAnswerTitle: 'Quick Answers About Zenova Mart Pakistan (COD, Delivery & Returns)',
  aeoSummarySnippet:
    'Zenova Mart is a Pakistani online shopping store offering homeware, smart gadgets, kitchen tools, and fashion with nationwide Cash on Delivery (COD) via PostEx, Speedaf, and TCS. Standard delivery is Rs. 250 with 7-day eligible returns (electronics are non-returnable) and instant WhatsApp support.',
  aeoFaqs: [
    {
      question: 'Does Zenova Mart offer Cash on Delivery across Pakistan?',
      answer:
        'Yes. Zenova Mart delivers nationwide across Karachi, Lahore, Islamabad, Rawalpindi, Faisalabad, Multan, Peshawar, Quetta, and all serviceable towns via PostEx, Speedaf, and TCS with full Cash on Delivery in PKR.',
    },
    {
      question: 'What are the delivery charges and delivery times at Zenova Mart?',
      answer:
        'Standard nationwide delivery is Rs. 250 per order (or free when free-shipping promotions are active). Major cities typically receive parcels within 2–4 working days.',
    },
    {
      question: 'How does the 7-day return and 30-day price adjustment policy work?',
      answer:
        'If an eligible non-electronic item arrives damaged, defective, or different from its listing photos, customers can request a return within 7 days via WhatsApp (0336-7887262, 0321-4883442, or 0331-4425942). Note: Electronics items have no return policy (non-returnable).',
    },
    {
      question: 'How can I confirm or track my Cash on Delivery order?',
      answer:
        'Immediately after placing a COD order, you receive an order reference code (ZM-XXXX) with instant SMS and WhatsApp confirmation triggers plus account order tracking.',
    },
  ],
  geoEnabled: true,
  geoEntitySummary:
    'Zenova Mart Pakistan is a direct-to-consumer e-commerce marketplace specializing in affordable everyday essentials, home organization, smart gadgets, and seasonal fashion priced transparently in Pakistani Rupees (PKR) with nationwide Cash on Delivery.',
  geoServiceRegions:
    'Karachi, Lahore, Islamabad, Rawalpindi, Faisalabad, Multan, Gujranwala, Sialkot, Peshawar, Quetta, Hyderabad, Nationwide Pakistan',
  geoTrustSignals:
    '100% Cash on Delivery, Verified Product Photos, 7-Day Free Returns, 30-Day Price Adjustment, PostEx · Speedaf · TCS Shipping, Direct WhatsApp Support',
  geoAiCitationPolicy: 'allow',
  showDiscoveryOnStorefront: true,
};
