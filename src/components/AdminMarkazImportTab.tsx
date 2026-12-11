import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Download,
  FolderTree,
  Package,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { getCategoryDefaultImage } from '../data/catalog';
import { CategoryGroup, StockStatus } from '../types';
import {
  MarkazPricingOptions,
  ParsedMarkazCategory,
  ParsedMarkazProduct,
  SAMPLE_MARKAZ_JSON,
} from '../utils/markazImport';
import { formatPkr } from '../utils/whatsapp';

interface AdminMarkazImportTabProps {
  categories: CategoryGroup[];
  markazFileName: string;
  markazRawJson: string;
  markazProfitMode: MarkazPricingOptions['profitMode'];
  markazProfitValue: string;
  markazDefaultCategory: string;
  markazPublishActive: boolean;
  markazParsedItems: ParsedMarkazProduct[];
  markazParsedCategories: ParsedMarkazCategory[];
  markazDetectedFormat: string;
  markazWarnings: string[];
  markazSkippedCount: number;
  markazParseError: string;
  markazImporting: boolean;
  markazImportProgress: string;
  markazLastImportSummary: string;
  onSelectFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onDropFile: (e: React.DragEvent<HTMLElement>) => void;
  onRawJsonChange: (nextRaw: string) => void;
  onLoadSample: () => void;
  onDownloadSample: () => void;
  onClearJson: () => void;
  onPricingChange: (mode: MarkazPricingOptions['profitMode'], valStr: string) => void;
  onDefaultCategoryChange: (nextCat: string) => void;
  onVisibilityChange: (active: boolean) => void;
  onToggleAllCategories: (selected: boolean) => void;
  onToggleCategory: (tempId: string, selected: boolean) => void;
  onToggleAllProducts: (selected: boolean) => void;
  onToggleProduct: (tempId: string, selected: boolean) => void;
  onUpdateProduct: (
    tempId: string,
    updater: (prev: ParsedMarkazProduct) => ParsedMarkazProduct
  ) => void;
  onRemoveProduct: (tempId: string) => void;
  onPublish: () => void;
  onOpenInventoryTab: () => void;
}

const PreviewThumb: React.FC<{
  primaryUrl: string;
  fallbackUrl: string;
  title: string;
  sizeClass?: string;
}> = ({ primaryUrl, fallbackUrl, title, sizeClass = 'w-14 h-14' }) => {
  const [stage, setStage] = useState<'primary' | 'fallback' | 'empty'>('primary');
  const normPrimary = (primaryUrl || '').trim();
  const normFallback = (fallbackUrl || '').trim();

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

  return (
    <div
      className={`${sizeClass} rounded-lg overflow-hidden border border-neutral-200 bg-neutral-100 shrink-0`}
    >
      <img
        src={activeUrl}
        alt={title}
        referrerPolicy="no-referrer"
        draggable={false}
        onError={() => {
          if (stage === 'primary' && normFallback && normFallback !== activeUrl) {
            setStage('fallback');
          } else {
            setStage('empty');
          }
        }}
        className="w-full h-full object-cover"
      />
    </div>
  );
};

