import React, { useMemo, useState } from 'react';
import {
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileCode2,
  Globe2,
  HelpCircle,
  MessageSquareQuote,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AeoFaqItem,
  DEFAULT_STORE_CONFIG,
  GeoCitationPolicy,
  Product,
  StoreConfig,
} from '../types';
import {
  buildAeoFaqJsonLd,
  buildDynamicLlmsTxt,
  buildGeoKnowledgeGraphJsonLd,
  buildOpenGraphMetaTagsSnippet,
  computeOptimizationScores,
  DEFAULT_OG_IMAGE_PATH,
  isUnresolvedCustomCanonical,
  parseGeoServiceRegions,
  resolveSafeCanonicalOrigin,
  splitCommaTokens,
} from '../utils/seoAeoGeo';

interface AdminSeoAeoGeoStudioProps {
  cmsDraft: StoreConfig;
  setCmsDraft: React.Dispatch<React.SetStateAction<StoreConfig>>;
  products: Product[];
  savingCms: boolean;
  uploadingOgImage: boolean;
  cmsError: string;
  onSaveCmsConfig: (e: React.FormEvent) => void;
  onResetSeoDefaults: () => void;
  onOgImageUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  showToast: (msg: string) => void;
}

type StudioSubTab = 'seo' | 'aeo' | 'geo';

