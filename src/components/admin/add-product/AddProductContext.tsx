import React, { createContext, useCallback, useContext, useMemo, useReducer } from 'react';
import {
  addProductFormSchema,
  AddProductFormValues,
  createInitialProductFormValues,
  generateVariantMatrix,
  ProductImageItem,
  VariantMatrixRow,
} from './productFormSchema';

export type FieldErrors = Partial<Record<string, string>>;

interface AddProductState {
  values: AddProductFormValues;
  errors: FieldErrors;
  isDirty: boolean;
  isSubmitting: boolean;
  submitError: string;
}

type Action =
  | { type: 'SET_FIELD'; field: keyof AddProductFormValues; value: unknown }
  | { type: 'ADD_IMAGES'; images: ProductImageItem[] }
  | { type: 'REMOVE_IMAGE'; id: string }
  | { type: 'SET_PRIMARY_IMAGE'; index: number }
  | { type: 'REGENERATE_VARIANTS' }
  | { type: 'UPDATE_VARIANT'; id: string; patch: Partial<VariantMatrixRow> }
  | { type: 'REMOVE_VARIANT'; id: string }
  | { type: 'SET_ERRORS'; errors: FieldErrors }
  | { type: 'SET_SUBMITTING'; isSubmitting: boolean }
  | { type: 'SET_SUBMIT_ERROR'; error: string }
  | { type: 'RESET'; initial: AddProductFormValues };

function reducer(state: AddProductState, action: Action): AddProductState {
  switch (action.type) {
    case 'SET_FIELD': {
      const nextErrors = { ...state.errors };
      delete nextErrors[action.field];
      return {
        ...state,
        isDirty: true,
        submitError: '',
        errors: nextErrors,
        values: { ...state.values, [action.field]: action.value },
      };
    }
    case 'ADD_IMAGES': {
      const merged = [...state.values.images, ...action.images].slice(0, 6);
      const nextErrors = { ...state.errors };
      delete nextErrors.images;
      return {
        ...state,
        isDirty: true,
        errors: nextErrors,
        values: {
          ...state.values,
          images: merged,
          primaryImageIndex: Math.min(state.values.primaryImageIndex, Math.max(0, merged.length - 1)),
        },
      };
    }
    case 'REMOVE_IMAGE': {
      const nextImages = state.values.images.filter((i) => i.id !== action.id);
      const nextPrimary = Math.min(
        state.values.primaryImageIndex,
        Math.max(0, nextImages.length - 1)
      );
      return {
        ...state,
        isDirty: true,
        values: {
          ...state.values,
          images: nextImages,
          primaryImageIndex: nextPrimary,
        },
      };
    }
    case 'SET_PRIMARY_IMAGE': {
      const idx = Math.max(0, Math.min(action.index, Math.max(0, state.values.images.length - 1)));
      return {
        ...state,
        isDirty: true,
        values: { ...state.values, primaryImageIndex: idx },
      };
    }
    case 'REGENERATE_VARIANTS': {
      const nextVariants = generateVariantMatrix(
        state.values.sku,
        state.values.sizeOptions,
        state.values.colorOptions,
        state.values.variants,
        Math.max(1, Math.round(state.values.baseStock / Math.max(1, state.values.colorOptions.length)))
      );
      const nextErrors = { ...state.errors };
      delete nextErrors.variants;
      return {
        ...state,
        isDirty: true,
        errors: nextErrors,
        values: { ...state.values, variants: nextVariants },
      };
    }
    case 'UPDATE_VARIANT': {
      const nextVariants = state.values.variants.map((row) =>
        row.id === action.id ? { ...row, ...action.patch } : row
      );
      const nextErrors = { ...state.errors };
      delete nextErrors.variants;
      return {
        ...state,
        isDirty: true,
        errors: nextErrors,
        values: { ...state.values, variants: nextVariants },
      };
    }
    case 'REMOVE_VARIANT': {
      return {
        ...state,
        isDirty: true,
        values: {
          ...state.values,
          variants: state.values.variants.filter((v) => v.id !== action.id),
        },
      };
    }
    case 'SET_ERRORS':
      return { ...state, errors: action.errors };
    case 'SET_SUBMITTING':
      return { ...state, isSubmitting: action.isSubmitting };
    case 'SET_SUBMIT_ERROR':
      return { ...state, submitError: action.error };
    case 'RESET':
      return {
        values: action.initial,
        errors: {},
        isDirty: false,
        isSubmitting: false,
        submitError: '',
      };
    default:
      return state;
  }
}

