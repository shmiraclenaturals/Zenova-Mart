import React, { useEffect, useState } from 'react';
import { PackagePlus, X } from 'lucide-react';
import { createProduct } from '../../../services/firestoreService';
import { CategoryGroup, DEFAULT_STORE_CONFIG } from '../../../types';
import {
  AddProductProvider,
  useAddProductActions,
  useAddProductState,
} from './AddProductContext';
import { BasicInfoSection } from './BasicInfoSection';
import { CategoryTaxonomySection } from './CategoryTaxonomySection';
import { InventoryVariantsSection } from './InventoryVariantsSection';
import {
  AddProductFormValues,
  buildEnterpriseApiPayload,
  buildFirestoreProductInput,
  EnterpriseProductApiPayload,
} from './productFormSchema';
import { SeoSidebar } from './SeoSidebar';
import { ShippingSection } from './ShippingSection';

interface EnterpriseAddProductModalProps {
  isOpen: boolean;
  categories: CategoryGroup[];
  defaultBrand?: string;
  defaultDeliveryFee?: number;
  initialValues?: AddProductFormValues;
  onClose: () => void;
  onProductCreated: (productId: string, title: string) => void;
}

const InnerStudioForm: React.FC<{
  categories: CategoryGroup[];
  onClose: () => void;
  onProductCreated: (productId: string, title: string) => void;
}> = ({ categories, onClose, onProductCreated }) => {
  const { isSubmitting } = useAddProductState();
  const { validateAll, setSubmitting, setSubmitError, resetForm } = useAddProductActions();
  const [lastApiResponse, setLastApiResponse] = useState<{
    status: number;
    productId: string;
    timestamp: string;
    payload: EnterpriseProductApiPayload;
  } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSubmitting, onClose]);

  const handleSubmit = async () => {
    if (isSubmitting) return;
    setSubmitError('');
    const checked = validateAll();
    if (!checked.ok) {
      const firstErr = Object.values(checked.errors)[0] || 'Please fix highlighted fields.';
      setSubmitError(firstErr);
      return;
    }

    setSubmitting(true);
    try {
      const apiPayload = buildEnterpriseApiPayload(checked.data);
      const firestoreInput = buildFirestoreProductInput(checked.data);
      const createdId = await createProduct(firestoreInput);
      setLastApiResponse({
        status: 201,
        productId: createdId,
        timestamp: new Date().toISOString(),
        payload: apiPayload,
      });
      onProductCreated(createdId, checked.data.title);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to save product to Firestore right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="enterprise-add-product-title"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        className="w-full max-w-6xl bg-[#F6F6F6] rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden flex flex-col max-h-[94vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#111111] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[#C94500] flex items-center justify-center shrink-0">
              <PackagePlus className="w-4 h-4 text-white" />
            </span>
            <div className="min-w-0">
              <h3
                id="enterprise-add-product-title"
                className="text-sm sm:text-base font-extrabold truncate"
              >
                Add Product Studio
              </h3>
              <p className="text-[11px] text-neutral-300 truncate">
                Modular Schema · Zod Validated · Synced Variant Matrix · Live SERP Preview
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {lastApiResponse && (
              <button
                type="button"
                onClick={() => {
                  setLastApiResponse(null);
                  resetForm();
                }}
                className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-[11px] font-bold text-white cursor-pointer"
              >
                + Add Another
              </button>
            )}
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              aria-label="Close Add Product Studio"
              className="w-8 h-8 rounded-full hover:bg-neutral-800 flex items-center justify-center cursor-pointer disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modular 2-Column Workspace */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-8 space-y-4">
              <BasicInfoSection />
              <InventoryVariantsSection />
              <CategoryTaxonomySection categories={categories} />
              <ShippingSection />
            </div>

            <div className="lg:col-span-4">
              <SeoSidebar onSubmit={() => void handleSubmit()} lastApiResponse={lastApiResponse} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const EnterpriseAddProductModal: React.FC<EnterpriseAddProductModalProps> = ({
  isOpen,
  categories,
  defaultBrand = DEFAULT_STORE_CONFIG.brandName,
  defaultDeliveryFee = DEFAULT_STORE_CONFIG.deliveryFeePkr,
  initialValues,
  onClose,
  onProductCreated,
}) => {
  if (!isOpen) return null;

  const defaultCat = categories[0]?.name || 'Electronics';
  const defaultSub = categories[0]?.subcategories?.[0]?.name || defaultCat;

  return (
    <AddProductProvider
      initialValues={initialValues}
      defaultBrand={defaultBrand}
      defaultCategory={defaultCat}
      defaultSubcategory={defaultSub}
      defaultDeliveryFee={defaultDeliveryFee}
    >
      <InnerStudioForm
        categories={categories}
        onClose={onClose}
        onProductCreated={onProductCreated}
      />
    </AddProductProvider>
  );
};
