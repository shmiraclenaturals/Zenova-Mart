import React from 'react';
import { Heart, ShoppingCart, Trash2, X } from 'lucide-react';
import { Product } from '../types';
import { formatPkr, optimizeProductImageUrl } from '../utils/whatsapp';

interface WishlistDrawerProps {
  isOpen: boolean;
  products: Product[];
  onClose: () => void;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onRemove: (productId: string) => void;
}

export const WishlistDrawer: React.FC<WishlistDrawerProps> = ({
  isOpen,
  products,
  onClose,
  onSelectProduct,
  onAddToCart,
  onRemove,
}) => {
  if (!isOpen) return null;

  const inStockItems = products.filter(
    (p) => p.isAvailable !== false && p.stockStatus !== 'out_of_stock' && p.stock > 0
  );

  const handleAddAll = () => {
    for (const item of inStockItems) {
      onAddToCart(item);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex justify-end"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-md h-full bg-white shadow-2xl flex flex-col border-l border-neutral-200"
        onClick={(e) => e.stopPropagation()}
        aria-label="Saved wishlist items"
      >
        <div className="px-4 py-3.5 border-b border-neutral-200 flex items-center justify-between bg-white">
          <div className="flex items-center gap-2">
            <Heart className="w-4 h-4 text-[#C94500] fill-[#C94500]" />
            <h2 className="text-sm font-extrabold text-[#111111]">
              Saved Items ({products.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved items"
            className="w-8 h-8 rounded-full hover:bg-neutral-100 flex items-center justify-center text-neutral-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-[#F6F6F6]">
          {products.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6 py-12 space-y-3">
              <div className="w-12 h-12 rounded-full bg-orange-50 border border-orange-200 flex items-center justify-center">
                <Heart className="w-6 h-6 text-[#C94500]" />
              </div>
              <p className="text-sm font-bold text-[#111111]">No saved items yet</p>
              <p className="text-xs text-neutral-600 max-w-xs">
                Tap the heart icon on any product to save favorites here for quick Cash on Delivery ordering.
              </p>
            </div>
          ) : (
            products.map((product) => {
              const isOut =
                product.isAvailable === false ||
                product.stockStatus === 'out_of_stock' ||
                product.stock <= 0;
              return (
                <div
                  key={product.id}
                  className="flex gap-3 p-2.5 rounded-xl bg-white border border-neutral-200 items-center"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectProduct(product);
                    }}
                    className="w-16 h-16 rounded-lg overflow-hidden bg-neutral-100 shrink-0 cursor-pointer"
                  >
                    <img
                      src={optimizeProductImageUrl(product.imageUrl, 160)}
                      alt={product.title}
                      width={64}
                      height={64}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                  <div className="flex-1 min-w-0 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectProduct(product);
                      }}
                      className="text-xs font-semibold text-[#111111] hover:text-[#C94500] text-left line-clamp-2 cursor-pointer"
                    >
                      {product.title}
                    </button>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-xs font-extrabold text-[#111111]">
                        {formatPkr(product.pricePkr)}
                      </span>
                      {product.discountPercent > 0 && (
                        <span className="text-[10px] font-bold text-[#C2410C] border border-[#C2410C]/40 px-1 rounded">
                          -{product.discountPercent}%
                        </span>
                      )}
                      {isOut && (
                        <span className="text-[10px] font-bold text-red-700 bg-red-50 px-1.5 py-0.5 rounded">
                          Out of Stock
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isOut}
                      onClick={() => onAddToCart(product)}
                      aria-label={`Add ${product.title} to cart`}
                      className="w-8 h-8 rounded-full bg-[#C94500] hover:bg-[#B43C00] disabled:bg-neutral-200 text-white disabled:text-neutral-400 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(product.id)}
                      aria-label={`Remove ${product.title} from saved items`}
                      className="w-8 h-8 rounded-full border border-neutral-200 hover:bg-red-50 hover:text-red-600 text-neutral-500 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {inStockItems.length > 0 && (
          <div className="p-3.5 border-t border-neutral-200 bg-white">
            <button
              type="button"
              onClick={handleAddAll}
              className="w-full py-2.5 px-4 rounded-full bg-[#111111] hover:bg-[#C94500] text-white text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4" />
              Add All In-Stock ({inStockItems.length}) to Cart
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