interface AddProductContextActions {
  setField: <K extends keyof AddProductFormValues>(field: K, value: AddProductFormValues[K]) => void;
  addImages: (images: ProductImageItem[]) => void;
  removeImage: (id: string) => void;
  setPrimaryImage: (index: number) => void;
  regenerateVariants: () => void;
  updateVariant: (id: string, patch: Partial<VariantMatrixRow>) => void;
  removeVariant: (id: string) => void;
  validateAll: () => { ok: true; data: AddProductFormValues } | { ok: false; errors: FieldErrors };
  setSubmitting: (busy: boolean) => void;
  setSubmitError: (msg: string) => void;
  resetForm: (next?: AddProductFormValues) => void;
}

const AddProductStateContext = createContext<AddProductState | null>(null);
const AddProductActionsContext = createContext<AddProductContextActions | null>(null);

export const AddProductProvider: React.FC<{
  initialValues?: AddProductFormValues;
  defaultBrand?: string;
  defaultCategory?: string;
  defaultSubcategory?: string;
  defaultDeliveryFee?: number;
  children: React.ReactNode;
}> = ({
  initialValues,
  defaultBrand,
  defaultCategory,
  defaultSubcategory,
  defaultDeliveryFee,
  children,
}) => {
  const [state, dispatch] = useReducer(reducer, undefined, () => ({
    values:
      initialValues ||
      createInitialProductFormValues(
        defaultBrand,
        defaultCategory,
        defaultSubcategory,
        defaultDeliveryFee
      ),
    errors: {},
    isDirty: false,
    isSubmitting: false,
    submitError: '',
  }));

  const setField = useCallback(
    <K extends keyof AddProductFormValues>(field: K, value: AddProductFormValues[K]) => {
      dispatch({ type: 'SET_FIELD', field, value });
    },
    []
  );

  const addImages = useCallback((images: ProductImageItem[]) => {
    dispatch({ type: 'ADD_IMAGES', images });
  }, []);

  const removeImage = useCallback((id: string) => {
    dispatch({ type: 'REMOVE_IMAGE', id });
  }, []);

  const setPrimaryImage = useCallback((index: number) => {
    dispatch({ type: 'SET_PRIMARY_IMAGE', index });
  }, []);

  const regenerateVariants = useCallback(() => {
    dispatch({ type: 'REGENERATE_VARIANTS' });
  }, []);

  const updateVariant = useCallback((id: string, patch: Partial<VariantMatrixRow>) => {
    dispatch({ type: 'UPDATE_VARIANT', id, patch });
  }, []);

  const removeVariant = useCallback((id: string) => {
    dispatch({ type: 'REMOVE_VARIANT', id });
  }, []);

  const setSubmitting = useCallback((isSubmitting: boolean) => {
    dispatch({ type: 'SET_SUBMITTING', isSubmitting });
  }, []);

  const setSubmitError = useCallback((error: string) => {
    dispatch({ type: 'SET_SUBMIT_ERROR', error });
  }, []);

  const resetForm = useCallback(
    (next?: AddProductFormValues) => {
      dispatch({
        type: 'RESET',
        initial:
          next ||
          createInitialProductFormValues(
            defaultBrand,
            defaultCategory,
            defaultSubcategory,
            defaultDeliveryFee
          ),
      });
    },
    [defaultBrand, defaultCategory, defaultSubcategory, defaultDeliveryFee]
  );

  const stateRef = React.useRef(state.values);
  stateRef.current = state.values;

  const validateAll = useCallback(() => {
    const parsed = addProductFormSchema.safeParse(stateRef.current);
    if (parsed.success) {
      dispatch({ type: 'SET_ERRORS', errors: {} });
      return { ok: true as const, data: parsed.data };
    }
    const map: FieldErrors = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] || 'form');
      if (!map[key]) {
        map[key] = issue.message;
      }
    }
    dispatch({ type: 'SET_ERRORS', errors: map });
    return { ok: false as const, errors: map };
  }, []);

  const actions = useMemo<AddProductContextActions>(
    () => ({
      setField,
      addImages,
      removeImage,
      setPrimaryImage,
      regenerateVariants,
      updateVariant,
      removeVariant,
      validateAll,
      setSubmitting,
      setSubmitError,
      resetForm,
    }),
    [
      setField,
      addImages,
      removeImage,
      setPrimaryImage,
      regenerateVariants,
      updateVariant,
      removeVariant,
      validateAll,
      setSubmitting,
      setSubmitError,
      resetForm,
    ]
  );

  return (
    <AddProductActionsContext.Provider value={actions}>
      <AddProductStateContext.Provider value={state}>{children}</AddProductStateContext.Provider>
    </AddProductActionsContext.Provider>
  );
};

export function useAddProductState(): AddProductState {
  const ctx = useContext(AddProductStateContext);
  if (!ctx) throw new Error('useAddProductState must be used within AddProductProvider');
  return ctx;
}

export function useAddProductActions(): AddProductContextActions {
  const ctx = useContext(AddProductActionsContext);
  if (!ctx) throw new Error('useAddProductActions must be used within AddProductProvider');
  return ctx;
}
