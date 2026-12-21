import React, { useState } from 'react';
import { Heart, Package, ShoppingCart } from 'lucide-react';
import { Product, resolveHealthyReviewCount } from '../types';
import { formatPkr, optimizeProductImageUrl, buildProductImageSrcSet } from '../utils/whatsapp';

interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
  onAddToCart: (product: Product) => void;
  onOrderNow?: (product: Product) => void;
  onPreload?: () => void;
  isWishlisted?: boolean;
  onToggleWishlist?: (productId: string) => void;
  priority?: boolean;
  eagerLoad?: boolean;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onSelect,
  onAddToCart,
  onOrderNow,
  onPreload,
  isWishlisted = false,
  onToggleWishlist,
  priority = false,
  eagerLoad = false,
}) => {
  const [imgStage, setImgStage] = useState<'opt' | 'opt400' | 'raw' | 'failed'>('opt');
  const optimizedSrc = optimizeProductImageUrl(product.imageUrl, 400);
  const srcSet = imgStage === 'opt' ? buildProductImageSrcSet(product.imageUrl) : undefined;
  const activeImgSrc =
    imgStage === 'opt' || imgStage === 'opt400'
      ? optimizedSrc
      : imgStage === 'raw'
      ? product.imageUrl
      : '';

  const isOutOfStock =
    product.isAvailable === false ||
    product.stockStatus === 'out_of_stock' ||
    product.stock <= 0;
  const isPreOrder = !isOutOfStock && product.stockStatus === 'pre_order';
  const isLowStock =
    !isOutOfStock &&
    !isPreOrder &&
    (product.stockStatus === 'low_stock' || product.stock <= 10);

  const soldLabel = `${product.soldCount}+ sold`;

  return (
    <article
      className="group zm-3d-card bg-white rounded-xl p-1.5 sm:p-2 overflow-hidden flex flex-col cursor-pointer"
      onMouseEnter={() => onPreload?.()}
      onTouchStart={() => onPreload?.()}
      onClick={() => onSelect(product)}
    >
      {/* Clean Protected Immutable Product Image */}
      <div className="relative aspect-square zm-3d-card-media bg-[#F5F5F5] overflow-hidden select-none rounded-lg">
        {imgStage !== 'failed' && activeImgSrc ? (
          (() => {
            const isLocalProductJpg =
              product.imageUrl.startsWith('/src/assets/images/') &&
              product.imageUrl.endsWith('.jpg');
            const imgEl = (
              <img
                src={activeImgSrc}
                srcSet={srcSet}
                sizes={
                  srcSet
                    ? '(max-width: 639px) 46vw, (max-width: 767px) 31vw, (max-width: 1279px) 23vw, 260px'
                    : undefined
                }
                alt={`${product.title} — ${product.brand || 'Zenova Mart'}`}
                width={360}
                height={360}
                loading={priority || eagerLoad ? 'eager' : 'lazy'}
                decoding="async"
                fetchPriority={priority ? 'high' : 'auto'}
                referrerPolicy="no-referrer"
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                onError={() => {
                  if (imgStage === 'opt' && srcSet) {
                    setImgStage('opt400');
                  } else if (
                    (imgStage === 'opt' || imgStage === 'opt400') &&
                    optimizedSrc !== product.imageUrl &&
                    product.imageUrl
                  ) {
                    setImgStage('raw');
                  } else {
                    setImgStage('failed');
                  }
                }}
                className={`w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03] pointer-events-none ${
                  isOutOfStock ? 'opacity-65 grayscale-[30%]' : ''
                }`}
              />
            );
            return isLocalProductJpg ? (
              <picture>
                <source
                  srcSet={product.imageUrl.replace(/\.jpg$/, '.webp')}
                  type="image/webp"
                />
                {imgEl}
              </picture>
            ) : (
              imgEl
            );
          })()
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-neutral-100 text-neutral-500">
            <Package className="w-8 h-8 mb-2 opacity-60" />
            <span className="text-xs font-medium line-clamp-2">{product.title}</span>
          </div>
        )}

        {isOutOfStock && (
          <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-[#111111]/85 text-white text-[10px] font-bold">
            Out of Stock
          </span>
        )}
        {isPreOrder && (
          <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-indigo-700/90 text-white text-[10px] font-bold">
            Pre-Order
          </span>
        )}
        {isLowStock && (
          <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-amber-600/90 text-white text-[10px] font-bold">
            Only {product.stock} left
          </span>
        )}
        {onToggleWishlist && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWishlist(product.id);
            }}
            aria-label={isWishlisted ? `Remove ${product.title} from saved items` : `Save ${product.title} to wishlist`}
            className="absolute top-2 right-2 w-8 h-8 rounded-full bg-white/90 hover:bg-white shadow-sm border border-neutral-200/80 flex items-center justify-center cursor-pointer transition-transform active:scale-90"
          >
            <Heart
              className={`w-4 h-4 transition-colors ${
                isWishlisted ? 'text-[#C94500] fill-[#C94500]' : 'text-neutral-700'
              }`}
            />
          </button>
        )}
      </div>

      {/* Product Info Matching Temu Video Card Density */}
      <div className="pt-2 pb-2 px-1 sm:px-1.5 flex flex-col flex-1 justify-between gap-1.5 min-h-[108px]">
        <div className="space-y-1">
          <h3 className="text-[12.5px] sm:text-[13px] font-normal text-[#222222] leading-snug">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelect(product);
              }}
              className="w-full text-left truncate hover:text-[#C94500] transition-colors cursor-pointer"
            >
              {product.title}
            </button>
          </h3>

          {/* Price + Strikethrough + Sold + -XX% + Outlined Cart Button */}
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-baseline gap-1 min-w-0 flex-wrap">
              <span className="font-mono-num text-[14px] sm:text-[15px] font-extrabold text-[#111111]">
                {formatPkr(product.pricePkr)}
              </span>
              {product.originalPricePkr > product.pricePkr && (
                <span className="font-mono-num text-[10.5px] sm:text-[11px] text-neutral-600 line-through">
                  {Math.round(product.originalPricePkr).toLocaleString('en-PK')}
                </span>
              )}
              <span className="text-[10.5px] sm:text-[11px] text-neutral-600 whitespace-nowrap">
                {soldLabel}
              </span>
              {product.discountPercent > 0 && (
                <span className="text-[10px] font-bold text-[#C2410C] border border-[#C2410C]/60 px-1 rounded-[3px] leading-tight">
                  -{product.discountPercent}%
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={isOutOfStock}
              onClick={(e) => {
                e.stopPropagation();
                if (!isOutOfStock) onAddToCart(product);
              }}
              aria-label={isOutOfStock ? `${product.title} out of stock` : `Add ${product.title} to cart`}
              className={`min-w-[44px] min-h-[44px] sm:min-w-[38px] sm:min-h-[38px] px-2.5 py-1 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                isOutOfStock
                  ? 'border-neutral-200 bg-neutral-100 text-neutral-500 cursor-not-allowed'
                  : 'border-neutral-500 hover:border-[#111111] hover:bg-[#111111] hover:text-white text-neutral-900 cursor-pointer'
              }`}
            >
              <ShoppingCart className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          {product.badgeText && (
            <p className="text-[11px] font-semibold text-[#0E7490] truncate">
              {product.badgeText}
            </p>
          )}
          <div className="flex items-center gap-1 text-[11px] text-neutral-600">
            <svg
              viewBox="0 0 60 12"
              width={60}
              height={12}
              aria-hidden="true"
              className="fill-[#111111] shrink-0"
            >
              {[0, 12, 24, 36, 48].map((x) => (
                <path
                  key={x}
                  transform={`translate(${x},0)`}
                  d="M6 0.8l1.65 3.34 3.68.54-2.66 2.6.63 3.66L6 9.2l-3.3 1.74.63-3.66-2.66-2.6 3.68-.54L6 0.8z"
                />
              ))}
            </svg>
            <span className="font-mono-num">
              {resolveHealthyReviewCount(product.id || product.title, product.reviewCount).toLocaleString()}
            </span>
          </div>

          <button
            type="button"
            disabled={isOutOfStock}
            onClick={(e) => {
              e.stopPropagation();
              if (!isOutOfStock) {
                if (onOrderNow) onOrderNow(product);
                else onAddToCart(product);
              }
            }}
            className={`w-full min-h-[38px] px-3 py-1.5 rounded-full text-xs font-extrabold transition-colors flex items-center justify-center gap-1 ${
              isOutOfStock
                ? 'bg-neutral-200 text-neutral-500 cursor-not-allowed'
                : 'zm-3d-btn-orange zm-cta-animate-subtle bg-[#C94500] hover:bg-[#B43C00] text-white cursor-pointer'
            }`}
          >
            {isOutOfStock ? 'Out of Stock' : isPreOrder ? 'Pre-Order Now' : 'Order Now'}
          </button>
        </div>
      </div>
    </article>
  );
};
