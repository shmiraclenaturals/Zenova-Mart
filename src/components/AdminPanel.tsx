import React, { useEffect, useMemo, useState } from 'react';
import { signInWithPopup, signOut, User } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FolderTree,
  Globe,
  Headphones,
  ImagePlus,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  MapPin,
  Package,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  Truck,
  Upload,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  getCategoryDefaultImage,
  INITIAL_SEED_PRODUCTS,
  MEGA_CATEGORIES,
} from '../data/catalog';
import { auth, googleProvider } from '../lib/firebase';
import {
  addOrUpdateSubcategoryImage,
  createCategoryRecord,
  createProduct,
  exportStoreBackup,
  parseAndValidateBackupFile,
  removeCategoryRecord,
  removeProduct,
  removeTeamMember,
  restoreStoreBackup,
  saveStoreConfig,
  seedDefaultCategories,
  seedStarterCatalog,
  subscribeAllOrdersAdmin,
  subscribeAnalyticsEventsAdmin,
  subscribeSupportTicketsAdmin,
  subscribeTeamInvitesAdmin,
  updateCategoryDetails,
  updateOrderStatus,
  updateProductDetails,
  updateProductStockStatus,
  updateProductVisibility,
  updateSupportTicketStatus,
  updateTeamMemberRoleOrStatus,
  uploadCategoryCoverImageAndLock,
  ZenovaBackupPayload,
  ZenovaRestoreResult,
} from '../services/firestoreService';
import {
  ADMIN_EMAIL,
  AdminRole,
  AnalyticsEvent,
  CategoryGroup,
  DEFAULT_STORE_CONFIG,
  HeroTheme,
  Order,
  OrderStatus,
  Product,
  StockStatus,
  StoreConfig,
  SubCategoryItem,
  SupportTicket,
  TeamMemberInvite,
  TicketStatus,
  WHATSAPP_NUMBERS,
} from '../types';
import {
  checkAdminLoginCredentials,
  changeAdminVaultPassword,
  exchangeAdminPreAuth,
  fetchAdminLockStatus,
  logoutAdminVaultSession,
  notifyRemoveTeamMemberCache,
  setupInitialAdminLock,
  upsertTeamMemberCredentials,
  verifyAdminVaultPassword,
} from '../utils/adminVaultClient';
import {
  compressCategoryImage,
  compressLogoImage,
  compressProductImage,
  compressSubcategoryImage,
} from '../utils/imageProcessor';
import {
  COMMON_COLOR_PRESETS,
  findExplicitColorGalleryIndex,
  getColorHex,
  parseColorsCsv,
  resolveColorGalleryIndex,
  sanitizeColorImageIndexes,
} from '../utils/colorMapping';
import {
  ParsedFirebaseAuthError,
  parseFirebaseAuthError,
} from '../utils/firebaseErrors';
import { formatPkr, getDisplayProductId, safeLogoSrc } from '../utils/whatsapp';
import { FirebaseAuthErrorBanner } from './FirebaseAuthErrorBanner';
import { FacebookSvg, InstagramSvg, TikTokSvg } from './SocialLinksRow';
import { WhatsAppIcon } from './WhatsAppIcon';

interface AdminPanelProps {
  user: User | null;
  isAdminUser: boolean;
  adminRole: AdminRole;
  products: Product[];
  categories: CategoryGroup[];
  storeConfig: StoreConfig;
  onBackToStore: () => void;
}

type AdminTab =
  | 'analytics'
  | 'inventory'
  | 'categories'
  | 'storefront'
  | 'seo'
  | 'orders'
  | 'complaints'
  | 'team'
  | 'backup';

const STOCK_STATUS_OPTIONS: Array<{ value: StockStatus; label: string }> = [
  { value: 'in_stock', label: 'In Stock' },
  { value: 'low_stock', label: 'Low Stock' },
  { value: 'out_of_stock', label: 'Out of Stock' },
  { value: 'pre_order', label: 'Pre-Order' },
];

function normalizeAdminImgSrc(raw?: string): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  if (clean.startsWith('./src/assets/')) return `/${clean.slice(2)}`;
  if (clean.startsWith('src/assets/')) return `/${clean}`;
  return clean;
}

