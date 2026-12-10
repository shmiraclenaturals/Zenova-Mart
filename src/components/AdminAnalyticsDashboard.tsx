import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileJson,
  FileSpreadsheet,
  Filter,
  Headphones,
  MapPin,
  Package,
  Printer,
  RefreshCw,
  Search,
  Share2,
  ShoppingBag,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { fetchAdminDateRangeBioData } from '../services/firestoreService';
import { AnalyticsEvent, Order, Product, SupportTicket } from '../types';
import {
  buildCustomerBioDirectory,
  buildDateSummaryReportText,
  buildProductActivityRows,
  buildTimelineBuckets,
  DateFilterPreset,
  downloadDateBioCsv,
  downloadDateBioJson,
  extractRecordMillis,
  formatRecordTimeOnlyPK,
  formatRecordTimestampPK,
  getPresetDateBounds,
  shiftLocalDateStr,
  toLocalDateInputValue,
} from '../utils/adminBioData';
import { formatPkr, toIntlWhatsApp } from '../utils/whatsapp';
import { WhatsAppIcon } from './WhatsAppIcon';

interface AdminAnalyticsDashboardProps {
  orders: Order[];
  events: AnalyticsEvent[];
  tickets: SupportTicket[];
  products: Product[];
  ordersLoadError?: string;
  onOpenOrdersTab: () => void;
  onOpenComplaintsTab: () => void;
  onZoomOrderPhoto: (url: string, title: string) => void;
  findMatchingCatalogProduct: (productId?: string, title?: string) => Product | undefined;
  resolveOrderItemPhoto: (item: Order['items'][number]) => { primary: string; fallback: string };
  showToast: (msg: string) => void;
}

type BioDataTab = 'orders' | 'customers' | 'products' | 'tickets';
type ChartMetric = 'revenue' | 'orders' | 'traffic';

function normalizeThumbSrc(raw?: string): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  if (clean.startsWith('./src/assets/')) return `/${clean.slice(2)}`;
  if (clean.startsWith('src/assets/')) return `/${clean}`;
  return clean;
}

