import React from 'react';
import { Truck } from 'lucide-react';
import { useAddProductActions, useAddProductState } from './AddProductContext';

export const ShippingSection: React.FC = React.memo(() => {
  const { values, errors } = useAddProductState();
  const { setField } = useAddProductActions();

  return (
    <fieldset className="bg-white border border-neutral-200 rounded-xl p-4 sm:p-5 space-y-4">
      <legend className="px-1 text-sm font-extrabold text-neutral-900">
        4. Shipping &amp; COD Fulfillment
      </legend>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label htmlFor="ap-weight" className="block text-xs font-bold text-neutral-800 mb-1">
            Package Weight (grams)
          </label>
          <input
            id="ap-weight"
            type="number"
            min={0}
            max={100000}
            value={values.weightGrams}
            onChange={(e) =>
              setField('weightGrams', Math.max(0, Math.round(Number(e.target.value) || 0)))
            }
            className="w-full px-3 py-2 rounded-lg border border-neutral-300 font-mono-num text-xs focus:outline-none focus:border-[#FB7701]"
          />
          {errors.weightGrams && (
            <p role="alert" className="mt-1 text-[11px] text-red-700 font-medium">
              {errors.weightGrams}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="ap-delivery" className="block text-xs font-bold text-neutral-800 mb-1">
            Delivery Charge (PKR)
          </label>
          <input
            id="ap-delivery"
            type="number"
            min={0}
            max={50000}
            value={values.deliveryChargePkr}
            onChange={(e) =>
              setField('deliveryChargePkr', Math.max(0, Math.round(Number(e.target.value) || 0)))
            }
            className="w-full px-3 py-2 rounded-lg border border-neutral-300 font-mono-num text-xs focus:outline-none focus:border-[#FB7701]"
          />
          <p className="mt-1 text-[10.5px] text-neutral-500">
            Enter 0 for free delivery on this product.
          </p>
        </div>

        <div>
          <label htmlFor="ap-dispatch" className="block text-xs font-bold text-neutral-800 mb-1">
            Dispatch SLA
          </label>
          <input
            id="ap-dispatch"
            type="text"
            value={values.dispatchTime}
            onChange={(e) => setField('dispatchTime', e.target.value)}
            placeholder="24–48 Hours Nationwide"
            className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#FB7701]"
          />
        </div>
      </div>

      {/* Accessible COD Toggle Switch */}
      <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-neutral-200 bg-neutral-50">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-emerald-100 text-[#15803D] flex items-center justify-center shrink-0">
            <Truck className="w-4 h-4" />
          </span>
          <div>
            <p className="text-xs font-bold text-neutral-900">Cash on Delivery (COD)</p>
            <p className="text-[11px] text-neutral-600">
              Allow customers nationwide to pay cash at delivery via PostEx, Speedaf, or TCS.
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={values.codEnabled}
          aria-label="Enable Cash on Delivery for this product"
          onClick={() => setField('codEnabled', !values.codEnabled)}
          className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C94500] ${
            values.codEnabled ? 'bg-[#15803D]' : 'bg-neutral-300'
          }`}
        >
          <span
            className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
              values.codEnabled ? 'translate-x-5.5' : 'translate-x-0.5'
            }`}
          />
        </button>
      </div>
    </fieldset>
  );
});
ShippingSection.displayName = 'ShippingSection';
