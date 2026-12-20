import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Clock, X } from 'lucide-react';
import { Product } from '../types';
import { formatPkr, optimizeProductImageUrl } from '../utils/whatsapp';

interface RecentlyViewedBarProps {
  products: Product[];
  onSelectProduct: (product: Product) => void;
  onClear: () => void;
}

export const RecentlyViewedBar: React.FC<RecentlyViewedBarProps> = ({
  products,
  onSelectProduct,
  onClear,
}) => {
  const [collapsed, setCollapsed] = useState(true);

  if (products.length === 0) return null;

  return (
    <div className="fixed bottom-[64px] md:bottom-3 left-2 right-2 md:left-auto md:right-4 md:max-w-lg z-30 pointer-events-none">
      <div className="pointer-events-auto bg-white/95 backdrop-blur-md border border-neutral-200 rounded-xl shadow-lg overflow-hidden">
        <div className="px-3 py-1.5 flex items-center justify-between gap-2 bg-[#111111] text-white">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="flex items-center gap-1.5 text-[11px] font-bold cursor-pointer flex-1 text-left"
          >
            <Clock className="w-3.5 h-3.5 text-[#FB7701]" />
            <span>Recently Viewed ({products.length})</span>
            {collapsed ? (
              <ChevronUp className="w-3.5 h-3.5 text-neutral-300" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-neutral-300" />
            )}
          </button>
          <button
            type="button"
            onClick={onClear}
            aria-label="Clear recently viewed products"
            className="p-0.5 rounded hover:bg-white/15 text-neutral-300 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {!collapsed && (
          <div className="p-2 flex items-center gap-2 overflow-x-auto no-scrollbar bg-white">
            {products.map((product) => (
              <button
                key={product.id}
                type="button"
                onClick={() => onSelectProduct(product)}
                className="shrink-0 w-[132px] flex items-center gap-2 p-1.5 rounded-lg border border-neutral-200 hover:border-[#C94500] bg-neutral-50 hover:bg-orange-50/40 transition-colors cursor-pointer text-left"
              >
                <img
                  src={optimizeProductImageUrl(product.imageUrl, 120)}
                  alt={product.title}
                  width={38}
                  height={38}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-md object-cover bg-white shrink-0 border border-neutral-200"
                />
                <div className="min-w-0">
                  <p className="text-[10.5px] font-semibold text-[#111111] truncate">
                    {product.title}
                  </p>
                  <p className="font-mono-num text-[10.5px] font-extrabold text-[#C94500]">
                    {formatPkr(product.pricePkr)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