export const AdminAnalyticsDashboard: React.FC<AdminAnalyticsDashboardProps> = ({
  orders,
  events,
  tickets,
  ordersLoadError = '',
  onOpenOrdersTab,
  onOpenComplaintsTab,
  onZoomOrderPhoto,
  findMatchingCatalogProduct,
  resolveOrderItemPhoto,
  showToast,
}) => {
  const todayStr = useMemo(() => toLocalDateInputValue(new Date()), []);
  const [preset, setPreset] = useState<DateFilterPreset>('all_live');
  const [singleDate, setSingleDate] = useState<string>(todayStr);
  const [rangeStart, setRangeStart] = useState<string>(() => shiftLocalDateStr(todayStr, -6));
  const [rangeEnd, setRangeEnd] = useState<string>(todayStr);

  const [bioTab, setBioTab] = useState<BioDataTab>('orders');
  const [chartMetric, setChartMetric] = useState<ChartMetric>('revenue');
  const [bioOrderStatusFilter, setBioOrderStatusFilter] = useState<string>('All');
  const [bioSearch, setBioSearch] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [fetchingRange, setFetchingRange] = useState(false);
  const [rangeFetchError, setRangeFetchError] = useState('');
  const [queriedData, setQueriedData] = useState<{
    orders: Order[];
    events: AnalyticsEvent[];
    tickets: SupportTicket[];
  } | null>(null);

  const dateBounds = useMemo(
    () => getPresetDateBounds(preset, singleDate, rangeStart, rangeEnd),
    [preset, singleDate, rangeStart, rangeEnd]
  );

  const loadSelectedRangeFromFirestore = useCallback(async () => {
    if (!dateBounds.startDate || !dateBounds.endDate) {
      setQueriedData(null);
      setRangeFetchError('');
      return;
    }
    setFetchingRange(true);
    setRangeFetchError('');
    try {
      const result = await fetchAdminDateRangeBioData(dateBounds.startDate, dateBounds.endDate);
      setQueriedData(result);
    } catch (err) {
      setRangeFetchError(
        err instanceof Error ? err.message : 'Unable to fetch historical records for this date.'
      );
      setQueriedData(null);
    } finally {
      setFetchingRange(false);
    }
  }, [dateBounds.startDate, dateBounds.endDate]);

  useEffect(() => {
    void loadSelectedRangeFromFirestore();
  }, [loadSelectedRangeFromFirestore]);

  // Merge live stream with Firestore date-range results cleanly without duplicates
  const scopedOrders = useMemo(() => {
    const startMs = dateBounds.startDate ? dateBounds.startDate.getTime() : null;
    const endMs = dateBounds.endDate ? dateBounds.endDate.getTime() : null;
    const mergedMap = new Map<string, Order>();

    const source =
      preset === 'all_live'
        ? orders
        : [...(queriedData?.orders || []), ...orders];

    for (const ord of source) {
      const ms = extractRecordMillis(ord.createdAt);
      if (startMs !== null && endMs !== null) {
        if (!ms || ms < startMs || ms > endMs) continue;
      }
      if (!mergedMap.has(ord.id)) {
        mergedMap.set(ord.id, ord);
      }
    }

    return Array.from(mergedMap.values()).sort(
      (a, b) => extractRecordMillis(b.createdAt) - extractRecordMillis(a.createdAt)
    );
  }, [orders, queriedData, dateBounds, preset]);

  const scopedEvents = useMemo(() => {
    const startMs = dateBounds.startDate ? dateBounds.startDate.getTime() : null;
    const endMs = dateBounds.endDate ? dateBounds.endDate.getTime() : null;
    const mergedMap = new Map<string, AnalyticsEvent>();

    const source =
      preset === 'all_live'
        ? events
        : [...(queriedData?.events || []), ...events];

    for (const ev of source) {
      const ms = extractRecordMillis(ev.createdAt);
      if (startMs !== null && endMs !== null) {
        if (!ms || ms < startMs || ms > endMs) continue;
      }
      if (!mergedMap.has(ev.id)) {
        mergedMap.set(ev.id, ev);
      }
    }

    return Array.from(mergedMap.values()).sort(
      (a, b) => extractRecordMillis(b.createdAt) - extractRecordMillis(a.createdAt)
    );
  }, [events, queriedData, dateBounds, preset]);

  const scopedTickets = useMemo(() => {
    const startMs = dateBounds.startDate ? dateBounds.startDate.getTime() : null;
    const endMs = dateBounds.endDate ? dateBounds.endDate.getTime() : null;
    const mergedMap = new Map<string, SupportTicket>();

    const source =
      preset === 'all_live'
        ? tickets
        : [...(queriedData?.tickets || []), ...tickets];

    for (const tkt of source) {
      const ms = extractRecordMillis(tkt.createdAt);
      if (startMs !== null && endMs !== null) {
        if (!ms || ms < startMs || ms > endMs) continue;
      }
      if (!mergedMap.has(tkt.id)) {
        mergedMap.set(tkt.id, tkt);
      }
    }

    return Array.from(mergedMap.values()).sort(
      (a, b) => extractRecordMillis(b.createdAt) - extractRecordMillis(a.createdAt)
    );
  }, [tickets, queriedData, dateBounds, preset]);

  const kpis = useMemo(() => {
    let validRevenuePkr = 0;
    let cancelledRevenuePkr = 0;
    let validOrdersCount = 0;
    let pendingOrders = 0;
    let confirmedOrders = 0;
    let dispatchedOrders = 0;
    let deliveredOrders = 0;
    let cancelledOrders = 0;
    let unitsSold = 0;

    const cityStats = new Map<string, { orders: number; revenuePkr: number }>();
    const channelStats = {
      checkout_cod: 0,
      whatsapp_03367887262: 0,
      whatsapp_03214883442: 0,
      whatsapp_03314425942: 0,
    };

    for (const ord of scopedOrders) {
      if (ord.channel in channelStats) {
        channelStats[ord.channel] += 1;
      }
      if (ord.status === 'Pending') pendingOrders += 1;
      else if (ord.status === 'Confirmed') confirmedOrders += 1;
      else if (ord.status === 'Dispatched') dispatchedOrders += 1;
      else if (ord.status === 'Delivered') deliveredOrders += 1;
      else if (ord.status === 'Cancelled') cancelledOrders += 1;

      if (ord.status === 'Cancelled') {
        cancelledRevenuePkr += ord.totalPkr;
      } else {
        validOrdersCount += 1;
        validRevenuePkr += ord.totalPkr;
        for (const item of ord.items) {
          unitsSold += item.quantity;
        }
        const cityName = (ord.city || 'Other').trim();
        const prev = cityStats.get(cityName) || { orders: 0, revenuePkr: 0 };
        prev.orders += 1;
        prev.revenuePkr += ord.totalPkr;
        cityStats.set(cityName, prev);
      }
    }

    const avgOrderValuePkr =
      validOrdersCount > 0 ? Math.round(validRevenuePkr / validOrdersCount) : 0;

    const views = scopedEvents.filter((e) => e.eventType === 'view').length;
    const cartAdds = scopedEvents.filter((e) => e.eventType === 'cart_add').length;
    const whatsappClicks = scopedEvents.filter((e) => e.eventType === 'whatsapp_click').length;
    const shareClicks = scopedEvents.filter((e) => e.eventType === 'share_click').length;
    const codCheckouts = scopedEvents.filter((e) => e.eventType === 'cod_checkout').length;
    const uniqueSessions = new Set(scopedEvents.map((e) => e.sessionId)).size;
    const openTickets = scopedTickets.filter((t) => t.status !== 'Resolved').length;

    const topCities = Array.from(cityStats.entries())
      .map(([city, data]) => ({ city, ...data }))
      .sort((a, b) => b.orders - a.orders || b.revenuePkr - a.revenuePkr)
      .slice(0, 6);

    return {
      validRevenuePkr,
      cancelledRevenuePkr,
      validOrdersCount,
      avgOrderValuePkr,
      unitsSold,
      pendingOrders,
      confirmedOrders,
      dispatchedOrders,
      deliveredOrders,
      cancelledOrders,
      views,
      cartAdds,
      whatsappClicks,
      shareClicks,
      codCheckouts,
      uniqueSessions,
      openTickets,
      topCities,
      channelStats,
    };
  }, [scopedOrders, scopedEvents, scopedTickets]);

  const customers = useMemo(
    () => buildCustomerBioDirectory(scopedOrders, scopedTickets),
    [scopedOrders, scopedTickets]
  );

  const productRows = useMemo(
    () => buildProductActivityRows(scopedOrders, scopedEvents),
    [scopedOrders, scopedEvents]
  );

  const timelineBuckets = useMemo(
    () => buildTimelineBuckets(scopedOrders, scopedEvents, dateBounds.isSingleDay),
    [scopedOrders, scopedEvents, dateBounds.isSingleDay]
  );

  const maxBucketValue = useMemo(() => {
    return Math.max(
      1,
      ...timelineBuckets.map((b) =>
        chartMetric === 'revenue'
          ? b.revenuePkr
          : chartMetric === 'orders'
          ? b.ordersCount
          : b.eventsCount
      )
    );
  }, [timelineBuckets, chartMetric]);

  const funnelBars = [
    { label: 'Product Views', value: kpis.views, color: '#0F172A' },
    { label: 'Cart Additions', value: kpis.cartAdds, color: '#2563EB' },
    { label: 'WhatsApp Clicks', value: kpis.whatsappClicks, color: '#16A34A' },
    { label: 'Social Shares', value: kpis.shareClicks, color: '#7C3AED' },
    { label: 'COD Checkouts', value: kpis.codCheckouts, color: '#FB7701' },
  ];
  const maxFunnel = Math.max(1, ...funnelBars.map((b) => b.value));

  // Filter Bio-Data Explorer rows by search query & order status
  const searchLower = bioSearch.trim().toLowerCase();

  const bioOrderStatusCounts = useMemo(() => {
    const counts = {
      All: scopedOrders.length,
      Pending: 0,
      Confirmed: 0,
      Dispatched: 0,
      Delivered: 0,
      Cancelled: 0,
    };
    for (const o of scopedOrders) {
      if (o.status === 'Pending') counts.Pending += 1;
      else if (o.status === 'Confirmed') counts.Confirmed += 1;
      else if (o.status === 'Dispatched' || String(o.status) === 'Shipped') counts.Dispatched += 1;
      else if (o.status === 'Delivered') counts.Delivered += 1;
      else if (o.status === 'Cancelled') counts.Cancelled += 1;
    }
    return counts;
  }, [scopedOrders]);

  const filteredOrders = useMemo(() => {
    return scopedOrders.filter((o) => {
      const matchStatus =
        bioOrderStatusFilter === 'All' ||
        o.status === bioOrderStatusFilter ||
        (bioOrderStatusFilter === 'Dispatched' && String(o.status) === 'Shipped');
      if (!matchStatus) return false;
      if (!searchLower) return true;
      return (
        o.orderCode.toLowerCase().includes(searchLower) ||
        o.customerName.toLowerCase().includes(searchLower) ||
        o.phone.toLowerCase().includes(searchLower) ||
        o.city.toLowerCase().includes(searchLower) ||
        o.address.toLowerCase().includes(searchLower) ||
        o.items.some(
          (i) =>
            i.title.toLowerCase().includes(searchLower) ||
            i.productId.toLowerCase().includes(searchLower)
        )
      );
    });
  }, [scopedOrders, bioOrderStatusFilter, searchLower]);

  const filteredCustomers = useMemo(() => {
    if (!searchLower) return customers;
    return customers.filter(
      (c) =>
        c.customerName.toLowerCase().includes(searchLower) ||
        c.phone.toLowerCase().includes(searchLower) ||
        c.city.toLowerCase().includes(searchLower) ||
        c.address.toLowerCase().includes(searchLower) ||
        c.lastOrderCode.toLowerCase().includes(searchLower)
    );
  }, [customers, searchLower]);

  const filteredProductRows = useMemo(() => {
    if (!searchLower) return productRows;
    return productRows.filter(
      (p) =>
        p.productTitle.toLowerCase().includes(searchLower) ||
        p.productId.toLowerCase().includes(searchLower) ||
        p.category.toLowerCase().includes(searchLower)
    );
  }, [productRows, searchLower]);

  const filteredTickets = useMemo(() => {
    if (!searchLower) return scopedTickets;
    return scopedTickets.filter(
      (t) =>
        t.ticketCode.toLowerCase().includes(searchLower) ||
        t.customerName.toLowerCase().includes(searchLower) ||
        t.phone.toLowerCase().includes(searchLower) ||
        t.subject.toLowerCase().includes(searchLower) ||
        t.message.toLowerCase().includes(searchLower)
    );
  }, [scopedTickets, searchLower]);

  const handleCopyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedKey(key);
      showToast(`${label} copied`);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleStepSingleDate = (delta: number) => {
    setPreset('single_date');
    setSingleDate((prev) => shiftLocalDateStr(prev || todayStr, delta));
  };

  const handleDownloadCsv = () => {
    downloadDateBioCsv({
      periodLabel: dateBounds.label,
      orders: scopedOrders,
      customers,
      tickets: scopedTickets,
      productRows,
    });
    showToast(`Downloaded CSV report for ${dateBounds.label}`);
  };

  const handleDownloadJson = () => {
    downloadDateBioJson({
      periodLabel: dateBounds.label,
      summary: {
        ...kpis,
        totalOrders: scopedOrders.length,
        uniqueCustomers: customers.length,
        totalTickets: scopedTickets.length,
      },
      orders: scopedOrders,
      customers,
      tickets: scopedTickets,
      productRows,
    });
    showToast(`Downloaded JSON bio-data for ${dateBounds.label}`);
  };

  const handleCopySummary = () => {
    const summary = buildDateSummaryReportText({
      periodLabel: dateBounds.label,
      revenuePkr: kpis.validRevenuePkr,
      ordersCount: scopedOrders.length,
      pendingOrders: kpis.pendingOrders,
      deliveredOrders: kpis.deliveredOrders,
      cancelledOrders: kpis.cancelledOrders,
      uniqueCustomers: customers.length,
      views: kpis.views,
      whatsappClicks: kpis.whatsappClicks,
      ticketsCount: scopedTickets.length,
      topCity: kpis.topCities[0]?.city || '—',
    });
    void handleCopyText('summary', summary, 'Date summary report');
  };

  const presetButtons: Array<{ id: DateFilterPreset; label: string }> = [
    { id: 'all_live', label: 'All Live' },
    { id: 'today', label: 'Today' },
    { id: 'yesterday', label: 'Yesterday' },
    { id: 'last_7', label: '7 Days' },
    { id: 'last_30', label: '30 Days' },
    { id: 'single_date', label: 'Pick Date' },
    { id: 'custom_range', label: 'Date Range' },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Date Selector & Bio-Data Extraction Bar */}
      <section className="bg-white border border-neutral-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#FB7701]" />
              <h1 className="text-base sm:text-lg font-extrabold text-neutral-950 tracking-tight">
                Store Analytics &amp; Date Bio-Data Center
              </h1>
            </div>
            <p className="text-xs text-neutral-600">
              Showing records for{' '}
              <strong className="text-neutral-900">{dateBounds.label}</strong>
              {' · '}
              <span className="font-mono-num">{scopedOrders.length} orders</span>
              {' · '}
              <span className="font-mono-num">{customers.length} customers</span>
              {' · '}
              <span className="font-mono-num">{scopedTickets.length} tickets</span>
            </p>
          </div>

          {/* Export & Extract Toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            {preset !== 'all_live' && (
              <button
                type="button"
                disabled={fetchingRange}
                onClick={() => void loadSelectedRangeFromFirestore()}
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-neutral-300 hover:border-neutral-900 text-xs font-semibold text-neutral-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${fetchingRange ? 'animate-spin' : ''}`} />
                {fetchingRange ? 'Fetching...' : 'Refresh'}
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#111111] hover:bg-[#FB7701] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Export Date CSV
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-neutral-300 hover:border-neutral-900 text-xs font-semibold text-neutral-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileJson className="w-3.5 h-3.5 text-[#FB7701]" />
              JSON
            </button>
            <button
              type="button"
              onClick={handleCopySummary}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-neutral-300 hover:border-neutral-900 text-xs font-semibold text-neutral-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedKey === 'summary' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Summary
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="hidden sm:inline-flex min-h-[36px] px-3 py-1.5 rounded-lg border border-neutral-300 hover:border-neutral-900 text-xs font-semibold text-neutral-800 items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
          </div>
        </div>

        {/* Date Preset Buttons + Single / Range Calendar Pickers */}
        <div className="pt-3 border-t border-neutral-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-neutral-100 rounded-xl w-fit">
            {presetButtons.map((btn) => {
              const isActive = preset === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setPreset(btn.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-white text-neutral-950 shadow-xs'
                      : 'text-neutral-600 hover:text-neutral-950'
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(preset === 'single_date' || preset === 'today' || preset === 'yesterday') && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleStepSingleDate(-1)}
                  aria-label="Previous day"
                  title="Previous Day"
                  className="h-9 w-9 rounded-lg border border-neutral-300 hover:border-neutral-900 flex items-center justify-center text-neutral-700 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <input
                  type="date"
                  max={todayStr}
                  value={
                    preset === 'today'
                      ? todayStr
                      : preset === 'yesterday'
                      ? shiftLocalDateStr(todayStr, -1)
                      : singleDate
                  }
                  onChange={(e) => {
                    if (e.target.value) {
                      setPreset('single_date');
                      setSingleDate(e.target.value);
                    }
                  }}
                  aria-label="Select specific date"
                  className="h-9 px-3 rounded-lg border border-neutral-300 bg-white text-xs font-mono-num font-semibold text-neutral-900 focus:outline-none focus:border-[#FB7701]"
                />
                <button
                  type="button"
                  onClick={() => handleStepSingleDate(1)}
                  aria-label="Next day"
                  title="Next Day"
                  className="h-9 w-9 rounded-lg border border-neutral-300 hover:border-neutral-900 flex items-center justify-center text-neutral-700 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            {preset === 'custom_range' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="text-neutral-600 font-semibold">From</label>
                <input
                  type="date"
                  max={todayStr}
                  value={rangeStart}
                  onChange={(e) => e.target.value && setRangeStart(e.target.value)}
                  aria-label="Start date"
                  className="h-9 px-3 rounded-lg border border-neutral-300 bg-white text-xs font-mono-num font-semibold text-neutral-900 focus:outline-none focus:border-[#FB7701]"
                />
                <label className="text-neutral-600 font-semibold">To</label>
                <input
                  type="date"
                  max={todayStr}
                  value={rangeEnd}
                  onChange={(e) => e.target.value && setRangeEnd(e.target.value)}
                  aria-label="End date"
                  className="h-9 px-3 rounded-lg border border-neutral-300 bg-white text-xs font-mono-num font-semibold text-neutral-900 focus:outline-none focus:border-[#FB7701]"
                />
              </div>
            )}

            {preset === 'all_live' && (
              <button
                type="button"
                onClick={() => {
                  setPreset('single_date');
                  setSingleDate(todayStr);
                }}
                className="h-9 px-3.5 rounded-lg border border-neutral-300 hover:border-[#FB7701] text-xs font-semibold text-neutral-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5 text-[#FB7701]" />
                Select Specific Date
              </button>
            )}
          </div>
        </div>

        {rangeFetchError && (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            Showing loaded live records ({rangeFetchError})
          </p>
        )}
      </section>

      {/* 6 Executive KPI Cards */}
      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-1">
          <p className="text-xs text-neutral-500">COD Revenue</p>
          <p className="font-mono-num text-xl font-extrabold text-neutral-950">
            {formatPkr(kpis.validRevenuePkr)}
          </p>
          <p className="text-[11px] text-neutral-500 font-mono-num">
            {kpis.cancelledRevenuePkr > 0
              ? `${formatPkr(kpis.cancelledRevenuePkr)} cancelled`
              : `${kpis.validOrdersCount} active orders`}
          </p>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-1">
          <p className="text-xs text-neutral-500">Orders Placed</p>
          <p className="font-mono-num text-xl font-extrabold text-neutral-950">
            {scopedOrders.length}
          </p>
          <p className="text-[11px] text-neutral-600 font-mono-num">
            {kpis.pendingOrders} pending · {kpis.deliveredOrders} delivered
          </p>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-1">
          <p className="text-xs text-neutral-500">Avg Order Value</p>
          <p className="font-mono-num text-xl font-extrabold text-neutral-950">
            {formatPkr(kpis.avgOrderValuePkr)}
          </p>
          <p className="text-[11px] text-neutral-500 font-mono-num">
            {kpis.unitsSold} total units sold
          </p>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-1">
          <p className="text-xs text-neutral-500">Product Views</p>
          <p className="font-mono-num text-xl font-extrabold text-neutral-950">
            {kpis.views}
          </p>
          <p className="text-[11px] text-neutral-500 font-mono-num">
            {kpis.uniqueSessions} unique sessions
          </p>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-1">
          <p className="text-xs text-neutral-500">WhatsApp &amp; Cart</p>
          <p className="font-mono-num text-xl font-extrabold text-emerald-700">
            {kpis.whatsappClicks}
          </p>
          <p className="text-[11px] text-neutral-500 font-mono-num">
            {kpis.cartAdds} cart · {kpis.shareClicks} shares
          </p>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-1">
          <p className="text-xs text-neutral-500">Support Tickets</p>
          <p className="font-mono-num text-xl font-extrabold text-[#FB7701]">
            {scopedTickets.length}
          </p>
          <p className="text-[11px] text-neutral-500 font-mono-num">
            {kpis.openTickets} open · {customers.length} customers
          </p>
        </div>
      </section>

      {/* Analytics Visuals: Timeline Bar Breakdown + City/Channel Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Hourly / Daily Activity Breakdown */}
        <div className="lg:col-span-7 bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#FB7701]" />
                {dateBounds.isSingleDay
                  ? 'Hourly Breakdown (00:00 – 23:00)'
                  : 'Daily Activity Timeline'}
              </h2>
              <p className="text-[11px] text-neutral-500">
                {dateBounds.label}
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-neutral-100 rounded-lg text-[11px] font-semibold">
              {(['revenue', 'orders', 'traffic'] as ChartMetric[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setChartMetric(m)}
                  className={`px-2.5 py-1 rounded-md capitalize cursor-pointer ${
                    chartMetric === m
                      ? 'bg-white text-neutral-950 shadow-xs'
                      : 'text-neutral-600 hover:text-neutral-950'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {timelineBuckets.length === 0 ? (
            <div className="py-14 text-center text-xs text-neutral-500">
              No timestamped orders or traffic events recorded in this date window.
            </div>
          ) : (
            <div className="pt-2 overflow-x-auto">
              <div className="min-w-[460px] h-44 flex items-end gap-1.5 border-b border-neutral-200 pb-2">
                {timelineBuckets.map((bucket) => {
                  const rawVal =
                    chartMetric === 'revenue'
                      ? bucket.revenuePkr
                      : chartMetric === 'orders'
                      ? bucket.ordersCount
                      : bucket.eventsCount;
                  const heightPct = rawVal > 0 ? Math.max(8, Math.round((rawVal / maxBucketValue) * 100)) : 2;
                  const titleVal =
                    chartMetric === 'revenue'
                      ? formatPkr(bucket.revenuePkr)
                      : chartMetric === 'orders'
                      ? `${bucket.ordersCount} orders`
                      : `${bucket.eventsCount} events`;

                  return (
                    <div
                      key={bucket.key}
                      title={`${bucket.label}: ${titleVal}`}
                      className="flex-1 flex flex-col items-center justify-end h-full group"
                    >
                      <div className="w-full flex items-end justify-center h-full">
                        <div
                          className={`w-full max-w-[24px] rounded-t transition-all ${
                            rawVal > 0
                              ? chartMetric === 'revenue'
                                ? 'bg-[#FB7701] group-hover:bg-[#C94500]'
                                : chartMetric === 'orders'
                                ? 'bg-[#111111] group-hover:bg-[#FB7701]'
                                : 'bg-blue-600 group-hover:bg-blue-700'
                              : 'bg-neutral-100'
                          }`}
                          style={{ height: `${heightPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="min-w-[460px] flex items-center gap-1.5 pt-1.5">
                {timelineBuckets.map((bucket, idx) => {
                  const showTick =
                    !dateBounds.isSingleDay || idx % 3 === 0 || idx === timelineBuckets.length - 1;
                  return (
                    <div
                      key={bucket.key}
                      className="flex-1 text-center font-mono-num text-[10px] text-neutral-500 truncate"
                    >
                      {showTick ? (dateBounds.isSingleDay ? bucket.key : bucket.label) : ''}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Top Cities & Channel Breakdown */}
        <div className="lg:col-span-5 bg-white border border-neutral-200 rounded-xl p-5 space-y-5">
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#FB7701]" />
              Top Cities ({kpis.topCities.length})
            </h2>
            {kpis.topCities.length === 0 ? (
              <p className="text-xs text-neutral-500 py-2">
                No city orders recorded for {dateBounds.label}.
              </p>
            ) : (
              <div className="space-y-2.5">
                {kpis.topCities.map((row) => {
                  const pct = Math.max(
                    6,
                    Math.round((row.orders / Math.max(1, kpis.validOrdersCount)) * 100)
                  );
                  return (
                    <div key={row.city} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-neutral-800">{row.city}</span>
                        <span className="font-mono-num text-neutral-600">
                          {row.orders} orders ·{' '}
                          <strong className="text-neutral-900">{formatPkr(row.revenuePkr)}</strong>
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-neutral-100 overflow-hidden">
                        <div
                          className="h-full bg-[#111111] rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border-t border-neutral-200 pt-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-600">
              Order Channels
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-200">
                <p className="font-mono-num text-base font-extrabold text-neutral-900">
                  {kpis.channelStats.checkout_cod}
                </p>
                <p className="text-[11px] text-neutral-600">Cart COD</p>
              </div>
              <div className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-200">
                <p className="font-mono-num text-base font-extrabold text-emerald-700">
                  {kpis.channelStats.whatsapp_03367887262}
                </p>
                <p className="text-[11px] text-neutral-600">WA 1</p>
              </div>
              <div className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-200">
                <p className="font-mono-num text-base font-extrabold text-neutral-900">
                  {kpis.channelStats.whatsapp_03214883442}
                </p>
                <p className="text-[11px] text-neutral-600">WA 2</p>
              </div>
              <div className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-200">
                <p className="font-mono-num text-base font-extrabold text-emerald-800">
                  {kpis.channelStats.whatsapp_03314425942}
                </p>
                <p className="text-[11px] text-neutral-600">WA 3</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Conversion Funnel + Recent Live Events */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#FB7701]" />
              Shopper Funnel ({dateBounds.label})
            </h2>
            <span className="text-xs text-neutral-500 font-mono-num">
              {kpis.uniqueSessions} sessions
            </span>
          </div>

          <div className="space-y-3.5 pt-1">
            {funnelBars.map((bar) => (
              <div key={bar.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-neutral-700">{bar.label}</span>
                  <span className="font-mono-num font-bold text-neutral-900">{bar.value}</span>
                </div>
                <div className="h-2.5 w-full bg-neutral-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(3, Math.round((bar.value / maxFunnel) * 100))}%`,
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
              User Events Feed
            </h2>
            <span className="text-xs text-neutral-500 font-mono-num">
              {scopedEvents.length} total
            </span>
          </div>

          {scopedEvents.length === 0 ? (
            <div className="py-10 text-center text-xs text-neutral-500">
              No shopper view, WhatsApp, share, or COD checkout events for {dateBounds.label}.
            </div>
          ) : (
            <div className="divide-y divide-neutral-100 max-h-64 overflow-y-auto">
              {scopedEvents.slice(0, 15).map((ev) => {
                const matchedProd = findMatchingCatalogProduct(ev.productId, ev.productTitle);
                const evImg = normalizeThumbSrc(matchedProd?.imageUrl);
                return (
                  <div
                    key={ev.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {evImg ? (
                        <button
                          type="button"
                          onClick={() => onZoomOrderPhoto(evImg, ev.productTitle)}
                          className="w-9 h-9 rounded-lg overflow-hidden border border-neutral-200 bg-neutral-100 shrink-0 cursor-pointer"
                        >
                          <img
                            src={evImg}
                            alt={ev.productTitle}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ) : (
                        <div className="w-9 h-9 rounded-lg border border-neutral-200 bg-neutral-100 flex items-center justify-center shrink-0">
                          <Package className="w-4 h-4 text-neutral-400" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-neutral-900 truncate">{ev.productTitle}</p>
                        <p className="text-[11px] text-neutral-500">
                          {ev.eventType.replace('_', ' ')} · {ev.category} ·{' '}
                          <span className="font-mono-num">
                            {formatRecordTimeOnlyPK(ev.createdAt)}
                          </span>
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] text-neutral-500">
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
      </section>

      {/* Complete Date Bio-Data Explorer */}
      <section className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-neutral-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setBioTab('orders')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                bioTab === 'orders'
                  ? 'bg-[#111111] text-white'
                  : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              Orders &amp; Buyer Bio-Data
              <span className="font-mono-num opacity-80">({filteredOrders.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setBioTab('customers')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                bioTab === 'customers'
                  ? 'bg-[#111111] text-white'
                  : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Customer Directory
              <span className="font-mono-num opacity-80">({filteredCustomers.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setBioTab('products')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                bioTab === 'products'
                  ? 'bg-[#111111] text-white'
                  : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              Product Activity
              <span className="font-mono-num opacity-80">({filteredProductRows.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setBioTab('tickets')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                bioTab === 'tickets'
                  ? 'bg-[#111111] text-white'
                  : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
              }`}
            >
              <Headphones className="w-3.5 h-3.5" />
              Complaints
              <span className="font-mono-num opacity-80">({filteredTickets.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            {bioTab === 'orders' && (
              <div className="flex items-center gap-1.5">
                <label
                  htmlFor="dashboard-order-status-filter"
                  className="text-xs font-bold text-neutral-700 inline-flex items-center gap-1"
                >
                  <Filter className="w-3.5 h-3.5 text-[#FB7701]" />
                  Status:
                </label>
                <select
                  id="dashboard-order-status-filter"
                  aria-label="Filter orders by status"
                  value={bioOrderStatusFilter}
                  onChange={(e) => setBioOrderStatusFilter(e.target.value)}
                  className="h-9 px-3 rounded-lg border border-neutral-300 bg-white text-xs font-semibold text-neutral-900 focus:outline-none focus:border-[#FB7701] cursor-pointer"
                >
                  <option value="All">All ({bioOrderStatusCounts.All})</option>
                  <option value="Pending">Pending ({bioOrderStatusCounts.Pending})</option>
                  <option value="Confirmed">Confirmed ({bioOrderStatusCounts.Confirmed})</option>
                  <option value="Dispatched">Shipped ({bioOrderStatusCounts.Dispatched})</option>
                  <option value="Delivered">Delivered ({bioOrderStatusCounts.Delivered})</option>
                  <option value="Cancelled">Cancelled ({bioOrderStatusCounts.Cancelled})</option>
                </select>
              </div>
            )}

            <div className="relative w-full sm:w-64 md:w-72">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={bioSearch}
                onChange={(e) => setBioSearch(e.target.value)}
                placeholder="Search name, phone, city, order #..."
                aria-label="Filter date bio-data"
                className="w-full h-9 pl-9 pr-8 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#FB7701]"
              />
              {bioSearch && (
                <button
                  type="button"
                  onClick={() => setBioSearch('')}
                  aria-label="Clear filter"
                  className="absolute right-2.5 top-2 text-neutral-400 hover:text-neutral-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Orders & Buyer Bio-Data Tab */}
        {bioTab === 'orders' && (
          <div>
            {ordersLoadError ? (
              <div className="p-4 text-xs text-red-700 bg-red-50">{ordersLoadError}</div>
            ) : filteredOrders.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-sm font-bold text-neutral-900">
                  No orders recorded for {dateBounds.label}
                </p>
                <p className="text-xs text-neutral-500">
                  Pick another date above or switch to All Live to inspect all orders.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-neutral-100">
                {filteredOrders.map((ord) => {
                  const firstItem = ord.items[0];
                  const photos = firstItem
                    ? resolveOrderItemPhoto(firstItem)
                    : { primary: '', fallback: '' };
                  const thumbUrl = normalizeThumbSrc(photos.primary || photos.fallback);
                  const totalQty = ord.items.reduce((sum, i) => sum + i.quantity, 0);

                  return (
                    <div
                      key={ord.id}
                      className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-neutral-50/70"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {thumbUrl ? (
                          <button
                            type="button"
                            onClick={() => onZoomOrderPhoto(thumbUrl, firstItem?.title || ord.orderCode)}
                            className="w-14 h-14 rounded-lg overflow-hidden border border-neutral-200 bg-neutral-100 shrink-0 cursor-pointer"
                          >
                            <img
                              src={thumbUrl}
                              alt={firstItem?.title || ord.orderCode}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ) : (
                          <div className="w-14 h-14 rounded-lg border border-neutral-200 bg-neutral-100 flex items-center justify-center shrink-0">
                            <Package className="w-5 h-5 text-neutral-400" />
                          </div>
                        )}

                        <div className="min-w-0 space-y-1 text-xs flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-num font-extrabold text-neutral-950">
                              {ord.orderCode}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-bold text-neutral-900">{ord.customerName}</span>
                            <span aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyText(`ph-${ord.id}`, ord.phone, 'Customer phone')
                              }
                              className="font-mono-num font-semibold text-emerald-700 hover:underline cursor-pointer"
                              title="Click to copy phone number"
                            >
                              {ord.phone}
                            </button>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-num text-neutral-500">
                              {formatRecordTimestampPK(ord.createdAt)}
                            </span>
                          </div>

                          <p className="text-neutral-700">
                            <strong className="text-neutral-900">{ord.city}</strong> — {ord.address}
                          </p>

                          <p className="text-neutral-600 truncate">
                            {totalQty} unit(s):{' '}
                            {ord.items
                              .map((it) => `${it.quantity}x ${it.title} (${it.color || 'Std'})`)
                              .join(', ')}
                          </p>
                          {ord.notes && (
                            <p className="text-[11px] text-amber-800">Note: {ord.notes}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 shrink-0">
                        <div className="text-left lg:text-right">
                          <p className="font-mono-num text-sm font-extrabold text-[#FB7701]">
                            {formatPkr(ord.totalPkr)}
                          </p>
                          <p className="text-[11px] text-neutral-500">
                            {ord.status === 'Dispatched' ? 'Shipped' : ord.status} ·{' '}
                            {ord.channel === 'checkout_cod' ? 'Cart COD' : 'WhatsApp'}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <a
                            href={`https://wa.me/${toIntlWhatsApp(ord.phone)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1EBE5D] text-white text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <WhatsAppIcon className="w-3.5 h-3.5" />
                            Chat
                          </a>
                          <button
                            type="button"
                            onClick={onOpenOrdersTab}
                            className="px-3 py-1.5 rounded-lg border border-neutral-300 hover:border-[#FB7701] text-xs font-semibold cursor-pointer"
                          >
                            Manage
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Unique Customers Bio-Data Directory Tab */}
        {bioTab === 'customers' && (
          <div>
            {filteredCustomers.length === 0 ? (
              <div className="p-10 text-center text-xs text-neutral-500">
                No customer records matched for {dateBounds.label}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 font-semibold">
                      <th className="py-3 px-4">Customer Name</th>
                      <th className="py-3 px-4">Phone / WhatsApp</th>
                      <th className="py-3 px-4">City &amp; Address</th>
                      <th className="py-3 px-4 text-right">Orders</th>
                      <th className="py-3 px-4 text-right">Total Spend</th>
                      <th className="py-3 px-4">Last Ref</th>
                      <th className="py-3 px-4 text-right">Quick Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {filteredCustomers.map((cust) => (
                      <tr key={cust.key} className="hover:bg-neutral-50/70">
                        <td className="py-3 px-4 font-bold text-neutral-900">
                          {cust.customerName}
                        </td>
                        <td className="py-3 px-4 font-mono-num text-emerald-700 font-semibold">
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyText(cust.key, cust.phone, 'Customer phone')
                            }
                            className="hover:underline cursor-pointer"
                          >
                            {cust.phone}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-neutral-700 max-w-xs">
                          <span className="font-semibold text-neutral-900">{cust.city}</span>
                          {cust.address ? ` — ${cust.address}` : ''}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num font-bold">
                          {cust.ordersCount}
                          {cust.ticketsCount > 0 ? ` (+${cust.ticketsCount} tkt)` : ''}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num font-extrabold text-[#FB7701]">
                          {formatPkr(cust.totalSpentPkr)}
                        </td>
                        <td className="py-3 px-4 font-mono-num text-neutral-600">
                          {cust.lastOrderCode} · {cust.lastOrderStatus}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <a
                            href={`https://wa.me/${toIntlWhatsApp(cust.phone)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#25D366] hover:bg-[#1EBE5D] text-white text-[11px] font-bold"
                          >
                            <WhatsAppIcon className="w-3 h-3" />
                            WhatsApp
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Product Performance Tab */}
        {bioTab === 'products' && (
          <div>
            {filteredProductRows.length === 0 ? (
              <div className="p-10 text-center text-xs text-neutral-500">
                No product views or sales recorded for {dateBounds.label}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 font-semibold">
                      <th className="py-3 px-4">Product</th>
                      <th className="py-3 px-4 text-right">Views</th>
                      <th className="py-3 px-4 text-right">Cart Adds</th>
                      <th className="py-3 px-4 text-right">WA Clicks</th>
                      <th className="py-3 px-4 text-right">Shares</th>
                      <th className="py-3 px-4 text-right">Units Sold</th>
                      <th className="py-3 px-4 text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {filteredProductRows.map((row) => (
                      <tr key={row.productId || row.productTitle} className="hover:bg-neutral-50/70">
                        <td className="py-3 px-4 max-w-sm">
                          <p className="font-bold text-neutral-900 truncate">{row.productTitle}</p>
                          <p className="text-[11px] text-neutral-500">{row.category}</p>
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num">{row.views}</td>
                        <td className="py-3 px-4 text-right font-mono-num">{row.cartAdds}</td>
                        <td className="py-3 px-4 text-right font-mono-num text-emerald-700 font-semibold">
                          {row.whatsappClicks}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num">{row.shareClicks}</td>
                        <td className="py-3 px-4 text-right font-mono-num font-bold">
                          {row.unitsSold}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num font-extrabold text-[#FB7701]">
                          {formatPkr(row.revenuePkr)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Complaints & Tickets Tab */}
        {bioTab === 'tickets' && (
          <div>
            {filteredTickets.length === 0 ? (
              <div className="p-10 text-center text-xs text-neutral-500">
                No support tickets or complaints recorded for {dateBounds.label}.
              </div>
            ) : (
              <div className="divide-y divide-neutral-100">
                {filteredTickets.map((tkt) => (
                  <div
                    key={tkt.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-neutral-50/70 text-xs"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num font-extrabold text-neutral-950">
                          {tkt.ticketCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-bold text-neutral-900">{tkt.customerName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num text-emerald-700 font-semibold">
                          {tkt.phone}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num text-neutral-500">
                          {formatRecordTimestampPK(tkt.createdAt)}
                        </span>
                      </div>
                      <p className="font-semibold text-neutral-800">{tkt.subject}</p>
                      <p className="text-neutral-600 line-clamp-2">{tkt.message}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-semibold text-neutral-700">
                        {tkt.status}
                      </span>
                      <button
                        type="button"
                        onClick={onOpenComplaintsTab}
                        className="px-3 py-1.5 rounded-lg border border-neutral-300 hover:border-[#FB7701] text-xs font-semibold cursor-pointer"
                      >
                        Handle Ticket
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Footer Action Prompt */}
        <div className="px-4 py-3 border-t border-neutral-200 bg-neutral-50 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600">
          <span>
            Export contains Orders, Customer Directory, Product Activity &amp; Complaints for{' '}
            <strong className="text-neutral-900">{dateBounds.label}</strong>.
          </span>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1 font-bold text-[#FB7701] hover:underline cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download Full Date Bio-Data (CSV)
          </button>
        </div>
      </section>
    </div>
  );
};
