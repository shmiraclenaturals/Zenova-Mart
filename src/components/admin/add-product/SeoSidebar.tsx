import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Globe,
  Loader2,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { useAddProductActions, useAddProductState } from './AddProductContext';
import {
  buildEnterpriseApiPayload,
  computeSyncedStock,
  EnterpriseProductApiPayload,
  slugifySeo,
} from './productFormSchema';

interface SeoSidebarProps {
  onSubmit: () => void;
  lastApiResponse: {
    status: number;
    productId: string;
    timestamp: string;
    payload: EnterpriseProductApiPayload;
  } | null;
}

export const SeoSidebar: React.FC<SeoSidebarProps> = React.memo(
  ({ onSubmit, lastApiResponse }) => {
    const { values, errors, isSubmitting, submitError } = useAddProductState();
    const { setField } = useAddProductActions();
    const [showPayload, setShowPayload] = useState(true);
    const [copiedJson, setCopiedJson] = useState(false);

    const payloadPreview = useMemo(() => buildEnterpriseApiPayload(values), [values]);
    const syncedStock = computeSyncedStock(values);
    const hasBlobUrls = values.images.some((i) => i.url.trim().toLowerCase().startsWith('blob:'));

    const displaySeoTitle =
      values.seoTitle.trim() || values.title.trim() || 'Your Product Title — Zenova Mart';
    const displaySeoDesc =
      values.seoDescription.trim() ||
      values.description.trim() ||
      'Shop with Cash on Delivery nationwide across Pakistan. Fast dispatch via PostEx, Speedaf & TCS.';
    const displaySlug = values.seoSlug.trim() || slugifySeo(values.title || 'your-product');

    const handleCopyPayload = async () => {
      try {
        await navigator.clipboard?.writeText(JSON.stringify(payloadPreview, null, 2));
        setCopiedJson(true);
        setTimeout(() => setCopiedJson(false), 1800);
      } catch {
        setCopiedJson(false);
      }
    };

    return (
      <aside className="space-y-4 lg:sticky lg:top-0">
        {/* SEO Inputs & Live Google SERP Preview */}
        <section
          aria-label="SEO metadata and Google search preview"
          className="bg-white border border-neutral-200 rounded-xl p-4 space-y-3"
        >
          <h4 className="text-xs font-extrabold text-neutral-900 flex items-center gap-1.5 uppercase tracking-wide">
            <Globe className="w-3.5 h-3.5 text-[#C94500]" />
            SEO &amp; Google SERP Preview
          </h4>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="ap-seo-title" className="text-[11px] font-bold text-neutral-700">
                SEO Title
              </label>
              <span
                className={`text-[10px] font-mono-num ${
                  values.seoTitle.length > 60 ? 'text-amber-700 font-bold' : 'text-neutral-500'
                }`}
              >
                {values.seoTitle.length}/70
              </span>
            </div>
            <input
              id="ap-seo-title"
              type="text"
              maxLength={70}
              value={values.seoTitle}
              onChange={(e) => setField('seoTitle', e.target.value)}
              placeholder={values.title || 'Buy Product Online in Pakistan'}
              className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#FB7701]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="ap-seo-desc" className="text-[11px] font-bold text-neutral-700">
                Meta Description
              </label>
              <span
                className={`text-[10px] font-mono-num ${
                  values.seoDescription.length > 160
                    ? 'text-amber-700 font-bold'
                    : 'text-neutral-500'
                }`}
              >
                {values.seoDescription.length}/170
              </span>
            </div>
            <textarea
              id="ap-seo-desc"
              rows={2}
              maxLength={170}
              value={values.seoDescription}
              onChange={(e) => setField('seoDescription', e.target.value)}
              placeholder="Write a crisp search snippet for Google & WhatsApp..."
              className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#FB7701] resize-none"
            />
          </div>

          <div>
            <label htmlFor="ap-seo-slug" className="block text-[11px] font-bold text-neutral-700 mb-1">
              URL Slug
            </label>
            <input
              id="ap-seo-slug"
              type="text"
              value={values.seoSlug}
              onChange={(e) =>
                setField('seoSlug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))
              }
              placeholder={displaySlug}
              className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 font-mono-num text-[11px] focus:outline-none focus:border-[#FB7701]"
            />
            {errors.seoSlug && (
              <p role="alert" className="mt-1 text-[10.5px] text-red-700">
                {errors.seoSlug}
              </p>
            )}
          </div>

          {/* Live Google SERP Preview Card */}
          <div className="p-3 rounded-lg bg-[#F8F9FA] border border-neutral-200 space-y-1">
            <p className="text-[10px] uppercase tracking-wider font-bold text-neutral-400">
              Google Preview
            </p>
            <p className="text-[11px] text-[#202124] truncate">
              https://zenovamart.indevs.in/product/{displaySlug}
            </p>
            <p className="text-sm font-semibold text-[#1a0dab] leading-snug line-clamp-2">
              {displaySeoTitle}
            </p>
            <p className="text-[11.5px] text-[#4d5156] leading-snug line-clamp-2">
              {displaySeoDesc}
            </p>
          </div>
        </section>

        {/* Readiness & Persistence Checklist */}
        <section className="bg-neutral-50 border border-neutral-200 rounded-xl p-3.5 space-y-2 text-[11px]">
          <p className="font-extrabold text-neutral-900 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#15803D]" />
            Pre-Flight Validation
          </p>
          <ul className="space-y-1 text-neutral-700">
            <li className="flex items-center justify-between">
              <span>Synced Stock</span>
              <span className="font-mono-num font-bold text-neutral-900">{syncedStock} pcs</span>
            </li>
            <li className="flex items-center justify-between">
              <span>Variant Matrix SKUs</span>
              <span className="font-mono-num font-bold text-neutral-900">
                {values.variants.length}
              </span>
            </li>
            <li className="flex items-center justify-between">
              <span>Media Persistence</span>
              <span
                className={`font-bold ${hasBlobUrls ? 'text-red-700' : 'text-emerald-700'}`}
              >
                {hasBlobUrls ? 'Blob URL Blocked' : values.images.length > 0 ? 'Permanent Ready' : '0 images'}
              </span>
            </li>
          </ul>
        </section>

        {/* Simulated API Payload JSON Preview */}
        <section className="bg-[#111111] text-neutral-200 rounded-xl overflow-hidden border border-neutral-800">
          <div className="px-3 py-2 flex items-center justify-between border-b border-neutral-800">
            <button
              type="button"
              onClick={() => setShowPayload((v) => !v)}
              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-white cursor-pointer"
            >
              <Code2 className="w-3.5 h-3.5 text-[#FB7701]" />
              {lastApiResponse ? 'API Response (201 Created)' : 'API Payload Preview (JSON)'}
            </button>
            <button
              type="button"
              onClick={() => void handleCopyPayload()}
              className="inline-flex items-center gap-1 text-[10px] font-bold text-neutral-300 hover:text-white cursor-pointer"
            >
              {copiedJson ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              {copiedJson ? 'Copied' : 'Copy'}
            </button>
          </div>
          {showPayload && (
            <pre className="p-3 text-[10px] leading-relaxed font-mono-num text-emerald-300 max-h-56 overflow-auto">
              {JSON.stringify(
                lastApiResponse
                  ? {
                      status: lastApiResponse.status,
                      createdAt: lastApiResponse.timestamp,
                      id: lastApiResponse.productId,
                      ...lastApiResponse.payload,
                    }
                  : payloadPreview,
                null,
                2
              )}
            </pre>
          )}
        </section>

        {/* Submit / Pessimistic Save */}
        {submitError && (
          <p
            role="alert"
            className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5 font-medium"
          >
            {submitError}
          </p>
        )}

        {lastApiResponse && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-2 text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            Saved to Firestore (ID: {lastApiResponse.productId})
          </div>
        )}

        <button
          type="button"
          disabled={isSubmitting}
          onClick={onSubmit}
          className="w-full py-3 px-4 rounded-xl bg-[#C94500] hover:bg-[#B43C00] disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Validating &amp; Saving...
            </>
          ) : (
            <>
              <Save className="w-4 h-4" />
              Publish Product to Store
            </>
          )}
        </button>
      </aside>
    );
  }
);
SeoSidebar.displayName = 'SeoSidebar';
