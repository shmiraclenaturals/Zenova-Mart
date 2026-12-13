import React, { useState } from 'react';
import {
  Bot,
  ChevronDown,
  ChevronUp,
  Globe2,
  HelpCircle,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { DEFAULT_STORE_CONFIG, StoreConfig } from '../types';
import { parseGeoServiceRegions, splitCommaTokens } from '../utils/seoAeoGeo';

interface StoreDiscoveryHubProps {
  storeConfig: StoreConfig;
  onSearchTopic: (keyword: string) => void;
  onOpenBlog: () => void;
  onOpenAbout: () => void;
  onOpenCourse: () => void;
  onOpenContact: (section?: 'contact' | 'shipping' | 'returns' | 'about') => void;
}

type DiscoveryTab = 'aeo' | 'geo' | 'seo';

export const StoreDiscoveryHub: React.FC<StoreDiscoveryHubProps> = ({
  storeConfig,
  onSearchTopic,
  onOpenBlog,
  onOpenAbout,
  onOpenCourse,
  onOpenContact,
}) => {
  const [activeTab, setActiveTab] = useState<DiscoveryTab>('aeo');
  const [openFaqIdx, setOpenFaqIdx] = useState<number>(0);

  if (storeConfig.showDiscoveryOnStorefront === false) {
    return null;
  }

  const brand = storeConfig.brandName || 'Zenova Mart';
  const faqs =
    storeConfig.aeoFaqs && storeConfig.aeoFaqs.length > 0
      ? storeConfig.aeoFaqs
      : DEFAULT_STORE_CONFIG.aeoFaqs || [];
  const regions = parseGeoServiceRegions(
    storeConfig.geoServiceRegions || DEFAULT_STORE_CONFIG.geoServiceRegions
  ).allEntries;
  const trustSignals = splitCommaTokens(
    storeConfig.geoTrustSignals || DEFAULT_STORE_CONFIG.geoTrustSignals
  );
  const keywords = splitCommaTokens(
    storeConfig.seoKeywords || DEFAULT_STORE_CONFIG.seoKeywords
  );

  return (
    <section
      aria-label="Store Guide, Instant Answers & Regional Delivery"
      className="max-w-[1440px] mx-auto px-3 sm:px-4 pt-4 pb-2"
    >
      <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden shadow-2xs">
        {/* Top Bar with 3 Clean Pillar Tabs (AEO · GEO · SEO) */}
        <div className="px-4 sm:px-6 py-4 border-b border-neutral-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-neutral-50/60">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-neutral-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#C94500]" />
              {brand} Discovery Hub — Instant Answers, Nationwide COD &amp; Popular Topics
            </h2>
            <p className="text-xs text-neutral-600 mt-0.5">
              Quick answers (AEO), Pakistan city delivery coverage (GEO), and popular shopping
              searches (SEO).
            </p>
          </div>

          <div
            role="tablist"
            aria-label="SEO AEO GEO Discovery Sections"
            className="inline-flex flex-wrap items-center gap-1.5 bg-white border border-neutral-200 p-1 rounded-xl"
          >
            <button
              type="button"
              id="discovery-tab-aeo"
              role="tab"
              aria-selected={activeTab === 'aeo'}
              aria-controls="discovery-tabpanel"
              onClick={() => setActiveTab('aeo')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'aeo'
                  ? 'bg-[#111111] text-white'
                  : 'text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
              AEO · Quick Answers
            </button>
            <button
              type="button"
              id="discovery-tab-geo"
              role="tab"
              aria-selected={activeTab === 'geo'}
              aria-controls="discovery-tabpanel"
              onClick={() => setActiveTab('geo')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'geo'
                  ? 'bg-[#111111] text-white'
                  : 'text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <Globe2 className="w-3.5 h-3.5" aria-hidden="true" />
              GEO · Delivery &amp; Facts
            </button>
            <button
              type="button"
              id="discovery-tab-seo"
              role="tab"
              aria-selected={activeTab === 'seo'}
              aria-controls="discovery-tabpanel"
              onClick={() => setActiveTab('seo')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'seo'
                  ? 'bg-[#111111] text-white'
                  : 'text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              SEO · Popular Searches
            </button>
          </div>
        </div>

        {/* Panel Body */}
        <div
          id="discovery-tabpanel"
          role="tabpanel"
          aria-labelledby={`discovery-tab-${activeTab}`}
          className="p-4 sm:p-6"
        >
          {/* AEO: Answer Engine Optimization — Direct Summary + Expandable FAQs */}
          {activeTab === 'aeo' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 p-4 rounded-xl bg-neutral-50 border border-neutral-200 space-y-2.5 flex flex-col justify-between">
                <div className="space-y-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Direct Store Answer (AEO)
                  </span>
                  <h3 className="text-sm font-extrabold text-neutral-900">
                    {storeConfig.aeoDirectAnswerTitle ||
                      DEFAULT_STORE_CONFIG.aeoDirectAnswerTitle}
                  </h3>
                  <p className="text-xs text-neutral-700 leading-relaxed">
                    {storeConfig.aeoSummarySnippet || DEFAULT_STORE_CONFIG.aeoSummarySnippet}
                  </p>
                </div>

                <div className="pt-3 border-t border-neutral-200 flex flex-wrap items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => onOpenContact('shipping')}
                    className="font-bold text-[#C94500] hover:underline cursor-pointer"
                  >
                    COD Shipping Guide →
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenContact('returns')}
                    className="font-bold text-neutral-800 hover:underline cursor-pointer"
                  >
                    7-Day Returns →
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7 space-y-2">
                {faqs.map((faq, idx) => {
                  const isOpen = openFaqIdx === idx;
                  return (
                    <div
                      key={idx}
                      className="rounded-xl border border-neutral-200 overflow-hidden bg-white"
                    >
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                        className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 hover:bg-neutral-50 cursor-pointer"
                      >
                        <span className="text-xs sm:text-[13px] font-bold text-neutral-900">
                          {faq.question}
                        </span>
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 text-neutral-500 shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-neutral-500 shrink-0" />
                        )}
                      </button>
                      {isOpen && (
                        <div className="px-4 pb-3.5 pt-1 text-xs text-neutral-700 leading-relaxed border-t border-neutral-100 bg-neutral-50/40">
                          {faq.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* GEO: Generative Engine Optimization — Store Entity Facts, Regional Cities & Trust */}
          {activeTab === 'geo' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6 space-y-3 p-4 rounded-xl bg-neutral-50 border border-neutral-200">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-blue-700">
                  <Bot className="w-3.5 h-3.5" />
                  Verified Store Overview (GEO)
                </span>
                <p className="text-xs sm:text-[13px] text-neutral-800 leading-relaxed">
                  {storeConfig.geoEntitySummary || DEFAULT_STORE_CONFIG.geoEntitySummary}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {trustSignals.slice(0, 6).map((sig) => (
                    <div
                      key={sig}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-neutral-200 text-xs font-semibold text-neutral-800"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span className="truncate">{sig}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6 space-y-3 p-4 rounded-xl bg-white border border-neutral-200">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-900">
                    <MapPin className="w-4 h-4 text-[#C94500]" />
                    Pakistan Cash on Delivery Coverage
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-600">
                    <Truck className="w-3.5 h-3.5 text-emerald-600" />
                    PostEx · Speedaf · TCS
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {regions.map((city) => (
                    <span
                      key={city}
                      className="px-2.5 py-1 rounded-md bg-neutral-50 border border-neutral-200 text-xs font-semibold text-neutral-800"
                    >
                      {city}
                    </span>
                  ))}
                </div>

                <div className="pt-2 border-t border-neutral-100 flex flex-wrap items-center gap-4 text-xs">
                  <button
                    type="button"
                    onClick={onOpenAbout}
                    className="font-bold text-[#C94500] hover:underline cursor-pointer"
                  >
                    About {brand} →
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenContact('contact')}
                    className="font-bold text-neutral-800 hover:underline cursor-pointer"
                  >
                    24/7 Support &amp; Helpline →
                  </button>
                  <a
                    href="/llms.txt"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-neutral-600 hover:text-neutral-900 underline"
                  >
                    AI Store Guide (llms.txt)
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* SEO: Search Engine Optimization — Clickable Popular Search Terms & Resource Links */}
          {activeTab === 'seo' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 space-y-3 p-4 rounded-xl bg-neutral-50 border border-neutral-200">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#C94500]">
                    <Search className="w-3.5 h-3.5" />
                    Search Engine Optimization (SEO) · Popular Searches
                  </span>
                  <h3 className="text-sm font-extrabold text-neutral-900">
                    {storeConfig.seoTitle || DEFAULT_STORE_CONFIG.seoTitle}
                  </h3>
                  <p className="text-xs text-neutral-600 leading-relaxed">
                    {storeConfig.seoDescription || DEFAULT_STORE_CONFIG.seoDescription}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {keywords.map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => {
                        onSearchTopic(kw);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-neutral-200 hover:border-[#C94500] hover:text-[#C94500] text-xs font-semibold text-neutral-800 transition-colors cursor-pointer"
                    >
                      {kw}
                    </button>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5 p-4 rounded-xl bg-white border border-neutral-200 space-y-3">
                <p className="text-xs font-bold text-neutral-900">
                  Explore {brand} Guides &amp; Store Pages
                </p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={onOpenBlog}
                    className="p-2.5 rounded-lg border border-neutral-200 hover:border-[#C94500] text-left font-semibold text-neutral-800 cursor-pointer"
                  >
                    Shopping Blog →
                  </button>
                  <button
                    type="button"
                    onClick={onOpenCourse}
                    className="p-2.5 rounded-lg border border-neutral-200 hover:border-[#C94500] text-left font-semibold text-neutral-800 cursor-pointer"
                  >
                    Zenova Courses →
                  </button>
                  <button
                    type="button"
                    onClick={onOpenAbout}
                    className="p-2.5 rounded-lg border border-neutral-200 hover:border-[#C94500] text-left font-semibold text-neutral-800 cursor-pointer"
                  >
                    About Store →
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenContact('contact')}
                    className="p-2.5 rounded-lg border border-neutral-200 hover:border-[#C94500] text-left font-semibold text-neutral-800 cursor-pointer"
                  >
                    Contact Support →
                  </button>
                </div>
                <div className="pt-2 border-t border-neutral-100 flex items-center gap-4 text-[11px] text-neutral-600">
                  <a
                    href="/sitemap.xml"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-neutral-900"
                  >
                    XML Sitemap
                  </a>
                  <a
                    href="/llms.txt"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-neutral-900"
                  >
                    LLMs Directory
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
