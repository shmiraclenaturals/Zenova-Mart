import React, { useState } from 'react';
import { Grid3X3, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { StockStatus } from '../../../types';
import { useAddProductActions, useAddProductState } from './AddProductContext';
import { computeSyncedStock } from './productFormSchema';

const QUICK_SIZES = ['S', 'M', 'L', 'XL', 'Free Size'];
const QUICK_COLORS = ['Black', 'White', 'Blue', 'Red', 'Gold', 'Silver'];

export const InventoryVariantsSection: React.FC = React.memo(() => {
  const { values, errors } = useAddProductState();
  const { setField, regenerateVariants, updateVariant, removeVariant } = useAddProductActions();
  const [sizeInput, setSizeInput] = useState('');
  const [colorInput, setColorInput] = useState('');

  const syncedStock = computeSyncedStock(values);
  const usingMatrix = values.variants.length > 0;

  const addSize = (raw: string) => {
    const clean = raw.trim().slice(0, 30);
    if (!clean || values.sizeOptions.length >= 8) return;
    if (values.sizeOptions.some((s) => s.toLowerCase() === clean.toLowerCase())) return;
    setField('sizeOptions', [...values.sizeOptions, clean]);
    setSizeInput('');
  };

  const addColor = (raw: string) => {
    const clean = raw.trim().slice(0, 40);
    if (!clean || values.colorOptions.length >= 12) return;
    if (values.colorOptions.some((c) => c.toLowerCase() === clean.toLowerCase())) return;
    setField('colorOptions', [...values.colorOptions, clean]);
    setColorInput('');
  };

  return (
    <fieldset className="bg-white border border-neutral-200 rounded-xl p-4 sm:p-5 space-y-4">
      <legend className="px-1 text-sm font-extrabold text-neutral-900">
        2. Inventory &amp; Variant Matrix
      </legend>

      {/* Base SKU, Synced Stock, Stock Status */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div>
          <label htmlFor="ap-sku" className="block text-xs font-bold text-neutral-800 mb-1">
            Base SKU
          </label>
          <input
            id="ap-sku"
            type="text"
            value={values.sku}
            onChange={(e) => setField('sku', e.target.value.toUpperCase())}
            placeholder="ZM-PRO1"
            className="w-full px-3 py-2 rounded-lg border border-neutral-300 font-mono-num text-xs focus:outline-none focus:border-[#FB7701]"
          />
        </div>

        <div>
          <label htmlFor="ap-base-stock" className="block text-xs font-bold text-neutral-800 mb-1">
            {usingMatrix ? 'Synced Total Stock' : 'Stock Quantity'}
          </label>
          {usingMatrix ? (
            <div
              id="ap-base-stock"
              aria-live="polite"
              className="px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 font-mono-num text-xs font-extrabold text-emerald-800"
            >
              {syncedStock} pcs (auto)
            </div>
          ) : (
            <input
              id="ap-base-stock"
              type="number"
              min={0}
              max={1000000}
              value={values.baseStock}
              onChange={(e) => setField('baseStock', Math.max(0, Number(e.target.value) || 0))}
              className="w-full px-3 py-2 rounded-lg border border-neutral-300 font-mono-num text-xs focus:outline-none focus:border-[#FB7701]"
            />
          )}
        </div>

        <div>
          <label htmlFor="ap-stock-status" className="block text-xs font-bold text-neutral-800 mb-1">
            Stock Status
          </label>
          <select
            id="ap-stock-status"
            value={values.stockStatus}
            onChange={(e) => setField('stockStatus', e.target.value as StockStatus)}
            className="w-full px-3 py-2 rounded-lg border border-neutral-300 bg-white text-xs font-semibold focus:outline-none focus:border-[#FB7701]"
          >
            <option value="in_stock">In Stock</option>
            <option value="low_stock">Low Stock</option>
            <option value="out_of_stock">Out of Stock</option>
            <option value="pre_order">Pre-Order</option>
          </select>
        </div>

        <div className="flex flex-col justify-end pb-1">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={values.isAvailable}
              onChange={(e) => setField('isAvailable', e.target.checked)}
              className="w-4 h-4 accent-[#15803D] rounded cursor-pointer"
            />
            <span className="text-xs font-bold text-neutral-800">Available for Order</span>
          </label>
        </div>
      </div>

      {/* Size & Color Option Builders */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-neutral-100">
        {/* Sizes */}
        <div className="space-y-2">
          <label htmlFor="ap-size-input" className="block text-xs font-bold text-neutral-800">
            Sizes ({values.sizeOptions.length}/8)
          </label>
          <div className="flex gap-1.5">
            <input
              id="ap-size-input"
              type="text"
              value={sizeInput}
              onChange={(e) => setSizeInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addSize(sizeInput);
                }
              }}
              placeholder="e.g., M, L, 42"
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#FB7701]"
            />
            <button
              type="button"
              onClick={() => addSize(sizeInput)}
              className="px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-neutral-50 hover:bg-neutral-100 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            {QUICK_SIZES.filter((s) => !values.sizeOptions.includes(s)).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => addSize(s)}
                className="px-2 py-0.5 rounded bg-neutral-100 hover:bg-orange-50 hover:text-[#C94500] text-[10.5px] font-semibold text-neutral-600 cursor-pointer"
              >
                + {s}
              </button>
            ))}
          </div>
          {values.sizeOptions.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {values.sizeOptions.map((s) => (
                <span
                  key={s}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#111111] text-white text-[11px] font-semibold"
                >
                  {s}
                  <button
                    type="button"
                    aria-label={`Remove size ${s}`}
                    onClick={() =>
                      setField(
                        'sizeOptions',
                        values.sizeOptions.filter((item) => item !== s)
                      )
                    }
                    className="hover:text-orange-300 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Colors */}
        <div className="space-y-2">
          <label htmlFor="ap-color-input" className="block text-xs font-bold text-neutral-800">
            Colors ({values.colorOptions.length}/12)
          </label>
          <div className="flex gap-1.5">
            <input
              id="ap-color-input"
              type="text"
              value={colorInput}
              onChange={(e) => setColorInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addColor(colorInput);
                }
              }}
              placeholder="e.g., Matte Black"
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#FB7701]"
            />
            <button
              type="button"
              onClick={() => addColor(colorInput)}
              className="px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-neutral-50 hover:bg-neutral-100 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            {QUICK_COLORS.filter((c) => !values.colorOptions.includes(c)).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => addColor(c)}
                className="px-2 py-0.5 rounded bg-neutral-100 hover:bg-orange-50 hover:text-[#C94500] text-[10.5px] font-semibold text-neutral-600 cursor-pointer"
              >
                + {c}
              </button>
            ))}
          </div>
          {values.colorOptions.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {values.colorOptions.map((c) => (
                <span
                  key={c}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-orange-50 border border-orange-200 text-[#9A3412] text-[11px] font-semibold"
                >
                  {c}
                  <button
                    type="button"
                    aria-label={`Remove color ${c}`}
                    onClick={() =>
                      setField(
                        'colorOptions',
                        values.colorOptions.filter((item) => item !== c)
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
      </div>

      {/* Generate Matrix Button */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100">
        <p className="text-[11px] text-neutral-600 flex items-center gap-1.5">
          <Grid3X3 className="w-3.5 h-3.5 text-[#C94500]" />
          Connect each Size × Color with independent SKU, Barcode, and Stock count.
        </p>
        <button
          type="button"
          onClick={regenerateVariants}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C94500] hover:bg-[#B43C00] text-white text-xs font-bold cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          {values.variants.length > 0 ? 'Sync Variant Matrix' : 'Generate Variant Matrix'}
        </button>
      </div>

      {errors.variants && (
        <p role="alert" className="text-[11px] text-red-700 font-medium bg-red-50 border border-red-200 rounded-lg p-2">
          {errors.variants}
        </p>
      )}

      {values.variants.length > 0 && (
        <div className="overflow-x-auto border border-neutral-200 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-700">
                <th className="py-2 px-2.5 font-bold">Variant</th>
                <th className="py-2 px-2.5 font-bold">SKU</th>
                <th className="py-2 px-2.5 font-bold">Barcode</th>
                <th className="py-2 px-2.5 font-bold text-right">Stock</th>
                <th className="py-2 px-2.5 font-bold text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {values.variants.map((row) => (
                <tr key={row.id} className="hover:bg-neutral-50/70">
                  <td className="py-1.5 px-2.5 whitespace-nowrap font-semibold text-neutral-900">
                    {row.size} / {row.color}
                  </td>
                  <td className="py-1.5 px-2.5">
                    <input
                      type="text"
                      aria-label={`SKU for ${row.size} ${row.color}`}
                      value={row.sku}
                      onChange={(e) =>
                        updateVariant(row.id, { sku: e.target.value.toUpperCase() })
                      }
                      className="w-32 px-2 py-1 rounded border border-neutral-300 font-mono-num text-[11px] focus:outline-none focus:border-[#FB7701]"
                    />
                  </td>
                  <td className="py-1.5 px-2.5">
                    <input
                      type="text"
                      aria-label={`Barcode for ${row.size} ${row.color}`}
                      value={row.barcode}
                      onChange={(e) => updateVariant(row.id, { barcode: e.target.value })}
                      placeholder="EAN / UPC"
                      className="w-28 px-2 py-1 rounded border border-neutral-300 font-mono-num text-[11px] focus:outline-none focus:border-[#FB7701]"
                    />
                  </td>
                  <td className="py-1.5 px-2.5 text-right">
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      aria-label={`Stock for ${row.size} ${row.color}`}
                      value={row.stock}
                      onChange={(e) =>
                        updateVariant(row.id, {
                          stock: Math.max(0, Math.round(Number(e.target.value) || 0)),
                        })
                      }
                      className={`w-16 px-2 py-1 text-right rounded border font-mono-num text-[11px] focus:outline-none focus:border-[#FB7701] ${
                        row.stock <= 5 ? 'border-amber-300 bg-amber-50 font-bold' : 'border-neutral-300'
                      }`}
                    />
                  </td>
                  <td className="py-1.5 px-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => removeVariant(row.id)}
                      aria-label={`Remove variant ${row.size} ${row.color}`}
                      className="p-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </fieldset>
  );
});
InventoryVariantsSection.displayName = 'InventoryVariantsSection';