const OrderItemThumb: React.FC<{
  primaryUrl: string;
  fallbackUrl?: string;
  title: string;
  sizeClass?: string;
  onZoom?: (url: string, title: string) => void;
}> = ({ primaryUrl, fallbackUrl = '', title, sizeClass = 'w-14 h-14', onZoom }) => {
  const [stage, setStage] = useState<'primary' | 'fallback' | 'empty'>('primary');
  const normPrimary = normalizeAdminImgSrc(primaryUrl);
  const normFallback = normalizeAdminImgSrc(fallbackUrl);

  useEffect(() => {
    setStage('primary');
  }, [normPrimary, normFallback]);

  const activeUrl =
    stage === 'primary'
      ? normPrimary || normFallback
      : stage === 'fallback'
      ? normFallback
      : '';

  if (!activeUrl || stage === 'empty') {
    return (
      <div
        className={`${sizeClass} rounded-lg border border-neutral-200 bg-neutral-100 flex items-center justify-center shrink-0`}
      >
        <Package className="w-5 h-5 text-neutral-400" />
      </div>
    );
  }

  const handleImgError = () => {
    if (stage === 'primary' && normFallback && normFallback !== activeUrl) {
      setStage('fallback');
    } else {
      setStage('empty');
    }
  };

  if (onZoom) {
    return (
      <button
        type="button"
        onClick={() => onZoom(activeUrl, title)}
        title="Click to enlarge product photo"
        className={`${sizeClass} rounded-lg overflow-hidden border border-neutral-200 bg-neutral-100 shrink-0 hover:border-[#FB7701] transition-colors cursor-pointer`}
      >
        <img
          src={activeUrl}
          alt={title}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={handleImgError}
          className="w-full h-full object-cover"
        />
      </button>
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-lg overflow-hidden border border-neutral-200 bg-neutral-100 shrink-0`}
    >
      <img
        src={activeUrl}
        alt={title}
        referrerPolicy="no-referrer"
        draggable={false}
        onError={handleImgError}
        className="w-full h-full object-cover"
      />
    </div>
  );
};

export const AdminPanel: React.FC<AdminPanelProps> = ({
  user,
  isAdminUser,
  adminRole,
  products,
  categories,
  storeConfig,
  onBackToStore,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('analytics');
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoadError, setOrdersLoadError] = useState('');
  const [events, setEvents] = useState<AnalyticsEvent[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [teamInvites, setTeamInvites] = useState<TeamMemberInvite[]>([]);
  const [authError, setAuthError] = useState('');
  const [seeding, setSeeding] = useState(false);
  const [seedingCats, setSeedingCats] = useState(false);
  const [toast, setToast] = useState('');

  // Storefront CMS Draft State
  const [cmsDraft, setCmsDraft] = useState<StoreConfig>(storeConfig);
  const [savingCms, setSavingCms] = useState(false);
  const [uploadingHeroImg, setUploadingHeroImg] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingOgImage, setUploadingOgImage] = useState(false);
  const [heroPickerSearch, setHeroPickerSearch] = useState('');
  const [flashPickerSearch, setFlashPickerSearch] = useState('');
  const [cmsError, setCmsError] = useState('');

  useEffect(() => {
    setCmsDraft(storeConfig);
  }, [storeConfig]);

  const toLocalDateTimeInput = (isoOrEmpty?: string): string => {
    const raw = (isoOrEmpty || '').trim();
    if (!raw) return '';
    const ms = Date.parse(raw);
    if (!Number.isFinite(ms)) return '';
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}`;
  };

  const applyQuickFlashDuration = (hours: number) => {
    const targetIso = new Date(Date.now() + hours * 3600 * 1000).toISOString();
    setCmsDraft((p) => ({
      ...p,
      flashDealEnabled: true,
      flashDealEndsAt: targetIso,
    }));
  };

  // Admin Vault Lock State (stored strictly in React memory — never localStorage/sessionStorage)
  const [vaultToken, setVaultToken] = useState('');
  const [lockStatusLoaded, setLockStatusLoaded] = useState(false);
  const [lockConfigured, setLockConfigured] = useState(true);
  const [canConfigureLock, setCanConfigureLock] = useState(false);
  const [envOverride, setEnvOverride] = useState(false);
  const [lockLoading, setLockLoading] = useState(false);
  const [lockEmailInput, setLockEmailInput] = useState('');
  const [lockPasswordInput, setLockPasswordInput] = useState('');
  const [lockConfirmInput, setLockConfirmInput] = useState('');
  const [lockError, setLockError] = useState('');
  const [lockAuthError, setLockAuthError] = useState<ParsedFirebaseAuthError | null>(null);
  const [pendingChallenge, setPendingChallenge] = useState<{
    mode: 'verified_preauth' | 'gmail_challenge';
    email: string;
    password: string;
    preAuthToken?: string;
    role?: string;
  } | null>(null);
  const [failedLoginCount, setFailedLoginCount] = useState(0);
  const [loginCooldownUntil, setLoginCooldownUntil] = useState(0);
  const [copiedInvPid, setCopiedInvPid] = useState<string | null>(null);

  // Team & Password Settings State
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitePassword, setInvitePassword] = useState('');
  const [inviteRole, setInviteRole] = useState<AdminRole>('Manager');
  const [savingTeam, setSavingTeam] = useState(false);
  const [teamError, setTeamError] = useState('');
  const [resetPassTargetId, setResetPassTargetId] = useState<string | null>(null);
  const [resetPassValue, setResetPassValue] = useState('');

  const [currentLockPass, setCurrentLockPass] = useState('');
  const [nextLockPass, setNextLockPass] = useState('');
  const [confirmNextLockPass, setConfirmNextLockPass] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState('');
  const [passwordErr, setPasswordErr] = useState('');

  // Inventory filters & modals
  const [invSearch, setInvSearch] = useState('');
  const [invCategory, setInvCategory] = useState('All');
  const [invColor, setInvColor] = useState('All');
  const [invStatusFilter, setInvStatusFilter] = useState<
    'All' | 'in_stock' | 'low_stock' | 'out_of_stock' | 'pre_order' | 'hidden'
  >('All');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [updatingStockId, setUpdatingStockId] = useState<string | null>(null);

  // Categories state & modals
  const [catSearch, setCatSearch] = useState('');
  const [selectedEditCatKey, setSelectedEditCatKey] = useState(
    categories[0]?.id || categories[0]?.name || ''
  );
  const [showAddCatModal, setShowAddCatModal] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatImage, setNewCatImage] = useState('');
  const [newCatFirstSub, setNewCatFirstSub] = useState('');
  const [newCatFirstSubImage, setNewCatFirstSubImage] = useState('');
  const [uploadingCatId, setUploadingCatId] = useState<string | null>(null);
  const [uploadingQuickTab, setUploadingQuickTab] = useState<string | null>(null);
  const [savingCodPolicy, setSavingCodPolicy] = useState(false);
  const [subInputs, setSubInputs] = useState<Record<string, string>>({});
  const [catError, setCatError] = useState('');
  const [savingCat, setSavingCat] = useState(false);

  // Edit Category Modal State
  const [editingCategory, setEditingCategory] = useState<CategoryGroup | null>(null);
  const [editingCatIdx, setEditingCatIdx] = useState(0);
  const [editCatName, setEditCatName] = useState('');
  const [editCatSortOrder, setEditCatSortOrder] = useState('0');
  const [editCatNewImage, setEditCatNewImage] = useState('');
  const [editCatSubs, setEditCatSubs] = useState<SubCategoryItem[]>([]);
  const [editNewSubName, setEditNewSubName] = useState('');
  const [editNewSubImage, setEditNewSubImage] = useState('');

  // Order filters & photo preview lightbox
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('All');
  const [orderSearch, setOrderSearch] = useState('');
  const [previewOrderPhoto, setPreviewOrderPhoto] = useState<{
    url: string;
    title: string;
  } | null>(null);

  // Add Product Form State (5 Multi-Angle Photo Slots: Index 0 = Main Cover, 1..4 = Angles 2..5)
  const defaultCat = categories[1] || categories[0] || MEGA_CATEGORIES[1];
  const [newTitle, setNewTitle] = useState('');
  const [newBrand, setNewBrand] = useState('ZENOVA');
  const [newSku, setNewSku] = useState('');
  const [newCategory, setNewCategory] = useState(defaultCat.name);
  const [newSubcategory, setNewSubcategory] = useState(
    defaultCat.subcategories[0]?.name || defaultCat.name
  );
  const [newPrice, setNewPrice] = useState('1499');
  const [newOrigPrice, setNewOrigPrice] = useState('2499');
  const [newStock, setNewStock] = useState('50');
  const [newStockStatus, setNewStockStatus] = useState<StockStatus>('in_stock');
  const [newIsAvailable, setNewIsAvailable] = useState(true);
  const [newColors, setNewColors] = useState('Black, White');
  const [newCustomColor, setNewCustomColor] = useState('');
  const [newColorImageIndexes, setNewColorImageIndexes] = useState<Record<string, number>>({});
  const [newBadge, setNewBadge] = useState('New Arrival');
  const [newDesc, setNewDesc] = useState('');
  const [newGallerySlots, setNewGallerySlots] = useState<string[]>([]);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [formError, setFormError] = useState('');

  // Edit Product Form State (Full image gallery, custom colors & catalog details editing)
  const [editTitle, setEditTitle] = useState('');
  const [editBrand, setEditBrand] = useState('');
  const [editSku, setEditSku] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editSubcategory, setEditSubcategory] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editOrigPrice, setEditOrigPrice] = useState('');
  const [editStock, setEditStock] = useState('');
  const [editStockStatus, setEditStockStatus] = useState<StockStatus>('in_stock');
  const [editIsAvailable, setEditIsAvailable] = useState(true);
  const [editColors, setEditColors] = useState('');
  const [editCustomColor, setEditCustomColor] = useState('');
  const [editColorImageIndexes, setEditColorImageIndexes] = useState<Record<string, number>>({});
  const [editGallerySlots, setEditGallerySlots] = useState<string[]>([]);
  const [uploadingEditImg, setUploadingEditImg] = useState(false);
  const [editBadge, setEditBadge] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editActive, setEditActive] = useState(true);

  const isOwnerAdmin = Boolean(
    user?.email && user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );

  // Backup & Restore State
  const [backupIncludeSeed, setBackupIncludeSeed] = useState(true);
  const [backupIncludeReviews, setBackupIncludeReviews] = useState(true);
  const [backupIncludeOrders, setBackupIncludeOrders] = useState(true);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [lastBackupMeta, setLastBackupMeta] = useState<{
    filename: string;
    sizeKb: number;
    exportedAt: string;
    productsCount: number;
    categoriesCount: number;
  } | null>(null);
  const [uploadedBackupName, setUploadedBackupName] = useState('');
  const [parsedBackup, setParsedBackup] = useState<ZenovaBackupPayload | null>(null);
  const [backupParseError, setBackupParseError] = useState('');
  const [restoreConfigOpt, setRestoreConfigOpt] = useState(true);
  const [restoreCategoriesOpt, setRestoreCategoriesOpt] = useState(true);
  const [restoreProductsOpt, setRestoreProductsOpt] = useState(true);
  const [restoreReviewsOpt, setRestoreReviewsOpt] = useState(true);
  const [restoreReplaceMode, setRestoreReplaceMode] = useState(false);
  const [restoreConfirmed, setRestoreConfirmed] = useState(false);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const [restoreProgressMsg, setRestoreProgressMsg] = useState('');
  const [restoreError, setRestoreError] = useState('');
  const [restoreResult, setRestoreResult] = useState<ZenovaRestoreResult | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3400);
  };

  const handleDownloadWebsiteBackup = async () => {
    setExportingBackup(true);
    setBackupParseError('');
    try {
      const payload = await exportStoreBackup({
        includeSeedDefaults: backupIncludeSeed,
        includeReviews: backupIncludeReviews,
        includeOrdersAndTickets: isOwnerAdmin && backupIncludeOrders,
      });
      const jsonString = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
        now.getDate()
      )}-${pad(now.getHours())}${pad(now.getMinutes())}`;
      const filename = `zenova-mart-backup-${stamp}.json`;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      setLastBackupMeta({
        filename,
        sizeKb: Math.max(1, Math.round(blob.size / 1024)),
        exportedAt: payload.exportedAt,
        productsCount: payload.products.length,
        categoriesCount: payload.categories.length,
      });
      showToast('Full website backup downloaded!');
    } catch (err) {
      setRestoreError(
        err instanceof Error ? err.message : 'Failed to generate website backup.'
      );
    } finally {
      setExportingBackup(false);
    }
  };

  const handleSelectBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBackupParseError('');
    setRestoreError('');
    setRestoreResult(null);
    setRestoreConfirmed(false);
    setUploadedBackupName(file.name);

    try {
      if (file.size > 20 * 1024 * 1024) {
        throw new Error('Backup file is larger than 20 MB.');
      }
      const text = await file.text();
      const validated = parseAndValidateBackupFile(text);
      setParsedBackup(validated);
      showToast('Backup file verified and ready to restore.');
    } catch (err) {
      setParsedBackup(null);
      setBackupParseError(
        err instanceof Error ? err.message : 'Could not parse backup JSON file.'
      );
    }
  };

  const handleRunRestoreBackup = async () => {
    if (!parsedBackup) return;
    if (!restoreConfigOpt && !restoreCategoriesOpt && !restoreProductsOpt && !restoreReviewsOpt) {
      setRestoreError('Please select at least one section to restore.');
      return;
    }
    if (!restoreConfirmed) {
      setRestoreError('Please check the confirmation box before restoring.');
      return;
    }

    setRestoringBackup(true);
    setRestoreError('');
    setRestoreResult(null);
    setRestoreProgressMsg('Starting backup restore...');

    try {
      const result = await restoreStoreBackup(parsedBackup, {
        restoreConfig: restoreConfigOpt,
        restoreCategories: restoreCategoriesOpt,
        restoreProducts: restoreProductsOpt,
        restoreReviews: restoreReviewsOpt,
        replaceExistingCatalog: restoreReplaceMode,
        onProgress: (msg) => setRestoreProgressMsg(msg),
      });
      setRestoreResult(result);
      setRestoreConfirmed(false);
      showToast('Website backup restored successfully!');
    } catch (err) {
      setRestoreError(
        err instanceof Error ? err.message : 'Restore failed while updating Firestore.'
      );
    } finally {
      setRestoringBackup(false);
    }
  };

  useEffect(() => {
    if (!user || !isAdminUser) {
      setVaultToken('');
      setLockStatusLoaded(false);
      setLockConfigured(true);
      setCanConfigureLock(false);
      setLockConfirmInput('');
      return;
    }

    setLockEmailInput((prev) => prev || user.email || '');
    let cancelled = false;
    const checkLockStatus = async () => {
      setLockStatusLoaded(false);
      try {
        const data = await fetchAdminLockStatus(user, vaultToken);
        if (!cancelled) {
          setLockConfigured(data.lockConfigured);
          setCanConfigureLock(data.canConfigureLock);
          setEnvOverride(data.envOverride);
          if (!data.unlocked && vaultToken) {
            setVaultToken('');
          }
        }
      } catch {
        if (!cancelled) {
          setLockConfigured(true);
          setCanConfigureLock(false);
        }
      } finally {
        if (!cancelled) {
          setLockStatusLoaded(true);
        }
      }
    };

    void checkLockStatus();
    return () => {
      cancelled = true;
    };
  }, [user, isAdminUser]);

  // Automatic 30-minute inactivity lock for Admin Vault session (#09 MFA / Session Hygiene)
  useEffect(() => {
    if (!vaultToken) return;
    let idleTimer: number | undefined;
    const resetTimer = () => {
      if (idleTimer !== undefined) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        setVaultToken('');
        setLockPasswordInput('');
        setPendingChallenge(null);
        void logoutAdminVaultSession();
      }, 30 * 60 * 1000);
    };
    resetTimer();
    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'scroll'];
    for (const evt of events) {
      window.addEventListener(evt, resetTimer, { passive: true });
    }
    return () => {
      if (idleTimer !== undefined) window.clearTimeout(idleTimer);
      for (const evt of events) {
        window.removeEventListener(evt, resetTimer);
      }
    };
  }, [vaultToken]);

  useEffect(() => {
    if (!user || !isAdminUser || !vaultToken) return;
    if (!isOwnerAdmin) {
      setActiveTab((prev) =>
        prev === 'analytics' || prev === 'orders' || prev === 'complaints'
          ? 'inventory'
          : prev
      );
      return;
    }
    const unsubOrders = subscribeAllOrdersAdmin(
      (list) => {
        setOrders(list);
        setOrdersLoadError('');
      },
      (err) => {
        setOrdersLoadError(err.message || 'Unable to load orders from database.');
      }
    );
    const unsubEvents = subscribeAnalyticsEventsAdmin(setEvents);
    const unsubTickets = subscribeSupportTicketsAdmin(setTickets);
    const unsubTeam = subscribeTeamInvitesAdmin(setTeamInvites);
    return () => {
      unsubOrders();
      unsubEvents();
      unsubTickets();
      unsubTeam();
    };
  }, [user, isAdminUser, vaultToken, isOwnerAdmin]);

  const firestoreProducts = useMemo(
    () => products.filter((p) => !p.isSeedFallback),
    [products]
  );

  const missingSeedCount = useMemo(() => {
    const liveIds = new Set(firestoreProducts.map((p) => p.id));
    return INITIAL_SEED_PRODUCTS.filter((p) => !liveIds.has(p.id)).length;
  }, [firestoreProducts]);

  const missingCategoriesCount = useMemo(
    () => categories.filter((c) => c.isSeedFallback).length,
    [categories]
  );

  // Analytics Aggregations
  const analyticsSummary = useMemo(() => {
    const totalRevenue = orders
      .filter((o) => o.status !== 'Cancelled')
      .reduce((acc, o) => acc + o.totalPkr, 0);
    const pendingOrders = orders.filter((o) => o.status === 'Pending').length;
    const views = events.filter((e) => e.eventType === 'view').length;
    const cartAdds = events.filter((e) => e.eventType === 'cart_add').length;
    const whatsappClicks = events.filter((e) => e.eventType === 'whatsapp_click').length;
    const shareClicks = events.filter((e) => e.eventType === 'share_click').length;
    const codCheckouts = events.filter((e) => e.eventType === 'cod_checkout').length;
    const uniqueSessions = new Set(events.map((e) => e.sessionId)).size;
    const openTickets = tickets.filter((t) => t.status !== 'Resolved').length;

    return {
      totalRevenue,
      pendingOrders,
      views,
      cartAdds,
      whatsappClicks,
      shareClicks,
      codCheckouts,
      uniqueSessions,
      openTickets,
    };
  }, [orders, events, tickets]);

  const inventoryHealth = useMemo(() => {
    let lowOrOut = 0;
    let hiddenCount = 0;
    for (const p of firestoreProducts) {
      if (!p.isActive) hiddenCount += 1;
      const st =
        p.stockStatus ||
        (p.isAvailable === false || p.stock <= 0
          ? 'out_of_stock'
          : p.stock <= 10
          ? 'low_stock'
          : 'in_stock');
      if (st === 'out_of_stock' || st === 'low_stock' || p.stock <= 10) {
        lowOrOut += 1;
      }
    }
    return {
      lowOrOut,
      hiddenCount,
      liveCount: firestoreProducts.length - hiddenCount,
    };
  }, [firestoreProducts]);

  const availableInventoryColors = useMemo(() => {
    const map = new Map<string, string>();
    for (const preset of COMMON_COLOR_PRESETS) {
      map.set(preset.toLowerCase(), preset);
    }
    for (const p of firestoreProducts) {
      for (const c of p.colors || []) {
        const clean = c.trim();
        if (clean && !map.has(clean.toLowerCase())) {
          map.set(clean.toLowerCase(), clean);
        }
      }
    }
    return Array.from(map.values());
  }, [firestoreProducts]);

  const filteredInventory = useMemo(() => {
    return firestoreProducts.filter((p) => {
      const matchCat = invCategory === 'All' || p.category === invCategory;
      const matchColor =
        invColor === 'All' ||
        (p.colors || []).some(
          (c) => c.trim().toLowerCase() === invColor.trim().toLowerCase()
        );
      const rowStatus: StockStatus =
        p.stockStatus ||
        (p.isAvailable === false || p.stock <= 0
          ? 'out_of_stock'
          : p.stock <= 10
          ? 'low_stock'
          : 'in_stock');
      const matchStatus =
        invStatusFilter === 'All'
          ? true
          : invStatusFilter === 'hidden'
          ? !p.isActive
          : rowStatus === invStatusFilter;
      const q = invSearch.trim().toLowerCase();
      const displayPid = getDisplayProductId(p).toLowerCase();
      const matchSearch =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        displayPid.includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.colors || []).some((c) => c.toLowerCase().includes(q));
      return matchCat && matchColor && matchStatus && matchSearch;
    });
  }, [firestoreProducts, invCategory, invColor, invStatusFilter, invSearch]);

  const filteredCategories = useMemo(() => {
    const q = catSearch.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.subcategories.some((s) => s.name.toLowerCase().includes(q))
    );
  }, [categories, catSearch]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const matchStatus =
        orderStatusFilter === 'All' || o.status === orderStatusFilter;
      const q = orderSearch.trim().toLowerCase();
      const matchSearch =
        !q ||
        o.orderCode.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.phone.toLowerCase().includes(q) ||
        o.city.toLowerCase().includes(q) ||
        o.address.toLowerCase().includes(q) ||
        o.items.some((it) => it.title.toLowerCase().includes(q));
      return matchStatus && matchSearch;
    });
  }, [orders, orderStatusFilter, orderSearch]);

  const findMatchingCatalogProduct = (
    productId?: string,
    title?: string
  ): Product | undefined => {
    const pool = [...products, ...INITIAL_SEED_PRODUCTS];
    if (productId) {
      const byId = pool.find((p) => p.id === productId);
      if (byId) return byId;
      const bySku = pool.find(
        (p) =>
          (p.sku || '').toLowerCase() === productId.toLowerCase() ||
          getDisplayProductId(p).toLowerCase() === productId.toLowerCase()
      );
      if (bySku) return bySku;
    }
    const cleanTitle = (title || '').trim().toLowerCase();
    if (cleanTitle.length >= 3) {
      const exactTitle = pool.find((p) => p.title.trim().toLowerCase() === cleanTitle);
      if (exactTitle) return exactTitle;
      const prefix = cleanTitle.slice(0, 22);
      const partialTitle = pool.find(
        (p) =>
          p.title.toLowerCase().includes(prefix) ||
          cleanTitle.includes(p.title.trim().toLowerCase().slice(0, 22))
      );
      if (partialTitle) return partialTitle;
    }
    return undefined;
  };

  const resolveOrderItemPhoto = (it: Order['items'][number]): { primary: string; fallback: string } => {
    const prod = findMatchingCatalogProduct(it.productId, it.title);
    const catalogImg = prod
      ? (() => {
          const idx = resolveColorGalleryIndex(prod, it.color || '');
          const rawSlot = prod.gallery?.[idx] || prod.imageUrl || '';
          if (
            rawSlot.startsWith('data:image/svg+xml') &&
            prod.imageUrl &&
            !prod.imageUrl.startsWith('data:image/svg+xml')
          ) {
            return normalizeAdminImgSrc(prod.imageUrl);
          }
          return normalizeAdminImgSrc(rawSlot || prod.imageUrl);
        })()
      : '';
    const savedRaw = normalizeAdminImgSrc(it.imageUrl);
    const hasUsableSaved =
      savedRaw.length > 0 && !savedRaw.includes('/api/product-image/');
    if (hasUsableSaved) {
      return {
        primary: savedRaw,
        fallback: catalogImg || normalizeAdminImgSrc(prod?.imageUrl),
      };
    }
    return {
      primary: catalogImg,
      fallback: normalizeAdminImgSrc(prod?.imageUrl),
    };
  };

  const clearPendingChallenge = () => {
    setPendingChallenge(null);
    setLockError('');
    setAuthError('');
  };

  const handleSeedCatalog = async () => {
    setSeeding(true);
    try {
      const count = await seedStarterCatalog();
      if (count > 0) {
        showToast(`Synced ${count} video products into live Firestore inventory.`);
      } else {
        showToast('All video catalog products are already in live Firestore inventory.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to sync video catalog.');
    } finally {
      setSeeding(false);
    }
  };

  const handleSeedCategories = async () => {
    setSeedingCats(true);
    try {
      const count = await seedDefaultCategories();
      if (count > 0) {
        showToast(`Synced ${count} storefront categories into Firestore.`);
      } else {
        showToast('All default categories are already in Firestore.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to sync categories.');
    } finally {
      setSeedingCats(false);
    }
  };

  const handleBulkMultiImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 5);
    if (files.length === 0) return;
    setFormError('');
    setUploadingImg(true);
    try {
      const existingCount = newGallerySlots.length;
      const availableCount = Math.max(0, 5 - existingCount);
      const filesToProcess = files.slice(0, availableCount > 0 ? availableCount : 5);
      const compressed: string[] = [];
      for (let i = 0; i < filesToProcess.length; i += 1) {
        const targetRole = existingCount === 0 && i === 0 ? 'primary' : 'gallery';
        compressed.push(await compressProductImage(filesToProcess[i], 760, targetRole));
      }
      setNewGallerySlots((prev) =>
        (availableCount > 0 ? [...prev, ...compressed] : compressed).slice(0, 5)
      );
      showToast(`Added ${compressed.length} product photo(s).`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to process product photos.');
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  const handleSingleSlotUpload = async (
    slotIdx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError('');
    setUploadingImg(true);
    try {
      const role = slotIdx === 0 ? 'primary' : 'gallery';
      const compressed = await compressProductImage(file, 760, role);
      setNewGallerySlots((prev) => {
        const next = [...prev];
        if (slotIdx < next.length) {
          next[slotIdx] = compressed;
        } else {
          next.push(compressed);
        }
        return next.slice(0, 5);
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to process image.');
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  const handlePromoteSlotToCover = (slotIdx: number) => {
    if (slotIdx <= 0 || slotIdx >= newGallerySlots.length) return;
    setNewGallerySlots((prev) => {
      const copy = [...prev];
      const chosen = copy[slotIdx];
      copy.splice(slotIdx, 1);
      return [chosen, ...copy];
    });
    setNewColorImageIndexes((prev) => {
      const next: Record<string, number> = {};
      for (const [color, idx] of Object.entries(prev)) {
        if (idx === slotIdx) next[color] = 0;
        else if (idx < slotIdx) next[color] = idx + 1;
        else next[color] = idx;
      }
      return next;
    });
  };

  const handleRemoveGallerySlot = (slotIdx: number) => {
    setNewGallerySlots((prev) => prev.filter((_, idx) => idx !== slotIdx));
    setNewColorImageIndexes((prev) => {
      const next: Record<string, number> = {};
      for (const [color, idx] of Object.entries(prev)) {
        if (idx === slotIdx) continue;
        next[color] = idx > slotIdx ? idx - 1 : idx;
      }
      return next;
    });
  };

  const setColorMappingEntry = (
    setMap: React.Dispatch<React.SetStateAction<Record<string, number>>>,
    colorName: string,
    slotIdx: number
  ) => {
    const clean = colorName.trim();
    if (!clean) return;
    setMap((prev) => {
      const next: Record<string, number> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (k.trim().toLowerCase() !== clean.toLowerCase()) {
          next[k] = v;
        }
      }
      next[clean] = slotIdx;
      return next;
    });
  };

  const toggleColorToken = (
    csv: string,
    setCsv: React.Dispatch<React.SetStateAction<string>>,
    colorName: string,
    setMap?: React.Dispatch<React.SetStateAction<Record<string, number>>>
  ) => {
    const existing = parseColorsCsv(csv);
    const hasColor = existing.some(
      (c) => c.toLowerCase() === colorName.toLowerCase()
    );
    const next = hasColor
      ? existing.filter((c) => c.toLowerCase() !== colorName.toLowerCase())
      : [...existing, colorName].slice(0, 12);
    setCsv(next.join(', '));
    if (hasColor && setMap) {
      setMap((prev) => {
        const cleaned: Record<string, number> = {};
        for (const [k, v] of Object.entries(prev)) {
          if (k.trim().toLowerCase() !== colorName.toLowerCase()) {
            cleaned[k] = v;
          }
        }
        return cleaned;
      });
    }
  };

  const addCustomColorsToCsv = (
    customRaw: string,
    setCustomRaw: React.Dispatch<React.SetStateAction<string>>,
    csv: string,
    setCsv: React.Dispatch<React.SetStateAction<string>>
  ) => {
    const incoming = parseColorsCsv(customRaw);
    if (incoming.length === 0) return;
    const existing = parseColorsCsv(csv);
    const seen = new Set(existing.map((c) => c.toLowerCase()));
    const merged = [...existing];
    for (const token of incoming) {
      if (!seen.has(token.toLowerCase()) && merged.length < 12) {
        seen.add(token.toLowerCase());
        merged.push(token);
      }
    }
    setCsv(merged.join(', '));
    setCustomRaw('');
  };

  const assignSlotColorInNew = (slotIdx: number, colorName: string) => {
    const clean = colorName.trim();
    setNewColorImageIndexes((prev) => {
      const next: Record<string, number> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (
          v !== slotIdx &&
          (!clean || k.trim().toLowerCase() !== clean.toLowerCase())
        ) {
          next[k] = v;
        }
      }
      if (clean) {
        next[clean] = slotIdx;
      }
      return next;
    });
    if (clean) {
      setNewColors((prev) => {
        const list = parseColorsCsv(prev);
        if (list.some((c) => c.toLowerCase() === clean.toLowerCase())) {
          return prev;
        }
        return [...list, clean].slice(0, 12).join(', ');
      });
    }
  };

  const handleEditBulkMultiImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 5);
    if (files.length === 0) return;
    setFormError('');
    setUploadingEditImg(true);
    try {
      const existingCount = editGallerySlots.length;
      const availableCount = Math.max(0, 5 - existingCount);
      const filesToProcess = files.slice(0, availableCount > 0 ? availableCount : 5);
      const compressed: string[] = [];
      for (let i = 0; i < filesToProcess.length; i += 1) {
        const targetRole = existingCount === 0 && i === 0 ? 'primary' : 'gallery';
        compressed.push(await compressProductImage(filesToProcess[i], 760, targetRole));
      }
      setEditGallerySlots((prev) =>
        (availableCount > 0 ? [...prev, ...compressed] : compressed).slice(0, 5)
      );
      showToast(`Added ${compressed.length} product photo(s) to draft.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to process product photos.');
    } finally {
      setUploadingEditImg(false);
      e.target.value = '';
    }
  };

  const handleEditSingleSlotUpload = async (
    slotIdx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError('');
    setUploadingEditImg(true);
    try {
      const role = slotIdx === 0 ? 'primary' : 'gallery';
      const compressed = await compressProductImage(file, 760, role);
      setEditGallerySlots((prev) => {
        const next = [...prev];
        if (slotIdx < next.length) {
          next[slotIdx] = compressed;
        } else {
          next.push(compressed);
        }
        return next.slice(0, 5);
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to process image.');
    } finally {
      setUploadingEditImg(false);
      e.target.value = '';
    }
  };

  const handleEditPromoteSlotToCover = (slotIdx: number) => {
    if (slotIdx <= 0 || slotIdx >= editGallerySlots.length) return;
    setEditGallerySlots((prev) => {
      const copy = [...prev];
      const chosen = copy[slotIdx];
      copy.splice(slotIdx, 1);
      return [chosen, ...copy];
    });
    setEditColorImageIndexes((prev) => {
      const next: Record<string, number> = {};
      for (const [color, idx] of Object.entries(prev)) {
        if (idx === slotIdx) next[color] = 0;
        else if (idx < slotIdx) next[color] = idx + 1;
        else next[color] = idx;
      }
      return next;
    });
  };

  const handleEditRemoveGallerySlot = (slotIdx: number) => {
    if (editGallerySlots.length <= 1) {
      setFormError('At least 1 main product photo is required.');
      return;
    }
    setEditGallerySlots((prev) => prev.filter((_, idx) => idx !== slotIdx));
    setEditColorImageIndexes((prev) => {
      const next: Record<string, number> = {};
      for (const [color, idx] of Object.entries(prev)) {
        if (idx === slotIdx) continue;
        next[color] = idx > slotIdx ? idx - 1 : idx;
      }
      return next;
    });
  };

  const assignSlotColorInEdit = (slotIdx: number, colorName: string) => {
    const clean = colorName.trim();
    setEditColorImageIndexes((prev) => {
      const next: Record<string, number> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (
          v !== slotIdx &&
          (!clean || k.trim().toLowerCase() !== clean.toLowerCase())
        ) {
          next[k] = v;
        }
      }
      if (clean) {
        next[clean] = slotIdx;
      }
      return next;
    });
    if (clean) {
      setEditColors((prev) => {
        const list = parseColorsCsv(prev);
        if (list.some((c) => c.toLowerCase() === clean.toLowerCase())) {
          return prev;
        }
        return [...list, clean].slice(0, 12).join(', ');
      });
    }
  };

  const handleDuplicateProductAsNew = (p: Product) => {
    setEditingProduct(null);
    setNewTitle(`${p.title} (Multi-Photo Edition)`.slice(0, 180));
    setNewBrand(p.brand);
    setNewSku(p.sku ? `${p.sku}-V2` : '');
    setNewCategory(p.category);
    setNewSubcategory(p.subcategory);
    setNewPrice(String(p.pricePkr));
    setNewOrigPrice(String(p.originalPricePkr));
    setNewStock(String(Math.max(10, p.stock)));
    setNewStockStatus(p.stockStatus || 'in_stock');
    setNewIsAvailable(true);
    setNewColors((p.colors || ['Standard']).join(', '));
    setNewColorImageIndexes({});
    setNewBadge(p.badgeText || 'Hot Deal');
    setNewDesc(p.description);
    setNewGallerySlots([]);
    setFormError('');
    setShowAddModal(true);
  };

  const handleSaveCmsConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setCmsError('');
    setSavingCms(true);
    try {
      await saveStoreConfig(cmsDraft);
      showToast('Live website branding, hero & WhatsApp settings published!');
    } catch (err) {
      setCmsError(err instanceof Error ? err.message : 'Failed to save website settings.');
    } finally {
      setSavingCms(false);
    }
  };

  const handleHeroBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCmsError('');
    setUploadingHeroImg(true);
    try {
      const compressed = await compressProductImage(file, 960, 'primary');
      setCmsDraft((prev) => ({ ...prev, heroBannerImage: compressed }));
    } catch (err) {
      setCmsError(err instanceof Error ? err.message : 'Failed to process hero banner image.');
    } finally {
      setUploadingHeroImg(false);
      e.target.value = '';
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCmsError('');
    setUploadingLogo(true);
    try {
      const compressed = await compressLogoImage(file);
      setCmsDraft((prev) => ({ ...prev, logoUrl: compressed }));
      showToast('Logo uploaded to draft. Click "Save & Publish" to update live website.');
    } catch (err) {
      setCmsError(err instanceof Error ? err.message : 'Failed to process website logo.');
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleOgImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCmsError('');
    setUploadingOgImage(true);
    try {
      const compressed = await compressProductImage(file, 960, 'primary');
      setCmsDraft((prev) => ({ ...prev, ogImageUrl: compressed }));
      showToast('OG social share image uploaded to draft. Click "Save & Publish" to go live.');
    } catch (err) {
      setCmsError(err instanceof Error ? err.message : 'Failed to process OpenGraph share image.');
    } finally {
      setUploadingOgImage(false);
      e.target.value = '';
    }
  };

  const handleResetSeoDefaults = () => {
    setCmsDraft((prev) => ({
      ...prev,
      seoTitle: DEFAULT_STORE_CONFIG.seoTitle,
      seoDescription: DEFAULT_STORE_CONFIG.seoDescription,
      seoKeywords: DEFAULT_STORE_CONFIG.seoKeywords,
      ogSiteName: DEFAULT_STORE_CONFIG.ogSiteName,
      ogTitle: DEFAULT_STORE_CONFIG.ogTitle,
      ogDescription: DEFAULT_STORE_CONFIG.ogDescription,
      ogImageUrl: DEFAULT_STORE_CONFIG.ogImageUrl,
      seoCanonicalUrl: DEFAULT_STORE_CONFIG.seoCanonicalUrl,
      seoRobots: DEFAULT_STORE_CONFIG.seoRobots,
    }));
    showToast('SEO & OpenGraph fields reset to defaults. Click Save & Publish to apply.');
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanGallery = newGallerySlots.filter(Boolean).slice(0, 5);
    const primaryImg = cleanGallery[0];
    if (!primaryImg) {
      setFormError('Please upload at least 1 main cover photo (up to 5 photos supported).');
      return;
    }
    if (newTitle.trim().length < 2 || newDesc.trim().length < 5) {
      setFormError('Please provide a valid product title and description.');
      return;
    }

    const priceNum = Math.max(1, Number(newPrice) || 0);
    const origNum = Math.max(priceNum, Number(newOrigPrice) || priceNum);
    const discount = origNum > priceNum ? Math.round(((origNum - priceNum) / origNum) * 100) : 0;
    const stockNum =
      newStockStatus === 'out_of_stock' ? 0 : Math.max(0, Number(newStock) || 0);

    const parsedColors = parseColorsCsv(newColors);
    const cleanedMap = sanitizeColorImageIndexes(
      parsedColors,
      newColorImageIndexes,
      cleanGallery.length
    );

    setSavingProduct(true);
    try {
      await createProduct({
        title: newTitle,
        brand: newBrand,
        sku: newSku.trim() || undefined,
        category: newCategory,
        subcategory: newSubcategory,
        description: newDesc,
        pricePkr: priceNum,
        originalPricePkr: origNum,
        discountPercent: discount,
        stock: stockNum,
        stockStatus: newStockStatus,
        isAvailable: newStockStatus === 'out_of_stock' ? false : newIsAvailable,
        soldCount: 0,
        rating: 5.0,
        reviewCount: 1,
        imageUrl: primaryImg,
        gallery: cleanGallery,
        colors: parsedColors,
        ...(Object.keys(cleanedMap).length > 0
          ? { colorImageIndexes: cleanedMap }
          : {}),
        specs: {
          Payment: 'Cash on Delivery Nationwide',
          ImageProtection: 'Locked & Immutable',
        },
        badgeText: newBadge,
        isActive: true,
      });

      setShowAddModal(false);
      setNewTitle('');
      setNewSku('');
      setNewDesc('');
      setNewStock('50');
      setNewStockStatus('in_stock');
      setNewIsAvailable(true);
      setNewGallerySlots([]);
      setNewColorImageIndexes({});
      setNewCustomColor('');
      showToast(
        `Product published with ${cleanGallery.length} gallery photo${
          cleanGallery.length > 1 ? 's' : ''
        } (editable anytime).`
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to publish product.');
    } finally {
      setSavingProduct(false);
    }
  };

  const openEditModal = (p: Product) => {
    const derivedStatus: StockStatus =
      p.stockStatus ||
      (p.isAvailable === false || p.stock <= 0
        ? 'out_of_stock'
        : p.stock <= 10
        ? 'low_stock'
        : 'in_stock');
    const initialGallery =
      p.gallery && p.gallery.length > 0
        ? p.gallery.filter(Boolean).slice(0, 5)
        : [p.imageUrl];
    setEditingProduct(p);
    setEditTitle(p.title);
    setEditBrand(p.brand);
    setEditSku(p.sku || '');
    setEditCategory(p.category);
    setEditSubcategory(p.subcategory);
    setEditPrice(String(p.pricePkr));
    setEditOrigPrice(String(p.originalPricePkr));
    setEditStock(String(p.stock));
    setEditStockStatus(derivedStatus);
    setEditIsAvailable(p.isAvailable !== false && derivedStatus !== 'out_of_stock');
    setEditColors((p.colors || []).join(', '));
    setEditCustomColor('');
    setEditColorImageIndexes(p.colorImageIndexes ? { ...p.colorImageIndexes } : {});
    setEditGallerySlots(initialGallery.length > 0 ? initialGallery : [p.imageUrl]);
    setEditBadge(p.badgeText || '');
    setEditDesc(p.description);
    setEditActive(p.isActive);
    setFormError('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;

    const cleanGallery = editGallerySlots.filter(Boolean).slice(0, 5);
    if (cleanGallery.length === 0) {
      setFormError('Please keep or upload at least 1 main cover photo.');
      return;
    }

    const priceNum = Math.max(1, Number(editPrice) || 1);
    const origNum = Math.max(priceNum, Number(editOrigPrice) || priceNum);
    const discount = origNum > priceNum ? Math.round(((origNum - priceNum) / origNum) * 100) : 0;
    const stockNum =
      editStockStatus === 'out_of_stock' ? 0 : Math.max(0, Number(editStock) || 0);
    const parsedColors = parseColorsCsv(editColors);
    const cleanedMap = sanitizeColorImageIndexes(
      parsedColors,
      editColorImageIndexes,
      cleanGallery.length
    );

    setSavingProduct(true);
    try {
      await updateProductDetails(editingProduct, {
        title: editTitle,
        brand: editBrand,
        sku: editSku.trim(),
        category: editCategory,
        subcategory: editSubcategory,
        description: editDesc,
        pricePkr: priceNum,
        originalPricePkr: origNum,
        discountPercent: discount,
        stock: stockNum,
        stockStatus: editStockStatus,
        isAvailable: editStockStatus === 'out_of_stock' ? false : editIsAvailable,
        imageUrl: cleanGallery[0],
        gallery: cleanGallery,
        colors: parsedColors,
        colorImageIndexes: cleanedMap,
        badgeText: editBadge,
        isActive: editActive,
      });
      setEditingProduct(null);
      showToast(
        `Saved ${cleanGallery.length} photo${cleanGallery.length > 1 ? 's' : ''}, color links & product details.`
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to update product.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleInlineStockStatusChange = async (
    p: Product,
    nextStatus: StockStatus,
    nextAvailable?: boolean
  ) => {
    const resolvedAvail =
      nextAvailable !== undefined
        ? nextAvailable
        : nextStatus !== 'out_of_stock';
    setUpdatingStockId(p.id);
    try {
      await updateProductStockStatus(p, nextStatus, resolvedAvail);
      const label =
        STOCK_STATUS_OPTIONS.find((o) => o.value === nextStatus)?.label || nextStatus;
      showToast(
        `"${p.title.slice(0, 32)}..." marked ${label} (${resolvedAvail ? 'Available' : 'Unavailable'}).`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update stock status.');
    } finally {
      setUpdatingStockId(null);
    }
  };

  // --- Admin Vault Lock & Team Handlers (Gmail + Password First) ---
  const handleSetupVaultLock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setLockError('');

    if (lockPasswordInput.length < 6) {
      setLockError('Lock password must be at least 6 characters.');
      return;
    }
    if (lockPasswordInput !== lockConfirmInput) {
      setLockError('Passwords do not match.');
      return;
    }

    setLockLoading(true);
    try {
      const result = await setupInitialAdminLock(
        user,
        lockEmailInput.trim(),
        lockPasswordInput
      );
      setVaultToken(result.vaultToken);
      setLockConfigured(true);
      setLockPasswordInput('');
      setLockConfirmInput('');
      setPendingChallenge(null);
      showToast('Admin Panel Vault Lock activated & unlocked.');
    } catch (err) {
      setLockError(err instanceof Error ? err.message : 'Failed to configure lock.');
    } finally {
      setLockLoading(false);
    }
  };

  const handleUnifiedAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLockError('');
    setLockAuthError(null);
    setAuthError('');

    const now = Date.now();
    if (loginCooldownUntil > now) {
      const waitSec = Math.ceil((loginCooldownUntil - now) / 1000);
      setLockError(`Too many login attempts. Please wait ${waitSec}s before trying again.`);
      return;
    }

    const cleanEmail = lockEmailInput.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setLockError('Please enter your authorized Gmail address.');
      return;
    }
    if (!lockPasswordInput || lockPasswordInput.length < 6) {
      setLockError('Please enter your Admin / Team Password (min 6 characters).');
      return;
    }

    setLockLoading(true);
    try {
      // Fast path if already signed in & verified with this exact Gmail
      if (user && isAdminUser && user.email?.toLowerCase() === cleanEmail && user.emailVerified) {
        const ver = await verifyAdminVaultPassword(user, cleanEmail, lockPasswordInput);
        if (ver.needsSetup) {
          setLockConfigured(false);
          setCanConfigureLock(true);
          setPendingChallenge(null);
          return;
        }
        if (!ver.vaultToken) {
          throw new Error('Incorrect Gmail or password.');
        }
        setVaultToken(ver.vaultToken);
        setLockPasswordInput('');
        setPendingChallenge(null);
        setFailedLoginCount(0);
        setLoginCooldownUntil(0);
        showToast('Admin Panel unlocked.');
        return;
      }

      // Credential-first check BEFORE allowing any Google verification
      const credResult = await checkAdminLoginCredentials(cleanEmail, lockPasswordInput);
      setPendingChallenge({
        mode: credResult.mode,
        email: cleanEmail,
        password: lockPasswordInput,
        preAuthToken: credResult.preAuthToken,
        role: credResult.role,
      });
      setFailedLoginCount(0);
    } catch (err) {
      const nextFails = failedLoginCount + 1;
      setFailedLoginCount(nextFails);
      if (nextFails >= 5) {
        setLoginCooldownUntil(Date.now() + 30 * 1000);
      }
      setLockError(err instanceof Error ? err.message : 'Login verification failed.');
    } finally {
      setLockLoading(false);
    }
  };

  const handleConfirmAuthorizedGmail = async () => {
    if (!pendingChallenge) return;
    setLockError('');
    setLockAuthError(null);
    setAuthError('');
    setLockLoading(true);

    try {
      googleProvider.setCustomParameters({
        login_hint: pendingChallenge.email,
        prompt: 'select_account',
      });
      const cred = await signInWithPopup(auth, googleProvider);
      const signedEmail = (cred.user.email || '').trim().toLowerCase();

      if (!cred.user.emailVerified) {
        await signOut(auth);
        setPendingChallenge(null);
        throw new Error('Verified Google email is required to pass 2-step Admin MFA verification.');
      }

      if (signedEmail !== pendingChallenge.email) {
        await signOut(auth);
        setPendingChallenge(null);
        throw new Error(
          `Gmail mismatch (${signedEmail || 'unknown'}). Sign-in must match ${pendingChallenge.email}.`
        );
      }

      if (pendingChallenge.mode === 'verified_preauth' && pendingChallenge.preAuthToken) {
        try {
          const ex = await exchangeAdminPreAuth(cred.user, pendingChallenge.preAuthToken);
          setVaultToken(ex.vaultToken);
          setLockPasswordInput('');
          setPendingChallenge(null);
          setFailedLoginCount(0);
          setLoginCooldownUntil(0);
          showToast('Admin Panel unlocked.');
          return;
        } catch (exErr) {
          await signOut(auth);
          setPendingChallenge(null);
          throw exErr;
        }
      }

      // Cold-start or static fallback gmail_challenge -> validate typed password against server/Firestore
      const ver = await verifyAdminVaultPassword(
        cred.user,
        pendingChallenge.email,
        pendingChallenge.password
      );
      if (ver.needsSetup && signedEmail === ADMIN_EMAIL.toLowerCase()) {
        setLockConfigured(false);
        setCanConfigureLock(true);
        setPendingChallenge(null);
        return;
      }
      if (!ver.vaultToken) {
        await signOut(auth);
        setPendingChallenge(null);
        throw new Error('Incorrect Gmail or team login password.');
      }

      setVaultToken(ver.vaultToken);
      setLockPasswordInput('');
      setPendingChallenge(null);
      setFailedLoginCount(0);
      setLoginCooldownUntil(0);
      showToast('Admin Panel unlocked.');
    } catch (err) {
      const parsed = parseFirebaseAuthError(err, 'Gmail confirmation failed.');
      if (parsed.isUnauthorizedDomain) {
        setLockAuthError(parsed);
      } else {
        setLockError(parsed.message);
      }
    } finally {
      setLockLoading(false);
    }
  };

  const handleLockPanelNow = () => {
    setVaultToken('');
    setLockPasswordInput('');
    setPendingChallenge(null);
    setLockError('');
    setLockAuthError(null);
    void logoutAdminVaultSession();
  };

  const handleChangeVaultPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !vaultToken) return;
    setPasswordErr('');
    setPasswordMsg('');

    if (nextLockPass.length < 6) {
      setPasswordErr('New password must be at least 6 characters.');
      return;
    }
    if (nextLockPass !== confirmNextLockPass) {
      setPasswordErr('New passwords do not match.');
      return;
    }

    setChangingPassword(true);
    try {
      const res = await changeAdminVaultPassword(
        user,
        vaultToken,
        currentLockPass,
        nextLockPass
      );
      setVaultToken(res.vaultToken);
      setCurrentLockPass('');
      setNextLockPass('');
      setConfirmNextLockPass('');
      setPasswordMsg('Admin Panel password updated cleanly.');
      showToast('Admin Lock password changed.');
    } catch (err) {
      setPasswordErr(err instanceof Error ? err.message : 'Failed to change password.');
    } finally {
      setChangingPassword(false);
    }
  };

  const handleAttachTeamMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !vaultToken) return;
    setTeamError('');
    if (inviteName.trim().length < 2) {
      setTeamError('Please enter team member name (at least 2 characters).');
      return;
    }
    if (!inviteEmail.trim().includes('@')) {
      setTeamError('Please enter a valid Gmail address.');
      return;
    }
    if (invitePassword.length < 6) {
      setTeamError('Assign a login password of at least 6 characters.');
      return;
    }
    setSavingTeam(true);
    try {
      const cleanEmail = inviteEmail.trim().toLowerCase();
      await upsertTeamMemberCredentials(user, vaultToken, {
        name: inviteName.trim(),
        email: cleanEmail,
        role: inviteRole,
        status: 'Active',
        password: invitePassword,
      });
      showToast(`Added ${cleanEmail} as ${inviteRole} with password.`);
      setInviteName('');
      setInviteEmail('');
      setInvitePassword('');
      setInviteRole('Manager');
    } catch (err) {
      setTeamError(err instanceof Error ? err.message : 'Could not attach team member.');
    } finally {
      setSavingTeam(false);
    }
  };

  const handleResetMemberPassword = async (inv: TeamMemberInvite) => {
    if (!user || !vaultToken) return;
    setTeamError('');
    if (resetPassValue.length < 6) {
      setTeamError('Team member password must be at least 6 characters.');
      return;
    }
    setSavingTeam(true);
    try {
      await upsertTeamMemberCredentials(user, vaultToken, {
        name: inv.name,
        email: inv.email,
        role: inv.role,
        status: inv.status,
        password: resetPassValue,
      });
      setResetPassTargetId(null);
      setResetPassValue('');
      showToast(`Updated login password for ${inv.email}.`);
    } catch (err) {
      setTeamError(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setSavingTeam(false);
    }
  };

  const handleUpdateMemberRoleOrStatus = async (
    inv: TeamMemberInvite,
    updates: { role?: AdminRole; status?: 'Active' | 'Suspended' }
  ) => {
    try {
      await updateTeamMemberRoleOrStatus(inv, updates);
      if (user && vaultToken) {
        void upsertTeamMemberCredentials(user, vaultToken, {
          name: inv.name,
          email: inv.email,
          role: updates.role || inv.role,
          status: updates.status || inv.status,
        }).catch(() => {});
      }
      showToast(
        updates.role
          ? `Updated ${inv.name} role to ${updates.role}.`
          : `${inv.name} set to ${updates.status}.`
      );
    } catch (err) {
      setTeamError(err instanceof Error ? err.message : 'Failed to update team member.');
    }
  };

  const handleRemoveTeamMember = async (inv: TeamMemberInvite) => {
    try {
      await removeTeamMember(inv);
      if (user && vaultToken) {
        void notifyRemoveTeamMemberCache(user, vaultToken, inv.email);
      }
      showToast(`Removed ${inv.email} from team.`);
    } catch (err) {
      setTeamError(err instanceof Error ? err.message : 'Failed to remove team member.');
    }
  };

  // --- Category Image Upload Handlers ---
  const handleNewCatImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCatError('');
    try {
      const compressed = await compressCategoryImage(file);
      setNewCatImage(compressed);
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Failed to process category image.');
    }
  };

  const handleNewCatFirstSubImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCatError('');
    try {
      const compressed = await compressSubcategoryImage(file);
      setNewCatFirstSubImage(compressed);
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Failed to process subcategory image.');
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setCatError('');
    if (newCatName.trim().length < 2) {
      setCatError('Please enter a category name (at least 2 characters).');
      return;
    }
    const resolvedCategoryImg = newCatImage || getCategoryDefaultImage(newCatName.trim());
    setSavingCat(true);
    try {
      const subList = newCatFirstSub.trim()
        ? [
            {
              name: newCatFirstSub.trim(),
              accent: '#FB7701',
              imageUrl:
                newCatFirstSubImage ||
                newCatImage ||
                getCategoryDefaultImage(`${newCatFirstSub.trim()} ${newCatName.trim()}`),
              imageLocked: Boolean(newCatFirstSubImage),
            },
          ]
        : [
            {
              name: `All ${newCatName.trim()}`,
              accent: '#FB7701',
              imageUrl: resolvedCategoryImg,
              imageLocked: Boolean(newCatImage),
            },
          ];

      await createCategoryRecord({
        name: newCatName.trim(),
        imageUrl: newCatImage || undefined,
        subcategories: subList,
        sortOrder: categories.length,
      });

      setShowAddCatModal(false);
      setNewCatName('');
      setNewCatImage('');
      setNewCatFirstSub('');
      setNewCatFirstSubImage('');
      showToast('Category added with category-wise image.');
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Failed to create category.');
    } finally {
      setSavingCat(false);
    }
  };

  const handleExistingCategoryImageUpload = async (
    cat: CategoryGroup,
    idx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const catKey = cat.id || cat.name;
    setUploadingCatId(catKey);
    try {
      const compressed = await compressCategoryImage(file);
      await uploadCategoryCoverImageAndLock(cat, compressed, idx);
      showToast(`Updated photo for "${cat.name}".`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to upload category image.');
    } finally {
      setUploadingCatId(null);
      e.target.value = '';
    }
  };

  const handleExistingSubcategoryImageUpload = async (
    cat: CategoryGroup,
    catIdx: number,
    subName: string,
    accent: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const key = `${cat.id || cat.name}:${subName}`;
    setUploadingCatId(key);
    try {
      const compressed = await compressSubcategoryImage(file);
      await addOrUpdateSubcategoryImage(
        cat,
        {
          name: subName,
          accent,
          imageUrl: compressed,
          imageLocked: false,
        },
        catIdx
      );
      showToast(`Updated photo for "${subName}".`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to upload subcategory image.');
    } finally {
      setUploadingCatId(null);
      e.target.value = '';
    }
  };

  const handleQuickTabImageUpload = async (
    tabLabel: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingQuickTab(tabLabel);
    try {
      const compressed = await compressSubcategoryImage(file);
      const nextConfig: StoreConfig = {
        ...cmsDraft,
        quickTabImages: {
          ...(cmsDraft.quickTabImages || {}),
          [tabLabel]: compressed,
        },
      };
      setCmsDraft(nextConfig);
      await saveStoreConfig(nextConfig);
      showToast(`Updated homepage photo for "${tabLabel}".`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to upload homepage filter photo.');
    } finally {
      setUploadingQuickTab(null);
      e.target.value = '';
    }
  };

  const handleResetQuickTabImage = async (tabLabel: string) => {
    setUploadingQuickTab(tabLabel);
    try {
      const nextImages = { ...(cmsDraft.quickTabImages || {}) };
      delete nextImages[tabLabel];
      const nextConfig: StoreConfig = {
        ...cmsDraft,
        quickTabImages: nextImages,
      };
      setCmsDraft(nextConfig);
      await saveStoreConfig(nextConfig);
      showToast(`Reset photo for "${tabLabel}" to default.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to reset filter photo.');
    } finally {
      setUploadingQuickTab(null);
    }
  };

  const handleSaveCodShippingPolicy = async (override?: Partial<StoreConfig>) => {
    setSavingCodPolicy(true);
    try {
      const mergedDraft: StoreConfig = {
        ...cmsDraft,
        ...override,
      };
      const freeEnabled = Boolean(mergedDraft.freeShippingEnabled);
      const cleanFee = Math.max(0, Math.round(Number(mergedDraft.deliveryFeePkr ?? 0)));
      const normalizedConfig: StoreConfig = {
        ...mergedDraft,
        codEnabled: true,
        freeShippingEnabled: freeEnabled,
        deliveryFeePkr: !freeEnabled && cleanFee === 0 ? 250 : cleanFee,
        freeDeliveryThresholdPkr: freeEnabled
          ? Math.max(0, Math.round(Number(mergedDraft.freeDeliveryThresholdPkr ?? 0)))
          : 0,
        shippingBarTitle: !freeEnabled
          ? 'Cash on Delivery Nationwide'
          : mergedDraft.shippingBarTitle || 'Free shipping on all orders',
      };
      setCmsDraft(normalizedConfig);
      await saveStoreConfig(normalizedConfig);
      showToast(
        normalizedConfig.freeShippingEnabled
          ? 'Updated delivery policy to Free Shipping.'
          : `Saved: Cash on Delivery Only (Rs.${normalizedConfig.deliveryFeePkr} delivery — No Free Shipping).`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save COD delivery policy.');
    } finally {
      setSavingCodPolicy(false);
    }
  };

  const handleAddSubcategory = async (cat: CategoryGroup, catIdx: number) => {
    const catKey = cat.id || cat.name;
    const rawName = (subInputs[catKey] || '').trim();
    if (rawName.length < 2) return;
    setUploadingCatId(catKey);
    try {
      await addOrUpdateSubcategoryImage(
        cat,
        {
          name: rawName,
          accent: '#FB7701',
          imageUrl: cat.imageUrl,
          imageLocked: false,
        },
        catIdx
      );
      setSubInputs((prev) => ({ ...prev, [catKey]: '' }));
      showToast(`Added subcategory "${rawName}" to ${cat.name}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add subcategory.');
    } finally {
      setUploadingCatId(null);
    }
  };

  const openEditCategoryModal = (cat: CategoryGroup, idx: number) => {
    setEditingCategory(cat);
    setEditingCatIdx(idx);
    setSelectedEditCatKey(cat.id || cat.name);
    setEditCatName(cat.name);
    setEditCatSortOrder(String(cat.sortOrder ?? idx));
    setEditCatNewImage('');
    setEditCatSubs(cat.subcategories.map((s) => ({ ...s })));
    setEditNewSubName('');
    setEditNewSubImage('');
    setCatError('');
  };

  const handleEditSelectedCategory = () => {
    const idx = categories.findIndex(
      (c) => (c.id || c.name) === selectedEditCatKey
    );
    const targetIdx = idx >= 0 ? idx : 0;
    const target = categories[targetIdx];
    if (target) {
      openEditCategoryModal(target, targetIdx);
    }
  };

  const handleEditCatCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCatError('');
    try {
      const compressed = await compressCategoryImage(file);
      setEditCatNewImage(compressed);
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Failed to process image.');
    }
  };

  const handleEditSubRowImageUpload = async (
    subIdx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCatError('');
    try {
      const compressed = await compressSubcategoryImage(file);
      setEditCatSubs((prev) =>
        prev.map((s, idx) =>
          idx === subIdx ? { ...s, imageUrl: compressed, imageLocked: true } : s
        )
      );
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Failed to process image.');
    }
  };

  const handleEditNewSubImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCatError('');
    try {
      const compressed = await compressSubcategoryImage(file);
      setEditNewSubImage(compressed);
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Failed to process image.');
    }
  };

  const handleAddSubToEditList = () => {
    const trimmed = editNewSubName.trim();
    if (trimmed.length < 2) {
      setCatError('Subcategory name must be at least 2 characters.');
      return;
    }
    if (editCatSubs.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())) {
      setCatError('A subcategory with this name already exists in this category.');
      return;
    }
    setCatError('');
    setEditCatSubs((prev) => [
      ...prev,
      {
        name: trimmed,
        accent: '#FB7701',
        imageUrl: editNewSubImage || editCatNewImage || editingCategory?.imageUrl,
        imageLocked: Boolean(editNewSubImage),
      },
    ]);
    setEditNewSubName('');
    setEditNewSubImage('');
  };

  const handleSaveCategoryEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    setCatError('');
    if (editCatName.trim().length < 2) {
      setCatError('Category name must be at least 2 characters.');
      return;
    }
    setSavingCat(true);
    try {
      await updateCategoryDetails(
        editingCategory,
        {
          name: editCatName.trim(),
          sortOrder: Number(editCatSortOrder) || 0,
          subcategories: editCatSubs,
          ...(editCatNewImage ? { newImageUrl: editCatNewImage } : {}),
        },
        editingCatIdx
      );
      setEditingCategory(null);
      showToast(`Category "${editCatName.trim()}" updated successfully.`);
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Failed to update category.');
    } finally {
      setSavingCat(false);
    }
  };

  // --- Admin Auth & Vault Gate (Gmail + Password Required; Direct Google Login Disabled) ---
  if (!user || !isAdminUser || !vaultToken) {
    const showInitialSetup =
      Boolean(user && isAdminUser && lockStatusLoaded && !lockConfigured && canConfigureLock);

    return (
      <div className="min-h-screen bg-[#F6F6F6] flex flex-col items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-neutral-200 rounded-2xl p-7 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-[#111111] text-white flex items-center justify-center">
                <Lock className="w-4 h-4 text-[#FB7701]" />
              </div>
              <div>
                <h1 className="text-base font-bold text-neutral-900">
                  Zenova Seller Central Login
                </h1>
                <p className="text-xs text-neutral-500">
                  Gmail & Password Protected Access
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onBackToStore}
              className="text-xs font-semibold text-neutral-600 hover:text-neutral-900 inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Storefront
            </button>
          </div>

          {user && isAdminUser && !lockStatusLoaded ? (
            <div className="py-8 text-center text-xs text-neutral-500">
              Verifying security lock status...
            </div>
          ) : showInitialSetup ? (
            <form onSubmit={handleSetupVaultLock} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-[#FB7701]" />
                  First-Time Owner Password Setup
                </p>
                <p className="text-amber-900 leading-relaxed">
                  Create your Admin Panel password below. Going forward, both you and added team
                  members (CEO, Manager, Admin, Staff) will log in with Gmail and Password.
                </p>
              </div>

              {lockError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                  {lockError}
                </p>
              )}

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Owner Gmail *
                </label>
                <input
                  type="email"
                  required
                  value={lockEmailInput}
                  onChange={(e) => setLockEmailInput(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-neutral-300 text-xs bg-neutral-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Set Admin Lock Password (min 6 chars) *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={lockPasswordInput}
                  onChange={(e) => setLockPasswordInput(e.target.value)}
                  placeholder="Enter new Admin Panel password"
                  className="w-full px-3 py-2.5 rounded-lg border border-neutral-300 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Confirm Password *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={lockConfirmInput}
                  onChange={(e) => setLockConfirmInput(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full px-3 py-2.5 rounded-lg border border-neutral-300 text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={lockLoading}
                className="w-full py-3 rounded-full bg-[#FB7701] hover:bg-[#e56a00] text-white text-sm font-bold transition-colors cursor-pointer"
              >
                {lockLoading ? 'Securing Admin Panel...' : 'Activate Lock & Enter Admin Panel'}
              </button>
            </form>
          ) : pendingChallenge ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1.5">
                <p className="font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  Step 2: Confirm Gmail Ownership
                </p>
                <p className="leading-relaxed">
                  {pendingChallenge.mode === 'verified_preauth' ? (
                    <>
                      Password verified for{' '}
                      <strong className="font-mono-num">{pendingChallenge.email}</strong>
                      {pendingChallenge.role ? ` (${pendingChallenge.role})` : ''}. Confirm this
                      exact Gmail once to open your Admin session.
                    </>
                  ) : (
                    <>
                      Confirm ownership of{' '}
                      <strong className="font-mono-num">{pendingChallenge.email}</strong> to finish
                      verifying your Admin / Team credentials.
                    </>
                  )}
                </p>
              </div>

              <FirebaseAuthErrorBanner error={lockAuthError || lockError || null} />

              <button
                type="button"
                disabled={lockLoading}
                onClick={handleConfirmAuthorizedGmail}
                className="w-full py-3 rounded-full bg-[#FB7701] hover:bg-[#e56a00] text-white text-sm font-bold transition-colors cursor-pointer"
              >
                {lockLoading
                  ? 'Confirming Authorized Gmail...'
                  : `Verify ${pendingChallenge.email}`}
              </button>

              <button
                type="button"
                onClick={clearPendingChallenge}
                className="w-full py-2 text-xs font-semibold text-neutral-600 hover:text-neutral-900 cursor-pointer"
              >
                ← Back to Gmail & Password Login
              </button>
            </div>
          ) : (
            <form onSubmit={handleUnifiedAdminLogin} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 text-xs text-neutral-700 space-y-1">
                <p className="font-bold text-neutral-900 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-[#FB7701]" />
                  Authorized Gmail & Password Required
                </p>
                <p className="text-neutral-600 leading-relaxed">
                  Direct Google login is disabled. Sign in using your authorized Admin Gmail &
                  Password, or credentials assigned by the Admin in Team & Security.
                </p>
              </div>

              {user && !isAdminUser && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 space-y-1.5">
                  <p>
                    Signed in customer session (<strong>{user.email}</strong>) is not authorized for
                    the Admin Panel. Enter authorized Admin / Manager Gmail & Password below.
                  </p>
                </div>
              )}

              <FirebaseAuthErrorBanner error={lockAuthError || lockError || authError || null} />

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Authorized Gmail *
                </label>
                <input
                  type="email"
                  required
                  value={lockEmailInput}
                  onChange={(e) => setLockEmailInput(e.target.value)}
                  placeholder="Enter authorized Gmail"
                  className="w-full px-3 py-2.5 rounded-lg border border-neutral-300 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Password *
                </label>
                <input
                  type="password"
                  required
                  value={lockPasswordInput}
                  onChange={(e) => setLockPasswordInput(e.target.value)}
                  placeholder="Enter Admin or Team Password"
                  className="w-full px-3 py-2.5 rounded-lg border border-neutral-300 text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={lockLoading}
                className="w-full py-3 rounded-full bg-[#111111] hover:bg-[#FB7701] text-white text-sm font-bold transition-colors cursor-pointer"
              >
                {lockLoading ? 'Verifying Credentials...' : 'Login to Admin Panel'}
              </button>
            </form>
          )}

          <div className="pt-2 border-t border-neutral-100 flex items-center justify-between text-xs">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  setPendingChallenge(null);
                  setLockEmailInput('');
                  setLockPasswordInput('');
                  void logoutAdminVaultSession();
                  void signOut(auth);
                }}
                className="text-neutral-500 hover:text-red-600 font-semibold cursor-pointer"
              >
                Clear Session
              </button>
            ) : (
              <span className="text-neutral-400">Restricted Access</span>
            )}
            <button
              type="button"
              onClick={onBackToStore}
              className="text-neutral-600 hover:text-neutral-900 font-semibold cursor-pointer"
            >
              Return to Storefront
            </button>
          </div>
        </div>
      </div>
    );
  }

  const funnelBars = [
    { label: 'Product Views', value: analyticsSummary.views, color: '#0F172A' },
    { label: 'Cart Additions', value: analyticsSummary.cartAdds, color: '#2563EB' },
    { label: 'WhatsApp Orders', value: analyticsSummary.whatsappClicks, color: '#16A34A' },
    { label: 'Social Shares', value: analyticsSummary.shareClicks, color: '#7C3AED' },
    { label: 'COD Checkouts', value: analyticsSummary.codCheckouts, color: '#FB7701' },
  ];
  const maxFunnel = Math.max(1, ...funnelBars.map((b) => b.value));

  return (
    <div className="min-h-screen bg-[#F5F6F8] flex flex-col lg:flex-row text-[#111111]">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-[#111111] text-white text-xs font-semibold shadow-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          {toast}
        </div>
      )}

      {/* Left Temu Seller Central Executive Sidebar */}
      <aside className="w-full lg:w-64 bg-[#111111] text-neutral-200 border-b lg:border-b-0 lg:border-r border-neutral-800 shrink-0 flex flex-col justify-between">
        <div>
          <div className="px-5 h-16 border-b border-neutral-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#FB7701] text-white font-display font-extrabold text-sm flex items-center justify-center shadow-xs">
                ZM
              </div>
              <div className="leading-tight">
                <span className="font-display font-bold text-sm tracking-tight text-white block">
                  Zenova Seller Central
                </span>
                <span className="text-[10px] text-orange-300 font-medium">
                  Full Store Control
                </span>
              </div>
            </div>
          </div>

          <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
            <p className="hidden lg:block px-3 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
              Overview
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('analytics')}
              className={`px-3.5 py-2.5 rounded-lg text-xs font-semibold flex items-center gap-2.5 whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'analytics'
                  ? 'bg-[#FB7701] text-white'
                  : 'text-neutral-300 hover:bg-neutral-800 hover:text-white'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              Real-Time Analytics
            </button>

            <p className="hidden lg:block px-3 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
              Catalog & Fulfillment
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('inventory')}
              className={`px-3.5 py-2.5 rounded-lg text-xs font-semibold flex items-center justify-between gap-2.5 whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'inventory'
                  ? 'bg-[#FB7701] text-white'
                  : 'text-neutral-300 hover:bg-neutral-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Package className="w-4 h-4" />
                Products & Gallery
              </span>
              <span className="font-mono-num text-[11px] opacity-85">
                {products.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('categories')}
              className={`px-3.5 py-2.5 rounded-lg text-xs font-semibold flex items-center justify-between gap-2.5 whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'categories'
                  ? 'bg-[#FB7701] text-white'
                  : 'text-neutral-300 hover:bg-neutral-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <FolderTree className="w-4 h-4" />
                Categories & Images
              </span>
              <span className="font-mono-num text-[11px] opacity-85">
                {categories.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`px-3.5 py-2.5 rounded-lg text-xs font-semibold flex items-center justify-between gap-2.5 whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'orders'
                  ? 'bg-[#FB7701] text-white'
                  : 'text-neutral-300 hover:bg-neutral-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <ShoppingBag className="w-4 h-4" />
                Orders (COD)
              </span>
              <span className="font-mono-num text-[11px] opacity-85">{orders.length}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('complaints')}
              className={`px-3.5 py-2.5 rounded-lg text-xs font-semibold flex items-center justify-between gap-2.5 whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'complaints'
                  ? 'bg-[#FB7701] text-white'
                  : 'text-neutral-300 hover:bg-neutral-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Headphones className="w-4 h-4" />
                Complaints
              </span>
              <span className="font-mono-num text-[11px] opacity-85">{tickets.length}</span>
            </button>

            <p className="hidden lg:block px-3 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
              Website Control
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('storefront')}
              className={`px-3.5 py-2.5 rounded-lg text-xs font-semibold flex items-center justify-between gap-2.5 whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'storefront'
                  ? 'bg-[#FB7701] text-white'
                  : 'text-neutral-300 hover:bg-neutral-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Globe className="w-4 h-4" />
                Website & Hero CMS
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                Live
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('seo')}
              className={`px-3.5 py-2.5 rounded-lg text-xs font-semibold flex items-center justify-between gap-2.5 whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'seo'
                  ? 'bg-[#FB7701] text-white'
                  : 'text-neutral-300 hover:bg-neutral-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Search className="w-4 h-4" />
                SEO Metadata
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                Live
              </span>
            </button>

            <p className="hidden lg:block px-3 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
              Security & Team
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('team')}
              className={`px-3.5 py-2.5 rounded-lg text-xs font-semibold flex items-center justify-between gap-2.5 whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'team'
                  ? 'bg-[#FB7701] text-white'
                  : 'text-neutral-300 hover:bg-neutral-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4" />
                Team & Security
              </span>
              <span className="font-mono-num text-[11px] opacity-85">
                {teamInvites.length + 1}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('backup')}
              className={`px-3.5 py-2.5 rounded-lg text-xs font-semibold flex items-center justify-between gap-2.5 whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'backup'
                  ? 'bg-[#FB7701] text-white'
                  : 'text-neutral-300 hover:bg-neutral-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Database className="w-4 h-4" />
                Backup &amp; Restore
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-neutral-700 text-neutral-200 font-bold">
                JSON
              </span>
            </button>
          </nav>
        </div>

        <div className="hidden lg:block p-4 border-t border-neutral-800 space-y-3">
          <div className="text-xs space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-white truncate">{user.displayName}</p>
              <span className="px-2 py-0.5 rounded bg-[#FB7701]/20 text-orange-300 border border-orange-500/40 text-[10px] font-bold shrink-0">
                {adminRole}
              </span>
            </div>
            <p className="text-neutral-400 truncate">{user.email}</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onBackToStore}
              className="flex-1 py-2 px-3 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-semibold cursor-pointer"
            >
              Storefront
            </button>
            <button
              type="button"
              onClick={handleLockPanelNow}
              title="Lock Admin Panel"
              aria-label="Lock Admin Panel"
              className="p-2 rounded-lg bg-neutral-800 hover:bg-amber-600 text-neutral-200 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => signOut(auth)}
              aria-label="Sign out"
              className="p-2 rounded-lg bg-neutral-800 hover:bg-red-600 text-neutral-200 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 flex flex-col">
        <header className="min-h-14 sm:min-h-16 bg-white border-b border-neutral-200 px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
          <div className="flex items-center gap-2 text-xs text-neutral-500">
            <span className="font-semibold text-neutral-900">Zenova Mart</span>
            <span>/</span>
            <span className="capitalize">{activeTab}</span>
            <span className="hidden sm:inline-flex items-center gap-1 ml-2 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
              <Shield className="w-3 h-3" />
              {adminRole}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {missingSeedCount > 0 && (
              <button
                type="button"
                disabled={seeding}
                onClick={handleSeedCatalog}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 hover:border-[#FB7701] text-xs font-semibold text-neutral-800 whitespace-nowrap cursor-pointer"
              >
                <Database className="w-3.5 h-3.5 text-[#FB7701]" />
                {seeding ? 'Syncing...' : `Sync Video Products (${missingSeedCount})`}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setActiveTab('categories');
                setShowAddCatModal(true);
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-neutral-300 hover:border-[#111111] text-xs font-semibold text-neutral-800 whitespace-nowrap cursor-pointer"
            >
              <FolderTree className="w-3.5 h-3.5" />
              Add Category
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('inventory');
                setNewGallerySlots([]);
                setFormError('');
                setShowAddModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-lg bg-[#FB7701] hover:bg-[#e56a00] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Product
            </button>
            <button
              type="button"
              onClick={handleLockPanelNow}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-neutral-300 hover:border-[#FB7701] text-xs font-semibold text-neutral-800 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Lock</span>
            </button>
            <button
              type="button"
              onClick={onBackToStore}
              className="lg:hidden px-3 py-2 rounded-lg border border-neutral-300 text-xs font-semibold cursor-pointer"
            >
              Store
            </button>
          </div>
        </header>

        <div className="p-3 sm:p-6 space-y-5 sm:space-y-6 max-w-[1400px] w-full">
          {/* TAB 1: REAL-TIME ANALYTICS */}
          {activeTab === 'analytics' && !isOwnerAdmin && (
            <div className="bg-white border border-neutral-200 rounded-xl p-8 text-center space-y-2 text-xs">
              <Shield className="w-8 h-8 text-[#FB7701] mx-auto" />
              <p className="text-sm font-bold text-neutral-900">
                Owner-Level Analytics View
              </p>
              <p className="text-neutral-600 max-w-md mx-auto">
                Real-time COD revenue and customer session analytics are restricted to the primary
                CEO owner account. Use <strong>Products & Images</strong> and{' '}
                <strong>Categories & Images</strong> to manage live storefront inventory.
              </p>
            </div>
          )}
          {activeTab === 'analytics' && isOwnerAdmin && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
                <div className="bg-white border border-neutral-200 rounded-xl p-4">
                  <p className="text-xs text-neutral-500 mb-1">COD Revenue</p>
                  <p className="font-mono-num text-xl font-bold text-neutral-900">
                    {formatPkr(analyticsSummary.totalRevenue)}
                  </p>
                </div>
                <div className="bg-white border border-neutral-200 rounded-xl p-4">
                  <p className="text-xs text-neutral-500 mb-1">Total Orders</p>
                  <p className="font-mono-num text-xl font-bold text-neutral-900">
                    {orders.length}
                  </p>
                  <p className="text-[11px] text-amber-600 font-medium mt-0.5 font-mono-num">
                    {analyticsSummary.pendingOrders} pending
                  </p>
                </div>
                <div className="bg-white border border-neutral-200 rounded-xl p-4">
                  <p className="text-xs text-neutral-500 mb-1">Product Views</p>
                  <p className="font-mono-num text-xl font-bold text-neutral-900">
                    {analyticsSummary.views}
                  </p>
                  <p className="text-[11px] text-neutral-500 mt-0.5 font-mono-num">
                    {analyticsSummary.uniqueSessions} sessions
                  </p>
                </div>
                <div className="bg-white border border-neutral-200 rounded-xl p-4">
                  <p className="text-xs text-neutral-500 mb-1">WhatsApp Clicks</p>
                  <p className="font-mono-num text-xl font-bold text-emerald-700">
                    {analyticsSummary.whatsappClicks}
                  </p>
                </div>
                <div className="bg-white border border-neutral-200 rounded-xl p-4">
                  <p className="text-xs text-neutral-500 mb-1">Social Shares</p>
                  <p className="font-mono-num text-xl font-bold text-indigo-700">
                    {analyticsSummary.shareClicks}
                  </p>
                </div>
                <div className="bg-white border border-neutral-200 rounded-xl p-4">
                  <p className="text-xs text-neutral-500 mb-1">Open Complaints</p>
                  <p className="font-mono-num text-xl font-bold text-[#FB7701]">
                    {analyticsSummary.openTickets}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-[#FB7701]" />
                      Real-Time Shopper Funnel
                    </h2>
                    <span className="text-xs text-neutral-500">Live Firestore Stream</span>
                  </div>

                  <div className="space-y-3.5 pt-2">
                    {funnelBars.map((bar) => (
                      <div key={bar.label} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-neutral-700">{bar.label}</span>
                          <span className="font-mono-num font-bold text-neutral-900">
                            {bar.value}
                          </span>
                        </div>
                        <div className="h-3 w-full bg-neutral-100 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${Math.max(4, Math.round((bar.value / maxFunnel) * 100))}%`,
                              backgroundColor: bar.color,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-5 bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
                      <Activity className="w-4 h-4 text-emerald-600" />
                      Live User Events
                    </h2>
                    <span className="text-xs text-neutral-500 font-mono-num">
                      Last {Math.min(events.length, 15)}
                    </span>
                  </div>

                  {events.length === 0 ? (
                    <div className="py-10 text-center text-xs text-neutral-500">
                      Shopper views, shares, WhatsApp clicks, and COD orders appear here in
                      real-time.
                    </div>
                  ) : (
                    <div className="divide-y divide-neutral-100 max-h-72 overflow-y-auto">
                      {events.slice(0, 15).map((ev) => {
                        const matchedProd = findMatchingCatalogProduct(ev.productId, ev.productTitle);
                        const evImg = normalizeAdminImgSrc(matchedProd?.imageUrl);
                        return (
                          <div
                            key={ev.id}
                            className="py-2.5 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <OrderItemThumb
                                primaryUrl={evImg}
                                title={ev.productTitle}
                                sizeClass="w-9 h-9"
                                onZoom={(url, title) => setPreviewOrderPhoto({ url, title })}
                              />
                              <div className="min-w-0">
                                <p className="font-semibold text-neutral-900 truncate">
                                  {ev.productTitle}
                                </p>
                                <p className="text-[11px] text-neutral-500">
                                  {ev.eventType.replace('_', ' ')} · {ev.category}
                                  {ev.platform ? ` · ${ev.platform}` : ''}
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 text-[11px] font-mono-num text-neutral-500">
                              {ev.eventType === 'view' && <Eye className="w-3.5 h-3.5 inline" />}
                              {ev.eventType === 'share_click' && (
                                <Share2 className="w-3.5 h-3.5 inline text-indigo-600" />
                              )}
                              {ev.eventType === 'whatsapp_click' && (
                                <WhatsAppIcon className="w-3.5 h-3.5 inline text-emerald-600" />
                              )}
                              {ev.eventType === 'cod_checkout' && (
                                <ShoppingBag className="w-3.5 h-3.5 inline text-[#FB7701]" />
                              )}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Recent Online Customer Orders Preview (With Product Photo, Name, Phone & Address) */}
              <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <ShoppingBag className="w-4 h-4 text-[#FB7701]" />
                    <h2 className="text-sm font-bold text-neutral-900">
                      Recent Customer Orders ({orders.length})
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    className="text-xs font-bold text-[#FB7701] hover:underline cursor-pointer"
                  >
                    Manage All Orders →
                  </button>
                </div>

                {ordersLoadError ? (
                  <div className="p-4 text-xs text-red-700 bg-red-50">{ordersLoadError}</div>
                ) : orders.length === 0 ? (
                  <div className="p-8 text-center text-xs text-neutral-500">
                    New online COD &amp; WhatsApp customer orders with product photos appear here automatically.
                  </div>
                ) : (
                  <div className="divide-y divide-neutral-100">
                    {orders.slice(0, 5).map((ord) => {
                      const firstItem = ord.items[0];
                      const photos = firstItem
                        ? resolveOrderItemPhoto(firstItem)
                        : { primary: '', fallback: '' };
                      return (
                        <div
                          key={ord.id}
                          className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-neutral-50/70"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <OrderItemThumb
                              primaryUrl={photos.primary}
                              fallbackUrl={photos.fallback}
                              title={firstItem?.title || ord.orderCode}
                              sizeClass="w-14 h-14"
                              onZoom={(url, title) => setPreviewOrderPhoto({ url, title })}
                            />
                            <div className="min-w-0 space-y-0.5 text-xs">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono-num font-extrabold text-neutral-900">
                                  {ord.orderCode}
                                </span>
                                <span className="font-bold text-neutral-800">{ord.customerName}</span>
                                <span className="font-mono-num text-emerald-700 font-semibold">
                                  {ord.phone}
                                </span>
                              </div>
                              <p className="font-medium text-neutral-900 truncate">
                                {firstItem ? `${firstItem.quantity}x ${firstItem.title}` : 'Order items'}
                                {ord.items.length > 1 ? ` (+${ord.items.length - 1} more)` : ''}
                              </p>
                              <p className="text-[11px] text-neutral-600 truncate">
                                {ord.city}: {ord.address}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <div className="text-right">
                              <p className="font-mono-num text-sm font-extrabold text-[#FB7701]">
                                {formatPkr(ord.totalPkr)}
                              </p>
                              <p className="text-[11px] font-semibold text-neutral-600">
                                {ord.status}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveTab('orders')}
                              className="px-3 py-1.5 rounded-lg border border-neutral-300 hover:border-[#FB7701] text-xs font-semibold cursor-pointer"
                            >
                              View
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {/* TAB 2: INVENTORY MANAGEMENT */}
          {activeTab === 'inventory' && (
            <div className="space-y-4">
              {/* Seller Health Quick KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-white border border-neutral-200 rounded-xl p-3.5">
                  <p className="text-[11px] text-neutral-500">Live Firestore Items</p>
                  <p className="font-mono-num text-lg font-extrabold text-neutral-900 mt-0.5">
                    {inventoryHealth.liveCount}
                  </p>
                </div>
                <div className="bg-white border border-neutral-200 rounded-xl p-3.5">
                  <p className="text-[11px] text-neutral-500">Low / Out of Stock</p>
                  <p className="font-mono-num text-lg font-extrabold text-amber-600 mt-0.5">
                    {inventoryHealth.lowOrOut}
                  </p>
                </div>
                <div className="bg-white border border-neutral-200 rounded-xl p-3.5">
                  <p className="text-[11px] text-neutral-500">Hidden Items</p>
                  <p className="font-mono-num text-lg font-extrabold text-neutral-700 mt-0.5">
                    {inventoryHealth.hiddenCount}
                  </p>
                </div>
                <div className="bg-white border border-neutral-200 rounded-xl p-3.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-neutral-500">Multi-Photo Catalog</p>
                    <p className="text-xs font-bold text-emerald-700 mt-0.5">Up to 5 imgs/item</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setNewGallerySlots([]);
                      setFormError('');
                      setShowAddModal(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#FB7701] hover:bg-[#e56a00] text-white text-[11px] font-bold cursor-pointer shrink-0"
                  >
                    + Add
                  </button>
                </div>
              </div>

              {missingSeedCount > 0 && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-bold text-amber-950">
                      {missingSeedCount} video catalog products are live via starter catalog and ready to sync into Firestore
                    </p>
                    <p className="text-amber-800">
                      Click Sync Video Products to save all products from both videos into your editable Firestore inventory.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={handleSeedCatalog}
                    className="px-4 py-2 rounded-lg bg-[#FB7701] hover:bg-[#e56a00] text-white font-bold cursor-pointer"
                  >
                    {seeding ? 'Syncing...' : `Sync All Video Products (${missingSeedCount})`}
                  </button>
                </div>
              )}

              <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
                <div className="p-4 border-b border-neutral-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3 flex-1">
                      <div className="relative flex-1 min-w-[220px] max-w-sm">
                        <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          value={invSearch}
                          onChange={(e) => setInvSearch(e.target.value)}
                          placeholder="Search title, Product ID, SKU, brand..."
                          className="w-full pl-9 pr-3 py-2 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#FB7701]"
                        />
                      </div>
                      <select
                        value={invCategory}
                        onChange={(e) => setInvCategory(e.target.value)}
                        className="px-3 py-2 rounded-lg border border-neutral-300 text-xs bg-white"
                      >
                        <option value="All">All Categories</option>
                        {categories.map((c) => (
                          <option key={c.name} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={invColor}
                        onChange={(e) => setInvColor(e.target.value)}
                        aria-label="Filter inventory by color"
                        className="px-3 py-2 rounded-lg border border-neutral-300 text-xs bg-white font-medium"
                      >
                        <option value="All">All Colors</option>
                        {availableInventoryColors.map((colorName) => (
                          <option key={colorName} value={colorName}>
                            Color: {colorName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-neutral-600">
                      <Lock className="w-3.5 h-3.5 text-[#FB7701]" />
                      <span>Multi-image product galleries are locked after publish</span>
                    </div>
                  </div>

                  {/* Quick Status Filter Pills */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'All', label: 'All Products' },
                        { id: 'in_stock', label: 'In Stock' },
                        { id: 'low_stock', label: 'Low Stock' },
                        { id: 'out_of_stock', label: 'Out of Stock' },
                        { id: 'pre_order', label: 'Pre-Order' },
                        { id: 'hidden', label: 'Hidden' },
                      ] as const
                    ).map((pill) => (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => setInvStatusFilter(pill.id)}
                        className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                          invStatusFilter === pill.id
                            ? 'bg-[#111111] text-white'
                            : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                        }`}
                      >
                        {pill.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredInventory.length === 0 ? (
                  <div className="p-12 text-center space-y-3">
                    <Package className="w-10 h-10 text-neutral-300 mx-auto" />
                    <p className="text-sm font-semibold text-neutral-900">
                      {firestoreProducts.length === 0
                        ? 'No custom Firestore products synced yet'
                        : 'No products match your filter'}
                    </p>
                    <p className="text-xs text-neutral-500 max-w-md mx-auto">
                      Sync all {INITIAL_SEED_PRODUCTS.length} video products into Firestore or upload a new product with up to 5 gallery images.
                    </p>
                    <div className="flex items-center justify-center gap-3 pt-2">
                      {missingSeedCount > 0 && (
                        <button
                          type="button"
                          onClick={handleSeedCatalog}
                          disabled={seeding}
                          className="px-4 py-2 rounded-lg border border-neutral-300 hover:border-[#FB7701] text-xs font-semibold cursor-pointer"
                        >
                          {seeding ? 'Syncing...' : `Sync All ${INITIAL_SEED_PRODUCTS.length} Video Products`}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setNewGallerySlots([]);
                          setShowAddModal(true);
                        }}
                        className="px-4 py-2 rounded-lg bg-[#FB7701] text-white text-xs font-bold cursor-pointer"
                      >
                        + Upload Multi-Photo Product
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-neutral-200 bg-neutral-50 text-neutral-600 font-semibold">
                          <th className="py-3 px-4">Product</th>
                          <th className="py-3 px-4">Category</th>
                          <th className="py-3 px-4 text-right">Price (PKR)</th>
                          <th className="py-3 px-4 text-right">Qty</th>
                          <th className="py-3 px-4">Stock & Availability</th>
                          <th className="py-3 px-4">Visibility & Gallery</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100">
                        {filteredInventory.map((p) => {
                          const rowStockStatus: StockStatus =
                            p.stockStatus ||
                            (p.isAvailable === false || p.stock <= 0
                              ? 'out_of_stock'
                              : p.stock <= 10
                              ? 'low_stock'
                              : 'in_stock');
                          const rowAvailable =
                            p.isAvailable !== false && rowStockStatus !== 'out_of_stock';
                          const photoCount =
                            p.gallery && p.gallery.length > 0 ? p.gallery.length : 1;
                          return (
                            <tr key={p.id} className="hover:bg-neutral-50/70">
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-3 max-w-xs">
                                  <img
                                    src={p.imageUrl}
                                    alt={p.title}
                                    referrerPolicy="no-referrer"
                                    draggable={false}
                                    className="w-11 h-11 rounded-lg object-cover border border-neutral-200 shrink-0"
                                  />
                                  <div className="min-w-0 space-y-0.5">
                                    <p className="font-semibold text-neutral-900 truncate">
                                      {p.title}
                                    </p>
                                    <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-neutral-500">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const pid = getDisplayProductId(p);
                                          void navigator.clipboard?.writeText(pid);
                                          setCopiedInvPid(p.id);
                                          setTimeout(() => setCopiedInvPid(null), 1600);
                                        }}
                                        title="Copy Product ID"
                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-neutral-100 hover:bg-orange-50 border border-neutral-200 font-mono-num text-[10px] font-bold text-neutral-800 cursor-pointer"
                                      >
                                        <span>ID: {getDisplayProductId(p)}</span>
                                        {copiedInvPid === p.id ? (
                                          <Check className="w-2.5 h-2.5 text-emerald-600" />
                                        ) : (
                                          <Copy className="w-2.5 h-2.5 text-neutral-500" />
                                        )}
                                      </button>
                                      <span className="truncate">
                                        {p.brand}
                                        {!p.isActive ? ' · Hidden' : ''}
                                      </span>
                                    </div>
                                    {p.colors && p.colors.length > 0 && (
                                      <div className="flex items-center gap-1 flex-wrap pt-0.5">
                                        {p.colors.slice(0, 6).map((c) => {
                                          const linkedIdx = findExplicitColorGalleryIndex(
                                            p.colorImageIndexes,
                                            c,
                                            photoCount
                                          );
                                          return (
                                            <span
                                              key={c}
                                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-neutral-100 border border-neutral-200 text-[10px] text-neutral-700"
                                            >
                                              <span
                                                className="w-2 h-2 rounded-full border border-neutral-300 shrink-0"
                                                style={{ backgroundColor: getColorHex(c) }}
                                              />
                                              <span>{c}</span>
                                              {linkedIdx !== undefined && (
                                                <span className="text-[9px] font-bold text-[#FB7701]">
                                                  #{linkedIdx + 1}
                                                </span>
                                              )}
                                            </span>
                                          );
                                        })}
                                        {p.colors.length > 6 && (
                                          <span className="text-[10px] text-neutral-400">
                                            +{p.colors.length - 6}
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-4 text-neutral-700">{p.category}</td>
                              <td className="py-3 px-4 text-right font-mono-num font-bold text-neutral-900">
                                {formatPkr(p.pricePkr)}
                              </td>
                              <td className="py-3 px-4 text-right font-mono-num">
                                <span
                                  className={
                                    rowStockStatus === 'out_of_stock' || p.stock <= 10
                                      ? 'text-red-600 font-bold'
                                      : 'text-neutral-800'
                                  }
                                >
                                  {p.stock}
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <select
                                    value={rowStockStatus}
                                    disabled={updatingStockId === p.id}
                                    onChange={(e) =>
                                      void handleInlineStockStatusChange(
                                        p,
                                        e.target.value as StockStatus
                                      )
                                    }
                                    className={`px-2 py-1 rounded-md border text-[11px] font-semibold bg-white cursor-pointer ${
                                      rowStockStatus === 'out_of_stock'
                                        ? 'border-red-300 text-red-700 bg-red-50'
                                        : rowStockStatus === 'low_stock'
                                        ? 'border-amber-300 text-amber-800 bg-amber-50'
                                        : rowStockStatus === 'pre_order'
                                        ? 'border-indigo-300 text-indigo-700 bg-indigo-50'
                                        : 'border-emerald-300 text-emerald-700 bg-emerald-50'
                                    }`}
                                  >
                                    {STOCK_STATUS_OPTIONS.map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    disabled={updatingStockId === p.id}
                                    onClick={() =>
                                      void handleInlineStockStatusChange(
                                        p,
                                        rowAvailable ? 'out_of_stock' : 'in_stock',
                                        !rowAvailable
                                      )
                                    }
                                    className={`px-2 py-1 rounded-md border text-[10px] font-bold cursor-pointer ${
                                      rowAvailable
                                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200'
                                        : 'border-red-200 bg-red-50 text-red-700 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200'
                                    }`}
                                  >
                                    {rowAvailable ? 'Available' : 'Unavailable'}
                                  </button>
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void updateProductVisibility(p, !p.isActive).then(() =>
                                        showToast(
                                          `Product "${p.title.slice(0, 24)}..." is now ${
                                            !p.isActive ? 'Visible' : 'Hidden'
                                          }.`
                                        )
                                      )
                                    }
                                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10px] font-bold cursor-pointer ${
                                      p.isActive
                                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                        : 'border-neutral-300 bg-neutral-100 text-neutral-600'
                                    }`}
                                  >
                                    {p.isActive ? (
                                      <>
                                        <Eye className="w-3 h-3" />
                                        Visible
                                      </>
                                    ) : (
                                      <>
                                        <EyeOff className="w-3 h-3" />
                                        Hidden
                                      </>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(p)}
                                    title="Edit product photos & color links"
                                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-neutral-700 hover:text-[#FB7701] bg-neutral-100 hover:bg-orange-50 border border-neutral-200 hover:border-[#FB7701] px-2 py-1 rounded-md transition-colors cursor-pointer"
                                  >
                                    <ImagePlus className="w-2.5 h-2.5 text-[#FB7701]" />
                                    {photoCount} {photoCount === 1 ? 'img' : 'imgs'}
                                  </button>
                                </div>
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(p)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-neutral-200 hover:border-neutral-900 text-neutral-800 font-semibold mr-1.5 cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    void removeProduct(p.id).then(() =>
                                      showToast('Product removed from catalog.')
                                    );
                                  }}
                                  aria-label="Delete product"
                                  className="inline-flex items-center p-1.5 rounded-md border border-neutral-200 hover:border-red-600 hover:text-red-600 text-neutral-500 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: CATEGORIES, QUICK STRIP PHOTOS & COD POLICY */}
          {activeTab === 'categories' && (
            <div className="space-y-4">
              {/* Homepage Quick Strip Photos (Recommended, Best-Selling, 5-Star Rated, New In) + COD Policy */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                <div className="xl:col-span-7 bg-white border border-neutral-200 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-neutral-900 flex items-center gap-1.5">
                        <ImagePlus className="w-4 h-4 text-[#FB7701]" />
                        Homepage Quick Filter Photos
                      </h3>
                      <p className="text-[11px] text-neutral-500">
                        Upload or change circular photos for Recommended, Best-Selling, 5-Star Rated &amp; New In shown right under the hero banner.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      {
                        label: 'Recommended',
                        fallback: '/assets/categories/home-essentials/cover.jpg',
                      },
                      {
                        label: 'Best-Selling',
                        fallback: '/assets/categories/electronic-accessories/cover.jpg',
                      },
                      {
                        label: '5-Star Rated',
                        fallback: '/assets/categories/jewellery/cover.jpg',
                      },
                      {
                        label: 'New In',
                        fallback: '/assets/categories/cosmetics/cover.jpg',
                      },
                    ].map((tabItem) => {
                      const customSrc = cmsDraft.quickTabImages?.[tabItem.label];
                      const previewSrc = customSrc || tabItem.fallback;
                      const isBusy = uploadingQuickTab === tabItem.label;
                      return (
                        <div
                          key={tabItem.label}
                          className="p-2.5 rounded-xl border border-neutral-200 bg-neutral-50 flex flex-col items-center text-center gap-2"
                        >
                          <img
                            src={previewSrc}
                            alt={tabItem.label}
                            draggable={false}
                            className="w-14 h-14 rounded-full object-cover border border-neutral-300 bg-white"
                          />
                          <span className="text-xs font-bold text-neutral-900 leading-tight">
                            {tabItem.label}
                          </span>
                          <div className="flex items-center gap-1.5 w-full justify-center">
                            <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#111111] hover:bg-[#FB7701] text-white text-[10px] font-semibold cursor-pointer transition-colors">
                              <Upload className="w-2.5 h-2.5" />
                              {isBusy ? 'Saving...' : 'Change'}
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => void handleQuickTabImageUpload(tabItem.label, e)}
                                className="hidden"
                              />
                            </label>
                            {customSrc && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleResetQuickTabImage(tabItem.label)}
                                className="px-2 py-1 rounded-md border border-neutral-300 bg-white hover:text-red-600 text-[10px] font-semibold cursor-pointer"
                              >
                                Reset
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Cash on Delivery / No Free Shipping Policy Box */}
                <div className="xl:col-span-5 bg-white border border-neutral-200 rounded-xl p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-neutral-900 flex items-center gap-1.5">
                        <Truck className="w-4 h-4 text-emerald-600" />
                        Shipping &amp; Cash on Delivery Policy
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          !cmsDraft.freeShippingEnabled
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-orange-50 text-[#FB7701] border border-orange-200'
                        }`}
                      >
                        {!cmsDraft.freeShippingEnabled ? 'COD Only · No Free Ship' : 'Free Shipping Active'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setCmsDraft((p) => ({
                            ...p,
                            freeShippingEnabled: false,
                            deliveryFeePkr:
                              Math.max(0, Math.round(Number(p.deliveryFeePkr ?? 0))) || 250,
                            freeDeliveryThresholdPkr: 0,
                            shippingBarTitle: 'Cash on Delivery Nationwide',
                            shippingBarSubtitle: 'Standard Delivery · PostEx, Speedaf & TCS',
                          }))
                        }
                        className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                          !cmsDraft.freeShippingEnabled
                            ? 'border-emerald-600 bg-emerald-50/70 text-emerald-950'
                            : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400'
                        }`}
                      >
                        <p className="text-xs font-bold">Cash on Delivery</p>
                        <p className="text-[10px] opacity-80">No Free Shipping</p>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setCmsDraft((p) => ({
                            ...p,
                            freeShippingEnabled: true,
                            deliveryFeePkr: 0,
                            shippingBarTitle: 'Free shipping on all orders',
                          }))
                        }
                        className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                          cmsDraft.freeShippingEnabled
                            ? 'border-[#FB7701] bg-orange-50/70 text-orange-950'
                            : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400'
                        }`}
                      >
                        <p className="text-xs font-bold">Free Shipping</p>
                        <p className="text-[10px] opacity-80">Zero delivery fee</p>
                      </button>
                    </div>

                    <div className="flex items-end gap-2.5">
                      <div className="flex-1">
                        <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                          COD Delivery Charge (PKR)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={50000}
                          value={cmsDraft.deliveryFeePkr ?? 250}
                          onChange={(e) => {
                            const nextVal = Math.max(0, Number(e.target.value) || 0);
                            setCmsDraft((p) => ({
                              ...p,
                              deliveryFeePkr: nextVal,
                              ...(nextVal > 0 ? { freeShippingEnabled: false } : {}),
                            }));
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono-num"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={savingCodPolicy}
                        onClick={() => void handleSaveCodShippingPolicy()}
                        className="px-4 py-2 rounded-lg bg-[#111111] hover:bg-[#FB7701] text-white text-xs font-bold cursor-pointer transition-colors shrink-0"
                      >
                        {savingCodPolicy ? 'Saving...' : 'Save Policy'}
                      </button>
                    </div>
                  </div>

                  <p className="text-[11px] text-neutral-500">
                    All categories show <strong className="text-neutral-800">{!cmsDraft.freeShippingEnabled ? 'Cash on Delivery (No Free Shipping)' : 'Free Shipping Eligible'}</strong> across mobile &amp; desktop.
                  </p>
                </div>
              </div>

              <div className="bg-white border border-neutral-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
                  <div className="relative flex-1 min-w-[180px] max-w-xs">
                    <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={catSearch}
                      onChange={(e) => setCatSearch(e.target.value)}
                      placeholder="Search categories or subcategories..."
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#FB7701]"
                    />
                  </div>

                  {/* Select Category & Edit Control */}
                  <div className="flex items-center gap-1.5">
                    <select
                      value={selectedEditCatKey}
                      onChange={(e) => setSelectedEditCatKey(e.target.value)}
                      aria-label="Select category to edit"
                      className="px-3 py-2 rounded-lg border border-neutral-300 text-xs bg-white font-semibold max-w-[200px]"
                    >
                      {categories.map((c) => {
                        const key = c.id || c.name;
                        return (
                          <option key={key} value={key}>
                            {c.name} ({c.subcategories.length})
                          </option>
                        );
                      })}
                    </select>
                    <button
                      type="button"
                      onClick={handleEditSelectedCategory}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111111] hover:bg-[#FB7701] text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit Selected
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={seedingCats}
                    onClick={handleSeedCategories}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-neutral-300 hover:border-[#FB7701] text-xs font-semibold cursor-pointer"
                  >
                    <Database className="w-3.5 h-3.5 text-[#FB7701]" />
                    {seedingCats
                      ? 'Syncing...'
                      : missingCategoriesCount > 0
                      ? `Sync Store Categories (${missingCategoriesCount})`
                      : `Re-sync Store Categories (${categories.length})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddCatModal(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FB7701] hover:bg-[#e56a00] text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    New Category with Image
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredCategories.map((cat, idx) => {
                  const catKey = cat.id || cat.name;
                  return (
                    <div
                      key={catKey}
                      className="bg-white border border-neutral-200 rounded-xl p-4 space-y-4"
                    >
                      {/* Category Header + Cover Image Upload / Change Anytime */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={
                              cat.imageUrl && !cat.imageUrl.startsWith('data:image/svg+xml')
                                ? cat.imageUrl
                                : getCategoryDefaultImage(cat.name)
                            }
                            alt={cat.name}
                            referrerPolicy="no-referrer"
                            draggable={false}
                            className="w-14 h-14 rounded-full object-cover border border-neutral-200 bg-neutral-50 shrink-0"
                          />
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="text-sm font-bold text-neutral-900 truncate">
                                {cat.name}
                              </h3>
                              {!cmsDraft.freeShippingEnabled && (
                                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                                  COD · No Free Ship
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#111111] hover:bg-[#FB7701] text-white text-[11px] font-semibold cursor-pointer transition-colors">
                                <Upload className="w-3 h-3" />
                                {uploadingCatId === catKey
                                  ? 'Uploading...'
                                  : 'Change Category Photo'}
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) =>
                                    void handleExistingCategoryImageUpload(cat, idx, e)
                                  }
                                  className="hidden"
                                />
                              </label>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditCategoryModal(cat, idx)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-neutral-200 hover:border-[#111111] text-[11px] font-semibold text-neutral-800 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            Edit
                          </button>

                          {!cat.isSeedFallback && cat.id && (
                            <button
                              type="button"
                              onClick={() => {
                                void removeCategoryRecord(cat.id!).then(() =>
                                  showToast(`Removed category "${cat.name}".`)
                                );
                              }}
                              aria-label={`Delete ${cat.name}`}
                              className="p-1.5 rounded-md border border-neutral-200 hover:border-red-600 hover:text-red-600 text-neutral-400 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Subcategory Circular Thumbnails Grid */}
                      <div className="border-t border-neutral-100 pt-3 space-y-2.5">
                        <p className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wide">
                          Subcategories ({cat.subcategories.length})
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                          {cat.subcategories.map((sub) => {
                            const subKey = `${catKey}:${sub.name}`;
                            return (
                              <div
                                key={sub.name}
                                className="p-2 rounded-lg border border-neutral-200 bg-neutral-50 flex flex-col items-center text-center gap-1.5"
                              >
                                <img
                                  src={
                                    sub.imageUrl && !sub.imageUrl.startsWith('data:image/svg+xml')
                                      ? sub.imageUrl
                                      : getCategoryDefaultImage(`${sub.name} ${cat.name}`)
                                  }
                                  alt={sub.name}
                                  referrerPolicy="no-referrer"
                                  draggable={false}
                                  className="w-12 h-12 rounded-full object-cover border border-neutral-200 bg-white"
                                />
                                <span className="text-[11px] font-medium text-neutral-800 line-clamp-2 leading-tight">
                                  {sub.name}
                                </span>
                                <label className="text-[10px] font-semibold text-[#FB7701] hover:underline cursor-pointer">
                                  {uploadingCatId === subKey ? 'Saving...' : 'Change Photo'}
                                  <input
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) =>
                                      void handleExistingSubcategoryImageUpload(
                                        cat,
                                        idx,
                                        sub.name,
                                        sub.accent,
                                        e
                                      )
                                    }
                                    className="hidden"
                                  />
                                </label>
                              </div>
                            );
                          })}
                        </div>

                        {/* Quick Add Subcategory */}
                        <div className="flex gap-2 pt-1">
                          <input
                            type="text"
                            value={subInputs[catKey] || ''}
                            onChange={(e) =>
                              setSubInputs((prev) => ({
                                ...prev,
                                [catKey]: e.target.value,
                              }))
                            }
                            placeholder={`Add subcategory to ${cat.name}...`}
                            className="flex-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 text-xs"
                          />
                          <button
                            type="button"
                            disabled={uploadingCatId === catKey}
                            onClick={() => void handleAddSubcategory(cat, idx)}
                            className="px-3 py-1.5 rounded-lg bg-[#111111] hover:bg-[#FB7701] text-white text-xs font-semibold cursor-pointer shrink-0"
                          >
                            + Add
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: ORDERS MANAGEMENT */}
          {activeTab === 'orders' && !isOwnerAdmin && (
            <div className="bg-white border border-neutral-200 rounded-xl p-8 text-center space-y-2 text-xs">
              <ShoppingBag className="w-8 h-8 text-[#FB7701] mx-auto" />
              <p className="text-sm font-bold text-neutral-900">Owner-Only Orders Feed</p>
              <p className="text-neutral-600 max-w-md mx-auto">
                Customer Cash on Delivery addresses and phone numbers are protected for the primary
                store owner.
              </p>
            </div>
          )}
          {activeTab === 'orders' && isOwnerAdmin && (
            <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {['All', 'Pending', 'Confirmed', 'Dispatched', 'Delivered', 'Cancelled'].map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setOrderStatusFilter(st)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          orderStatusFilter === st
                            ? 'bg-[#111111] text-white'
                            : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                        }`}
                      >
                        {st}
                      </button>
                    )
                  )}
                </div>

                <div className="relative min-w-[220px]">
                  <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search order code, phone, city..."
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#FB7701]"
                  />
                </div>
              </div>

              {ordersLoadError ? (
                <div className="p-6 text-center text-xs text-red-700 bg-red-50">
                  {ordersLoadError}
                </div>
              ) : filteredOrders.length === 0 ? (
                <div className="p-12 text-center text-xs text-neutral-500">
                  <ShoppingBag className="w-10 h-10 text-neutral-300 mx-auto mb-2" />
                  No Cash on Delivery orders match this filter yet.
                </div>
              ) : (
                <>
                  {/* Mobile Professional Order Cards */}
                  <div className="md:hidden divide-y divide-neutral-200">
                    {filteredOrders.map((ord) => {
                      const cleanDigits = ord.phone.replace(/\D/g, '');
                      const waTarget = cleanDigits.startsWith('0')
                        ? `92${cleanDigits.slice(1)}`
                        : cleanDigits.startsWith('92')
                        ? cleanDigits
                        : WHATSAPP_NUMBERS.primary.intl;
                      const channelLabel =
                        ord.channel === 'whatsapp_03367887262'
                          ? 'WhatsApp 1'
                          : ord.channel === 'whatsapp_03214883442'
                          ? 'WhatsApp 2'
                          : 'Direct COD';

                      return (
                        <div key={ord.id} className="p-4 space-y-3 bg-white">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-mono-num text-sm font-extrabold text-neutral-900">
                                {ord.orderCode}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                  ord.channel.startsWith('whatsapp')
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-orange-50 text-[#FB7701] border border-orange-200'
                                }`}
                              >
                                {channelLabel}
                              </span>
                            </div>
                            <span className="font-mono-num text-sm font-extrabold text-[#FB7701]">
                              {formatPkr(ord.totalPkr)}
                            </span>
                          </div>

                          {/* Customer Name, Phone & Full Address Card */}
                          <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 space-y-1.5 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-extrabold text-sm text-neutral-900">
                                {ord.customerName}
                              </p>
                              <button
                                type="button"
                                onClick={() => {
                                  void navigator.clipboard?.writeText(ord.phone);
                                  showToast(`Copied ${ord.phone}`);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white border border-neutral-300 text-[11px] font-mono-num font-bold text-emerald-700 cursor-pointer"
                              >
                                <Phone className="w-3 h-3" />
                                {ord.phone}
                                <Copy className="w-3 h-3 text-neutral-400" />
                              </button>
                            </div>
                            <p className="text-neutral-700 flex items-start gap-1.5 leading-snug">
                              <MapPin className="w-3.5 h-3.5 text-[#FB7701] shrink-0 mt-0.5" />
                              <span>
                                <strong className="text-neutral-900">{ord.city}:</strong>{' '}
                                {ord.address}
                              </span>
                            </p>
                            {ord.notes && (
                              <p className="text-[11px] text-amber-800 bg-amber-50 px-2 py-1 rounded border border-amber-200">
                                Note: {ord.notes}
                              </p>
                            )}
                          </div>

                          {/* Ordered Products with Photos */}
                          <div className="space-y-2">
                            {ord.items.map((it, idx) => {
                              const photos = resolveOrderItemPhoto(it);
                              return (
                                <div
                                  key={idx}
                                  className="flex items-center gap-2.5 p-2 rounded-xl border border-neutral-200 bg-white"
                                >
                                  <OrderItemThumb
                                    primaryUrl={photos.primary}
                                    fallbackUrl={photos.fallback}
                                    title={it.title}
                                    sizeClass="w-16 h-16"
                                    onZoom={(url, title) =>
                                      setPreviewOrderPhoto({ url, title })
                                    }
                                  />
                                  <div className="min-w-0 flex-1 text-xs">
                                    <p className="font-bold text-neutral-900 line-clamp-2 leading-snug">
                                      {it.title}
                                    </p>
                                    <p className="text-[11px] text-neutral-600 mt-0.5">
                                      Option: <strong>{it.color || 'Standard'}</strong> · Qty:{' '}
                                      <strong className="font-mono-num">{it.quantity}</strong> ·{' '}
                                      <span className="font-mono-num font-bold text-neutral-900">
                                        {formatPkr(it.pricePkr * it.quantity)}
                                      </span>
                                    </p>
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* Status & WhatsApp Actions */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <select
                              value={ord.status}
                              onChange={(e) => {
                                const nextStatus = e.target.value as OrderStatus;
                                void updateOrderStatus(ord.id, nextStatus).then(() =>
                                  showToast(`Order ${ord.orderCode} updated to ${nextStatus}`)
                                );
                              }}
                              className="px-3 py-2 rounded-lg border border-neutral-300 bg-white text-xs font-bold"
                            >
                              {['Pending', 'Confirmed', 'Dispatched', 'Delivered', 'Cancelled'].map(
                                (s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                )
                              )}
                            </select>

                            <a
                              href={`https://wa.me/${waTarget}?text=${encodeURIComponent(
                                `Assalam-o-Alaikum ${ord.customerName}, your Zenova Mart COD Order #${ord.orderCode} (${formatPkr(
                                  ord.totalPkr
                                )}) is currently: ${ord.status}.`
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#25D366] hover:bg-[#1EBE5D] text-white text-xs font-bold"
                            >
                              <WhatsAppIcon className="w-4 h-4 text-white" />
                              WhatsApp Customer
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Structured Table with Product Photos & Full Customer Details */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-neutral-200 bg-neutral-50 text-neutral-600 font-semibold">
                          <th className="py-3 px-4">Order</th>
                          <th className="py-3 px-4">Ordered Product &amp; Photo</th>
                          <th className="py-3 px-4">Customer Name, Phone &amp; Address</th>
                          <th className="py-3 px-4 text-right">Total COD</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">WhatsApp</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100">
                        {filteredOrders.map((ord) => {
                          const cleanDigits = ord.phone.replace(/\D/g, '');
                          const waTarget = cleanDigits.startsWith('0')
                            ? `92${cleanDigits.slice(1)}`
                            : cleanDigits.startsWith('92')
                            ? cleanDigits
                            : WHATSAPP_NUMBERS.primary.intl;
                          const channelLabel =
                            ord.channel === 'whatsapp_03367887262'
                              ? 'WhatsApp 1'
                              : ord.channel === 'whatsapp_03214883442'
                              ? 'WhatsApp 2'
                              : 'Direct COD';

                          return (
                            <tr key={ord.id} className="hover:bg-neutral-50/70 align-top">
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <p className="font-mono-num font-extrabold text-neutral-900">
                                  {ord.orderCode}
                                </p>
                                <span
                                  className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                                    ord.channel.startsWith('whatsapp')
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-orange-50 text-[#FB7701] border border-orange-200'
                                  }`}
                                >
                                  {channelLabel}
                                </span>
                              </td>

                              <td className="py-3.5 px-4 max-w-sm space-y-2">
                                {ord.items.map((it, idx) => {
                                  const photos = resolveOrderItemPhoto(it);
                                  return (
                                    <div key={idx} className="flex items-center gap-2.5">
                                      <OrderItemThumb
                                        primaryUrl={photos.primary}
                                        fallbackUrl={photos.fallback}
                                        title={it.title}
                                        sizeClass="w-16 h-16"
                                        onZoom={(url, title) =>
                                          setPreviewOrderPhoto({ url, title })
                                        }
                                      />
                                      <div className="min-w-0">
                                        <p className="font-semibold text-neutral-900 line-clamp-2 leading-snug">
                                          {it.title}
                                        </p>
                                        <p className="text-[11px] text-neutral-600 mt-0.5">
                                          Color: <strong>{it.color || 'Standard'}</strong> · Qty:{' '}
                                          <strong className="font-mono-num">{it.quantity}</strong> ·{' '}
                                          <span className="font-mono-num font-bold text-neutral-900">
                                            {formatPkr(it.pricePkr * it.quantity)}
                                          </span>
                                        </p>
                                      </div>
                                    </div>
                                  );
                                })}
                              </td>

                              <td className="py-3.5 px-4 max-w-xs space-y-1.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[13px] font-extrabold text-neutral-900">
                                    {ord.customerName}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void navigator.clipboard?.writeText(ord.phone);
                                      showToast(`Copied ${ord.phone}`);
                                    }}
                                    title="Copy customer phone"
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[11px] font-mono-num font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                                  >
                                    <Phone className="w-3 h-3" />
                                    {ord.phone}
                                  </button>
                                </div>
                                <p className="text-[11.5px] text-neutral-800 bg-neutral-50 border border-neutral-200 rounded-lg px-2.5 py-1.5 leading-snug">
                                  <span className="font-bold text-neutral-900">{ord.city}:</span>{' '}
                                  {ord.address}
                                </p>
                                {ord.notes && (
                                  <p className="text-[11px] text-amber-800">
                                    Note: {ord.notes}
                                  </p>
                                )}
                              </td>

                              <td className="py-3.5 px-4 text-right font-mono-num whitespace-nowrap">
                                <p className="font-extrabold text-neutral-900">
                                  {formatPkr(ord.totalPkr)}
                                </p>
                                {ord.deliveryFeePkr !== undefined && (
                                  <p className="text-[10px] text-neutral-500">
                                    {ord.subtotalPkr !== undefined
                                      ? `Items ${formatPkr(ord.subtotalPkr)}`
                                      : ''}
                                    {ord.deliveryFeePkr > 0
                                      ? ` + ${formatPkr(ord.deliveryFeePkr)}`
                                      : ' · Cash on Delivery'}
                                  </p>
                                )}
                              </td>

                              <td className="py-3.5 px-4 space-y-1.5">
                                <select
                                  value={ord.status}
                                  onChange={(e) => {
                                    const nextStatus = e.target.value as OrderStatus;
                                    void updateOrderStatus(ord.id, nextStatus).then(() =>
                                      showToast(`Order ${ord.orderCode} updated to ${nextStatus}`)
                                    );
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white text-xs font-semibold"
                                >
                                  {[
                                    'Pending',
                                    'Confirmed',
                                    'Dispatched',
                                    'Delivered',
                                    'Cancelled',
                                  ].map((s) => (
                                    <option key={s} value={s}>
                                      {s}
                                    </option>
                                  ))}
                                </select>
                                <div className="flex flex-wrap gap-1">
                                  {ord.status === 'Pending' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void updateOrderStatus(ord.id, 'Confirmed').then(() =>
                                          showToast(`Order ${ord.orderCode} Confirmed`)
                                        )
                                      }
                                      className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold hover:bg-blue-100 cursor-pointer"
                                    >
                                      Confirm →
                                    </button>
                                  )}
                                  {ord.status === 'Confirmed' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void updateOrderStatus(ord.id, 'Dispatched').then(() =>
                                          showToast(`Order ${ord.orderCode} Dispatched`)
                                        )
                                      }
                                      className="px-2 py-0.5 rounded bg-orange-50 text-[#FB7701] border border-orange-200 text-[10px] font-bold hover:bg-orange-100 cursor-pointer"
                                    >
                                      Dispatch →
                                    </button>
                                  )}
                                  {ord.status === 'Dispatched' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void updateOrderStatus(ord.id, 'Delivered').then(() =>
                                          showToast(`Order ${ord.orderCode} Delivered`)
                                        )
                                      }
                                      className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold hover:bg-emerald-100 cursor-pointer"
                                    >
                                      Mark Delivered ✓
                                    </button>
                                  )}
                                </div>
                              </td>

                              <td className="py-3.5 px-4 text-right">
                                <a
                                  href={`https://wa.me/${waTarget}?text=${encodeURIComponent(
                                    `Assalam-o-Alaikum ${ord.customerName}, your Zenova Mart COD Order #${ord.orderCode} (${formatPkr(
                                      ord.totalPkr
                                    )}) is currently: ${ord.status}.`
                                  )}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1EBE5D] text-white font-semibold"
                                >
                                  <WhatsAppIcon className="w-3.5 h-3.5 text-white" />
                                  Message
                                </a>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {previewOrderPhoto && (
                <div
                  className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
                  onClick={() => setPreviewOrderPhoto(null)}
                >
                  <div
                    className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-neutral-200"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="px-4 py-3 border-b border-neutral-200 flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-neutral-900 truncate">
                        {previewOrderPhoto.title}
                      </p>
                      <button
                        type="button"
                        onClick={() => setPreviewOrderPhoto(null)}
                        className="w-8 h-8 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="p-4 bg-neutral-50 flex items-center justify-center">
                      <img
                        src={previewOrderPhoto.url}
                        alt={previewOrderPhoto.title}
                        referrerPolicy="no-referrer"
                        draggable={false}
                        className="max-h-[65vh] w-auto rounded-xl object-contain"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB: WEBSITE & HERO CMS CONTROL */}
          {activeTab === 'storefront' && (
            <form onSubmit={handleSaveCmsConfig} className="space-y-6">
              <div className="bg-white border border-neutral-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-neutral-900 flex items-center gap-2">
                    <Globe className="w-5 h-5 text-[#FB7701]" />
                    Live Website & Storefront Control Center
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Edit your live homepage hero banner, top guarantee bar, announcement ticker,
                    WhatsApp numbers, and COD catalog behavior in real time.
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCmsDraft(DEFAULT_STORE_CONFIG);
                      showToast('Draft reset to defaults. Click Save & Publish to apply.');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-neutral-300 hover:border-neutral-900 text-xs font-semibold text-neutral-800 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Defaults
                  </button>
                  <button
                    type="submit"
                    disabled={savingCms || uploadingHeroImg || uploadingLogo}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#FB7701] hover:bg-[#e56a00] text-white text-xs font-bold cursor-pointer shadow-xs disabled:opacity-60"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {savingCms ? 'Publishing...' : 'Save & Publish to Live Website'}
                  </button>
                </div>
              </div>

              {cmsError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                  {cmsError}
                </p>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Section 1: Homepage Hero Campaign */}
                <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                    <h3 className="text-sm font-bold text-neutral-900">
                      1. Homepage Hero Campaign Banner
                    </h3>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cmsDraft.showHeroBanner}
                        onChange={(e) =>
                          setCmsDraft((p) => ({ ...p, showHeroBanner: e.target.checked }))
                        }
                        className="accent-[#FB7701]"
                      />
                      Show Hero Banner
                    </label>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                      Hero Color Theme
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'orange', label: 'Temu Orange', swatch: 'bg-[#FB7701]' },
                          { id: 'dark', label: 'Executive Dark', swatch: 'bg-[#111111]' },
                          { id: 'crimson', label: 'Flash Sale Red', swatch: 'bg-[#DC2626]' },
                        ] as const
                      ).map((theme) => (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() =>
                            setCmsDraft((p) => ({
                              ...p,
                              heroTheme: theme.id as HeroTheme,
                            }))
                          }
                          className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                            cmsDraft.heroTheme === theme.id
                              ? 'border-[#111111] bg-neutral-100 text-neutral-900'
                              : 'border-neutral-200 bg-white text-neutral-700'
                          }`}
                        >
                          <span className={`w-3.5 h-3.5 rounded-full ${theme.swatch} shrink-0`} />
                          {theme.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Hero Top Kicker Label
                    </label>
                    <input
                      type="text"
                      required
                      value={cmsDraft.heroKicker}
                      onChange={(e) =>
                        setCmsDraft((p) => ({ ...p, heroKicker: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Hero Main Headline *
                    </label>
                    <input
                      type="text"
                      required
                      value={cmsDraft.heroHeadline}
                      onChange={(e) =>
                        setCmsDraft((p) => ({ ...p, heroHeadline: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Hero Description *
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={cmsDraft.heroSubheadline}
                      onChange={(e) =>
                        setCmsDraft((p) => ({ ...p, heroSubheadline: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Hero CTA Button Text
                      </label>
                      <input
                        type="text"
                        required
                        value={cmsDraft.heroCtaText}
                        onChange={(e) =>
                          setCmsDraft((p) => ({ ...p, heroCtaText: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Custom Hero Banner Photo (optional)
                      </label>
                      <div className="flex items-center gap-2">
                        <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 hover:border-[#FB7701] text-xs font-semibold cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          {uploadingHeroImg
                            ? 'Uploading...'
                            : cmsDraft.heroBannerImage
                            ? 'Change Hero Photo'
                            : 'Upload Photo'}
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleHeroBannerUpload}
                            className="hidden"
                          />
                        </label>
                        {cmsDraft.heroBannerImage && (
                          <button
                            type="button"
                            onClick={() =>
                              setCmsDraft((p) => ({ ...p, heroBannerImage: '' }))
                            }
                            className="p-2 rounded-lg border border-neutral-300 hover:text-red-600 cursor-pointer"
                            title="Remove custom hero photo"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Hero Banner Featured 4 Products Picker */}
                  <div className="pt-3 border-t border-neutral-100 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-neutral-900">
                          Hero Banner Featured 4 Products (Right Side Cards)
                        </p>
                        <p className="text-[11px] text-neutral-500">
                          Apni marzi ke koi bhi 4 products choose karein jo Hero Banner par nazar
                          aayein. Khali slot par auto products show honge.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCmsDraft((p) => ({ ...p, heroProductIds: [] }))}
                        className="text-[11px] font-semibold text-neutral-600 hover:text-[#FB7701] underline cursor-pointer"
                      >
                        Reset to Auto
                      </button>
                    </div>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={heroPickerSearch}
                        onChange={(e) => setHeroPickerSearch(e.target.value)}
                        placeholder="Filter catalog products by title, category, or ID..."
                        className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-neutral-300 text-xs"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {[0, 1, 2, 3].map((slotIdx) => {
                        const selectedIds = cmsDraft.heroProductIds || [];
                        const currentId = selectedIds[slotIdx] || '';
                        const currentProd = products.find((pr) => pr.id === currentId);
                        const q = heroPickerSearch.trim().toLowerCase();
                        const selectableProducts = products.filter((pr) => {
                          if (!pr.isActive && pr.id !== currentId) return false;
                          if (!q) return true;
                          return (
                            pr.title.toLowerCase().includes(q) ||
                            pr.category.toLowerCase().includes(q) ||
                            pr.id.toLowerCase().includes(q) ||
                            (pr.sku || '').toLowerCase().includes(q)
                          );
                        });
                        const sortedOptions =
                          currentProd && !selectableProducts.some((p) => p.id === currentProd.id)
                            ? [currentProd, ...selectableProducts]
                            : selectableProducts;

                        return (
                          <div
                            key={`hero-slot-${slotIdx}`}
                            className="p-2.5 rounded-lg border border-neutral-200 bg-neutral-50 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-neutral-800">
                                Hero Card #{slotIdx + 1}
                              </span>
                              {currentId && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCmsDraft((p) => {
                                      const next = [...(p.heroProductIds || [])];
                                      next[slotIdx] = '';
                                      return {
                                        ...p,
                                        heroProductIds: next.filter((id) => Boolean(id)),
                                      };
                                    })
                                  }
                                  className="text-[10px] font-semibold text-red-600 hover:underline cursor-pointer"
                                >
                                  Clear
                                </button>
                              )}
                            </div>

                            {currentProd ? (
                              <div className="flex items-center gap-2 bg-white border border-neutral-200 rounded-md p-1.5">
                                <img
                                  src={currentProd.imageUrl}
                                  alt={currentProd.title}
                                  className="w-8 h-8 rounded object-cover shrink-0 bg-neutral-100"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="text-[11px] font-semibold text-neutral-900 truncate">
                                    {currentProd.title}
                                  </p>
                                  <p className="text-[10px] font-mono-num text-[#FB7701] font-bold">
                                    {formatPkr(currentProd.pricePkr)}
                                  </p>
                                </div>
                              </div>
                            ) : (
                              <div className="text-[10px] text-neutral-500 bg-white border border-dashed border-neutral-300 rounded-md px-2 py-2">
                                Auto-filled from active catalog
                              </div>
                            )}

                            <select
                              value={currentId}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCmsDraft((p) => {
                                  const next = [0, 1, 2, 3].map(
                                    (idx) => (p.heroProductIds || [])[idx] || ''
                                  );
                                  next[slotIdx] = val;
                                  const deduped: string[] = [];
                                  for (const id of next) {
                                    if (id && !deduped.includes(id)) deduped.push(id);
                                  }
                                  return { ...p, heroProductIds: deduped.slice(0, 4) };
                                });
                              }}
                              className="w-full px-2 py-1.5 rounded-md border border-neutral-300 bg-white text-[11px]"
                            >
                              <option value="">-- Auto Pick Product --</option>
                              {sortedOptions.slice(0, 120).map((pr) => (
                                <option key={pr.id} value={pr.id}>
                                  {pr.title.slice(0, 45)} · {formatPkr(pr.pricePkr)}
                                </option>
                              ))}
                            </select>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Section 2: Top Guarantee Bar, Branding, WhatsApp & Catalog Controls */}
                <div className="space-y-6">
                  <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
                    <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                      <h3 className="text-sm font-bold text-neutral-900">
                        2. Website Logo, Guarantee Bar & Announcement Strip
                      </h3>
                      <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cmsDraft.showTopBar}
                          onChange={(e) =>
                            setCmsDraft((p) => ({ ...p, showTopBar: e.target.checked }))
                          }
                          className="accent-[#FB7701]"
                        />
                        Show Top Black Bar
                      </label>
                    </div>

                    {/* Website Logo Uploader */}
                    <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-14 h-12 rounded-lg border border-neutral-200 bg-white flex items-center justify-center overflow-hidden shrink-0 p-1">
                          {safeLogoSrc(cmsDraft.logoUrl) ? (
                            <img
                              src={safeLogoSrc(cmsDraft.logoUrl) || ''}
                              alt="Website logo preview"
                              className="max-h-full max-w-full object-contain"
                            />
                          ) : (
                            <span className="text-[10px] font-extrabold text-[#FB7701]">
                              {cmsDraft.brandName.slice(0, 6).toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-neutral-900">
                            Website Logo (Header &amp; Footer)
                          </p>
                          <p className="text-[11px] text-neutral-500">
                            Upload PNG, JPG or WebP logo (transparent PNG supported).
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#111111] hover:bg-[#FB7701] text-white text-xs font-bold cursor-pointer transition-colors">
                          <Upload className="w-3.5 h-3.5" />
                          {uploadingLogo
                            ? 'Uploading...'
                            : safeLogoSrc(cmsDraft.logoUrl)
                            ? 'Change Logo'
                            : 'Upload Logo'}
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleLogoUpload}
                            className="hidden"
                          />
                        </label>
                        {safeLogoSrc(cmsDraft.logoUrl) && (
                          <button
                            type="button"
                            onClick={() => setCmsDraft((p) => ({ ...p, logoUrl: '' }))}
                            className="p-2 rounded-lg border border-neutral-300 bg-white hover:text-red-600 cursor-pointer"
                            title="Remove uploaded logo"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-neutral-700 mb-1">
                          Store Brand Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={cmsDraft.brandName}
                          onChange={(e) =>
                            setCmsDraft((p) => ({ ...p, brandName: e.target.value }))
                          }
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-neutral-700 mb-1">
                          Announcement Strip (optional)
                        </label>
                        <input
                          type="text"
                          value={cmsDraft.announcementBar}
                          onChange={(e) =>
                            setCmsDraft((p) => ({ ...p, announcementBar: e.target.value }))
                          }
                          placeholder="e.g. Mega Flash Sale · Cash on Delivery Nationwide!"
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-neutral-700 mb-1">
                          Shipping Guarantee Title
                        </label>
                        <input
                          type="text"
                          required
                          value={cmsDraft.shippingBarTitle}
                          onChange={(e) =>
                            setCmsDraft((p) => ({ ...p, shippingBarTitle: e.target.value }))
                          }
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-neutral-700 mb-1">
                          Shipping Guarantee Subtitle
                        </label>
                        <input
                          type="text"
                          value={cmsDraft.shippingBarSubtitle}
                          onChange={(e) =>
                            setCmsDraft((p) => ({
                              ...p,
                              shippingBarSubtitle: e.target.value,
                            }))
                          }
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-neutral-700 mb-1">
                          Returns Guarantee Label
                        </label>
                        <input
                          type="text"
                          required
                          value={cmsDraft.returnsBarTitle}
                          placeholder="Free returns"
                          onChange={(e) =>
                            setCmsDraft((p) => ({ ...p, returnsBarTitle: e.target.value }))
                          }
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-neutral-700 mb-1">
                          Price Protection Label
                        </label>
                        <input
                          type="text"
                          required
                          value={cmsDraft.priceAdjustLabel}
                          onChange={(e) =>
                            setCmsDraft((p) => ({ ...p, priceAdjustLabel: e.target.value }))
                          }
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
                    <h3 className="text-sm font-bold text-neutral-900 border-b border-neutral-100 pb-3">
                      3. Official WhatsApp Helplines, COD & Catalog Display
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-neutral-700 mb-1">
                          Primary WhatsApp (Orders) *
                        </label>
                        <input
                          type="text"
                          required
                          value={cmsDraft.primaryWhatsapp}
                          onChange={(e) =>
                            setCmsDraft((p) => ({ ...p, primaryWhatsapp: e.target.value }))
                          }
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-neutral-700 mb-1">
                          Secondary WhatsApp (Complaints) *
                        </label>
                        <input
                          type="text"
                          required
                          value={cmsDraft.secondaryWhatsapp}
                          onChange={(e) =>
                            setCmsDraft((p) => ({ ...p, secondaryWhatsapp: e.target.value }))
                          }
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-neutral-700 mb-1">
                          Support Hours
                        </label>
                        <input
                          type="text"
                          required
                          value={cmsDraft.supportHours}
                          onChange={(e) =>
                            setCmsDraft((p) => ({ ...p, supportHours: e.target.value }))
                          }
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-neutral-700 mb-1">
                          Products Per Page (10–100)
                        </label>
                        <input
                          type="number"
                          min={10}
                          max={100}
                          value={cmsDraft.defaultPageSize}
                          onChange={(e) =>
                            setCmsDraft((p) => ({
                              ...p,
                              defaultPageSize: Number(e.target.value) || 25,
                            }))
                          }
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-neutral-700 mb-1">
                          COD Delivery Charges (PKR)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={50000}
                          value={cmsDraft.deliveryFeePkr ?? 250}
                          onChange={(e) =>
                            setCmsDraft((p) => ({
                              ...p,
                              deliveryFeePkr: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono-num"
                        />
                        <p className="text-[10px] text-neutral-500 mt-1">
                          Standard Cash on Delivery charge per order across Pakistan (e.g. Rs.250).
                        </p>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-neutral-700 mb-1">
                          Free Shipping Threshold (PKR · Optional)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={1000000}
                          disabled={!cmsDraft.freeShippingEnabled}
                          value={cmsDraft.freeDeliveryThresholdPkr ?? 0}
                          onChange={(e) =>
                            setCmsDraft((p) => ({
                              ...p,
                              freeDeliveryThresholdPkr: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono-num disabled:bg-neutral-100 disabled:text-neutral-400"
                        />
                        <p className="text-[10px] text-neutral-500 mt-1">
                          Active only when Free Shipping mode is enabled below.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <label className="flex items-center justify-between p-3 rounded-lg bg-neutral-50 border border-neutral-200 cursor-pointer">
                        <div>
                          <p className="text-xs font-bold text-neutral-900">
                            Cash on Delivery Only (Turn OFF Free Shipping)
                          </p>
                          <p className="text-[11px] text-neutral-500">
                            Recommended: Keeps shipping as Cash on Delivery with delivery fee (no Free Shipping badges).
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={!cmsDraft.freeShippingEnabled}
                          onChange={(e) => {
                            const noFreeShipping = e.target.checked;
                            setCmsDraft((p) => ({
                              ...p,
                              freeShippingEnabled: !noFreeShipping,
                              deliveryFeePkr:
                                noFreeShipping && (!p.deliveryFeePkr || p.deliveryFeePkr === 0)
                                  ? 250
                                  : p.deliveryFeePkr,
                              freeDeliveryThresholdPkr: noFreeShipping
                                ? 0
                                : p.freeDeliveryThresholdPkr,
                              shippingBarTitle: noFreeShipping
                                ? 'Cash on Delivery Nationwide'
                                : 'Free shipping on all orders',
                              shippingBarSubtitle: 'Standard Delivery · PostEx, Speedaf & TCS',
                            }));
                          }}
                          className="accent-emerald-600 w-4 h-4"
                        />
                      </label>

                      <label className="flex items-center justify-between p-3 rounded-lg bg-neutral-50 border border-neutral-200 cursor-pointer">
                        <div>
                          <p className="text-xs font-bold text-neutral-900">
                            Enable Direct Cash on Delivery (COD) Checkout Form
                          </p>
                          <p className="text-[11px] text-neutral-500">
                            Turn off to route checkout strictly through both WhatsApp numbers
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={cmsDraft.codEnabled}
                          onChange={(e) =>
                            setCmsDraft((p) => ({ ...p, codEnabled: e.target.checked }))
                          }
                          className="accent-[#FB7701] w-4 h-4"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Section 4: Social Media Accounts */}
                  <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
                    <div className="border-b border-neutral-100 pb-3">
                      <h3 className="text-sm font-bold text-neutral-900">
                        4. Social Media Pages &amp; Accounts (Facebook, TikTok, Instagram)
                      </h3>
                      <p className="text-[11px] text-neutral-500 mt-0.5">
                        Add your page links or @usernames. Active links automatically appear in
                        your website footer, mobile menu, and Contact Us page.
                      </p>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-neutral-700 mb-1">
                          <span className="w-5 h-5 rounded bg-[#1877F2] text-white inline-flex items-center justify-center">
                            <FacebookSvg className="w-3 h-3" />
                          </span>
                          Facebook Page Link
                        </label>
                        <input
                          type="text"
                          value={cmsDraft.facebookUrl || ''}
                          onChange={(e) =>
                            setCmsDraft((p) => ({ ...p, facebookUrl: e.target.value }))
                          }
                          placeholder="https://www.facebook.com/yourpage"
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                        />
                      </div>

                      <div>
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-neutral-700 mb-1">
                          <span className="w-5 h-5 rounded bg-[#111111] text-white inline-flex items-center justify-center">
                            <TikTokSvg className="w-3 h-3" />
                          </span>
                          TikTok Account Link
                        </label>
                        <input
                          type="text"
                          value={cmsDraft.tiktokUrl || ''}
                          onChange={(e) =>
                            setCmsDraft((p) => ({ ...p, tiktokUrl: e.target.value }))
                          }
                          placeholder="https://www.tiktok.com/@youraccount"
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                        />
                      </div>

                      <div>
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-neutral-700 mb-1">
                          <span className="w-5 h-5 rounded bg-gradient-to-r from-[#833AB4] via-[#E1306C] to-[#F77737] text-white inline-flex items-center justify-center">
                            <InstagramSvg className="w-3 h-3" />
                          </span>
                          Instagram Account Link
                        </label>
                        <input
                          type="text"
                          value={cmsDraft.instagramUrl || ''}
                          onChange={(e) =>
                            setCmsDraft((p) => ({ ...p, instagramUrl: e.target.value }))
                          }
                          placeholder="https://www.instagram.com/youraccount"
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section 5: Timed Flash Deal & Countdown Controls */}
                  <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
                    <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                      <div className="flex items-center gap-2">
                        <Zap className="w-4 h-4 text-[#FB7701]" />
                        <h3 className="text-sm font-bold text-neutral-900">
                          5. Timed Flash Deal &amp; Live Countdown (ٹائمنگ والی ڈیل)
                        </h3>
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cmsDraft.flashDealEnabled !== false}
                          onChange={(e) =>
                            setCmsDraft((p) => ({ ...p, flashDealEnabled: e.target.checked }))
                          }
                          className="accent-[#FB7701]"
                        />
                        Show Timed Deal
                      </label>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Flash Deal Heading
                      </label>
                      <input
                        type="text"
                        value={cmsDraft.flashDealTitle || ''}
                        onChange={(e) =>
                          setCmsDraft((p) => ({ ...p, flashDealTitle: e.target.value }))
                        }
                        placeholder="LIGHTNING DEALS · Limited-Time Flash Sale"
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="text-xs font-semibold text-neutral-700 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#FB7701]" />
                          Deal Countdown End Date &amp; Time
                        </label>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-orange-50 text-[#FB7701] border border-orange-200">
                          {cmsDraft.flashDealEndsAt &&
                          Number.isFinite(Date.parse(cmsDraft.flashDealEndsAt))
                            ? Date.parse(cmsDraft.flashDealEndsAt) > Date.now()
                              ? `Ends: ${new Date(cmsDraft.flashDealEndsAt).toLocaleString()}`
                              : 'Deal Expired — Set new time'
                            : 'Daily 24h Auto Loop'}
                        </span>
                      </div>

                      <input
                        type="datetime-local"
                        value={toLocalDateTimeInput(cmsDraft.flashDealEndsAt)}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCmsDraft((p) => ({
                            ...p,
                            flashDealEndsAt: val ? new Date(val).toISOString() : '',
                          }));
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono-num"
                      />

                      <div className="flex flex-wrap items-center gap-1.5">
                        {[
                          { label: '+6 Hours', hrs: 6 },
                          { label: '+12 Hours', hrs: 12 },
                          { label: '+24 Hours', hrs: 24 },
                          { label: '+48 Hours', hrs: 48 },
                          { label: '+7 Days', hrs: 168 },
                        ].map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => applyQuickFlashDuration(preset.hrs)}
                            className="px-2.5 py-1 rounded-md border border-neutral-300 hover:border-[#FB7701] hover:bg-orange-50 text-[11px] font-semibold text-neutral-800 cursor-pointer"
                          >
                            {preset.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setCmsDraft((p) => ({ ...p, flashDealEndsAt: '' }))}
                          className="px-2.5 py-1 rounded-md border border-neutral-200 hover:border-red-400 text-[11px] font-semibold text-neutral-600 cursor-pointer"
                        >
                          Reset (24h Loop)
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-neutral-100">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold text-neutral-700">
                          Flash Deal Products ({(cmsDraft.flashDealProductIds || []).length}/12 selected)
                        </label>
                        {(cmsDraft.flashDealProductIds || []).length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setCmsDraft((p) => ({ ...p, flashDealProductIds: [] }))
                            }
                            className="text-[11px] font-semibold text-neutral-600 hover:text-[#FB7701] underline cursor-pointer"
                          >
                            Clear (Auto Top Deals)
                          </button>
                        )}
                      </div>

                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={flashPickerSearch}
                          onChange={(e) => setFlashPickerSearch(e.target.value)}
                          placeholder="Search products to include in Timed Flash Deal..."
                          className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-neutral-300 text-xs"
                        />
                      </div>

                      <div className="max-h-52 overflow-y-auto border border-neutral-200 rounded-lg divide-y divide-neutral-100">
                        {products
                          .filter((pr) => {
                            if (!pr.isActive) return false;
                            const q = flashPickerSearch.trim().toLowerCase();
                            if (!q) return true;
                            return (
                              pr.title.toLowerCase().includes(q) ||
                              pr.category.toLowerCase().includes(q) ||
                              pr.id.toLowerCase().includes(q) ||
                              (pr.sku || '').toLowerCase().includes(q)
                            );
                          })
                          .slice(0, 60)
                          .map((pr) => {
                            const selected = (cmsDraft.flashDealProductIds || []).includes(pr.id);
                            return (
                              <label
                                key={`flash-pick-${pr.id}`}
                                className={`flex items-center gap-2.5 p-2 cursor-pointer text-xs transition-colors ${
                                  selected ? 'bg-orange-50/70' : 'hover:bg-neutral-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={selected}
                                  onChange={() => {
                                    setCmsDraft((p) => {
                                      const current = p.flashDealProductIds || [];
                                      if (current.includes(pr.id)) {
                                        return {
                                          ...p,
                                          flashDealProductIds: current.filter((id) => id !== pr.id),
                                        };
                                      }
                                      if (current.length >= 12) return p;
                                      return {
                                        ...p,
                                        flashDealProductIds: [...current, pr.id],
                                      };
                                    });
                                  }}
                                  className="accent-[#FB7701] shrink-0"
                                />
                                <img
                                  src={pr.imageUrl}
                                  alt={pr.title}
                                  className="w-8 h-8 rounded object-cover shrink-0 bg-neutral-100"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="font-semibold text-neutral-900 truncate">
                                    {pr.title}
                                  </p>
                                  <p className="text-[10px] text-neutral-500 font-mono-num">
                                    {formatPkr(pr.pricePkr)} · -{pr.discountPercent}% · {pr.category}
                                  </p>
                                </div>
                              </label>
                            );
                          })}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </form>
          )}

          {/* TAB: SEO METADATA & OPENGRAPH MANAGER */}
          {activeTab === 'seo' && (() => {
            const resolvedTitle =
              (cmsDraft.seoTitle || '').trim() ||
              `${cmsDraft.brandName || 'Zenova Mart'} — Pakistan Online Shopping & Cash on Delivery`;
            const resolvedDesc =
              (cmsDraft.seoDescription || '').trim() ||
              'Shop Zenova Mart Pakistan for homeware, smart gadgets, fashion & everyday essentials with fast nationwide Cash on Delivery and WhatsApp order support.';
            const resolvedSiteName =
              (cmsDraft.ogSiteName || '').trim() || cmsDraft.brandName || 'Zenova Mart';
            const resolvedOgTitle = (cmsDraft.ogTitle || '').trim() || resolvedTitle;
            const resolvedOgDesc = (cmsDraft.ogDescription || '').trim() || resolvedDesc;
            const resolvedCanonical =
              (cmsDraft.seoCanonicalUrl || '').trim() || 'https://zenovamart.indevs.in/';
            const resolvedDomainLabel = (() => {
              try {
                return new URL(resolvedCanonical).hostname.toUpperCase();
              } catch {
                return 'ZENOVAMART.INDEVS.IN';
              }
            })();
            const resolvedOgPreviewImg =
              (cmsDraft.ogImageUrl || '').trim() ||
              '/src/assets/images/product_shoe_washing_bag_1795872664971.jpg';
            const titleLen = (cmsDraft.seoTitle || '').trim().length;
            const descLen = (cmsDraft.seoDescription || '').trim().length;
            const keywordList = (cmsDraft.seoKeywords || '')
              .split(',')
              .map((k) => k.trim())
              .filter(Boolean);
            const suggestedKeywords = [
              'Online Shopping Pakistan',
              'Cash on Delivery Pakistan',
              'Zenova Mart Pakistan',
              'Homeware & Kitchen',
              'Smart Gadgets',
              'Factory Direct Deals',
              'Fast Nationwide Delivery',
              'WhatsApp Order Support',
            ];

            return (
              <form onSubmit={handleSaveCmsConfig} className="space-y-6">
                <div className="bg-white border border-neutral-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-bold text-neutral-900 flex items-center gap-2">
                      <Search className="w-5 h-5 text-[#FB7701]" />
                      SEO Metadata &amp; OpenGraph Manager
                    </h2>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Dynamically update site-wide Google Search meta titles, descriptions,
                      keywords, robots directives, and social share cards without code changes.
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleResetSeoDefaults}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-neutral-300 hover:border-neutral-900 text-xs font-semibold text-neutral-800 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset SEO Defaults
                    </button>
                    <button
                      type="submit"
                      disabled={savingCms || uploadingOgImage}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#FB7701] hover:bg-[#e56a00] text-white text-xs font-bold cursor-pointer shadow-xs disabled:opacity-60"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {savingCms ? 'Publishing...' : 'Save & Publish SEO Metadata'}
                    </button>
                  </div>
                </div>

                {cmsError && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                    {cmsError}
                  </p>
                )}

                {/* Live Search & Social Previews */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Google SERP Snippet Preview */}
                  <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                    <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                      <span className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                        <Eye className="w-4 h-4 text-[#FB7701]" />
                        Live Google Search Preview
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          (cmsDraft.seoRobots || '').startsWith('noindex')
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {(cmsDraft.seoRobots || '').startsWith('noindex')
                          ? 'Hidden from Search (NoIndex)'
                          : 'Search Indexed'}
                      </span>
                    </div>

                    <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 space-y-1.5">
                      <div className="flex items-center gap-2 text-xs text-neutral-700">
                        <span className="w-5 h-5 rounded-full bg-[#FB7701] text-white font-extrabold text-[9px] flex items-center justify-center shrink-0">
                          ZM
                        </span>
                        <div className="min-w-0 leading-tight">
                          <p className="text-[11px] font-semibold text-neutral-900 truncate">
                            {resolvedSiteName}
                          </p>
                          <p className="text-[10px] text-neutral-500 truncate">
                            {resolvedCanonical}
                          </p>
                        </div>
                      </div>
                      <p className="text-sm sm:text-[15px] font-semibold text-[#1a0dab] leading-snug line-clamp-2">
                        {resolvedTitle}
                      </p>
                      <p className="text-xs text-neutral-600 leading-relaxed line-clamp-3">
                        {resolvedDesc}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500">
                      <span>
                        Title:{' '}
                        <strong
                          className={
                            titleLen >= 30 && titleLen <= 65
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }
                        >
                          {titleLen}/100 chars
                        </strong>{' '}
                        (Best: 30–60)
                      </span>
                      <span>
                        Description:{' '}
                        <strong
                          className={
                            descLen >= 110 && descLen <= 165
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }
                        >
                          {descLen}/300 chars
                        </strong>{' '}
                        (Best: 120–160)
                      </span>
                    </div>
                  </div>

                  {/* OpenGraph / WhatsApp Social Card Preview */}
                  <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                    <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                      <span className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                        <Share2 className="w-4 h-4 text-[#FB7701]" />
                        Live OpenGraph &amp; WhatsApp Share Card
                      </span>
                      <span className="text-[10px] font-semibold text-neutral-500">
                        {resolvedSiteName}
                      </span>
                    </div>

                    <div className="rounded-xl border border-neutral-200 overflow-hidden bg-white shadow-2xs">
                      <div className="h-36 bg-neutral-100 overflow-hidden flex items-center justify-center">
                        <img
                          src={resolvedOgPreviewImg}
                          alt="OpenGraph share card preview"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-3 bg-neutral-50 border-t border-neutral-200 space-y-1">
                        <p className="text-[10px] font-bold tracking-wider uppercase text-neutral-500 truncate">
                          {resolvedDomainLabel}
                        </p>
                        <p className="text-xs font-bold text-neutral-900 line-clamp-1">
                          {resolvedOgTitle}
                        </p>
                        <p className="text-[11px] text-neutral-600 line-clamp-2">
                          {resolvedOgDesc}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* SEO & OpenGraph Editable Controls */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Section 1: Search Meta Tags */}
                  <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
                    <h3 className="text-sm font-bold text-neutral-900 border-b border-neutral-100 pb-3">
                      1. Search Engine Meta Tags (&lt;title&gt;, Description &amp; Keywords)
                    </h3>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-semibold text-neutral-700">
                          Site-Wide SEO Meta Title
                        </label>
                        <span className="text-[10px] font-mono-num text-neutral-500">
                          {titleLen}/100
                        </span>
                      </div>
                      <input
                        type="text"
                        maxLength={100}
                        value={cmsDraft.seoTitle || ''}
                        onChange={(e) =>
                          setCmsDraft((p) => ({ ...p, seoTitle: e.target.value }))
                        }
                        placeholder="Zenova Mart — Pakistan Online Shopping & Cash on Delivery"
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-semibold text-neutral-700">
                          Meta Description
                        </label>
                        <span className="text-[10px] font-mono-num text-neutral-500">
                          {descLen}/300
                        </span>
                      </div>
                      <textarea
                        rows={3}
                        maxLength={300}
                        value={cmsDraft.seoDescription || ''}
                        onChange={(e) =>
                          setCmsDraft((p) => ({ ...p, seoDescription: e.target.value }))
                        }
                        placeholder="Shop Zenova Mart Pakistan for homeware, smart gadgets, fashion & everyday essentials with fast nationwide Cash on Delivery..."
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold text-neutral-700">
                          Meta Keywords (Comma-Separated)
                        </label>
                        <span className="text-[10px] font-mono-num text-neutral-500">
                          {(cmsDraft.seoKeywords || '').length}/400
                        </span>
                      </div>
                      <textarea
                        rows={2}
                        maxLength={400}
                        value={cmsDraft.seoKeywords || ''}
                        onChange={(e) =>
                          setCmsDraft((p) => ({ ...p, seoKeywords: e.target.value }))
                        }
                        placeholder="Zenova Mart, online shopping Pakistan, Cash on Delivery, smart gadgets"
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {suggestedKeywords.map((kw) => {
                          const exists = keywordList.some(
                            (k) => k.toLowerCase() === kw.toLowerCase()
                          );
                          return (
                            <button
                              key={kw}
                              type="button"
                              onClick={() => {
                                setCmsDraft((p) => {
                                  const existing = (p.seoKeywords || '')
                                    .split(',')
                                    .map((item) => item.trim())
                                    .filter(Boolean);
                                  if (
                                    existing.some(
                                      (item) => item.toLowerCase() === kw.toLowerCase()
                                    )
                                  ) {
                                    return p;
                                  }
                                  const nextStr = [...existing, kw].join(', ').slice(0, 400);
                                  return { ...p, seoKeywords: nextStr };
                                });
                              }}
                              disabled={exists}
                              className={`px-2 py-1 rounded-md text-[10px] font-semibold border transition-colors ${
                                exists
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700 cursor-default'
                                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:border-[#FB7701] hover:text-[#FB7701] cursor-pointer'
                              }`}
                            >
                              {exists ? '✓ ' : '+ '}
                              {kw}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-neutral-700 mb-1">
                          Canonical URL Override (optional)
                        </label>
                        <input
                          type="url"
                          maxLength={200}
                          value={cmsDraft.seoCanonicalUrl || ''}
                          onChange={(e) =>
                            setCmsDraft((p) => ({ ...p, seoCanonicalUrl: e.target.value }))
                          }
                          placeholder="https://zenovamart.indevs.in/"
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                        />
                        <p className="text-[10px] text-neutral-500 mt-1">
                          Must start with https:// or leave blank to use current domain.
                        </p>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-neutral-700 mb-1">
                          Search Robots Directive
                        </label>
                        <select
                          value={
                            cmsDraft.seoRobots ||
                            'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
                          }
                          onChange={(e) =>
                            setCmsDraft((p) => ({ ...p, seoRobots: e.target.value }))
                          }
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300 bg-white text-xs"
                        >
                          <option value="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
                            Index &amp; Follow — Large Previews (Recommended)
                          </option>
                          <option value="index, follow">Index &amp; Follow — Standard</option>
                          <option value="noindex, follow">NoIndex, Follow (Hide Page)</option>
                          <option value="noindex, nofollow">NoIndex, NoFollow (Private)</option>
                        </select>
                      </div>
                    </div>

                    <div className="pt-1 border-t border-neutral-100">
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-semibold text-neutral-700">
                          Google Analytics 4 (GA4) Measurement ID
                        </label>
                        <span className="text-[10px] font-semibold text-emerald-700">
                          Day-1 Event Tracking
                        </span>
                      </div>
                      <input
                        type="text"
                        maxLength={32}
                        value={cmsDraft.gaMeasurementId || ''}
                        onChange={(e) =>
                          setCmsDraft((p) => ({
                            ...p,
                            gaMeasurementId: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''),
                          }))
                        }
                        placeholder="G-XXXXXXXXXX"
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono-num"
                      />
                      <p className="text-[10px] text-neutral-500 mt-1">
                        Format: <span className="font-mono-num">G-XXXXXXXXXX</span>. Enables GA4 page views, product views, add-to-cart, COD checkout &amp; WhatsApp lead tracking with Cookie Consent Mode.
                      </p>
                    </div>
                  </div>

                  {/* Section 2: OpenGraph & Social Share Tags */}
                  <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
                    <h3 className="text-sm font-bold text-neutral-900 border-b border-neutral-100 pb-3">
                      2. OpenGraph (Facebook / WhatsApp) &amp; Twitter Card Tags
                    </h3>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-semibold text-neutral-700">
                          OG Site Name (og:site_name)
                        </label>
                        <span className="text-[10px] font-mono-num text-neutral-500">
                          {(cmsDraft.ogSiteName || '').length}/60
                        </span>
                      </div>
                      <input
                        type="text"
                        maxLength={60}
                        value={cmsDraft.ogSiteName || ''}
                        onChange={(e) =>
                          setCmsDraft((p) => ({ ...p, ogSiteName: e.target.value }))
                        }
                        placeholder="Zenova Mart"
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-semibold text-neutral-700">
                          OpenGraph Title (og:title · twitter:title)
                        </label>
                        <span className="text-[10px] font-mono-num text-neutral-500">
                          {(cmsDraft.ogTitle || '').length}/100
                        </span>
                      </div>
                      <input
                        type="text"
                        maxLength={100}
                        value={cmsDraft.ogTitle || ''}
                        onChange={(e) =>
                          setCmsDraft((p) => ({ ...p, ogTitle: e.target.value }))
                        }
                        placeholder="Leave blank to reuse Site-Wide SEO Meta Title"
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-semibold text-neutral-700">
                          OpenGraph Description (og:description · twitter:description)
                        </label>
                        <span className="text-[10px] font-mono-num text-neutral-500">
                          {(cmsDraft.ogDescription || '').length}/300
                        </span>
                      </div>
                      <textarea
                        rows={3}
                        maxLength={300}
                        value={cmsDraft.ogDescription || ''}
                        onChange={(e) =>
                          setCmsDraft((p) => ({ ...p, ogDescription: e.target.value }))
                        }
                        placeholder="Leave blank to reuse SEO Meta Description"
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                      />
                    </div>

                    <div className="space-y-2.5 pt-1">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold text-neutral-700">
                          Default Social Share Banner Image (og:image)
                        </label>
                        {(cmsDraft.ogImageUrl || '').trim() && (
                          <button
                            type="button"
                            onClick={() => setCmsDraft((p) => ({ ...p, ogImageUrl: '' }))}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                            Reset to Default Image
                          </button>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111111] hover:bg-[#FB7701] text-white text-xs font-bold cursor-pointer transition-colors shrink-0">
                          <Upload className="w-3.5 h-3.5" />
                          {uploadingOgImage ? 'Uploading...' : 'Upload Share Banner'}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={handleOgImageUpload}
                            className="hidden"
                          />
                        </label>

                        {(cmsDraft.ogImageUrl || '').startsWith('data:') ? (
                          <div className="flex-1 flex items-center justify-between px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                            <span className="flex items-center gap-1.5 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              Custom OG image uploaded &amp; ready
                            </span>
                          </div>
                        ) : (
                          <input
                            type="text"
                            maxLength={400}
                            value={cmsDraft.ogImageUrl || ''}
                            onChange={(e) =>
                              setCmsDraft((p) => ({ ...p, ogImageUrl: e.target.value }))
                            }
                            placeholder="https://... or /assets/hero-banner-studio.jpg"
                            className="flex-1 px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                          />
                        )}
                      </div>
                      <p className="text-[10px] text-neutral-500">
                        Recommended: 1200×630 or 760×760 PNG/JPG/WebP. Applies to homepage &amp;
                        category links; individual product links automatically use their own
                        product photo.
                      </p>
                    </div>
                  </div>
                </div>
              </form>
            );
          })()}

          {/* TAB 5: COMPLAINTS & SUPPORT */}
          {activeTab === 'complaints' && !isOwnerAdmin && (
            <div className="bg-white border border-neutral-200 rounded-xl p-8 text-center space-y-2 text-xs">
              <Headphones className="w-8 h-8 text-[#FB7701] mx-auto" />
              <p className="text-sm font-bold text-neutral-900">Owner-Only Complaints Inbox</p>
              <p className="text-neutral-600 max-w-md mx-auto">
                Support tickets and customer phone numbers are protected for the primary store
                owner.
              </p>
            </div>
          )}
          {activeTab === 'complaints' && isOwnerAdmin && (
            <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-neutral-200 flex items-center justify-between">
                <h2 className="text-sm font-bold text-neutral-900">
                  Customer Complaints & Support Tickets
                </h2>
                <span className="text-xs text-neutral-500">
                  Helplines: {WHATSAPP_NUMBERS.primary.display} · {WHATSAPP_NUMBERS.secondary.display}
                </span>
              </div>

              {tickets.length === 0 ? (
                <div className="p-12 text-center text-xs text-neutral-500">
                  <Headphones className="w-10 h-10 text-neutral-300 mx-auto mb-2" />
                  No customer complaints submitted yet.
                </div>
              ) : (
                <div className="divide-y divide-neutral-100">
                  {tickets.map((tkt) => (
                    <div
                      key={tkt.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                    >
                      <div className="space-y-1 max-w-2xl">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num font-bold text-neutral-900">
                            {tkt.ticketCode}
                          </span>
                          <span className="text-neutral-400">·</span>
                          <span className="font-semibold text-neutral-800">{tkt.subject}</span>
                        </div>
                        <p className="text-neutral-700">{tkt.message}</p>
                        <p className="text-[11px] text-neutral-500 font-mono-num">
                          Customer: {tkt.customerName} · {tkt.phone}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          value={tkt.status}
                          onChange={(e) =>
                            void updateSupportTicketStatus(
                              tkt.id,
                              e.target.value as TicketStatus
                            ).then(() => showToast(`Ticket ${tkt.ticketCode} updated.`))
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white text-xs font-semibold"
                        >
                          <option value="Open">Open</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Resolved">Resolved</option>
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 6: TEAM ROLES (CEO / MANAGER / ADMIN / STAFF) & VAULT SECURITY LOCK */}
          {activeTab === 'team' && (
            <div className="space-y-6">
              {/* Attach Team Member Card */}
              <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#FB7701]" />
                      Team Credentials & Roles (CEO, Manager, Admin, Staff)
                    </h2>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Assign a Gmail and Password to each CEO, Manager, Admin, or Staff member.
                      Only people added here with a password can unlock the Admin Panel.
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-neutral-700 bg-neutral-100 px-3 py-1 rounded-lg">
                    Your Role: {adminRole}
                  </span>
                </div>

                {isOwnerAdmin ? (
                  <form
                    onSubmit={handleAttachTeamMember}
                    className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pt-1"
                  >
                    <div className="md:col-span-3">
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={inviteName}
                        onChange={(e) => setInviteName(e.target.value)}
                        placeholder="e.g. Tariq Mahmood"
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Authorized Gmail *
                      </label>
                      <input
                        type="email"
                        required
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        placeholder="colleague@gmail.com"
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Login Password *
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={invitePassword}
                        onChange={(e) => setInvitePassword(e.target.value)}
                        placeholder="Min 6 chars"
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Role *
                      </label>
                      <select
                        value={inviteRole}
                        onChange={(e) => setInviteRole(e.target.value as AdminRole)}
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs bg-white font-semibold"
                      >
                        <option value="CEO">CEO</option>
                        <option value="Manager">Manager</option>
                        <option value="Admin">Admin</option>
                        <option value="Staff">Staff</option>
                      </select>
                    </div>
                    <div className="md:col-span-2">
                      <button
                        type="submit"
                        disabled={savingTeam}
                        className="w-full py-2 px-3 rounded-lg bg-[#FB7701] hover:bg-[#e56a00] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        {savingTeam ? 'Saving...' : 'Add with Password'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="p-3 rounded-lg bg-neutral-50 border border-neutral-200 text-xs text-neutral-600">
                    Only the root owner ({ADMIN_EMAIL}) can add or modify team member credentials.
                  </div>
                )}

                {teamError && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                    {teamError}
                  </p>
                )}

                {isOwnerAdmin && (
                  <div className="overflow-x-auto border border-neutral-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-neutral-200 bg-neutral-50 text-neutral-600 font-semibold">
                          <th className="py-2.5 px-4">Team Member</th>
                          <th className="py-2.5 px-4">Gmail</th>
                          <th className="py-2.5 px-4">Role</th>
                          <th className="py-2.5 px-4">Access & Password</th>
                          <th className="py-2.5 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100">
                        <tr className="bg-orange-50/30">
                          <td className="py-3 px-4 font-bold text-neutral-900">
                            Store Owner (Root)
                          </td>
                          <td className="py-3 px-4 font-mono-num text-neutral-700">
                            {ADMIN_EMAIL}
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded bg-[#111111] text-white text-[11px] font-bold">
                              CEO
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span className="text-emerald-700 font-semibold">Active · Primary Password</span>
                          </td>
                          <td className="py-3 px-4 text-right text-neutral-400">Protected</td>
                        </tr>

                        {teamInvites.map((inv) => (
                          <tr key={inv.id} className="hover:bg-neutral-50/70">
                            <td className="py-3 px-4 font-semibold text-neutral-900">
                              {inv.name}
                            </td>
                            <td className="py-3 px-4 font-mono-num text-neutral-700">
                              {inv.email}
                            </td>
                            <td className="py-3 px-4">
                              <select
                                value={inv.role}
                                onChange={(e) =>
                                  void handleUpdateMemberRoleOrStatus(inv, {
                                    role: e.target.value as AdminRole,
                                  })
                                }
                                className="px-2.5 py-1 rounded-md border border-neutral-300 bg-white text-xs font-semibold"
                              >
                                <option value="CEO">CEO</option>
                                <option value="Manager">Manager</option>
                                <option value="Admin">Admin</option>
                                <option value="Staff">Staff</option>
                              </select>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleUpdateMemberRoleOrStatus(inv, {
                                      status:
                                        inv.status === 'Active' ? 'Suspended' : 'Active',
                                    })
                                  }
                                  className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                                    inv.status === 'Active'
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-red-50 text-red-700 border border-red-200'
                                  }`}
                                >
                                  {inv.status}
                                </button>
                                <span
                                  className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                                    inv.passwordHash
                                      ? 'bg-neutral-100 text-neutral-700'
                                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                                  }`}
                                >
                                  {inv.passwordHash ? 'Password Active ✓' : 'Needs Password'}
                                </span>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right">
                              {resetPassTargetId === inv.id ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <input
                                    type="password"
                                    minLength={6}
                                    value={resetPassValue}
                                    onChange={(e) => setResetPassValue(e.target.value)}
                                    placeholder="New pass (6+)"
                                    className="w-28 px-2 py-1 rounded border border-neutral-300 text-xs"
                                  />
                                  <button
                                    type="button"
                                    disabled={savingTeam}
                                    onClick={() => void handleResetMemberPassword(inv)}
                                    className="px-2.5 py-1 rounded bg-[#FB7701] text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setResetPassTargetId(null);
                                      setResetPassValue('');
                                    }}
                                    className="px-2 py-1 rounded border border-neutral-200 text-[11px] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setResetPassTargetId(inv.id);
                                      setResetPassValue('');
                                      setTeamError('');
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 hover:border-[#FB7701] text-neutral-700 font-semibold cursor-pointer"
                                  >
                                    <KeyRound className="w-3 h-3" />
                                    {inv.passwordHash ? 'Reset Pass' : 'Set Pass'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleRemoveTeamMember(inv)}
                                    aria-label={`Remove ${inv.email}`}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 hover:border-red-600 hover:text-red-600 text-neutral-500 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Remove
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Admin Vault Lock & Password Controls */}
              <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-[#FB7701]" />
                      Admin Panel Lock & Password Security
                    </h2>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Protects the Admin Panel with both your authorized Gmail and a dedicated lock
                      password.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleLockPanelNow}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111111] hover:bg-[#FB7701] text-white text-xs font-bold cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Lock Admin Panel Now
                  </button>
                </div>

                {envOverride ? (
                  <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                    Password lock is managed via your server secret (
                    <code className="font-mono-num">ADMIN_PANEL_PASSWORD</code>). Update it in
                    your environment Secrets panel whenever you want to rotate it.
                  </div>
                ) : isOwnerAdmin ? (
                  <form
                    onSubmit={handleChangeVaultPassword}
                    className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end pt-1"
                  >
                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Current Password
                      </label>
                      <input
                        type="password"
                        required
                        value={currentLockPass}
                        onChange={(e) => setCurrentLockPass(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        New Password (min 6 chars)
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={nextLockPass}
                        onChange={(e) => setNextLockPass(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Confirm New Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={confirmNextLockPass}
                        onChange={(e) => setConfirmNextLockPass(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                      />
                    </div>
                    <div>
                      <button
                        type="submit"
                        disabled={changingPassword}
                        className="w-full py-2 px-4 rounded-lg bg-[#111111] hover:bg-[#FB7701] text-white text-xs font-bold cursor-pointer"
                      >
                        {changingPassword ? 'Updating...' : 'Update Lock Password'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="p-3.5 rounded-lg bg-neutral-50 border border-neutral-200 text-xs text-neutral-600">
                    Vault Lock is active. Only the primary store owner ({ADMIN_EMAIL}) can update
                    the Admin Panel lock password.
                  </div>
                )}

                {passwordErr && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                    {passwordErr}
                  </p>
                )}
                {passwordMsg && (
                  <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
                    {passwordMsg}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* TAB 7: WEBSITE BACKUP & DISASTER RECOVERY */}
          {activeTab === 'backup' && (
            <div className="space-y-6">
              <div className="bg-white border border-neutral-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-neutral-900 flex items-center gap-2">
                    <Database className="w-4 h-4 text-[#FB7701]" />
                    Website Backup &amp; Restore Center
                  </h2>
                  <p className="text-xs text-neutral-600 max-w-2xl">
                    Download a complete JSON snapshot of your Zenova Mart store (Products, Photos,
                    Categories, Storefront CMS &amp; SEO settings). If anything breaks or changes
                    by mistake, upload your backup file below to restore your site cleanly.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-lg bg-neutral-100 text-neutral-800 font-semibold font-mono-num">
                    {products.length} Products
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-neutral-100 text-neutral-800 font-semibold font-mono-num">
                    {categories.length} Categories
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* DOWNLOAD BACKUP CARD */}
                <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4 flex flex-col justify-between">
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3 border-b border-neutral-100 pb-3">
                      <div>
                        <h3 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
                          <Download className="w-4 h-4 text-[#FB7701]" />
                          1. Download Full Backup (.json)
                        </h3>
                        <p className="text-[11px] text-neutral-500 mt-0.5">
                          Save a safe copy of your live store to your computer or phone.
                        </p>
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Export
                      </span>
                    </div>

                    <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3.5 space-y-2.5 text-xs">
                      <p className="font-bold text-neutral-800">Included in backup:</p>
                      <ul className="space-y-1.5 text-neutral-600">
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>Storefront CMS, Hero, Delivery Fees, Logo &amp; SEO Metadata</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>All Categories, Subcategories &amp; Category Cover Photos</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>Full Product Catalog, Pricing, Colors &amp; Multi-Angle Photos</span>
                        </li>
                      </ul>

                      <div className="pt-2 border-t border-neutral-200 space-y-2">
                        <label className="flex items-center gap-2 cursor-pointer text-neutral-700">
                          <input
                            type="checkbox"
                            checked={backupIncludeSeed}
                            onChange={(e) => setBackupIncludeSeed(e.target.checked)}
                            className="rounded border-neutral-300 text-[#FB7701]"
                          />
                          <span>Include default catalog items not yet edited</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer text-neutral-700">
                          <input
                            type="checkbox"
                            checked={backupIncludeReviews}
                            onChange={(e) => setBackupIncludeReviews(e.target.checked)}
                            className="rounded border-neutral-300 text-[#FB7701]"
                          />
                          <span>Include customer product reviews</span>
                        </label>
                        {isOwnerAdmin && (
                          <label className="flex items-center gap-2 cursor-pointer text-neutral-700">
                            <input
                              type="checkbox"
                              checked={backupIncludeOrders}
                              onChange={(e) => setBackupIncludeOrders(e.target.checked)}
                              className="rounded border-neutral-300 text-[#FB7701]"
                            />
                            <span>
                              Archive Orders &amp; Complaints history (read-only record)
                            </span>
                          </label>
                        )}
                      </div>
                    </div>

                    {lastBackupMeta && (
                      <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 space-y-1">
                        <p className="font-bold flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          Backup Ready: {lastBackupMeta.filename}
                        </p>
                        <p className="text-[11px] text-emerald-800 font-mono-num">
                          {lastBackupMeta.productsCount} products ·{' '}
                          {lastBackupMeta.categoriesCount} categories · {lastBackupMeta.sizeKb} KB
                        </p>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={exportingBackup}
                    onClick={() => void handleDownloadWebsiteBackup()}
                    className="w-full py-3 px-4 rounded-xl bg-[#FB7701] hover:bg-[#e56a00] disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-xs transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    {exportingBackup
                      ? 'Preparing Complete Backup...'
                      : 'Download Full Website Backup (.json)'}
                  </button>
                </div>

                {/* UPLOAD & RESTORE CARD */}
                <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4 flex flex-col justify-between">
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3 border-b border-neutral-100 pb-3">
                      <div>
                        <h3 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
                          <RotateCcw className="w-4 h-4 text-[#FB7701]" />
                          2. Upload &amp; Restore Backup
                        </h3>
                        <p className="text-[11px] text-neutral-500 mt-0.5">
                          Upload a previously downloaded `.json` backup to recover your website.
                        </p>
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-orange-50 text-[#FB7701] border border-orange-200">
                        Recovery
                      </span>
                    </div>

                    <label className="block rounded-xl border-2 border-dashed border-neutral-300 hover:border-[#FB7701] bg-neutral-50 hover:bg-orange-50/30 p-5 text-center cursor-pointer transition-colors">
                      <Upload className="w-6 h-6 text-[#FB7701] mx-auto mb-2" />
                      <p className="text-xs font-bold text-neutral-900">
                        {uploadedBackupName
                          ? `Selected: ${uploadedBackupName}`
                          : 'Click to Upload Backup File (.json)'}
                      </p>
                      <p className="text-[11px] text-neutral-500 mt-1">
                        Only valid Zenova Mart backup files up to 20 MB are accepted
                      </p>
                      <input
                        type="file"
                        accept=".json,application/json"
                        onChange={(e) => void handleSelectBackupFile(e)}
                        className="hidden"
                      />
                    </label>

                    {backupParseError && (
                      <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-800 flex items-start gap-2">
                        <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        <span>{backupParseError}</span>
                      </div>
                    )}

                    {parsedBackup && (
                      <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 space-y-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 pb-2">
                          <div>
                            <p className="font-bold text-neutral-900">
                              Verified Backup: {parsedBackup.brandName}
                            </p>
                            <p className="text-[11px] text-neutral-500">
                              Exported {new Date(parsedBackup.exportedAt).toLocaleString()} · by{' '}
                              {parsedBackup.exportedBy}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setParsedBackup(null);
                              setUploadedBackupName('');
                              setRestoreResult(null);
                              setRestoreConfirmed(false);
                              setRestoreError('');
                            }}
                            className="text-[11px] font-semibold text-neutral-600 hover:text-red-600 cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div className="bg-white rounded-lg border border-neutral-200 p-2">
                            <p className="text-sm font-extrabold font-mono-num text-neutral-900">
                              {parsedBackup.products.length}
                            </p>
                            <p className="text-[10px] text-neutral-500">Products</p>
                          </div>
                          <div className="bg-white rounded-lg border border-neutral-200 p-2">
                            <p className="text-sm font-extrabold font-mono-num text-neutral-900">
                              {parsedBackup.categories.length}
                            </p>
                            <p className="text-[10px] text-neutral-500">Categories</p>
                          </div>
                          <div className="bg-white rounded-lg border border-neutral-200 p-2">
                            <p className="text-sm font-extrabold font-mono-num text-neutral-900">
                              {parsedBackup.reviews?.length || 0}
                            </p>
                            <p className="text-[10px] text-neutral-500">Reviews</p>
                          </div>
                        </div>

                        <div className="space-y-1.5 pt-1">
                          <p className="font-bold text-neutral-800">Select sections to restore:</p>
                          <label className="flex items-center gap-2 cursor-pointer text-neutral-700">
                            <input
                              type="checkbox"
                              checked={restoreConfigOpt}
                              onChange={(e) => setRestoreConfigOpt(e.target.checked)}
                            />
                            <span>Storefront CMS, Delivery Settings &amp; SEO Metadata</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer text-neutral-700">
                            <input
                              type="checkbox"
                              checked={restoreCategoriesOpt}
                              onChange={(e) => setRestoreCategoriesOpt(e.target.checked)}
                            />
                            <span>Categories &amp; Subcategories ({parsedBackup.categories.length})</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer text-neutral-700">
                            <input
                              type="checkbox"
                              checked={restoreProductsOpt}
                              onChange={(e) => setRestoreProductsOpt(e.target.checked)}
                            />
                            <span>Products Catalog &amp; Photos ({parsedBackup.products.length})</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer text-neutral-700">
                            <input
                              type="checkbox"
                              checked={restoreReviewsOpt}
                              onChange={(e) => setRestoreReviewsOpt(e.target.checked)}
                            />
                            <span>Missing Customer Reviews ({parsedBackup.reviews?.length || 0})</span>
                          </label>
                        </div>

                        <div className="pt-2 border-t border-neutral-200 space-y-2">
                          <p className="font-bold text-neutral-800">Restore Mode:</p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setRestoreReplaceMode(false)}
                              className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                                !restoreReplaceMode
                                  ? 'border-[#FB7701] bg-orange-50/60 text-neutral-900'
                                  : 'border-neutral-200 bg-white text-neutral-600'
                              }`}
                            >
                              <p className="font-bold text-[11px]">Safe Merge (Recommended)</p>
                              <p className="text-[10px] opacity-80">
                                Restores &amp; updates backup items without deleting newer items.
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => setRestoreReplaceMode(true)}
                              className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                                restoreReplaceMode
                                  ? 'border-red-500 bg-red-50 text-red-900'
                                  : 'border-neutral-200 bg-white text-neutral-600'
                              }`}
                            >
                              <p className="font-bold text-[11px] flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3" />
                                Exact Clean Replace
                              </p>
                              <p className="text-[10px] opacity-80">
                                Also removes live products/categories missing from this backup.
                              </p>
                            </button>
                          </div>
                        </div>

                        <label className="flex items-start gap-2 pt-2 border-t border-neutral-200 cursor-pointer text-neutral-800 font-semibold">
                          <input
                            type="checkbox"
                            checked={restoreConfirmed}
                            onChange={(e) => setRestoreConfirmed(e.target.checked)}
                            className="mt-0.5"
                          />
                          <span>
                            I confirm I want to restore this backup onto the live Zenova Mart store.
                          </span>
                        </label>
                      </div>
                    )}

                    {restoringBackup && restoreProgressMsg && (
                      <div className="rounded-lg bg-orange-50 border border-orange-200 p-3 text-xs text-orange-900 font-semibold">
                        {restoreProgressMsg}
                      </div>
                    )}

                    {restoreError && (
                      <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-800">
                        {restoreError}
                      </div>
                    )}

                    {restoreResult && (
                      <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-900 space-y-1">
                        <p className="font-bold flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          Website Restore Completed Successfully!
                        </p>
                        <p className="text-[11px]">
                          Config: {restoreResult.restoredConfig ? 'Updated' : 'Skipped'} ·
                          Categories: {restoreResult.categoriesRestored} · Products:{' '}
                          {restoreResult.productsRestored} · Reviews: {restoreResult.reviewsRestored}
                          {restoreResult.deletedProductsCount > 0 ||
                          restoreResult.deletedCategoriesCount > 0
                            ? ` · Cleaned ${restoreResult.deletedProductsCount} products / ${restoreResult.deletedCategoriesCount} categories`
                            : ''}
                        </p>
                        {restoreResult.warnings.length > 0 && (
                          <p className="text-[11px] text-amber-800">
                            Notes: {restoreResult.warnings.slice(0, 3).join(' ')}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={!parsedBackup || !restoreConfirmed || restoringBackup}
                    onClick={() => void handleRunRestoreBackup()}
                    className={`w-full py-3 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                      restoreReplaceMode
                        ? 'bg-red-600 hover:bg-red-700 text-white'
                        : 'bg-[#111111] hover:bg-[#FB7701] text-white'
                    }`}
                  >
                    <RotateCcw className="w-4 h-4" />
                    {restoringBackup
                      ? 'Restoring Website Backup...'
                      : restoreReplaceMode
                      ? 'Restore & Replace Live Catalog'
                      : 'Restore Website From Backup'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* ADD CATEGORY MODAL (With Locked Image Upload) */}
      {showAddCatModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setShowAddCatModal(false)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden my-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-neutral-900">
                Add New Storefront Category
              </h3>
              <button
                type="button"
                onClick={() => setShowAddCatModal(false)}
                className="w-8 h-8 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCategory} className="p-5 space-y-4">
              {catError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                  {catError}
                </p>
              )}

              <div className="p-4 rounded-xl border border-dashed border-neutral-300 bg-neutral-50 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                    <ImagePlus className="w-4 h-4 text-[#FB7701]" />
                    Category Image Upload *
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800">
                    <Lock className="w-3 h-3" />
                    Locked once published
                  </span>
                </div>

                <div className="flex items-center gap-4">
                  {newCatImage ? (
                    <img
                      src={newCatImage}
                      alt="Category preview"
                      className="w-20 h-20 rounded-full object-cover border border-neutral-300 bg-white"
                    />
                  ) : (
                    <div className="w-20 h-20 rounded-full border border-neutral-200 bg-white flex items-center justify-center text-neutral-400 text-[11px] text-center p-2">
                      No image
                    </div>
                  )}

                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#111111] hover:bg-[#FB7701] text-white text-xs font-semibold cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    Upload Category Image
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleNewCatImageUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Category Name *
                </label>
                <input
                  type="text"
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="e.g. Winter Essentials, Perfumes..."
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    First Subcategory (optional)
                  </label>
                  <input
                    type="text"
                    value={newCatFirstSub}
                    onChange={(e) => setNewCatFirstSub(e.target.value)}
                    placeholder="e.g. Men's Jackets"
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                  />
                </div>
                <div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 hover:border-[#111111] text-xs font-semibold cursor-pointer w-full justify-center">
                    <Upload className="w-3.5 h-3.5" />
                    {newCatFirstSubImage ? 'Subcategory Photo Ready ✓' : 'Subcategory Photo'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleNewCatFirstSubImageUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddCatModal(false)}
                  className="px-4 py-2 rounded-lg border border-neutral-300 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCat}
                  className="px-5 py-2 rounded-lg bg-[#FB7701] hover:bg-[#e56a00] text-white text-xs font-bold cursor-pointer"
                >
                  {savingCat ? 'Saving...' : 'Publish Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT CATEGORY MODAL */}
      {editingCategory && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setEditingCategory(null)}
        >
          <div
            className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden my-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-neutral-900">
                  Edit Category: {editingCategory.name}
                </h3>
                <p className="text-[11px] text-neutral-500">
                  Switch category anytime or edit name, sort order, and subcategories
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingCategory(null)}
                className="w-8 h-8 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveCategoryEdit}
              className="p-5 space-y-4 max-h-[82vh] overflow-y-auto"
            >
              {catError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                  {catError}
                </p>
              )}

              {/* Switch Selected Category Quickly Inside Modal */}
              <div className="flex items-center gap-2 bg-neutral-50 border border-neutral-200 rounded-lg p-2.5">
                <span className="text-[11px] font-semibold text-neutral-600 shrink-0">
                  Selected Category:
                </span>
                <select
                  value={editingCategory.id || editingCategory.name}
                  onChange={(e) => {
                    const key = e.target.value;
                    const idx = categories.findIndex((c) => (c.id || c.name) === key);
                    if (idx >= 0) {
                      openEditCategoryModal(categories[idx], idx);
                    }
                  }}
                  className="flex-1 px-2.5 py-1.5 rounded-md border border-neutral-300 text-xs bg-white font-semibold"
                >
                  {categories.map((c) => {
                    const key = c.id || c.name;
                    return (
                      <option key={key} value={key}>
                        {c.name}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Cover Image Preview / Change Anytime */}
              <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-3">
                  <img
                    src={
                      editCatNewImage ||
                      editingCategory.imageUrl ||
                      getCategoryDefaultImage(editingCategory.name)
                    }
                    alt={editingCategory.name}
                    draggable={false}
                    className="w-16 h-16 rounded-full object-cover border border-neutral-300 bg-white shrink-0"
                  />
                  <div className="space-y-0.5 text-xs">
                    <p className="font-bold text-neutral-900 flex items-center gap-1.5">
                      <ImagePlus className="w-3.5 h-3.5 text-[#FB7701]" />
                      Category Cover Image
                    </p>
                    <p className="text-[11px] text-neutral-500">
                      Upload a new photo anytime to replace this category cover.
                    </p>
                  </div>
                </div>

                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111111] hover:bg-[#FB7701] text-white text-xs font-semibold cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  {editCatNewImage ? 'Change Selected Preview' : 'Change Cover Photo'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleEditCatCoverUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Category Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editCatName}
                    onChange={(e) => setEditCatName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Display Order
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="1000"
                    value={editCatSortOrder}
                    onChange={(e) => setEditCatSortOrder(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono-num"
                  />
                </div>
              </div>

              {/* Subcategories Management */}
              <div className="border-t border-neutral-200 pt-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-neutral-900">
                    Subcategories ({editCatSubs.length}/30)
                  </p>
                  <span className="text-[11px] text-neutral-500">
                    Rename, upload photo, or remove subcategories
                  </span>
                </div>

                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {editCatSubs.map((sub, subIdx) => (
                    <div
                      key={subIdx}
                      className="flex items-center gap-2.5 p-2 rounded-lg border border-neutral-200 bg-neutral-50"
                    >
                      <img
                        src={
                          sub.imageUrl ||
                          editCatNewImage ||
                          editingCategory.imageUrl ||
                          getCategoryDefaultImage(editingCategory.name)
                        }
                        alt={sub.name}
                        draggable={false}
                        className="w-10 h-10 rounded-full object-cover border border-neutral-300 bg-white shrink-0"
                      />

                      <input
                        type="text"
                        value={sub.name}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditCatSubs((prev) =>
                            prev.map((item, i) =>
                              i === subIdx ? { ...item, name: val } : item
                            )
                          );
                        }}
                        className="flex-1 min-w-[120px] px-2.5 py-1.5 rounded-md border border-neutral-300 bg-white text-xs"
                      />

                      <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-neutral-300 hover:border-[#FB7701] bg-white text-[11px] font-semibold text-neutral-700 cursor-pointer shrink-0">
                        <Upload className="w-3 h-3" />
                        Photo
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => void handleEditSubRowImageUpload(subIdx, e)}
                          className="hidden"
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() =>
                          setEditCatSubs((prev) => prev.filter((_, i) => i !== subIdx))
                        }
                        aria-label={`Remove ${sub.name}`}
                        className="p-1.5 rounded-md border border-neutral-200 hover:border-red-600 hover:text-red-600 text-neutral-400 cursor-pointer shrink-0 bg-white"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Add New Subcategory Row */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={editNewSubName}
                    onChange={(e) => setEditNewSubName(e.target.value)}
                    placeholder="New subcategory name..."
                    className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg border border-neutral-300 text-xs"
                  />
                  <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 hover:border-[#111111] text-[11px] font-semibold cursor-pointer">
                    <Upload className="w-3 h-3" />
                    {editNewSubImage ? 'Photo Ready ✓' : 'Photo'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleEditNewSubImageUpload}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleAddSubToEditList}
                    className="px-3 py-1.5 rounded-lg bg-[#111111] hover:bg-[#FB7701] text-white text-xs font-semibold cursor-pointer"
                  >
                    + Add Subcategory
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setEditingCategory(null)}
                  className="px-4 py-2 rounded-lg border border-neutral-300 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCat}
                  className="px-5 py-2 rounded-lg bg-[#FB7701] hover:bg-[#e56a00] text-white text-xs font-bold cursor-pointer"
                >
                  {savingCat ? 'Saving...' : 'Save Category Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD PRODUCT MODAL (With Image Upload + Immutability Guarantee) */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setShowAddModal(false)}
        >
          <div
            className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden my-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-neutral-900">
                Add New Product to Zenova Mart
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="w-8 h-8 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProduct} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              {formError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                  {formError}
                </p>
              )}

              {/* Temu-Style 5-Slot Multi-Image Gallery Uploader */}
              <div className="p-4 rounded-xl border border-dashed border-neutral-300 bg-neutral-50 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-[#FB7701]" />
                      Product Multi-Image Catalog (Up to 5 Photos) *
                    </span>
                    <p className="text-[11px] text-neutral-500 mt-0.5">
                      Upload 3–5 angles at once or fill individual slots below ({newGallerySlots.length}/5 ready).
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md">
                    <ImagePlus className="w-3 h-3" />
                    Editable anytime
                  </span>
                </div>

                {/* One-Click Multi-Photo Selector */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#FB7701] hover:bg-[#e56a00] text-white text-xs font-bold cursor-pointer transition-colors shadow-xs">
                    <Upload className="w-4 h-4" />
                    {uploadingImg
                      ? 'Compressing Photos...'
                      : 'Select 3–5 Product Images Together'}
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={uploadingImg}
                      onChange={handleBulkMultiImageUpload}
                      className="hidden"
                    />
                  </label>
                  {newGallerySlots.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setNewGallerySlots([])}
                      className="px-3 py-2 rounded-lg border border-neutral-300 hover:border-red-500 hover:text-red-600 bg-white text-xs font-semibold cursor-pointer"
                    >
                      Clear All Photos
                    </button>
                  )}
                </div>

                {/* 5 Visual Numbered Photo Slots */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {[0, 1, 2, 3, 4].map((slotIdx) => {
                    const slotUrl = newGallerySlots[slotIdx];
                    const isCover = slotIdx === 0;
                    return (
                      <div
                        key={slotIdx}
                        className={`rounded-xl border p-2 bg-white flex flex-col justify-between gap-2 ${
                          isCover
                            ? 'border-[#FB7701] ring-1 ring-[#FB7701]/20'
                            : 'border-neutral-200'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-bold">
                          <span className={isCover ? 'text-[#FB7701]' : 'text-neutral-600'}>
                            {isCover ? '1 · Main Cover' : `Angle ${slotIdx + 1}`}
                          </span>
                          {slotUrl && (
                            <button
                              type="button"
                              onClick={() => handleRemoveGallerySlot(slotIdx)}
                              aria-label={`Remove photo ${slotIdx + 1}`}
                              className="text-neutral-400 hover:text-red-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {slotUrl ? (
                          <img
                            src={slotUrl}
                            alt={`Product slot ${slotIdx + 1}`}
                            className="w-full aspect-square rounded-lg object-cover border border-neutral-200 bg-neutral-50"
                          />
                        ) : (
                          <label className="w-full aspect-square rounded-lg border border-dashed border-neutral-300 hover:border-[#FB7701] bg-neutral-50 flex flex-col items-center justify-center gap-1 text-[10px] text-neutral-500 cursor-pointer transition-colors">
                            <ImagePlus className="w-4 h-4 text-neutral-400" />
                            <span>+ Upload</span>
                            <input
                              type="file"
                              accept="image/*"
                              disabled={uploadingImg}
                              onChange={(e) => void handleSingleSlotUpload(slotIdx, e)}
                              className="hidden"
                            />
                          </label>
                        )}

                        {slotUrl && (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-1">
                              <label className="text-[10px] font-semibold text-neutral-700 hover:text-[#FB7701] cursor-pointer underline">
                                Replace
                                <input
                                  type="file"
                                  accept="image/*"
                                  disabled={uploadingImg}
                                  onChange={(e) => void handleSingleSlotUpload(slotIdx, e)}
                                  className="hidden"
                                />
                              </label>
                              {!isCover && (
                                <button
                                  type="button"
                                  onClick={() => handlePromoteSlotToCover(slotIdx)}
                                  title="Set as Main Cover"
                                  className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#FB7701] hover:underline cursor-pointer"
                                >
                                  <Star className="w-2.5 h-2.5 fill-[#FB7701]" />
                                  Cover
                                </button>
                              )}
                            </div>
                            <select
                              value={(() => {
                                const rawKey =
                                  Object.entries(newColorImageIndexes).find(
                                    ([, idx]) => idx === slotIdx
                                  )?.[0] || '';
                                const opts = Array.from(
                                  new Set([
                                    ...parseColorsCsv(newColors),
                                    ...COMMON_COLOR_PRESETS,
                                  ])
                                );
                                return (
                                  opts.find((c) => c.toLowerCase() === rawKey.toLowerCase()) ||
                                  rawKey
                                );
                              })()}
                              onChange={(e) => assignSlotColorInNew(slotIdx, e.target.value)}
                              aria-label={`Connect color to photo ${slotIdx + 1}`}
                              className="w-full px-1.5 py-1 rounded border border-neutral-300 bg-neutral-50 text-[10px] font-medium text-neutral-800"
                            >
                              <option value="">Link Color...</option>
                              {Array.from(
                                new Set([
                                  ...parseColorsCsv(newColors),
                                  ...COMMON_COLOR_PRESETS,
                                ])
                              ).map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Product Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g. Foldable Portable Washing Machine..."
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">Brand *</label>
                  <input
                    type="text"
                    required
                    value={newBrand}
                    onChange={(e) => setNewBrand(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Category *
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => {
                      const cat = e.target.value;
                      setNewCategory(cat);
                      const grp = categories.find((c) => c.name === cat);
                      setNewSubcategory(grp?.subcategories[0]?.name || cat);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Subcategory
                  </label>
                  <select
                    value={newSubcategory}
                    onChange={(e) => setNewSubcategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs bg-white"
                  >
                    {(
                      categories.find((c) => c.name === newCategory)?.subcategories || []
                    ).map((sub) => (
                      <option key={sub.name} value={sub.name}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Sale Price (PKR Rs.) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono-num"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Original Price (PKR Rs.) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={newOrigPrice}
                    onChange={(e) => setNewOrigPrice(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono-num"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Stock Status *
                  </label>
                  <select
                    value={newStockStatus}
                    onChange={(e) => {
                      const st = e.target.value as StockStatus;
                      setNewStockStatus(st);
                      if (st === 'out_of_stock') {
                        setNewIsAvailable(false);
                        setNewStock('0');
                      } else {
                        setNewIsAvailable(true);
                        if (Number(newStock) <= 0) setNewStock('25');
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs bg-white font-semibold"
                  >
                    {STOCK_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Availability Status *
                  </label>
                  <select
                    value={newIsAvailable ? 'available' : 'unavailable'}
                    onChange={(e) => {
                      const avail = e.target.value === 'available';
                      setNewIsAvailable(avail);
                      if (!avail) {
                        setNewStockStatus('out_of_stock');
                        setNewStock('0');
                      } else if (newStockStatus === 'out_of_stock') {
                        setNewStockStatus('in_stock');
                        if (Number(newStock) <= 0) setNewStock('25');
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs bg-white font-semibold"
                  >
                    <option value="available">Available for Purchase</option>
                    <option value="unavailable">Not Available / Out of Stock</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Initial Stock Quantity *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={newStock}
                    onChange={(e) => setNewStock(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono-num"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Product ID (Temu Item ID / SKU)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={newSku}
                      onChange={(e) => setNewSku(e.target.value)}
                      placeholder="e.g. ZM-1042 or TM-98231"
                      className="flex-1 px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono-num"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setNewSku(`ZM-${Math.random().toString(36).slice(2, 8).toUpperCase()}`)
                      }
                      className="px-2.5 py-2 rounded-lg border border-neutral-300 hover:border-[#FB7701] text-[11px] font-bold text-neutral-700 shrink-0 cursor-pointer"
                    >
                      Auto-ID
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-2 space-y-3 p-3.5 rounded-xl bg-neutral-50 border border-neutral-200">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-neutral-900">
                      Product Colors &amp; Custom Variants ({parseColorsCsv(newColors).length}/12)
                    </label>
                    <span className="text-[11px] text-neutral-500">
                      Add Black, White, or type any custom color below
                    </span>
                  </div>

                  {/* Active Color Chips (Removable) */}
                  {parseColorsCsv(newColors).length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {parseColorsCsv(newColors).map((color, idx) => {
                        const mappedIdx = findExplicitColorGalleryIndex(
                          newColorImageIndexes,
                          color,
                          Math.max(1, newGallerySlots.length)
                        );
                        const activeSlot =
                          mappedIdx !== undefined
                            ? mappedIdx
                            : newGallerySlots.length > 0
                            ? idx % newGallerySlots.length
                            : undefined;
                        return (
                          <span
                            key={color}
                            className="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-full border border-neutral-900 bg-white text-[11px] font-semibold text-neutral-900"
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-neutral-300 shrink-0"
                              style={{ backgroundColor: getColorHex(color) }}
                            />
                            <span>{color}</span>
                            {activeSlot !== undefined && (
                              <span className="text-[10px] font-bold text-[#FB7701]">
                                #{activeSlot + 1}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                toggleColorToken(
                                  newColors,
                                  setNewColors,
                                  color,
                                  setNewColorImageIndexes
                                )
                              }
                              aria-label={`Remove color ${color}`}
                              className="ml-0.5 text-neutral-400 hover:text-red-600 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {/* Add Custom Color Input */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                    <input
                      type="text"
                      value={newCustomColor}
                      onChange={(e) => setNewCustomColor(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addCustomColorsToCsv(
                            newCustomColor,
                            setNewCustomColor,
                            newColors,
                            setNewColors
                          );
                        }
                      }}
                      placeholder="Add custom color (e.g. Pearl White, Olive Green, Rose Gold)"
                      className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-neutral-300 bg-white text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        addCustomColorsToCsv(
                          newCustomColor,
                          setNewCustomColor,
                          newColors,
                          setNewColors
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#111111] hover:bg-[#FB7701] text-white text-xs font-bold shrink-0 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Color
                    </button>
                  </div>

                  {/* Quick Preset Swatches */}
                  <div className="space-y-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500">
                      Quick Select Presets
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {COMMON_COLOR_PRESETS.map((preset) => {
                        const active = parseColorsCsv(newColors).some(
                          (c) => c.toLowerCase() === preset.toLowerCase()
                        );
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() =>
                              toggleColorToken(
                                newColors,
                                setNewColors,
                                preset,
                                setNewColorImageIndexes
                              )
                            }
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-colors cursor-pointer ${
                              active
                                ? 'border-[#111111] bg-[#111111] text-white'
                                : 'border-neutral-300 bg-white text-neutral-700 hover:border-neutral-500'
                            }`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-neutral-300 shrink-0"
                              style={{ backgroundColor: getColorHex(preset) }}
                            />
                            {preset}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {parseColorsCsv(newColors).length > 0 && newGallerySlots.length > 0 && (
                    <div className="pt-2.5 border-t border-neutral-200 space-y-2">
                      <p className="text-[11px] font-bold text-neutral-800">
                        Connect Each Color to Product Image (Clicking color on product page shows linked image):
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {parseColorsCsv(newColors).map((color, idx) => {
                          const mappedIdx = findExplicitColorGalleryIndex(
                            newColorImageIndexes,
                            color,
                            newGallerySlots.length
                          );
                          const linkedIdx =
                            mappedIdx !== undefined
                              ? mappedIdx
                              : idx % newGallerySlots.length;
                          return (
                            <div
                              key={color}
                              className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white border border-neutral-200"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <img
                                  src={newGallerySlots[linkedIdx]}
                                  alt={color}
                                  className="w-8 h-8 rounded object-cover border border-neutral-200 shrink-0"
                                />
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-neutral-300 shrink-0"
                                  style={{ backgroundColor: getColorHex(color) }}
                                />
                                <span className="text-xs font-semibold text-neutral-900 truncate">
                                  {color}
                                </span>
                              </div>
                              <select
                                value={String(linkedIdx)}
                                onChange={(e) =>
                                  setColorMappingEntry(
                                    setNewColorImageIndexes,
                                    color,
                                    Number(e.target.value)
                                  )
                                }
                                className="px-2 py-1 rounded border border-neutral-300 bg-neutral-50 text-[11px] font-semibold"
                              >
                                {newGallerySlots.map((_, slotIdx) => (
                                  <option key={slotIdx} value={String(slotIdx)}>
                                    {slotIdx === 0 ? 'Photo 1 (Cover)' : `Photo ${slotIdx + 1}`}
                                  </option>
                                ))}
                              </select>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Highlight Label (optional)
                  </label>
                  <input
                    type="text"
                    value={newBadge}
                    onChange={(e) => setNewBadge(e.target.value)}
                    placeholder="e.g. Best-Selling Item"
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Description *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    placeholder="Key features, dimensions, and Cash on Delivery details..."
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-lg border border-neutral-300 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct || uploadingImg}
                  className="px-5 py-2 rounded-lg bg-[#FB7701] hover:bg-[#e56a00] text-white text-xs font-bold cursor-pointer"
                >
                  {savingProduct ? 'Publishing...' : 'Publish to Storefront'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT PRODUCT MODAL (Editable Gallery Photos + Custom Colors + Color-to-Image Links) */}
      {editingProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setEditingProduct(null)}
        >
          <div
            className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden my-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-neutral-900">Edit Inventory Item</h3>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="w-8 h-8 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              {/* Full 5-Slot Editable Product Photo Manager (Works on ALL Website Products) */}
              <div className="p-4 rounded-xl border border-dashed border-neutral-300 bg-neutral-50 space-y-3.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <p className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-[#FB7701]" />
                      Product Photos ({editGallerySlots.length}/5 · Edit, Replace &amp; Link Colors)
                    </p>
                    <p className="text-[11px] text-neutral-500 mt-0.5">
                      Replace existing photos, upload new color angles, or set any image as Main Cover.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDuplicateProductAsNew(editingProduct)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-300 hover:border-[#FB7701] bg-white text-[11px] font-semibold text-neutral-800 cursor-pointer"
                  >
                    <Layers className="w-3 h-3 text-[#FB7701]" />
                    Clone as New
                  </button>
                </div>

                {/* Quick Multi-Photo Upload Button */}
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#FB7701] hover:bg-[#e56a00] text-white text-xs font-bold cursor-pointer transition-colors shadow-xs">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingEditImg
                      ? 'Compressing Photos...'
                      : editGallerySlots.length >= 5
                      ? 'Replace All 5 Photos'
                      : 'Add / Upload More Photos'}
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={uploadingEditImg}
                      onChange={handleEditBulkMultiImageUpload}
                      className="hidden"
                    />
                  </label>
                  <span className="text-[11px] text-neutral-500">
                    Click &quot;Replace&quot; on any slot to swap its photo
                  </span>
                </div>

                {/* 5 Visual Editable Photo Slots */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {[0, 1, 2, 3, 4].map((slotIdx) => {
                    const slotUrl = editGallerySlots[slotIdx];
                    const isCover = slotIdx === 0;
                    const rawLinked =
                      Object.entries(editColorImageIndexes).find(
                        ([, idx]) => idx === slotIdx
                      )?.[0] || '';
                    const slotColorOptions = Array.from(
                      new Set([
                        ...parseColorsCsv(editColors),
                        ...COMMON_COLOR_PRESETS,
                      ])
                    );
                    const linkedColorForSlot =
                      slotColorOptions.find(
                        (c) => c.toLowerCase() === rawLinked.toLowerCase()
                      ) || rawLinked;
                    return (
                      <div
                        key={`${editingProduct.id}-edit-slot-${slotIdx}`}
                        className={`rounded-xl border p-2 bg-white flex flex-col justify-between gap-2 ${
                          isCover
                            ? 'border-[#FB7701] ring-1 ring-[#FB7701]/20'
                            : 'border-neutral-200'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-bold">
                          <span className={isCover ? 'text-[#FB7701]' : 'text-neutral-600'}>
                            {isCover ? '1 · Main Cover' : `Angle ${slotIdx + 1}`}
                          </span>
                          {slotUrl && editGallerySlots.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleEditRemoveGallerySlot(slotIdx)}
                              aria-label={`Remove photo ${slotIdx + 1}`}
                              className="text-neutral-400 hover:text-red-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {slotUrl ? (
                          <img
                            src={slotUrl}
                            alt={`${editingProduct.title} slot ${slotIdx + 1}`}
                            referrerPolicy="no-referrer"
                            className="w-full aspect-square rounded-lg object-cover border border-neutral-200 bg-neutral-50"
                          />
                        ) : (
                          <label className="w-full aspect-square rounded-lg border border-dashed border-neutral-300 hover:border-[#FB7701] bg-neutral-50 flex flex-col items-center justify-center gap-1 text-[10px] text-neutral-500 cursor-pointer transition-colors">
                            <ImagePlus className="w-4 h-4 text-neutral-400" />
                            <span>+ Upload</span>
                            <input
                              type="file"
                              accept="image/*"
                              disabled={uploadingEditImg}
                              onChange={(e) => void handleEditSingleSlotUpload(slotIdx, e)}
                              className="hidden"
                            />
                          </label>
                        )}

                        {slotUrl && (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-1">
                              <label className="text-[10px] font-semibold text-neutral-700 hover:text-[#FB7701] cursor-pointer underline">
                                Replace
                                <input
                                  type="file"
                                  accept="image/*"
                                  disabled={uploadingEditImg}
                                  onChange={(e) => void handleEditSingleSlotUpload(slotIdx, e)}
                                  className="hidden"
                                />
                              </label>
                              {!isCover && (
                                <button
                                  type="button"
                                  onClick={() => handleEditPromoteSlotToCover(slotIdx)}
                                  title="Set as Main Cover"
                                  className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#FB7701] hover:underline cursor-pointer"
                                >
                                  <Star className="w-2.5 h-2.5 fill-[#FB7701]" />
                                  Cover
                                </button>
                              )}
                            </div>
                            <select
                              value={linkedColorForSlot}
                              onChange={(e) => assignSlotColorInEdit(slotIdx, e.target.value)}
                              aria-label={`Connect color to photo ${slotIdx + 1}`}
                              className="w-full px-1.5 py-1 rounded border border-neutral-300 bg-neutral-50 text-[10px] font-medium text-neutral-800"
                            >
                              <option value="">Link Color...</option>
                              {Array.from(
                                new Set([
                                  ...parseColorsCsv(editColors),
                                  ...COMMON_COLOR_PRESETS,
                                ])
                              ).map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {formError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                  {formError}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Product Title
                  </label>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Sale Price (PKR)
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Original Price (PKR)
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={editOrigPrice}
                    onChange={(e) => setEditOrigPrice(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Stock Status
                  </label>
                  <select
                    value={editStockStatus}
                    onChange={(e) => {
                      const st = e.target.value as StockStatus;
                      setEditStockStatus(st);
                      if (st === 'out_of_stock') {
                        setEditIsAvailable(false);
                        setEditStock('0');
                      } else {
                        setEditIsAvailable(true);
                        if (Number(editStock) <= 0) setEditStock('25');
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs bg-white font-semibold"
                  >
                    {STOCK_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Availability
                  </label>
                  <select
                    value={editIsAvailable ? 'available' : 'unavailable'}
                    onChange={(e) => {
                      const avail = e.target.value === 'available';
                      setEditIsAvailable(avail);
                      if (!avail) {
                        setEditStockStatus('out_of_stock');
                        setEditStock('0');
                      } else if (editStockStatus === 'out_of_stock') {
                        setEditStockStatus('in_stock');
                        if (Number(editStock) <= 0) setEditStock('25');
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs bg-white font-semibold"
                  >
                    <option value="available">Available</option>
                    <option value="unavailable">Not Available / Out of Stock</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Stock Quantity
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={editStock}
                    onChange={(e) => setEditStock(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Visibility
                  </label>
                  <select
                    value={editActive ? 'active' : 'hidden'}
                    onChange={(e) => setEditActive(e.target.value === 'active')}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs bg-white"
                  >
                    <option value="active">Visible on Storefront</option>
                    <option value="hidden">Hidden from Storefront</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Product ID (Temu Item ID / SKU)
                  </label>
                  <input
                    type="text"
                    value={editSku}
                    onChange={(e) => setEditSku(e.target.value)}
                    placeholder="e.g. ZM-1042 or TM-98231"
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono-num"
                  />
                </div>
                <div className="sm:col-span-2 space-y-3 p-3.5 rounded-xl bg-neutral-50 border border-neutral-200">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-neutral-900">
                      Product Colors &amp; Custom Variants ({parseColorsCsv(editColors).length}/12)
                    </label>
                    <span className="text-[11px] text-neutral-500">
                      Add Black, White, or type custom colors below
                    </span>
                  </div>

                  {/* Active Color Chips (Removable + Photo Link Badge) */}
                  {parseColorsCsv(editColors).length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {parseColorsCsv(editColors).map((color, idx) => {
                        const mappedIdx = findExplicitColorGalleryIndex(
                          editColorImageIndexes,
                          color,
                          Math.max(1, editGallerySlots.length)
                        );
                        const activeSlot =
                          mappedIdx !== undefined
                            ? mappedIdx
                            : editGallerySlots.length > 0
                            ? idx % editGallerySlots.length
                            : undefined;
                        return (
                          <span
                            key={color}
                            className="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-full border border-neutral-900 bg-white text-[11px] font-semibold text-neutral-900"
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-neutral-300 shrink-0"
                              style={{ backgroundColor: getColorHex(color) }}
                            />
                            <span>{color}</span>
                            {activeSlot !== undefined && (
                              <span className="text-[10px] font-bold text-[#FB7701]">
                                #{activeSlot + 1}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                toggleColorToken(
                                  editColors,
                                  setEditColors,
                                  color,
                                  setEditColorImageIndexes
                                )
                              }
                              aria-label={`Remove color ${color}`}
                              className="ml-0.5 text-neutral-400 hover:text-red-600 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {/* Add Custom Color Input */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                    <input
                      type="text"
                      value={editCustomColor}
                      onChange={(e) => setEditCustomColor(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addCustomColorsToCsv(
                            editCustomColor,
                            setEditCustomColor,
                            editColors,
                            setEditColors
                          );
                        }
                      }}
                      placeholder="Add custom color (e.g. Pearl White, Olive Green, Rose Gold)"
                      className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-neutral-300 bg-white text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        addCustomColorsToCsv(
                          editCustomColor,
                          setEditCustomColor,
                          editColors,
                          setEditColors
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#111111] hover:bg-[#FB7701] text-white text-xs font-bold shrink-0 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Color
                    </button>
                  </div>

                  {/* Quick Preset Swatches */}
                  <div className="space-y-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500">
                      Quick Select Presets
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {COMMON_COLOR_PRESETS.map((preset) => {
                        const active = parseColorsCsv(editColors).some(
                          (c) => c.toLowerCase() === preset.toLowerCase()
                        );
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() =>
                              toggleColorToken(
                                editColors,
                                setEditColors,
                                preset,
                                setEditColorImageIndexes
                              )
                            }
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-colors cursor-pointer ${
                              active
                                ? 'border-[#111111] bg-[#111111] text-white'
                                : 'border-neutral-300 bg-white text-neutral-700 hover:border-neutral-500'
                            }`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-neutral-300 shrink-0"
                              style={{ backgroundColor: getColorHex(preset) }}
                            />
                            {preset}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {parseColorsCsv(editColors).length > 0 && editGallerySlots.length > 0 && (
                    <div className="pt-2.5 border-t border-neutral-200 space-y-2">
                      <p className="text-[11px] font-bold text-neutral-800">
                        Connect Each Color → Gallery Image (Product page shows selected color&apos;s photo):
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {parseColorsCsv(editColors).map((color, idx) => {
                          const mappedIdx = findExplicitColorGalleryIndex(
                            editColorImageIndexes,
                            color,
                            editGallerySlots.length
                          );
                          const resolvedIdx =
                            mappedIdx !== undefined
                              ? mappedIdx
                              : idx % editGallerySlots.length;
                          return (
                            <div
                              key={color}
                              className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white border border-neutral-200"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <img
                                  src={editGallerySlots[resolvedIdx]}
                                  alt={color}
                                  className="w-8 h-8 rounded object-cover border border-neutral-200 shrink-0"
                                />
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-neutral-300 shrink-0"
                                  style={{ backgroundColor: getColorHex(color) }}
                                />
                                <span className="text-xs font-semibold text-neutral-900 truncate">
                                  {color}
                                </span>
                              </div>
                              <select
                                value={String(resolvedIdx)}
                                onChange={(e) =>
                                  setColorMappingEntry(
                                    setEditColorImageIndexes,
                                    color,
                                    Number(e.target.value)
                                  )
                                }
                                className="px-2 py-1 rounded border border-neutral-300 bg-neutral-50 text-[11px] font-semibold"
                              >
                                {editGallerySlots.map((_, gIdx) => (
                                  <option key={gIdx} value={String(gIdx)}>
                                    {gIdx === 0 ? 'Photo #1 (Cover)' : `Photo #${gIdx + 1}`}
                                  </option>
                                ))}
                              </select>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="px-4 py-2 rounded-lg border border-neutral-300 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="px-5 py-2 rounded-lg bg-[#111111] hover:bg-[#FB7701] text-white text-xs font-bold cursor-pointer"
                >
                  {savingProduct ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
