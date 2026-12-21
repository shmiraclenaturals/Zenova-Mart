import React, { useMemo, useState } from 'react';
import { FolderTree, Plus, X } from 'lucide-react';
import { CategoryGroup } from '../../../types';
import { useAddProductActions, useAddProductState } from './AddProductContext';

interface CategoryTaxonomySectionProps {
  categories: CategoryGroup[];
}

export const CategoryTaxonomySection: React.FC<CategoryTaxonomySectionProps> = React.memo(
  ({ categories }) => {
    const { values, errors } = useAddProductState();
    const { setField } = useAddProductActions();
    const [tagInput, setTagInput] = useState('');

    const selectedGroup = useMemo(
      () => categories.find((c) => c.name === values.category),
      [categories, values.category]
    );

    const subcategoryOptions = useMemo(
      () => (selectedGroup?.subcategories || []).map((s) => s.name),
      [selectedGroup]
    );

    const addTag = () => {
      const clean = tagInput.trim().slice(0, 30);
      if (!clean || values.tags.length >= 10) return;
      if (values.tags.some((t) => t.toLowerCase() === clean.toLowerCase())) return;
      setField('tags', [...values.tags, clean]);
      setTagInput('');
    };

    return (
      <fieldset className="bg-white border border-neutral-200 rounded-xl p-4 sm:p-5 space-y-4">
        <legend className="px-1 text-sm font-extrabold text-neutral-900">
          3. Category Taxonomy
        </legend>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="ap-category" className="block text-xs font-bold text-neutral-800 mb-1">
              <span className="inline-flex items-center gap-1">
                <FolderTree className="w-3.5 h-3.5 text-[#C94500]" />
                Category <span className="text-red-600">*</span>
              </span>
            </label>
            <select
              id="ap-category"
              value={values.category}
              onChange={(e) => {
                const nextCat = e.target.value;
                setField('category', nextCat);
                const found = categories.find((c) => c.name === nextCat);
                const firstSub = found?.subcategories?.[0]?.name || nextCat;
                setField('subcategory', firstSub);
              }}
              aria-invalid={Boolean(errors.category)}
              className={`w-full px-3 py-2 rounded-lg border bg-white text-xs font-semibold focus:outline-none ${
                errors.category
                  ? 'border-red-400 bg-red-50/40'
                  : 'border-neutral-300 focus:border-[#FB7701]'
              }`}
            >
              {categories.map((cat) => (
                <option key={cat.id || cat.name} value={cat.name}>
                  {cat.name}
                </option>
              ))}
              {!categories.some((c) => c.name === values.category) && values.category && (
                <option value={values.category}>{values.category}</option>
              )}
            </select>
            {errors.category && (
              <p role="alert" className="mt-1 text-[11px] text-red-700 font-medium">
                {errors.category}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="ap-subcategory"
              className="block text-xs font-bold text-neutral-800 mb-1"
            >
              Subcategory <span className="text-red-600">*</span>
            </label>
            {subcategoryOptions.length > 0 ? (
              <select
                id="ap-subcategory"
                value={values.subcategory}
                onChange={(e) => setField('subcategory', e.target.value)}
                aria-invalid={Boolean(errors.subcategory)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-300 bg-white text-xs font-semibold focus:outline-none focus:border-[#FB7701]"
              >
                {subcategoryOptions.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
                {!subcategoryOptions.includes(values.subcategory) && values.subcategory && (
                  <option value={values.subcategory}>{values.subcategory}</option>
                )}
              </select>
            ) : (
              <input
                id="ap-subcategory"
                type="text"
                value={values.subcategory}
                onChange={(e) => setField('subcategory', e.target.value)}
                placeholder="e.g., Wireless Earbuds"
                className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#FB7701]"
              />
            )}
            {errors.subcategory && (
              <p role="alert" className="mt-1 text-[11px] text-red-700 font-medium">
                {errors.subcategory}
              </p>
            )}
          </div>
        </div>

        {/* Discovery Tags */}
        <div className="space-y-1.5">
          <label htmlFor="ap-tag-input" className="block text-xs font-bold text-neutral-800">
            Search &amp; Merchandising Tags ({values.tags.length}/10)
          </label>
          <div className="flex gap-1.5">
            <input
              id="ap-tag-input"
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addTag();
                }
              }}
              placeholder="e.g., Gift Idea, Eid Sale, Top Rated"
              className="flex-1 px-3 py-1.5 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#FB7701]"
            />
            <button
              type="button"
              onClick={addTag}
              className="px-3 py-1.5 rounded-lg border border-neutral-300 bg-neutral-50 hover:bg-neutral-100 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Tag
            </button>
          </div>
          {values.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {values.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-neutral-100 border border-neutral-200 text-neutral-800 text-[11px] font-semibold"
                >
                  #{tag}
                  <button
                    type="button"
                    aria-label={`Remove tag ${tag}`}
                    onClick={() =>
                      setField(
                        'tags',
                        values.tags.filter((t) => t !== tag)
                      )
                    }
                    className="hover:text-red-600 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </fieldset>
    );
  }
);
CategoryTaxonomySection.displayName = 'CategoryTaxonomySection';