export const AdminMarkazImportTab: React.FC<AdminMarkazImportTabProps> = ({
  categories,
  markazFileName,
  markazRawJson,
  markazProfitMode,
  markazProfitValue,
  markazDefaultCategory,
  markazPublishActive,
  markazParsedItems,
  markazParsedCategories,
  markazDetectedFormat,
  markazWarnings,
  markazSkippedCount,
  markazParseError,
  markazImporting,
  markazImportProgress,
  markazLastImportSummary,
  onSelectFile,
  onDropFile,
  onRawJsonChange,
  onLoadSample,
  onDownloadSample,
  onClearJson,
  onPricingChange,
  onDefaultCategoryChange,
  onVisibilityChange,
  onToggleAllCategories,
  onToggleCategory,
  onToggleAllProducts,
  onToggleProduct,
  onUpdateProduct,
  onRemoveProduct,
  onPublish,
  onOpenInventoryTab,
}) => {
  const [dragOver, setDragOver] = useState(false);

  const selectedProductsCount = markazParsedItems.filter((i) => i.selected).length;
  const selectedCategoriesCount = markazParsedCategories.filter((c) => c.selected).length;
  const samplePreviewPlaceholder = SAMPLE_MARKAZ_JSON.includes('"products"')
    ? 'Paste Markaz App JSON here, e.g. [{"title":"Lawn Suit","price":2150,"images":["https://..."]}]'
    : 'Paste Markaz JSON here...';

  return (
    <div className="space-y-5">
      {/* Dedicated Header Card */}
      <div className="bg-white border border-neutral-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-neutral-900 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#FB7701]" />
            Markaz App Product &amp; Category Importer
          </h2>
          <p className="text-xs text-neutral-600 max-w-2xl">
            Pick products from the Markaz App and upload your exported{' '}
            <code className="font-mono text-[11px] bg-neutral-100 px-1.5 py-0.5 rounded border border-neutral-200">
              .csv
            </code>{' '}
            or{' '}
            <code className="font-mono text-[11px] bg-neutral-100 px-1.5 py-0.5 rounded border border-neutral-200">
              .json
            </code>{' '}
            file here. Set your reseller profit margin, review categories &amp; products, and publish
            directly to Zenova Mart.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold font-mono-num">
            {markazParsedItems.length} Parsed Products
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200 text-[#FB7701] font-semibold font-mono-num">
            {markazParsedCategories.length} Categories
          </span>
        </div>
      </div>

      {markazLastImportSummary && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-emerald-950 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{markazLastImportSummary}</span>
          </div>
          <button
            type="button"
            onClick={onOpenInventoryTab}
            className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
          >
            View Products in Inventory →
          </button>
        </div>
      )}

      {/* Step 1: Upload File or Paste JSON */}
      <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-neutral-900">
            1. Upload Markaz Export File (.csv / .json) or Paste Content
          </h3>
          {markazRawJson && (
            <button
              type="button"
              onClick={onClearJson}
              className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
            >
              Clear Loaded File
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-3">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!dragOver) setDragOver(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDragOver(false);
              }}
              onDrop={(e) => {
                setDragOver(false);
                onDropFile(e);
              }}
              className={`block rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${
                dragOver
                  ? 'border-[#FB7701] bg-orange-50'
                  : 'border-emerald-400 hover:border-[#FB7701] bg-emerald-50/50 hover:bg-orange-50/40'
              }`}
            >
              <Upload className="w-7 h-7 text-emerald-700 mx-auto mb-2.5" />
              <p className="text-sm font-bold text-neutral-900">
                {markazFileName
                  ? `Loaded: ${markazFileName}`
                  : 'Drag & Drop or Click to Select Markaz File (.csv or .json)'}
              </p>
              <p className="text-xs text-neutral-600 mt-1">
                Supports Markaz WooCommerce CSV exports (<code className="font-mono">.csv</code>) as
                well as JSON arrays &amp; objects up to 20 MB
              </p>
              <input
                type="file"
                accept=".csv,.json,.txt,.ndjson,.jsonl,text/csv,application/csv,application/vnd.ms-excel,application/json,text/plain"
                aria-label="Select Markaz App CSV or JSON export file"
                onChange={onSelectFile}
                className="hidden"
              />
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onLoadSample}
                className="px-3.5 py-2 rounded-lg border border-neutral-300 hover:border-[#FB7701] text-xs font-semibold text-neutral-800 cursor-pointer"
              >
                Load Sample Markaz JSON
              </button>
              <button
                type="button"
                onClick={onDownloadSample}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-neutral-300 hover:border-neutral-500 text-xs font-semibold text-neutral-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Sample (.json)
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-neutral-800">
              Or Paste Markaz CSV / JSON Content Directly
            </label>
            <textarea
              rows={6}
              value={markazRawJson}
              onChange={(e) => onRawJsonChange(e.target.value)}
              placeholder={samplePreviewPlaceholder}
              className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 font-mono text-[11px] bg-neutral-50 focus:bg-white focus:outline-none focus:border-[#FB7701]"
            />
          </div>
        </div>

        {/* Step 2: Reseller Profit & Category Settings */}
        <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-neutral-700 mb-1">
              Reseller Profit Mode
            </label>
            <select
              value={markazProfitMode}
              onChange={(e) =>
                onPricingChange(
                  e.target.value as MarkazPricingOptions['profitMode'],
                  markazProfitValue
                )
              }
              className="w-full px-2.5 py-2 rounded-lg border border-neutral-300 bg-white text-xs font-semibold"
            >
              <option value="fixed_pkr">+ Fixed Profit (PKR)</option>
              <option value="percent">+ Percentage Markup (%)</option>
              <option value="none">Keep File Price (Rs. 0 Profit)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-neutral-700 mb-1">
              {markazProfitMode === 'percent' ? 'Profit Markup (%)' : 'Your Profit (PKR)'}
            </label>
            <input
              type="number"
              min="0"
              disabled={markazProfitMode === 'none'}
              value={markazProfitMode === 'none' ? '0' : markazProfitValue}
              onChange={(e) => onPricingChange(markazProfitMode, e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-neutral-300 bg-white font-mono-num text-xs disabled:opacity-50"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-neutral-700 mb-1">
              Target Store Category
            </label>
            <select
              value={markazDefaultCategory}
              onChange={(e) => onDefaultCategoryChange(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-neutral-300 bg-white text-xs font-semibold"
            >
              <option value="AUTO">Auto-Match Best Category</option>
              {categories.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-neutral-700 mb-1">
              Storefront Visibility
            </label>
            <select
              value={markazPublishActive ? 'active' : 'hidden'}
              onChange={(e) => onVisibilityChange(e.target.value === 'active')}
              className="w-full px-2.5 py-2 rounded-lg border border-neutral-300 bg-white text-xs font-semibold"
            >
              <option value="active">Publish Live Immediately</option>
              <option value="hidden">Save as Hidden Draft</option>
            </select>
          </div>
        </div>

        {markazParseError && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{markazParseError}</span>
          </div>
        )}

        {markazWarnings.length > 0 && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 space-y-1">
            {markazWarnings.map((w, i) => (
              <p key={i}>• {w}</p>
            ))}
          </div>
        )}
      </div>

      {/* Step 3A: Parsed Categories & Subcategories */}
      {markazParsedCategories.length > 0 && (
        <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-orange-50 border border-orange-200 rounded-xl px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-orange-950 font-bold">
              <FolderTree className="w-4 h-4 text-[#FB7701] shrink-0" />
              <span>
                {selectedCategoriesCount}/{markazParsedCategories.length} Categories &amp;
                Subcategories Ready
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onToggleAllCategories(true)}
                className="text-[11px] font-bold text-[#FB7701] hover:underline cursor-pointer"
              >
                Select All
              </button>
              <span className="text-neutral-300">|</span>
              <button
                type="button"
                onClick={() => onToggleAllCategories(false)}
                className="text-[11px] font-bold text-neutral-600 hover:underline cursor-pointer"
              >
                Deselect All
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto pr-1">
            {markazParsedCategories.map((cat) => (
              <label
                key={cat.tempId}
                className={`flex items-start gap-2.5 rounded-xl border p-2.5 cursor-pointer transition-colors ${
                  cat.selected
                    ? 'border-neutral-300 bg-white'
                    : 'border-neutral-200 bg-neutral-50 opacity-60'
                }`}
              >
                <input
                  type="checkbox"
                  checked={cat.selected}
                  onChange={(e) => onToggleCategory(cat.tempId, e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded border-neutral-300 text-[#FB7701] cursor-pointer"
                />
                <PreviewThumb
                  primaryUrl={cat.imageUrl}
                  fallbackUrl={getCategoryDefaultImage(cat.name)}
                  title={cat.name}
                  sizeClass="w-10 h-10"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-neutral-900 truncate">{cat.name}</span>
                    {!cat.existsInStore ? (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-bold">
                        NEW CATEGORY
                      </span>
                    ) : cat.missingSubcategoriesCount > 0 ? (
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">
                        +{cat.missingSubcategoriesCount} NEW SUB
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600 text-[9px] font-semibold">
                        IN STORE
                      </span>
                    )}
                  </div>
                  {cat.subcategories.length > 0 && (
                    <p className="text-[10px] text-neutral-500 mt-0.5 truncate">
                      {cat.subcategories.map((s) => s.name).join(' · ')}
                    </p>
                  )}
                </div>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Step 3B: Parsed Products Preview & Inline Editor */}
      {markazParsedItems.length > 0 && (
        <div className="bg-white border border-neutral-200 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-emerald-950">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="font-bold">
                {selectedProductsCount}/{markazParsedItems.length} Products Ready
              </span>
              {markazDetectedFormat && (
                <span className="px-2 py-0.5 rounded bg-white border border-emerald-200 text-[10px] font-semibold text-emerald-800">
                  {markazDetectedFormat}
                </span>
              )}
              {markazSkippedCount > 0 && (
                <span className="text-[11px] text-amber-800">
                  ({markazSkippedCount} incomplete entries skipped)
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onToggleAllProducts(true)}
                className="text-[11px] font-bold text-emerald-800 hover:underline cursor-pointer"
              >
                Select All
              </button>
              <span className="text-neutral-300">|</span>
              <button
                type="button"
                onClick={() => onToggleAllProducts(false)}
                className="text-[11px] font-bold text-neutral-600 hover:underline cursor-pointer"
              >
                Deselect All
              </button>
            </div>
          </div>

          <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
            {markazParsedItems.map((item) => (
              <div
                key={item.tempId}
                className={`rounded-xl border p-3 transition-colors ${
                  item.selected
                    ? 'border-neutral-300 bg-white'
                    : 'border-neutral-200 bg-neutral-50 opacity-60'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex items-center gap-2.5 shrink-0">
                    <input
                      type="checkbox"
                      checked={item.selected}
                      onChange={(e) => onToggleProduct(item.tempId, e.target.checked)}
                      className="w-4 h-4 rounded border-neutral-300 text-[#FB7701] cursor-pointer"
                    />
                    <PreviewThumb
                      primaryUrl={item.imageUrl}
                      fallbackUrl={getCategoryDefaultImage(item.category)}
                      title={item.title}
                      sizeClass="w-14 h-14"
                    />
                  </div>

                  <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <div className="sm:col-span-5">
                      <label className="block text-[10px] font-semibold text-neutral-500 mb-0.5">
                        Product Title
                      </label>
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => {
                          const val = e.target.value;
                          onUpdateProduct(item.tempId, (row) => ({ ...row, title: val }));
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 text-xs font-semibold"
                      />
                      <p className="text-[10px] text-neutral-500 mt-1 truncate">
                        SKU: <span className="font-mono-num font-semibold">{item.sku}</span> ·{' '}
                        {item.gallery.length} photo{item.gallery.length > 1 ? 's' : ''} · Colors:{' '}
                        {item.colors.slice(0, 3).join(', ')}
                      </p>
                    </div>

                    <div className="sm:col-span-3">
                      <label className="block text-[10px] font-semibold text-neutral-500 mb-0.5">
                        Category
                      </label>
                      <select
                        value={item.category}
                        onChange={(e) => {
                          const nextCat = e.target.value;
                          const matched = categories.find((c) => c.name === nextCat);
                          const nextSub = matched?.subcategories[0]?.name || nextCat;
                          onUpdateProduct(item.tempId, (row) => ({
                            ...row,
                            category: nextCat,
                            subcategory: nextSub,
                          }));
                        }}
                        className="w-full px-2 py-1.5 rounded-lg border border-neutral-300 bg-white text-xs"
                      >
                        {!categories.some((c) => c.name === item.category) && (
                          <option value={item.category}>{item.category}</option>
                        )}
                        {categories.map((c) => (
                          <option key={c.name} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-semibold text-neutral-500 mb-0.5">
                        Sale Price (Cost {formatPkr(item.costPricePkr)})
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={item.pricePkr}
                        onChange={(e) => {
                          const nextP = Math.max(1, Number(e.target.value) || 1);
                          onUpdateProduct(item.tempId, (row) => ({
                            ...row,
                            pricePkr: nextP,
                            originalPricePkr: Math.max(nextP, row.originalPricePkr),
                          }));
                        }}
                        className="w-full px-2 py-1.5 rounded-lg border border-neutral-300 font-mono-num text-xs font-bold text-[#FB7701]"
                      />
                    </div>

                    <div className="sm:col-span-2 flex items-end gap-1.5">
                      <div className="flex-1">
                        <label className="block text-[10px] font-semibold text-neutral-500 mb-0.5">
                          Stock
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={item.stock}
                          onChange={(e) => {
                            const nextS = Math.max(0, Number(e.target.value) || 0);
                            const nextStatus: StockStatus =
                              nextS <= 0
                                ? 'out_of_stock'
                                : nextS <= 10
                                ? 'low_stock'
                                : 'in_stock';
                            onUpdateProduct(item.tempId, (row) => ({
                              ...row,
                              stock: nextS,
                              stockStatus: nextStatus,
                              isAvailable: nextS > 0,
                            }));
                          }}
                          className="w-full px-2 py-1.5 rounded-lg border border-neutral-300 font-mono-num text-xs"
                        />
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${item.title}`}
                        onClick={() => onRemoveProduct(item.tempId)}
                        className="p-1.5 rounded-lg border border-neutral-200 hover:border-red-500 hover:text-red-600 text-neutral-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Footer / Publish Action Bar */}
      <div className="bg-white border border-neutral-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-neutral-600">
          {markazImporting && markazImportProgress ? (
            <span className="font-semibold text-orange-800">{markazImportProgress}</span>
          ) : (
            <span>
              Imported products automatically receive <code className="font-mono">ZM-</code> SKU
              tags &amp; Cash on Delivery badges.
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={
            markazImporting || (selectedProductsCount === 0 && selectedCategoriesCount === 0)
          }
          onClick={onPublish}
          className="px-5 py-2.5 rounded-lg bg-[#FB7701] hover:bg-[#e56a00] disabled:opacity-50 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5"
        >
          <Check className="w-4 h-4" />
          {markazImporting
            ? 'Publishing to Store...'
            : `Upload & Publish (${selectedProductsCount} Products, ${selectedCategoriesCount} Categories)`}
        </button>
      </div>
    </div>
  );
};