export const AdminSeoAeoGeoStudio: React.FC<AdminSeoAeoGeoStudioProps> = ({
  cmsDraft,
  setCmsDraft,
  products,
  savingCms,
  uploadingOgImage,
  cmsError,
  onSaveCmsConfig,
  onResetSeoDefaults,
  onOgImageUpload,
  showToast,
}) => {
  const [subTab, setSubTab] = useState<StudioSubTab>('seo');
  const [copiedKey, setCopiedKey] = useState('');

  const audit = useMemo(() => computeOptimizationScores(cmsDraft), [cmsDraft]);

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
  const resolvedCanonicalOrigin = resolveSafeCanonicalOrigin(cmsDraft.seoCanonicalUrl);
  const resolvedCanonical = `${resolvedCanonicalOrigin}/`;
  const hasStaleIndevsCanonical = isUnresolvedCustomCanonical(cmsDraft.seoCanonicalUrl);
  const resolvedDomainLabel = (() => {
    try {
      return new URL(resolvedCanonical).hostname.toUpperCase();
    } catch {
      return 'ZENOVA MART';
    }
  })();
  const resolvedOgPreviewImg =
    (cmsDraft.ogImageUrl || '').trim() || DEFAULT_OG_IMAGE_PATH;
  const ogMetaSnippet = useMemo(
    () => buildOpenGraphMetaTagsSnippet(cmsDraft, resolvedCanonicalOrigin),
    [cmsDraft, resolvedCanonicalOrigin]
  );
  const titleLen = (cmsDraft.seoTitle || '').trim().length;
  const descLen = (cmsDraft.seoDescription || '').trim().length;
  const keywordList = splitCommaTokens(cmsDraft.seoKeywords);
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

  const aeoFaqs = cmsDraft.aeoFaqs || [];
  const aeoSummaryWords = (cmsDraft.aeoSummarySnippet || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  const aeoSchemaPreview = useMemo(() => {
    const json = buildAeoFaqJsonLd(cmsDraft, resolvedCanonical);
    return json ? JSON.stringify(json, null, 2) : '// AEO FAQPage Schema is disabled or has no Q&As.';
  }, [cmsDraft, resolvedCanonical]);

  const geoSchemaPreview = useMemo(() => {
    const json = buildGeoKnowledgeGraphJsonLd(cmsDraft, resolvedCanonical);
    return json
      ? JSON.stringify(json, null, 2)
      : '// GEO Entity Knowledge Graph Schema is disabled.';
  }, [cmsDraft, resolvedCanonical]);

  const llmsTxtPreview = useMemo(
    () => buildDynamicLlmsTxt(cmsDraft, products),
    [cmsDraft, products]
  );

  const handleCopyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast(`${label} copied to clipboard.`);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      showToast('Copy not supported in this browser.');
    }
  };

  const handleDownloadLlmsTxt = () => {
    const blob = new Blob([llmsTxtPreview], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'llms.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Updated llms.txt downloaded.');
  };

  const handleAddFaq = () => {
    if (aeoFaqs.length >= 8) {
      showToast('Maximum 8 AEO FAQ items allowed.');
      return;
    }
    setCmsDraft((prev) => ({
      ...prev,
      aeoFaqs: [...(prev.aeoFaqs || []), { question: '', answer: '' }],
    }));
  };

  const handleUpdateFaq = (index: number, field: keyof AeoFaqItem, value: string) => {
    setCmsDraft((prev) => {
      const next = [...(prev.aeoFaqs || [])];
      const current = next[index] || { question: '', answer: '' };
      next[index] = {
        ...current,
        [field]: value,
      };
      return { ...prev, aeoFaqs: next };
    });
  };

  const handleRemoveFaq = (index: number) => {
    setCmsDraft((prev) => ({
      ...prev,
      aeoFaqs: (prev.aeoFaqs || []).filter((_, idx) => idx !== index),
    }));
  };

  const handleLoadStarterFaqs = () => {
    setCmsDraft((prev) => ({
      ...prev,
      aeoEnabled: true,
      aeoDirectAnswerTitle: DEFAULT_STORE_CONFIG.aeoDirectAnswerTitle,
      aeoSummarySnippet: DEFAULT_STORE_CONFIG.aeoSummarySnippet,
      aeoFaqs: DEFAULT_STORE_CONFIG.aeoFaqs ? [...DEFAULT_STORE_CONFIG.aeoFaqs] : [],
    }));
    showToast('Starter Pakistan COD AEO answers loaded. Click Save & Publish to sync.');
  };

  const suggestedCities = [
    'Karachi',
    'Lahore',
    'Islamabad',
    'Rawalpindi',
    'Faisalabad',
    'Multan',
    'Peshawar',
    'Quetta',
    'Sialkot',
    'Gujranwala',
    'Hyderabad',
  ];

  const existingRegions = parseGeoServiceRegions(cmsDraft.geoServiceRegions).allEntries;

  return (
    <form onSubmit={onSaveCmsConfig} className="space-y-6">
      {/* Header Action Bar */}
      <div className="bg-white border border-neutral-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-neutral-900 flex items-center gap-2">
            <Search className="w-5 h-5 text-[#FB7701]" />
            SEO · AEO · GEO Optimization Studio
          </h2>
          <p className="text-xs text-neutral-600 mt-0.5">
            Manage <strong>SEO</strong> (Search Engine Optimization), <strong>AEO</strong> (Answer
            Engine Optimization), and <strong>GEO</strong> (Generative Engine Optimization) for
            Google, voice assistants, and AI search engines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onResetSeoDefaults}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-neutral-300 hover:border-neutral-900 text-xs font-semibold text-neutral-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset All Defaults
          </button>
          <button
            type="submit"
            disabled={savingCms || uploadingOgImage}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#FB7701] hover:bg-[#e56a00] text-white text-xs font-bold cursor-pointer shadow-xs disabled:opacity-60"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {savingCms ? 'Publishing...' : 'Save & Publish SEO · AEO · GEO'}
          </button>
        </div>
      </div>

      {cmsError && (
        <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
          {cmsError}
        </p>
      )}

      {/* 3-Pillar Live Readiness Scorecards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setSubTab('seo')}
          className={`text-left bg-white rounded-xl p-4 border transition-colors cursor-pointer ${
            subTab === 'seo'
              ? 'border-[#FB7701] ring-1 ring-[#FB7701]/20'
              : 'border-neutral-200 hover:border-neutral-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wide text-neutral-500">
              SEO · Search Engine
            </span>
            <span className="font-mono-num text-sm font-extrabold text-neutral-900">
              {audit.seoScore}%
            </span>
          </div>
          <p className="text-xs font-bold text-neutral-900 mt-1">Search Engine Optimization</p>
          <div className="mt-2 h-1.5 w-full rounded-full bg-neutral-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#FB7701] transition-all"
              style={{ width: `${audit.seoScore}%` }}
            />
          </div>
          <p className="text-[11px] text-neutral-500 mt-1.5">
            Meta Title, Description, Keywords &amp; OpenGraph
          </p>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('aeo')}
          className={`text-left bg-white rounded-xl p-4 border transition-colors cursor-pointer ${
            subTab === 'aeo'
              ? 'border-[#FB7701] ring-1 ring-[#FB7701]/20'
              : 'border-neutral-200 hover:border-neutral-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wide text-neutral-500">
              AEO · Answer Engine
            </span>
            <span className="font-mono-num text-sm font-extrabold text-emerald-700">
              {audit.aeoScore}%
            </span>
          </div>
          <p className="text-xs font-bold text-neutral-900 mt-1">Answer Engine Optimization</p>
          <div className="mt-2 h-1.5 w-full rounded-full bg-neutral-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all"
              style={{ width: `${audit.aeoScore}%` }}
            />
          </div>
          <p className="text-[11px] text-neutral-500 mt-1.5">
            Featured Snippets, Voice Search &amp; FAQPage Schema
          </p>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('geo')}
          className={`text-left bg-white rounded-xl p-4 border transition-colors cursor-pointer ${
            subTab === 'geo'
              ? 'border-[#FB7701] ring-1 ring-[#FB7701]/20'
              : 'border-neutral-200 hover:border-neutral-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wide text-neutral-500">
              GEO · Generative AI
            </span>
            <span className="font-mono-num text-sm font-extrabold text-blue-700">
              {audit.geoScore}%
            </span>
          </div>
          <p className="text-xs font-bold text-neutral-900 mt-1">Generative Engine Optimization</p>
          <div className="mt-2 h-1.5 w-full rounded-full bg-neutral-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-blue-600 transition-all"
              style={{ width: `${audit.geoScore}%` }}
            />
          </div>
          <p className="text-[11px] text-neutral-500 mt-1.5">
            AI Citations, Entity Graph, Regions &amp; llms.txt
          </p>
        </button>

        <div className="bg-white rounded-xl p-4 border border-neutral-200 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wide text-neutral-500">
                Combined Readiness
              </span>
              <span className="font-mono-num text-base font-extrabold text-neutral-900">
                {audit.overallScore}%
              </span>
            </div>
            <p className="text-xs font-semibold text-neutral-700 mt-1">
              User Panel Visibility
            </p>
          </div>
          <label className="mt-2.5 flex items-center justify-between gap-2 pt-2 border-t border-neutral-100 text-xs cursor-pointer">
            <span className="font-semibold text-neutral-800">Show Hub on User Panel</span>
            <input
              type="checkbox"
              checked={cmsDraft.showDiscoveryOnStorefront !== false}
              onChange={(e) =>
                setCmsDraft((p) => ({ ...p, showDiscoveryOnStorefront: e.target.checked }))
              }
              className="w-4 h-4 accent-[#FB7701]"
            />
          </label>
        </div>
      </div>

      {/* Sub-tab Switcher */}
      <div className="bg-white border border-neutral-200 rounded-xl p-1.5 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setSubTab('seo')}
          className={`flex-1 min-w-[160px] px-4 py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            subTab === 'seo'
              ? 'bg-[#111111] text-white'
              : 'text-neutral-700 hover:bg-neutral-100'
          }`}
        >
          <Search className="w-4 h-4" />
          1. SEO · Search &amp; OpenGraph
        </button>
        <button
          type="button"
          onClick={() => setSubTab('aeo')}
          className={`flex-1 min-w-[160px] px-4 py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            subTab === 'aeo'
              ? 'bg-[#111111] text-white'
              : 'text-neutral-700 hover:bg-neutral-100'
          }`}
        >
          <HelpCircle className="w-4 h-4" />
          2. AEO · Answer Engine ({aeoFaqs.length} Q&amp;As)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('geo')}
          className={`flex-1 min-w-[160px] px-4 py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            subTab === 'geo'
              ? 'bg-[#111111] text-white'
              : 'text-neutral-700 hover:bg-neutral-100'
          }`}
        >
          <Bot className="w-4 h-4" />
          3. GEO · Generative AI &amp; llms.txt
        </button>
      </div>

      {/* SUB-TAB 1: SEO (Search Engine Optimization) */}
      {subTab === 'seo' && (
        <div className="space-y-6">
          {/* SEO Checklist Strip */}
          <div className="bg-white border border-neutral-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {audit.seoChecks.map((item) => (
              <div
                key={item.label}
                className="flex items-start justify-between gap-2 p-2.5 rounded-lg bg-neutral-50 border border-neutral-200 text-xs"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      item.ok ? 'text-emerald-600' : 'text-amber-600'
                    }`}
                  />
                  <span className="font-semibold text-neutral-800 leading-snug">
                    {item.label}
                  </span>
                </div>
                <span className="font-mono-num text-[11px] font-bold text-neutral-600 shrink-0">
                  {item.hint}
                </span>
              </div>
            ))}
          </div>

          {/* Live Search & Social Previews */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                <span className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                  <Eye className="w-4 h-4 text-[#FB7701]" />
                  Live Google Search Preview (SERP)
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                    (cmsDraft.seoRobots || '').startsWith('noindex')
                      ? 'bg-red-50 text-red-700 border-red-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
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
                    <p className="text-[10px] text-neutral-500 truncate">{resolvedCanonical}</p>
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
                      titleLen >= 30 && titleLen <= 65 ? 'text-emerald-700' : 'text-amber-700'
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
                      descLen >= 110 && descLen <= 165 ? 'text-emerald-700' : 'text-amber-700'
                    }
                  >
                    {descLen}/300 chars
                  </strong>{' '}
                  (Best: 120–160)
                </span>
              </div>
            </div>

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
                  <p className="text-[11px] text-neutral-600 line-clamp-2">{resolvedOgDesc}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[10px] font-semibold text-emerald-700">
                  100% Ready: og:title · og:description · og:image (1200×630) · og:url · og:locale · twitter:card · product:*
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyText('og-tags', ogMetaSnippet, 'Open Graph meta tags')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-300 hover:border-[#FB7701] text-[10px] font-bold text-neutral-800 cursor-pointer"
                >
                  {copiedKey === 'og-tags' ? (
                    <Check className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  {copiedKey === 'og-tags' ? 'Copied' : 'Copy OG Tags'}
                </button>
              </div>
            </div>
          </div>

          {/* SEO & OpenGraph Editable Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-neutral-900 border-b border-neutral-100 pb-3">
                Search Engine Optimization (SEO) Meta Tags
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
                  onChange={(e) => setCmsDraft((p) => ({ ...p, seoTitle: e.target.value }))}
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
                  onChange={(e) => setCmsDraft((p) => ({ ...p, seoKeywords: e.target.value }))}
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
                            const existing = splitCommaTokens(p.seoKeywords);
                            if (existing.some((item) => item.toLowerCase() === kw.toLowerCase())) {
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
                    placeholder={
                      typeof window !== 'undefined'
                        ? `${window.location.origin}/`
                        : 'https://ais-pre-536g7dsd7jmjr2xefzbrsi-480064575641.asia-southeast1.run.app/'
                    }
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                  />
                  {hasStaleIndevsCanonical && (
                    <div className="mt-1.5 rounded-lg bg-amber-50 border border-amber-200 p-2 text-[11px] text-amber-900 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <strong>zenovamart.indevs.in</strong> DNS is not active (NXDOMAIN). Auto-fallback to live domain is active — click to update saved canonical:
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCmsDraft((p) => ({
                            ...p,
                            seoCanonicalUrl:
                              typeof window !== 'undefined'
                                ? `${window.location.origin}/`
                                : '',
                          }))
                        }
                        className="px-2 py-1 rounded bg-[#FB7701] hover:bg-[#e56a00] text-white font-bold text-[10px] cursor-pointer"
                      >
                        Use Live Store URL
                      </button>
                    </div>
                  )}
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
                    onChange={(e) => setCmsDraft((p) => ({ ...p, seoRobots: e.target.value }))}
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

              <div className="pt-2 border-t border-neutral-100">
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
              </div>
            </div>

            <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-neutral-900 border-b border-neutral-100 pb-3">
                OpenGraph (Facebook / WhatsApp) &amp; Twitter Card Tags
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
                  onChange={(e) => setCmsDraft((p) => ({ ...p, ogSiteName: e.target.value }))}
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
                  onChange={(e) => setCmsDraft((p) => ({ ...p, ogTitle: e.target.value }))}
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
                  onChange={(e) => setCmsDraft((p) => ({ ...p, ogDescription: e.target.value }))}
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
                      onChange={onOgImageUpload}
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
                      onChange={(e) => setCmsDraft((p) => ({ ...p, ogImageUrl: e.target.value }))}
                      placeholder="https://... or /assets/og-banner-1200x630.jpg"
                      className="flex-1 px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: AEO (Answer Engine Optimization) */}
      {subTab === 'aeo' && (
        <div className="space-y-6">
          <div className="bg-white border border-neutral-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {audit.aeoChecks.map((item) => (
              <div
                key={item.label}
                className="flex items-start justify-between gap-2 p-2.5 rounded-lg bg-neutral-50 border border-neutral-200 text-xs"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      item.ok ? 'text-emerald-600' : 'text-amber-600'
                    }`}
                  />
                  <span className="font-semibold text-neutral-800 leading-snug">
                    {item.label}
                  </span>
                </div>
                <span className="font-mono-num text-[11px] font-bold text-neutral-600 shrink-0">
                  {item.hint}
                </span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-neutral-900">
                    Answer Engine Optimization (AEO) Settings
                  </h3>
                  <p className="text-[11px] text-neutral-500">
                    Structures direct answers for Google Featured Snippets, Voice Search, and AI
                    Overviews.
                  </p>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cmsDraft.aeoEnabled !== false}
                    onChange={(e) => setCmsDraft((p) => ({ ...p, aeoEnabled: e.target.checked }))}
                    className="w-4 h-4 accent-[#FB7701]"
                  />
                  Enable AEO &amp; FAQPage Schema
                </label>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-neutral-700">
                    Direct Answer Heading (Featured Snippet Title)
                  </label>
                  <span className="text-[10px] font-mono-num text-neutral-500">
                    {(cmsDraft.aeoDirectAnswerTitle || '').length}/120
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={120}
                  value={cmsDraft.aeoDirectAnswerTitle || ''}
                  onChange={(e) =>
                    setCmsDraft((p) => ({ ...p, aeoDirectAnswerTitle: e.target.value }))
                  }
                  placeholder="Quick Answers About Zenova Mart Pakistan (COD, Delivery & Returns)"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-neutral-700">
                    Concise Voice &amp; Featured Snippet Summary (40–60 words ideal)
                  </label>
                  <span
                    className={`text-[10px] font-mono-num font-bold ${
                      aeoSummaryWords >= 20 && aeoSummaryWords <= 85
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {aeoSummaryWords} words · {(cmsDraft.aeoSummarySnippet || '').length}/400 chars
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={400}
                  value={cmsDraft.aeoSummarySnippet || ''}
                  onChange={(e) =>
                    setCmsDraft((p) => ({ ...p, aeoSummarySnippet: e.target.value }))
                  }
                  placeholder="Direct, factual answer explaining Zenova Mart Cash on Delivery, PKR pricing, couriers, and 7-day returns..."
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                />
              </div>

              {/* FAQ Q&A Builder */}
              <div className="space-y-3 pt-2 border-t border-neutral-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-neutral-900">
                      Structured FAQ Q&amp;A Builder ({aeoFaqs.length}/8)
                    </p>
                    <p className="text-[11px] text-neutral-500">
                      Shown to customers in the User Panel &amp; injected as{' '}
                      <span className="font-mono-num">FAQPage</span> JSON-LD.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleLoadStarterFaqs}
                      className="px-2.5 py-1.5 rounded-lg border border-neutral-300 hover:border-neutral-900 text-[11px] font-semibold text-neutral-700 cursor-pointer"
                    >
                      Load Starter COD FAQs
                    </button>
                    <button
                      type="button"
                      onClick={handleAddFaq}
                      disabled={aeoFaqs.length >= 8}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#111111] hover:bg-[#FB7701] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Q&amp;A
                    </button>
                  </div>
                </div>

                {aeoFaqs.length === 0 ? (
                  <div className="p-6 text-center rounded-xl border border-dashed border-neutral-300 text-xs text-neutral-500">
                    No FAQ items yet. Click <strong>Load Starter COD FAQs</strong> or{' '}
                    <strong>Add Q&amp;A</strong>.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {aeoFaqs.map((faq, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-neutral-600 font-mono-num">
                            Question #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveFaq(idx)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        </div>
                        <input
                          type="text"
                          maxLength={180}
                          value={faq.question}
                          onChange={(e) => handleUpdateFaq(idx, 'question', e.target.value)}
                          placeholder="e.g., Does Zenova Mart offer Cash on Delivery across Pakistan?"
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300 bg-white text-xs font-semibold"
                        />
                        <textarea
                          rows={2}
                          maxLength={500}
                          value={faq.answer}
                          onChange={(e) => handleUpdateFaq(idx, 'answer', e.target.value)}
                          placeholder="Direct, clear answer..."
                          className="w-full px-3 py-2 rounded-lg border border-neutral-300 bg-white text-xs"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Live AEO Preview & FAQPage JSON-LD */}
            <div className="lg:col-span-5 space-y-5">
              <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                  <span className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                    <MessageSquareQuote className="w-4 h-4 text-emerald-600" />
                    Google Featured Snippet &amp; Voice Preview
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {cmsDraft.aeoEnabled !== false ? 'AEO Active' : 'Paused'}
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-emerald-50/40 border border-emerald-200 space-y-2">
                  <p className="text-xs font-extrabold text-neutral-900">
                    {cmsDraft.aeoDirectAnswerTitle ||
                      DEFAULT_STORE_CONFIG.aeoDirectAnswerTitle}
                  </p>
                  <p className="text-xs text-neutral-700 leading-relaxed">
                    {cmsDraft.aeoSummarySnippet || DEFAULT_STORE_CONFIG.aeoSummarySnippet}
                  </p>
                  <p className="text-[10px] text-neutral-500 pt-1 border-t border-emerald-100">
                    Source: {resolvedSiteName} · {resolvedCanonical}
                  </p>
                </div>
              </div>

              <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                    <FileCode2 className="w-4 h-4 text-[#FB7701]" />
                    FAQPage Schema.org JSON-LD
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyText('aeo-jsonld', aeoSchemaPreview, 'AEO JSON-LD')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-300 hover:border-neutral-900 text-[11px] font-semibold cursor-pointer"
                  >
                    {copiedKey === 'aeo-jsonld' ? (
                      <Check className="w-3 h-3 text-emerald-600" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    Copy JSON-LD
                  </button>
                </div>
                <pre className="p-3 rounded-lg bg-neutral-900 text-neutral-100 text-[11px] font-mono-num overflow-x-auto max-h-72 leading-relaxed">
                  {aeoSchemaPreview}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: GEO (Generative Engine Optimization) */}
      {subTab === 'geo' && (
        <div className="space-y-6">
          <div className="bg-white border border-neutral-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {audit.geoChecks.map((item) => (
              <div
                key={item.label}
                className="flex items-start justify-between gap-2 p-2.5 rounded-lg bg-neutral-50 border border-neutral-200 text-xs"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      item.ok ? 'text-emerald-600' : 'text-amber-600'
                    }`}
                  />
                  <span className="font-semibold text-neutral-800 leading-snug">
                    {item.label}
                  </span>
                </div>
                <span className="font-mono-num text-[11px] font-bold text-neutral-600 shrink-0">
                  {item.hint}
                </span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-neutral-900">
                    Generative Engine Optimization (GEO) Configuration
                  </h3>
                  <p className="text-[11px] text-neutral-500">
                    Optimizes brand facts, regional coverage &amp; trust signals for ChatGPT,
                    Perplexity, Gemini &amp; Claude.
                  </p>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cmsDraft.geoEnabled !== false}
                    onChange={(e) => setCmsDraft((p) => ({ ...p, geoEnabled: e.target.checked }))}
                    className="w-4 h-4 accent-[#FB7701]"
                  />
                  Enable GEO Citations
                </label>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-neutral-700">
                    Authoritative Brand Entity Summary (For AI Citations)
                  </label>
                  <span className="text-[10px] font-mono-num text-neutral-500">
                    {(cmsDraft.geoEntitySummary || '').length}/500
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={cmsDraft.geoEntitySummary || ''}
                  onChange={(e) =>
                    setCmsDraft((p) => ({ ...p, geoEntitySummary: e.target.value }))
                  }
                  placeholder="Zenova Mart Pakistan is a direct-to-consumer marketplace offering verified homeware, gadgets, and fashion in PKR with nationwide Cash on Delivery..."
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-neutral-700">
                    Pakistan Service Regions &amp; Major Cities (Comma-Separated)
                  </label>
                  <span className="text-[10px] font-mono-num text-neutral-500">
                    {existingRegions.length} regions
                  </span>
                </div>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={cmsDraft.geoServiceRegions || ''}
                  onChange={(e) =>
                    setCmsDraft((p) => ({ ...p, geoServiceRegions: e.target.value }))
                  }
                  placeholder="Karachi, Lahore, Islamabad, Rawalpindi, Faisalabad, Multan..."
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                />
                <div className="flex flex-wrap gap-1.5">
                  {suggestedCities.map((city) => {
                    const exists = existingRegions.some(
                      (r) => r.toLowerCase() === city.toLowerCase()
                    );
                    return (
                      <button
                        key={city}
                        type="button"
                        disabled={exists}
                        onClick={() => {
                          setCmsDraft((p) => {
                            const list = splitCommaTokens(p.geoServiceRegions);
                            if (list.some((r) => r.toLowerCase() === city.toLowerCase())) return p;
                            return {
                              ...p,
                              geoServiceRegions: [...list, city].join(', ').slice(0, 300),
                            };
                          });
                        }}
                        className={`px-2 py-1 rounded-md text-[10px] font-semibold border transition-colors ${
                          exists
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700 cursor-default'
                            : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:border-[#FB7701] hover:text-[#FB7701] cursor-pointer'
                        }`}
                      >
                        {exists ? '✓ ' : '+ '}
                        {city}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-neutral-700">
                    Verifiable Trust Signals &amp; Store Guarantees
                  </label>
                  <span className="text-[10px] font-mono-num text-neutral-500">
                    {(cmsDraft.geoTrustSignals || '').length}/300
                  </span>
                </div>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={cmsDraft.geoTrustSignals || ''}
                  onChange={(e) =>
                    setCmsDraft((p) => ({ ...p, geoTrustSignals: e.target.value }))
                  }
                  placeholder="100% Cash on Delivery, Verified Product Photos, 7-Day Free Returns, PostEx · Speedaf · TCS Shipping"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  AI Crawler &amp; Generative Citation Policy
                </label>
                <select
                  value={cmsDraft.geoAiCitationPolicy || 'allow'}
                  onChange={(e) =>
                    setCmsDraft((p) => ({
                      ...p,
                      geoAiCitationPolicy: e.target.value as GeoCitationPolicy,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 bg-white text-xs"
                >
                  <option value="allow">
                    Allow Full AI Indexing &amp; Source Citations (Recommended)
                  </option>
                  <option value="summary_only">
                    Allow Store Summary &amp; Pricing Citations Only
                  </option>
                  <option value="restrict">
                    Restrict Generative Training (noai / noimageai)
                  </option>
                </select>
              </div>
            </div>

            {/* Dynamic llms.txt & GEO Entity Graph Preview */}
            <div className="lg:col-span-6 space-y-5">
              <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                    <Globe2 className="w-4 h-4 text-blue-600" />
                    Dynamic llms.txt (Live Catalog &amp; GEO Feed)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyText('llms-txt', llmsTxtPreview, 'llms.txt')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-300 hover:border-neutral-900 text-[11px] font-semibold cursor-pointer"
                    >
                      {copiedKey === 'llms-txt' ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      Copy
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadLlmsTxt}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#111111] hover:bg-[#FB7701] text-white text-[11px] font-bold cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      Download llms.txt
                    </button>
                  </div>
                </div>
                <pre className="p-3 rounded-lg bg-neutral-900 text-neutral-100 text-[11px] font-mono-num overflow-x-auto max-h-56 leading-relaxed">
                  {llmsTxtPreview}
                </pre>
              </div>

              <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                    <FileCode2 className="w-4 h-4 text-emerald-600" />
                    GEO OnlineStore &amp; ServiceArea JSON-LD
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyText('geo-jsonld', geoSchemaPreview, 'GEO JSON-LD')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-300 hover:border-neutral-900 text-[11px] font-semibold cursor-pointer"
                  >
                    {copiedKey === 'geo-jsonld' ? (
                      <Check className="w-3 h-3 text-emerald-600" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    Copy JSON-LD
                  </button>
                </div>
                <pre className="p-3 rounded-lg bg-neutral-900 text-neutral-100 text-[11px] font-mono-num overflow-x-auto max-h-48 leading-relaxed">
                  {geoSchemaPreview}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </form>
  );
};
