import React, { useRef, useState } from 'react';
import { ImagePlus, Link2, Loader2, Star, Trash2, Upload } from 'lucide-react';
import { compressProductImage } from '../../../utils/imageProcessor';
import { useAddProductActions, useAddProductState } from './AddProductContext';

export const BasicInfoSection: React.FC = React.memo(() => {
  const { values, errors } = useAddProductState();
  const { setField, addImages, removeImage, setPrimaryImage } = useAddProductActions();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [urlInput, setUrlInput] = useState('');
  const [urlError, setUrlError] = useState('');
  const [uploading, setUploading] = useState(false);

  const discountPct =
    values.originalPricePkr > values.pricePkr && values.pricePkr > 0
      ? Math.round(((values.originalPricePkr - values.pricePkr) / values.originalPricePkr) * 100)
      : 0;

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const remaining = 6 - values.images.length;
    if (remaining <= 0) {
      setUrlError('Maximum 6 product images allowed.');
      return;
    }
    setUrlError('');
    setUploading(true);
    try {
      const files = Array.from(fileList).slice(0, remaining);
      const uploaded = await Promise.all(
        files.map(async (file, idx) => {
          const compressed = await compressProductImage(file);
          return {
            id: `img-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
            url: compressed,
            alt: values.title || file.name.replace(/\.[^.]+$/, ''),
            source: 'upload' as const,
          };
        })
      );
      addImages(uploaded);
    } catch (err) {
      setUrlError(err instanceof Error ? err.message : 'Unable to process selected image(s).');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddUrl = () => {
    const clean = urlInput.trim();
    if (!clean) return;
    if (clean.toLowerCase().startsWith('blob:')) {
      setUrlError('Temporary blob URLs cannot be saved. Use an HTTPS link or upload the file.');
      return;
    }
    if (!/^https?:\/\//i.test(clean)) {
      setUrlError('Enter a valid https:// or http:// image URL.');
      return;
    }
    if (values.images.length >= 6) {
      setUrlError('Maximum 6 images allowed.');
      return;
    }
    setUrlError('');
    addImages([
      {
        id: `img-url-${Date.now().toString(36)}`,
        url: clean,
        alt: values.title || 'Product image',
        source: 'url',
      },
    ]);
    setUrlInput('');
  };

  return (
    <fieldset className="bg-white border border-neutral-200 rounded-xl p-4 sm:p-5 space-y-4">
      <legend className="px-1 text-sm font-extrabold text-neutral-900">
        1. Basic Information &amp; Media
      </legend>

      {/* Title & Brand */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <label htmlFor="ap-title" className="block text-xs font-bold text-neutral-800 mb-1">
            Product Title <span className="text-red-600">*</span>
          </label>
          <input
            id="ap-title"
            type="text"
            value={values.title}
            onChange={(e) => setField('title', e.target.value)}
            placeholder="e.g., Wireless Noise-Cancelling Earbuds Pro"
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? 'ap-title-err' : undefined}
            className={`w-full px-3 py-2 rounded-lg border text-xs focus:outline-none ${
              errors.title
                ? 'border-red-400 bg-red-50/40 focus:border-red-500'
                : 'border-neutral-300 focus:border-[#FB7701]'
            }`}
          />
          {errors.title && (
            <p id="ap-title-err" role="alert" className="mt-1 text-[11px] text-red-700 font-medium">
              {errors.title}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="ap-brand" className="block text-xs font-bold text-neutral-800 mb-1">
            Brand <span className="text-red-600">*</span>
          </label>
          <input
            id="ap-brand"
            type="text"
            value={values.brand}
            onChange={(e) => setField('brand', e.target.value)}
            aria-invalid={Boolean(errors.brand)}
            className={`w-full px-3 py-2 rounded-lg border text-xs focus:outline-none ${
              errors.brand
                ? 'border-red-400 bg-red-50/40'
                : 'border-neutral-300 focus:border-[#FB7701]'
            }`}
          />
          {errors.brand && (
            <p role="alert" className="mt-1 text-[11px] text-red-700 font-medium">
              {errors.brand}
            </p>
          )}
        </div>
      </div>

      {/* Pricing & Badge */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div>
          <label htmlFor="ap-price" className="block text-xs font-bold text-neutral-800 mb-1">
            Selling Price (PKR) <span className="text-red-600">*</span>
          </label>
          <input
            id="ap-price"
            type="number"
            min={1}
            value={values.pricePkr || ''}
            onChange={(e) => setField('pricePkr', Math.max(0, Number(e.target.value) || 0))}
            placeholder="1499"
            aria-invalid={Boolean(errors.pricePkr)}
            className={`w-full px-3 py-2 rounded-lg border font-mono-num text-xs focus:outline-none ${
              errors.pricePkr
                ? 'border-red-400 bg-red-50/40'
                : 'border-neutral-300 focus:border-[#FB7701]'
            }`}
          />
          {errors.pricePkr && (
            <p role="alert" className="mt-1 text-[11px] text-red-700 font-medium">
              {errors.pricePkr}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="ap-orig-price" className="block text-xs font-bold text-neutral-800 mb-1">
            Original / MRP (PKR) <span className="text-red-600">*</span>
          </label>
          <input
            id="ap-orig-price"
            type="number"
            min={1}
            value={values.originalPricePkr || ''}
            onChange={(e) =>
              setField('originalPricePkr', Math.max(0, Number(e.target.value) || 0))
            }
            placeholder="2499"
            aria-invalid={Boolean(errors.originalPricePkr)}
            className={`w-full px-3 py-2 rounded-lg border font-mono-num text-xs focus:outline-none ${
              errors.originalPricePkr
                ? 'border-red-400 bg-red-50/40'
                : 'border-neutral-300 focus:border-[#FB7701]'
            }`}
          />
          {errors.originalPricePkr ? (
            <p role="alert" className="mt-1 text-[11px] text-red-700 font-medium">
              {errors.originalPricePkr}
            </p>
          ) : (
            discountPct > 0 && (
              <p className="mt-1 text-[11px] font-bold text-emerald-700">
                Auto Discount: -{discountPct}%
              </p>
            )
          )}
        </div>

        <div>
          <label htmlFor="ap-badge" className="block text-xs font-bold text-neutral-800 mb-1">
            Promo Badge
          </label>
          <input
            id="ap-badge"
            type="text"
            value={values.badgeText}
            onChange={(e) => setField('badgeText', e.target.value)}
            placeholder="Hot Deal"
            className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#FB7701]"
          />
        </div>

        <div className="flex flex-col justify-end pb-1">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={values.isActive}
              onChange={(e) => setField('isActive', e.target.checked)}
              className="w-4 h-4 accent-[#C94500] rounded cursor-pointer"
            />
            <span className="text-xs font-bold text-neutral-800">Visible on Store</span>
          </label>
        </div>
      </div>

      {/* Description */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <label htmlFor="ap-desc" className="text-xs font-bold text-neutral-800">
            Description <span className="text-red-600">*</span>
          </label>
          <span className="text-[10px] font-mono-num text-neutral-500">
            {values.description.length}/2000
          </span>
        </div>
        <textarea
          id="ap-desc"
          rows={3}
          value={values.description}
          onChange={(e) => setField('description', e.target.value)}
          placeholder="Highlight key benefits, materials, box contents, and warranty..."
          aria-invalid={Boolean(errors.description)}
          className={`w-full px-3 py-2 rounded-lg border text-xs leading-relaxed focus:outline-none resize-y ${
            errors.description
              ? 'border-red-400 bg-red-50/40'
              : 'border-neutral-300 focus:border-[#FB7701]'
          }`}
        />
        {errors.description && (
          <p role="alert" className="mt-1 text-[11px] text-red-700 font-medium">
            {errors.description}
          </p>
        )}
      </div>

      {/* Multi-file Image Upload + Primary Selection */}
      <div className="space-y-2.5 pt-1 border-t border-neutral-100">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
              <ImagePlus className="w-3.5 h-3.5 text-[#C94500]" />
              Product Images ({values.images.length}/6) <span className="text-red-600">*</span>
            </p>
            <p className="text-[11px] text-neutral-500">
              Uploaded files are compressed and persisted permanently (no temporary blob URLs).
            </p>
          </div>
          <button
            type="button"
            disabled={uploading || values.images.length >= 6}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111111] hover:bg-neutral-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
          >
            {uploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            {uploading ? 'Compressing...' : 'Upload Images'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            aria-label="Upload product images"
            onChange={(e) => void handleFiles(e.target.files)}
          />
        </div>

        {/* Paste HTTPS URL */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Link2 className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-2.5" />
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddUrl();
                }
              }}
              placeholder="Or paste HTTPS image URL..."
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#FB7701]"
            />
          </div>
          <button
            type="button"
            onClick={handleAddUrl}
            disabled={!urlInput.trim() || values.images.length >= 6}
            className="px-3 py-2 rounded-lg border border-neutral-300 bg-neutral-50 hover:bg-neutral-100 disabled:opacity-50 text-xs font-bold text-neutral-800 cursor-pointer"
          >
            Add URL
          </button>
        </div>

        {(urlError || errors.images) && (
          <p role="alert" className="text-[11px] text-red-700 font-medium">
            {urlError || errors.images}
          </p>
        )}

        {values.images.length > 0 && (
          <ul className="grid grid-cols-3 sm:grid-cols-6 gap-2" aria-label="Uploaded image previews">
            {values.images.map((img, idx) => {
              const isPrimary = idx === values.primaryImageIndex;
              return (
                <li
                  key={img.id}
                  className={`relative group rounded-lg overflow-hidden border-2 bg-neutral-50 ${
                    isPrimary ? 'border-[#C94500] shadow-xs' : 'border-neutral-200'
                  }`}
                >
                  <img
                    src={img.url}
                    alt={img.alt || `Product thumbnail ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full aspect-square object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-black/70 px-1 py-1 flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => setPrimaryImage(idx)}
                      aria-label={isPrimary ? 'Primary image' : `Set image ${idx + 1} as primary`}
                      className={`inline-flex items-center gap-0.5 text-[9.5px] font-bold px-1 py-0.5 rounded cursor-pointer ${
                        isPrimary
                          ? 'bg-[#C94500] text-white'
                          : 'text-white/90 hover:text-amber-300'
                      }`}
                    >
                      <Star className={`w-2.5 h-2.5 ${isPrimary ? 'fill-white' : ''}`} />
                      {isPrimary ? 'Main' : 'Set'}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeImage(img.id)}
                      aria-label={`Remove image ${idx + 1}`}
                      className="text-red-300 hover:text-red-100 p-0.5 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </fieldset>
  );
});
BasicInfoSection.displayName = 'BasicInfoSection';
