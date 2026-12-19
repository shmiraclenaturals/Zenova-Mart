export type NavViewMode =
  | 'store'
  | 'blog'
  | 'about'
  | 'course'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'admin'
  | 'not-found';

export type NavContactSection = 'contact' | 'shipping' | 'returns' | 'about';

export type NavOverlayName = 'menu' | 'cart' | 'support' | 'account' | 'share' | null;

export interface ZenovaHistoryState {
  zm: 1;
  idx: number;
  viewMode: NavViewMode;
  contactSection: NavContactSection;
  blogPostSlug: string;
  activeTab: string;
  selectedSubcategory: string | null;
  searchQuery: string;
  productId: string | null;
  productPid: string | null;
  overlay: NavOverlayName;
  scrollY?: number;
}

export function isZenovaHistoryState(raw: unknown): raw is ZenovaHistoryState {
  return Boolean(
    raw &&
      typeof raw === 'object' &&
      (raw as Partial<ZenovaHistoryState>).zm === 1 &&
      typeof (raw as Partial<ZenovaHistoryState>).idx === 'number'
  );
}

export function buildNavUrl(
  state: Pick<
    ZenovaHistoryState,
    | 'viewMode'
    | 'contactSection'
    | 'blogPostSlug'
    | 'activeTab'
    | 'selectedSubcategory'
    | 'searchQuery'
    | 'productId'
    | 'productPid'
  >
): string {
  switch (state.viewMode) {
    case 'blog':
      return state.blogPostSlug
        ? `/blog?post=${encodeURIComponent(state.blogPostSlug)}`
        : '/blog';
    case 'about':
      return '/about';
    case 'course':
      return '/course';
    case 'contact':
      return state.contactSection === 'contact' ? '/contact' : `/${state.contactSection}`;
    case 'privacy':
      return '/privacy';
    case 'terms':
      return '/terms';
    case 'admin':
      return '/admin';
    case 'not-found':
      return '/';
    case 'store':
    default: {
      if (state.productId) {
        const params = new URLSearchParams();
        params.set('product', state.productId);
        if (state.productPid) params.set('pid', state.productPid);
        return `/?${params.toString()}`;
      }
      const params = new URLSearchParams();
      if (state.activeTab && state.activeTab !== 'Recommended') {
        params.set('cat', state.activeTab);
      }
      if (state.selectedSubcategory) {
        params.set('sub', state.selectedSubcategory);
      }
      if (state.searchQuery.trim()) {
        params.set('q', state.searchQuery.trim());
      }
      const qs = params.toString();
      return qs ? `/?${qs}` : '/';
    }
  }
}

export function areNavStatesEquivalent(
  a: Omit<ZenovaHistoryState, 'zm' | 'idx' | 'scrollY'>,
  b: Omit<ZenovaHistoryState, 'zm' | 'idx' | 'scrollY'>
): boolean {
  return (
    a.viewMode === b.viewMode &&
    a.contactSection === b.contactSection &&
    a.blogPostSlug === b.blogPostSlug &&
    a.activeTab === b.activeTab &&
    (a.selectedSubcategory || null) === (b.selectedSubcategory || null) &&
    a.searchQuery.trim() === b.searchQuery.trim() &&
    (a.productId || null) === (b.productId || null) &&
    (a.overlay || null) === (b.overlay || null)
  );
}

export interface HistoryLike {
  state: unknown;
  pushState: (data: unknown, unused: string, url?: string | null) => void;
  replaceState: (data: unknown, unused: string, url?: string | null) => void;
  back: () => void;
}

export interface LocationLike {
  pathname: string;
  search: string;
  hash?: string;
}

export function readCurrentUrl(location: LocationLike): string {
  return `${location.pathname || '/'}${location.search || ''}${location.hash || ''}`;
}

export function readPathAndSearch(location: LocationLike): string {
  return `${location.pathname || '/'}${location.search || ''}`;
}

export function createZenovaHistoryState(
  idx: number,
  fields: Omit<ZenovaHistoryState, 'zm' | 'idx'>
): ZenovaHistoryState {
  return {
    zm: 1,
    idx,
    viewMode: fields.viewMode,
    contactSection: fields.contactSection,
    blogPostSlug: fields.blogPostSlug,
    activeTab: fields.activeTab,
    selectedSubcategory: fields.selectedSubcategory || null,
    searchQuery: fields.searchQuery,
    productId: fields.productId || null,
    productPid: fields.productPid || null,
    overlay: fields.overlay || null,
    ...(typeof fields.scrollY === 'number' ? { scrollY: fields.scrollY } : {}),
  };
}

/**
 * Decides whether a navigation action should push, replace, or be a no-op,
 * preventing duplicate entries and ensuring overlays never linger behind
 * a newly chosen destination.
 */
export function commitHistoryTransition(
  historyObj: HistoryLike,
  locationObj: LocationLike,
  currentState: Omit<ZenovaHistoryState, 'zm' | 'idx' | 'scrollY'>,
  nextState: Omit<ZenovaHistoryState, 'zm' | 'idx' | 'scrollY'>,
  targetUrl: string,
  options?: {
    replace?: boolean;
    currentScrollY?: number;
    replaceIfOverlayOpen?: boolean;
  }
): { action: 'noop' | 'push' | 'replace'; nextEntry: ZenovaHistoryState; prevIdx?: number; prevScrollY?: number } {
  const existing = isZenovaHistoryState(historyObj.state) ? historyObj.state : null;
  const currentIdx = existing ? existing.idx : 0;
  const currentUrl = readPathAndSearch(locationObj);

  if (!options?.replace && areNavStatesEquivalent(currentState, nextState) && currentUrl === targetUrl) {
    return {
      action: 'noop',
      nextEntry: existing || createZenovaHistoryState(currentIdx, currentState),
    };
  }

  const replacingOverlay =
    Boolean(options?.replaceIfOverlayOpen !== false) &&
    existing !== null &&
    existing.overlay !== null &&
    nextState.overlay === null;

  const shouldReplace = Boolean(options?.replace) || replacingOverlay;

  if (shouldReplace) {
    const nextEntry = createZenovaHistoryState(currentIdx, {
      ...nextState,
      scrollY: typeof options?.currentScrollY === 'number' ? options.currentScrollY : existing?.scrollY,
    });
    historyObj.replaceState(nextEntry, '', targetUrl);
    return { action: 'replace', nextEntry };
  }

  const prevScrollY = typeof options?.currentScrollY === 'number' ? options.currentScrollY : undefined;
  if (existing && typeof prevScrollY === 'number') {
    historyObj.replaceState({ ...existing, scrollY: prevScrollY }, '', readCurrentUrl(locationObj));
  }

  const nextIdx = currentIdx + 1;
  const nextEntry = createZenovaHistoryState(nextIdx, {
    ...nextState,
    scrollY: 0,
  });
  historyObj.pushState(nextEntry, '', targetUrl);
  return { action: 'push', nextEntry, prevIdx: currentIdx, prevScrollY };
}

export function resolveStoreFiltersFromSearch(search: string): {
  activeTab: string;
  selectedSubcategory: string | null;
  searchQuery: string;
} {
  try {
    const params = new URLSearchParams(search);
    const cat = params.get('cat')?.trim();
    const sub = params.get('sub')?.trim();
    const q = params.get('q') || '';
    return {
      activeTab: cat || 'Recommended',
      selectedSubcategory: sub || null,
      searchQuery: q,
    };
  } catch {
    return {
      activeTab: 'Recommended',
      selectedSubcategory: null,
      searchQuery: '',
    };
  }
}
