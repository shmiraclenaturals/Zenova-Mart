import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Flag,
  ImagePlus,
  PenLine,
  Share2,
  ShieldCheck,
  Star,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { PAKISTAN_CITIES } from '../data/catalog';
import {
  Product,
  ProductReview,
  resolveHealthyRating,
  resolveHealthyReviewCount,
  ReviewTag,
} from '../types';
import { getColorHex, resolveColorGalleryIndex } from '../utils/colorMapping';
import { checkClientRateLimit, recordClientSubmission } from '../utils/antiSpam';
import { generateDeterministicProductReviews } from '../utils/reviewTemplates';
import { optimizeProductImageUrl } from '../utils/whatsapp';

interface ReviewSectionProps {
  product: Product;
  selectedColor: string;
  defaultReviewerName?: string;
  canModerateReviews?: boolean;
  onSelectColor?: (color: string) => void;
  onReviewStatsChange?: (stats: { rating: number; count: number }) => void;
  openAllReviewsTrigger?: number;
}

interface DisplayReviewItem {
  id: string;
  author: string;
  city?: string;
  headline?: string;
  tag: ReviewTag;
  rating: number;
  date: string;
  timestampMs: number;
  comment: string;
  color?: string;
  images: string[];
  boughtAgain: boolean;
  helpfulBase: number;
  isLive?: boolean;
  isVerifiedBuyer?: boolean;
}

type TemuSortOption = 'recommended' | 'recent' | 'highest' | 'lowest';

const HELPFUL_STORAGE_KEY = 'zenova_helpful_reviews_v1';

const PakistanFlagIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-3' }) => (
  <svg
    viewBox="0 0 24 16"
    className={`${className} rounded-[2px] border border-neutral-200 shrink-0 inline-block`}
    role="img"
    aria-label="Pakistan"
  >
    <rect width="6" height="16" fill="#FFFFFF" />
    <rect x="6" width="18" height="16" fill="#01411C" />
    <circle cx="15.2" cy="8" r="4.1" fill="#FFFFFF" />
    <circle cx="16.4" cy="7.3" r="3.4" fill="#01411C" />
    <polygon
      points="17.3,5.2 17.8,6.5 19.1,6.5 18.1,7.3 18.4,8.6 17.3,7.8 16.2,8.6 16.5,7.3 15.5,6.5 16.8,6.5"
      fill="#FFFFFF"
    />
  </svg>
);

const BlackStars: React.FC<{ count: number; sizeClass?: string }> = ({
  count,
  sizeClass = 'w-3.5 h-3.5',
}) => {
  const filled = Math.min(5, Math.max(0, Math.round(count)));
  return (
    <div role="img" className="inline-flex items-center gap-0.5" aria-label={`${filled} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          aria-hidden="true"
          className={`${sizeClass} ${
            i <= filled
              ? 'fill-[#111111] text-[#111111]'
              : 'fill-neutral-200 text-neutral-200'
          }`}
        />
      ))}
    </div>
  );
};

function loadHelpfulVotes(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(HELPFUL_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function getTimestampMillis(ts: unknown): number {
  if (!ts) return Date.now();
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'object') {
    const rec = ts as { toMillis?: () => number; seconds?: number };
    if (typeof rec.toMillis === 'function') return rec.toMillis();
    if (typeof rec.seconds === 'number') return rec.seconds * 1000;
  }
  return Date.now();
}

function formatReviewTimestamp(ts: unknown): string {
  const ms = getTimestampMillis(ts);
  if (!ms) return 'Just now';
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}



export const ReviewSection: React.FC<ReviewSectionProps> = ({
  product,
  selectedColor,
  defaultReviewerName = '',
  canModerateReviews = false,
  onSelectColor,
  onReviewStatsChange,
  openAllReviewsTrigger = 0,
}) => {
  const gallery =
    product.gallery && product.gallery.length > 0 ? product.gallery : [product.imageUrl];

  const [liveReviews, setLiveReviews] = useState<ProductReview[]>([]);
  const [helpfulVotes, setHelpfulVotes] = useState<Record<string, boolean>>(() =>
    loadHelpfulVotes()
  );
  const [actionToast, setActionToast] = useState('');

  // Inline filter state
  const [inlineTagFilter, setInlineTagFilter] = useState<string>('All');

  // Temu "Item reviews" Modal state
  const [isAllReviewsOpen, setIsAllReviewsOpen] = useState(false);
  const [modalSort, setModalSort] = useState<TemuSortOption>('recommended');
  const [modalStarFilter, setModalStarFilter] = useState<number | null>(null);
  const [modalTagFilter, setModalTagFilter] = useState<string>('All');
  const [modalColorFilter, setModalColorFilter] = useState<string>('All');
  const [modalPhotosOnly, setModalPhotosOnly] = useState(false);
  const [modalBoughtAgainOnly, setModalBoughtAgainOnly] = useState(false);

  // Lightbox for review images
  const [lightboxState, setLightboxState] = useState<{
    images: string[];
    index: number;
    author: string;
  } | null>(null);

  // Write Review Modal state (with photo upload)
  const [isWriteModalOpen, setIsWriteModalOpen] = useState(false);
  const [revName, setRevName] = useState(defaultReviewerName);
  const [revCity, setRevCity] = useState('Lahore');
  const [revRating, setRevRating] = useState(5);
  const [revHoverRating, setRevHoverRating] = useState(0);
  const [revTag, setRevTag] = useState<ReviewTag>('Practical');
  const [revColor, setRevColor] = useState(selectedColor || product.colors?.[0] || '');
  const [revComment, setRevComment] = useState('');
  const [revImages, setRevImages] = useState<string[]>([]);
  const [revHoneypot, setRevHoneypot] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [reviewSuccess, setReviewSuccess] = useState('');
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setInlineTagFilter('All');
    setModalSort('recommended');
    setModalStarFilter(null);
    setModalTagFilter('All');
    setModalColorFilter('All');
    setModalPhotosOnly(false);
    setModalBoughtAgainOnly(false);
    setIsAllReviewsOpen(false);
    setRevColor(selectedColor || product.colors?.[0] || '');
    setRevImages([]);
    setReviewError('');
    setReviewSuccess('');
  }, [product.id]);

  useEffect(() => {
    if (openAllReviewsTrigger > 0) {
      setIsAllReviewsOpen(true);
    }
  }, [openAllReviewsTrigger]);

  useEffect(() => {
    if (defaultReviewerName && !revName) {
      setRevName(defaultReviewerName);
    }
  }, [defaultReviewerName, revName]);

  const sectionRef = useRef<HTMLElement | null>(null);
  const [liveReviewsActivated, setLiveReviewsActivated] = useState(false);

  useEffect(() => {
    setLiveReviews([]);
    setLiveReviewsActivated(false);
  }, [product.id]);

  useEffect(() => {
    if (isAllReviewsOpen || isWriteModalOpen) {
      setLiveReviewsActivated(true);
      return;
    }
    if (liveReviewsActivated) return;

    const activate = () => setLiveReviewsActivated(true);
    const onScroll = () => {
      if (window.scrollY > 180) {
        window.removeEventListener('scroll', onScroll);
        activate();
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    const timer = window.setTimeout(activate, 6500);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('scroll', onScroll);
    };
  }, [product.id, isAllReviewsOpen, isWriteModalOpen, liveReviewsActivated]);

  useEffect(() => {
    if (!liveReviewsActivated) return;
    let cancelled = false;
    let unsub: (() => void) | undefined;
    void import('../services/firestoreService').then(({ subscribeProductReviews }) => {
      if (cancelled) return;
      unsub = subscribeProductReviews(
        product.id,
        (rows) => {
          if (!cancelled) setLiveReviews(rows);
        },
        () => {
          // Non-blocking fallback
        }
      );
    });
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [product.id, liveReviewsActivated]);

  const sampleReviews = useMemo<DisplayReviewItem[]>(() => {
    return generateDeterministicProductReviews(product).map((r) => ({
      ...r,
      helpfulBase: 0,
    }));
  }, [product]);

  const visibleLiveReviews = useMemo(
    () =>
      liveReviews.filter(
        (r) => !r.status || r.status === 'Approved' || r.status === 'Pending'
      ),
    [liveReviews]
  );

  const combinedReviews = useMemo<DisplayReviewItem[]>(() => {
    const mappedLive: DisplayReviewItem[] = visibleLiveReviews.map((r) => ({
      id: r.id,
      author: r.authorName,
      city: r.city || 'Pakistan',
      headline: r.headline,
      tag: r.tag,
      rating: r.rating,
      date: formatReviewTimestamp(r.createdAt),
      timestampMs: getTimestampMillis(r.createdAt),
      comment: r.comment,
      color: r.color,
      images: Array.isArray(r.images) ? r.images : [],
      boughtAgain: r.recommend !== false,
      helpfulBase: 0,
      isLive: true,
      isVerifiedBuyer: Boolean(r.isVerifiedBuyer),
    }));
    return [...mappedLive, ...sampleReviews];
  }, [visibleLiveReviews, sampleReviews]);

  const baseReviewCount = resolveHealthyReviewCount(
    product.id || product.title,
    product.reviewCount
  );
  const baseRating = resolveHealthyRating(product.rating);
  const effectiveReviewCount = baseReviewCount + liveReviews.length;
  const effectiveRating = useMemo(() => {
    if (liveReviews.length === 0) return baseRating;
    const baseWeight = Math.max(1, baseReviewCount);
    const liveSum = liveReviews.reduce((acc, r) => acc + r.rating, 0);
    const avg = (baseRating * baseWeight + liveSum) / (baseWeight + liveReviews.length);
    return Math.min(5, Math.max(1, Number(avg.toFixed(1))));
  }, [baseRating, baseReviewCount, liveReviews]);

  useEffect(() => {
    onReviewStatsChange?.({ rating: effectiveRating, count: effectiveReviewCount });
  }, [effectiveRating, effectiveReviewCount, onReviewStatsChange]);

  // Temu-style star distribution percentages calibrated to product rating + live reviews
  const starDistribution = useMemo(() => {
    const baseWeights: Record<number, number> =
      effectiveRating >= 4.7
        ? { 5: 86, 4: 6.5, 3: 3.3, 2: 1.7, 1: 2.5 }
        : effectiveRating >= 4.4
        ? { 5: 76, 4: 13.5, 3: 5.5, 2: 2.5, 1: 2.5 }
        : { 5: 65, 4: 18, 3: 9, 2: 4, 1: 4 };

    // Blend in live reviews if any exist
    if (liveReviews.length > 0) {
      const liveCounts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
      for (const r of liveReviews) {
        const s = Math.min(5, Math.max(1, Math.round(r.rating)));
        liveCounts[s] += 1;
      }
      const total = 10 + liveReviews.length;
      return [5, 4, 3, 2, 1].map((star) => {
        const blended = ((baseWeights[star] / 10) + liveCounts[star]) / total;
        const pct = Number((blended * 100).toFixed(1));
        return {
          star,
          percent: pct,
          label: Number.isInteger(pct) ? `${pct}%` : `${pct}%`,
        };
      });
    }

    return [5, 4, 3, 2, 1].map((star) => ({
      star,
      percent: baseWeights[star],
      label: `${baseWeights[star]}%`,
    }));
  }, [effectiveRating, liveReviews]);

  const hasPhotoReviews = useMemo(
    () => combinedReviews.some((r) => r.images.length > 0),
    [combinedReviews]
  );

  const inlineVisibleReviews = useMemo(() => {
    return combinedReviews
      .filter((r) => {
        if (inlineTagFilter === 'All') return true;
        if (inlineTagFilter === 'Photos') return r.images.length > 0;
        return r.tag === inlineTagFilter;
      })
      .slice(0, 4);
  }, [combinedReviews, inlineTagFilter]);

  const modalFilteredReviews = useMemo(() => {
    const list = combinedReviews.filter((r) => {
      if (modalStarFilter !== null && Math.round(r.rating) !== modalStarFilter) return false;
      if (modalPhotosOnly && r.images.length === 0) return false;
      if (modalBoughtAgainOnly && !r.boughtAgain) return false;
      if (modalTagFilter !== 'All' && r.tag !== modalTagFilter) return false;
      if (
        modalColorFilter !== 'All' &&
        (r.color || '').trim().toLowerCase() !== modalColorFilter.trim().toLowerCase()
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (modalSort === 'recent') return b.timestampMs - a.timestampMs;
      if (modalSort === 'highest') return b.rating - a.rating || b.timestampMs - a.timestampMs;
      if (modalSort === 'lowest') return a.rating - b.rating || b.timestampMs - a.timestampMs;
      // recommended: prioritize live + photos + helpful
      const scoreA = (a.isLive ? 20 : 0) + (a.images.length > 0 ? 5 : 0) + a.helpfulBase;
      const scoreB = (b.isLive ? 20 : 0) + (b.images.length > 0 ? 5 : 0) + b.helpfulBase;
      return scoreB - scoreA || b.timestampMs - a.timestampMs;
    });
  }, [
    combinedReviews,
    modalStarFilter,
    modalPhotosOnly,
    modalBoughtAgainOnly,
    modalTagFilter,
    modalColorFilter,
    modalSort,
  ]);

  const showToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(''), 2400);
  };

  const toggleHelpful = (reviewId: string) => {
    setHelpfulVotes((prev) => {
      const next = { ...prev, [reviewId]: !prev[reviewId] };
      try {
        localStorage.setItem(HELPFUL_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage limits
      }
      return next;
    });
  };

  const handleShareReview = async (rev: DisplayReviewItem) => {
    const shareText = `${rev.author} rated ${product.title} ${rev.rating}/5: "${rev.comment.slice(0, 120)}"`;
    try {
      await navigator.clipboard?.writeText(`${shareText} - ${window.location.href}`);
      showToast('Review copied to clipboard!');
    } catch {
      showToast('Share link ready!');
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setReviewError('');
    setUploadingPhoto(true);
    try {
      const remaining = Math.max(0, 3 - revImages.length);
      const selected = Array.from(files).slice(0, remaining);
      const { compressReviewImage } = await import('../utils/imageProcessor');
      const compressed: string[] = [];
      for (const file of selected) {
        const dataUrl = await compressReviewImage(file);
        compressed.push(dataUrl);
      }
      setRevImages((prev) => [...prev, ...compressed].slice(0, 3));
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleOpenWriteModal = () => {
    setRevColor(selectedColor || product.colors?.[0] || '');
    setReviewError('');
    setIsWriteModalOpen(true);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError('');
    setReviewSuccess('');

    if (revHoneypot.trim().length > 0) {
      setReviewError('Review submission blocked by anti-spam check.');
      return;
    }
    if (revName.trim().length < 2) {
      setReviewError('Please enter your name (at least 2 characters).');
      return;
    }
    if (revComment.trim().length < 5) {
      setReviewError('Please write a review of at least 5 characters.');
      return;
    }

    const rl = checkClientRateLimit('product_review', 4, 10 * 60_000, 15_000);
    if (!rl.allowed) {
      setReviewError(rl.reason || 'Please wait a moment before posting another review.');
      return;
    }

    setSubmittingReview(true);
    try {
      const { createProductReview } = await import('../services/firestoreService');
      await createProductReview({
        productId: product.id,
        authorName: revName,
        city: revCity,
        rating: revRating,
        tag: revTag,
        color:
          product.colors && product.colors.length > 0 ? revColor || selectedColor : undefined,
        comment: revComment,
        images: revImages,
        recommend: true,
      });
      recordClientSubmission('product_review');
      setRevComment('');
      setRevImages([]);
      setRevRating(5);
      setIsWriteModalOpen(false);
      setInlineTagFilter('All');
      setModalStarFilter(null);
      setModalPhotosOnly(false);
      setModalTagFilter('All');
      setModalColorFilter('All');
      setReviewSuccess('Thank you! Your review & photos have been posted.');
      setTimeout(() => setReviewSuccess(''), 4000);
    } catch (err) {
      setReviewError(
        err instanceof Error ? err.message : 'Unable to submit review right now.'
      );
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    try {
      const { removeProductReview } = await import('../services/firestoreService');
      await removeProductReview(reviewId);
    } catch {
      // ignore if already removed
    }
  };

  return (
    <section
      ref={sectionRef}
      id="customer-reviews"
      aria-labelledby="customer-reviews-heading"
      onPointerDown={() => {
        if (!liveReviewsActivated) setLiveReviewsActivated(true);
      }}
      onFocusCapture={() => {
        if (!liveReviewsActivated) setLiveReviewsActivated(true);
      }}
      className="border-t border-neutral-200 pt-5 space-y-4"
    >
      {/* TEMU INLINE HEADER ROW (NO COUNTING NUMBERS) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h2 id="customer-reviews-heading" className="text-[15px] sm:text-base font-bold text-[#111111]">
            <button
              type="button"
              onClick={() => setIsAllReviewsOpen(true)}
              className="hover:text-[#FB7701] transition-colors cursor-pointer text-left"
            >
              Customer reviews
            </button>
          </h2>
          <span aria-hidden="true" className="text-neutral-300">|</span>
          <span className="font-mono-num text-[15px] sm:text-base font-bold text-[#111111]">
            {effectiveRating.toFixed(1)}
          </span>
          <BlackStars count={effectiveRating} sizeClass="w-3.5 h-3.5" />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EEF8F2] text-[#0A8754] text-xs font-medium">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            All reviews are from verified purchases
          </span>
          <button
            type="button"
            onClick={handleOpenWriteModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#111111] hover:bg-[#FB7701] text-white text-xs font-bold transition-colors cursor-pointer"
          >
            <PenLine className="w-3.5 h-3.5" />
            Write a review
          </button>
        </div>
      </div>

      {reviewSuccess && (
        <div className="p-3 rounded-lg bg-[#EEF8F2] border border-emerald-200 text-xs text-[#0A8754] font-semibold flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          {reviewSuccess}
        </div>
      )}

      {/* TEMU INLINE FILTER PILLS (CLEAN LABELS, ZERO COUNT NUMBERS) */}
      <div className="flex flex-wrap gap-2 text-xs">
        {[
          { id: 'All', label: 'All Reviews' },
          { id: 'Practical', label: 'Practical' },
          { id: 'Quality', label: 'Quality' },
          { id: 'Value', label: 'Great Value' },
          ...(hasPhotoReviews
            ? [{ id: 'Photos', label: 'Photos & Videos' }]
            : []),
        ].map((pill) => {
          const active = inlineTagFilter === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => setInlineTagFilter(pill.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs transition-colors cursor-pointer ${
                active
                  ? 'bg-[#111111] text-white font-semibold'
                  : 'bg-[#F5F5F5] hover:bg-[#EBEBEB] text-[#222222] font-medium'
              }`}
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      {/* TEMU INLINE REVIEW FEED (CLEAN DIVIDED LIST) */}
      <div className="divide-y divide-neutral-100">
        {inlineVisibleReviews.map((rev) => {
          const isHelpful = Boolean(helpfulVotes[rev.id]);

          return (
            <div key={rev.id} className="py-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="w-6 h-6 rounded-full bg-neutral-200 text-neutral-700 font-bold text-[10px] flex items-center justify-center shrink-0">
                    {rev.author.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="font-semibold text-[#111111]">{rev.author}</span>
                  <PakistanFlagIcon />
                  <span className="text-neutral-500">
                    in PK on {rev.date}
                  </span>
                </div>

                {canModerateReviews && rev.isLive && (
                  <button
                    type="button"
                    aria-label="Delete customer review"
                    onClick={() => void handleDeleteReview(rev.id)}
                    title="Delete review"
                    className="p-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div>
                <BlackStars count={rev.rating} sizeClass="w-3.5 h-3.5" />
              </div>

              {rev.color && (
                <p className="text-xs text-neutral-400">
                  Purchased:{' '}
                  {onSelectColor ? (
                    <button
                      type="button"
                      onClick={() => onSelectColor(rev.color!)}
                      className="hover:text-[#111111] hover:underline cursor-pointer"
                    >
                      {rev.color}
                    </button>
                  ) : (
                    rev.color
                  )}
                </p>
              )}

              <p className="text-[13px] text-[#222222] leading-relaxed whitespace-pre-line">
                {rev.comment}
              </p>

              {rev.images.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {rev.images.map((src, imgIdx) => (
                    <button
                      key={`${rev.id}-img-${imgIdx}`}
                      type="button"
                      aria-label={`View review photo ${imgIdx + 1} by ${rev.author}`}
                      onClick={() =>
                        setLightboxState({
                          images: rev.images,
                          index: imgIdx,
                          author: rev.author,
                        })
                      }
                      className="w-20 h-20 rounded-md overflow-hidden border border-neutral-200 bg-neutral-100 cursor-zoom-in hover:opacity-90 transition-opacity"
                    >
                      <img
                        src={src}
                        alt=""
                        width={80}
                        height={80}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-end gap-4 text-[11px] text-neutral-500 pt-0.5">
                <button
                  type="button"
                  onClick={() => toggleHelpful(rev.id)}
                  className={`inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    isHelpful ? 'text-[#FB7701] font-semibold' : 'hover:text-[#111111]'
                  }`}
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                  <span>
                    {isHelpful ? 'Helpful · Marked' : 'Helpful'}
                  </span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* TEMU CENTERED "See all reviews" PILL CTA */}
      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        <button
          type="button"
          onClick={() => setIsAllReviewsOpen(true)}
          className="px-10 py-2.5 rounded-full border border-[#222222] hover:bg-neutral-50 text-xs sm:text-sm font-medium text-[#111111] transition-colors cursor-pointer"
        >
          See all reviews
        </button>
        <button
          type="button"
          onClick={handleOpenWriteModal}
          className="px-6 py-2.5 rounded-full bg-[#FB7701] hover:bg-[#e56a00] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5"
        >
          <Camera className="w-4 h-4" />
          Write review &amp; add photo
        </button>
      </div>

      {/* ================================================================ */}
      {/* 100% TEMU-EXACT "Item reviews" MODAL                             */}
      {/* ================================================================ */}
      {isAllReviewsOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="temu-item-reviews-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAllReviewsOpen(false);
          }}
        >
          <div className="w-full max-w-[660px] max-h-[90vh] bg-white rounded-xl shadow-2xl flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="relative px-5 py-3.5 border-b border-neutral-100 flex items-center justify-center shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsAllReviewsOpen(false);
                  handleOpenWriteModal();
                }}
                className="absolute left-4 inline-flex items-center gap-1 text-xs font-bold text-[#FB7701] hover:underline cursor-pointer"
              >
                <PenLine className="w-3.5 h-3.5" />
                Write review
              </button>
              <h3
                id="temu-item-reviews-title"
                className="text-base font-bold text-[#111111]"
              >
                Item reviews
              </h3>
              <button
                type="button"
                onClick={() => setIsAllReviewsOpen(false)}
                aria-label="Close Item reviews"
                className="absolute right-4 p-1.5 rounded-full text-neutral-500 hover:text-[#111111] hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {actionToast && (
              <div className="mx-5 mt-2 px-3 py-1.5 rounded-md bg-[#111111] text-white text-xs text-center font-medium">
                {actionToast}
              </div>
            )}

            {/* Scrollable Temu Modal Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
              {/* Green Verified Purchases Strip */}
              <div className="bg-[#F1FAF5] text-[#0A8754] px-3.5 py-2 rounded-md text-xs font-medium flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>All reviews are from verified purchases</span>
              </div>

              {/* Temu 4.7 + 5-to-1 Black Star Histogram */}
              <div className="flex items-center gap-5 sm:gap-7 py-1">
                <div className="shrink-0">
                  <span className="font-mono-num text-[44px] sm:text-[48px] font-bold text-[#111111] leading-none">
                    {effectiveRating.toFixed(1)}
                  </span>
                </div>

                <div className="flex-1 space-y-1.5">
                  {starDistribution.map((row) => {
                    const isSelected = modalStarFilter === row.star;
                    return (
                      <button
                        key={row.star}
                        type="button"
                        onClick={() =>
                          setModalStarFilter((prev) => (prev === row.star ? null : row.star))
                        }
                        className={`w-full flex items-center gap-2.5 text-xs py-0.5 px-1.5 rounded transition-colors cursor-pointer ${
                          isSelected ? 'bg-orange-50 ring-1 ring-[#FB7701]' : 'hover:bg-neutral-50'
                        }`}
                      >
                        <div className="shrink-0">
                          <BlackStars count={row.star} sizeClass="w-3 h-3" />
                        </div>
                        <div className="flex-1 h-[7px] rounded-full bg-[#EBEBEB] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isSelected ? 'bg-[#FB7701]' : 'bg-[#222222]'
                            }`}
                            style={{ width: `${row.percent}%` }}
                          />
                        </div>
                        <span className="w-10 text-right font-mono-num text-[11px] text-neutral-600 shrink-0">
                          {row.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Row 1 Filter Pills: Recommended | Rating filters | Photos/Videos */}
              <div className="space-y-2 border-t border-neutral-100 pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative inline-flex items-center">
                    <select
                      value={modalSort}
                      onChange={(e) => setModalSort(e.target.value as TemuSortOption)}
                      aria-label="Sort reviews"
                      className="appearance-none pl-3.5 pr-7 py-1.5 rounded-full border border-neutral-300 bg-white text-xs font-medium text-[#111111] cursor-pointer focus:outline-none focus:border-[#111111]"
                    >
                      <option value="recommended">Recommended</option>
                      <option value="recent">Most recent</option>
                      <option value="highest">Highest rated</option>
                      <option value="lowest">Lowest rated</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-neutral-500 absolute right-2.5 pointer-events-none" />
                  </div>

                  <div className="relative inline-flex items-center">
                    <select
                      value={modalStarFilter === null ? 'all' : String(modalStarFilter)}
                      onChange={(e) =>
                        setModalStarFilter(
                          e.target.value === 'all' ? null : Number(e.target.value)
                        )
                      }
                      aria-label="Rating filters"
                      className={`appearance-none pl-3.5 pr-7 py-1.5 rounded-full border text-xs font-medium cursor-pointer focus:outline-none ${
                        modalStarFilter !== null
                          ? 'border-[#111111] bg-[#111111] text-white'
                          : 'border-neutral-300 bg-white text-[#111111]'
                      }`}
                    >
                      <option value="all">Rating filters</option>
                      <option value="5">5 stars only</option>
                      <option value="4">4 stars only</option>
                      <option value="3">3 stars only</option>
                      <option value="2">2 stars only</option>
                      <option value="1">1 star only</option>
                    </select>
                    <ChevronDown
                      className={`w-3.5 h-3.5 absolute right-2.5 pointer-events-none ${
                        modalStarFilter !== null ? 'text-white' : 'text-neutral-500'
                      }`}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setModalPhotosOnly((p) => !p)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-medium transition-colors cursor-pointer ${
                      modalPhotosOnly
                        ? 'border-[#111111] bg-[#111111] text-white'
                        : 'border-neutral-300 bg-white text-[#111111] hover:border-neutral-500'
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Photos &amp; Videos</span>
                  </button>
                </div>

                {/* Row 2 Topic & Pakistan Pills (NO COUNTING NUMBERS) */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalBoughtAgainOnly((p) => !p)}
                    className={`px-3.5 py-1.5 rounded-full border text-xs transition-colors cursor-pointer ${
                      modalBoughtAgainOnly
                        ? 'border-[#111111] bg-[#111111] text-white font-semibold'
                        : 'border-neutral-300 bg-white text-[#222222] hover:border-neutral-500'
                    }`}
                  >
                    Bought again
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setModalTagFilter('All');
                      setModalStarFilter(null);
                      setModalColorFilter('All');
                      setModalPhotosOnly(false);
                      setModalBoughtAgainOnly(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-neutral-300 bg-white hover:border-neutral-500 text-xs text-[#222222] cursor-pointer"
                  >
                    <PakistanFlagIcon />
                    <span>Pakistan</span>
                  </button>

                  {(
                    [
                      { id: 'Practical', label: 'Practical' },
                      { id: 'Quality', label: 'Quality' },
                      { id: 'Value', label: 'Beautiful & Value' },
                    ] as const
                  ).map((topic) => {
                    const active = modalTagFilter === topic.id;
                    return (
                      <button
                        key={topic.id}
                        type="button"
                        onClick={() =>
                          setModalTagFilter((prev) => (prev === topic.id ? 'All' : topic.id))
                        }
                        className={`px-3.5 py-1.5 rounded-full border text-xs transition-colors cursor-pointer ${
                          active
                            ? 'border-[#111111] bg-[#111111] text-white font-semibold'
                            : 'border-neutral-300 bg-white text-[#222222] hover:border-neutral-500'
                        }`}
                      >
                        {topic.label}
                      </button>
                    );
                  })}

                  {product.colors &&
                    product.colors.length > 0 &&
                    product.colors.map((c) => {
                      const active = modalColorFilter === c;
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() =>
                            setModalColorFilter((prev) => (prev === c ? 'All' : c))
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs transition-colors cursor-pointer ${
                            active
                              ? 'border-[#111111] bg-[#111111] text-white font-semibold'
                              : 'border-neutral-300 bg-white text-[#222222] hover:border-neutral-500'
                          }`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-neutral-300"
                            style={{ backgroundColor: getColorHex(c) }}
                          />
                          {c}
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* Modal Review Feed */}
              {modalFilteredReviews.length === 0 ? (
                <div className="py-10 text-center space-y-2 border-t border-neutral-100">
                  <p className="text-sm font-semibold text-neutral-800">
                    No matching reviews for this filter
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setModalStarFilter(null);
                      setModalTagFilter('All');
                      setModalColorFilter('All');
                      setModalPhotosOnly(false);
                      setModalBoughtAgainOnly(false);
                    }}
                    className="px-4 py-1.5 rounded-full border border-neutral-300 text-xs font-semibold text-[#111111] cursor-pointer"
                  >
                    Clear filters
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-neutral-100 border-t border-neutral-100">
                  {modalFilteredReviews.map((rev) => {
                    const isHelpful = Boolean(helpfulVotes[rev.id]);

                    return (
                      <div key={rev.id} className="py-4 space-y-2">
                        {/* Author Line */}
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="w-7 h-7 rounded-full bg-neutral-200 text-neutral-700 font-bold text-[11px] flex items-center justify-center shrink-0">
                              {rev.author.slice(0, 1).toUpperCase()}
                            </span>
                            <span className="font-semibold text-[#111111]">{rev.author}</span>
                            <PakistanFlagIcon />
                            <span className="text-neutral-500">
                              in PK on {rev.date}
                            </span>
                          </div>

                          {canModerateReviews && rev.isLive && (
                            <button
                              type="button"
                              aria-label="Delete customer review"
                              onClick={() => void handleDeleteReview(rev.id)}
                              title="Delete customer review"
                              className="p-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>

                        {/* Black Stars */}
                        <div>
                          <BlackStars count={rev.rating} sizeClass="w-3.5 h-3.5" />
                        </div>

                        {/* Purchased Color */}
                        {rev.color && (
                          <p className="text-xs text-neutral-400">
                            Purchased:{' '}
                            {onSelectColor ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectColor(rev.color!);
                                  setIsAllReviewsOpen(false);
                                }}
                                className="hover:text-[#111111] hover:underline cursor-pointer"
                              >
                                {rev.color}
                              </button>
                            ) : (
                              rev.color
                            )}
                          </p>
                        )}

                        {/* Review Text */}
                        <p className="text-[13px] text-[#222222] leading-relaxed whitespace-pre-line">
                          {rev.comment}
                        </p>

                        {/* Uploaded Customer Photos */}
                        {rev.images.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {rev.images.map((src, imgIdx) => (
                              <button
                                key={`${rev.id}-modal-img-${imgIdx}`}
                                type="button"
                                aria-label={`View review photo ${imgIdx + 1} by ${rev.author}`}
                                onClick={() =>
                                  setLightboxState({
                                    images: rev.images,
                                    index: imgIdx,
                                    author: rev.author,
                                  })
                                }
                                className="w-24 h-24 rounded-md overflow-hidden border border-neutral-200 bg-neutral-100 cursor-zoom-in hover:opacity-90 transition-opacity"
                              >
                                <img
                                  src={src}
                                  alt=""
                                  width={96}
                                  height={96}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Temu Bottom Right Action Bar: Share | Helpful | Report */}
                        <div className="flex items-center justify-end gap-4 pt-1 text-xs text-neutral-600">
                          <button
                            type="button"
                            onClick={() => void handleShareReview(rev)}
                            className="inline-flex items-center gap-1 hover:text-[#111111] cursor-pointer"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            <span>Share</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleHelpful(rev.id)}
                            className={`inline-flex items-center gap-1 cursor-pointer transition-colors ${
                              isHelpful ? 'text-[#FB7701] font-semibold' : 'hover:text-[#111111]'
                            }`}
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                            <span>
                              {isHelpful ? 'Helpful · Marked' : 'Helpful'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => showToast('Review flagged for moderation check.')}
                            className="inline-flex items-center gap-1 hover:text-[#111111] cursor-pointer"
                          >
                            <Flag className="w-3.5 h-3.5" />
                            <span>Report</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Sticky Bottom Modal CTA to Add Customer Review & Photos */}
            <div className="px-5 py-3 border-t border-neutral-200 bg-[#FAFAFA] flex items-center justify-between gap-3 shrink-0">
              <p className="text-xs text-neutral-600 hidden sm:block">
                Bought this item? Share your review and photos.
              </p>
              <button
                type="button"
                onClick={() => {
                  setIsAllReviewsOpen(false);
                  handleOpenWriteModal();
                }}
                className="w-full sm:w-auto px-6 py-2.5 rounded-full bg-[#FB7701] hover:bg-[#e56a00] text-white text-xs font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <Camera className="w-4 h-4" />
                Write a review &amp; upload photos
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* WRITE REVIEW + PHOTO UPLOAD MODAL                                */}
      {/* ================================================================ */}
      {isWriteModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="write-review-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsWriteModalOpen(false);
          }}
        >
          <div className="w-full max-w-lg bg-white rounded-xl shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-3.5 border-b border-neutral-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={optimizeProductImageUrl(
                    gallery[resolveColorGalleryIndex(product, revColor || selectedColor)] ||
                      product.imageUrl,
                    160
                  )}
                  alt={product.title}
                  width={40}
                  height={40}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-md object-cover border border-neutral-200 shrink-0"
                />
                <div className="min-w-0">
                  <h3 id="write-review-title" className="text-sm font-bold text-[#111111]">
                    Write a Review
                  </h3>
                  <p className="text-[11px] text-neutral-500 truncate">{product.title}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsWriteModalOpen(false)}
                aria-label="Close"
                className="p-1.5 rounded-full text-neutral-500 hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitReview}
              className="p-5 space-y-4 max-h-[82vh] overflow-y-auto"
            >
              <input
                type="text"
                name="companyWebsite"
                value={revHoneypot}
                onChange={(e) => setRevHoneypot(e.target.value)}
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                className="hidden"
              />
              {reviewError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {reviewError}
                </div>
              )}

              {/* Star Rating */}
              <div className="space-y-1">
                <span id="rev-rating-label" className="block text-xs font-bold text-[#111111]">
                  Overall Rating *
                </span>
                <div role="group" aria-labelledby="rev-rating-label" className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((starVal) => {
                    const active = starVal <= (revHoverRating || revRating);
                    return (
                      <button
                        key={starVal}
                        type="button"
                        onMouseEnter={() => setRevHoverRating(starVal)}
                        onMouseLeave={() => setRevHoverRating(0)}
                        onClick={() => setRevRating(starVal)}
                        aria-label={`Rate ${starVal} stars`}
                        aria-pressed={revRating === starVal}
                        className="p-0.5 cursor-pointer"
                      >
                        <Star
                          aria-hidden="true"
                          className={`w-6 h-6 transition-colors ${
                            active
                              ? 'fill-[#FB7701] text-[#FB7701]'
                              : 'fill-neutral-200 text-neutral-200'
                          }`}
                        />
                      </button>
                    );
                  })}
                  <span className="ml-2 text-xs font-mono-num font-bold text-neutral-700">
                    {revRating}.0 / 5.0
                  </span>
                </div>
              </div>

              {/* Color Purchased */}
              {product.colors && product.colors.length > 0 && (
                <div className="space-y-1.5">
                  <span id="rev-variant-label" className="block text-xs font-bold text-[#111111]">
                    Purchased Variant
                  </span>
                  <div role="group" aria-labelledby="rev-variant-label" className="flex flex-wrap gap-2">
                    {product.colors.map((c) => {
                      const active = revColor === c;
                      return (
                        <button
                          key={c}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setRevColor(c)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs transition-colors cursor-pointer ${
                            active
                              ? 'border-[#111111] bg-[#111111] text-white font-semibold'
                              : 'border-neutral-300 bg-white text-[#222222] hover:border-neutral-500'
                          }`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-neutral-300"
                            style={{ backgroundColor: getColorHex(c) }}
                            aria-hidden="true"
                          />
                          {c}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Comment */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label htmlFor="rev-comment-input" className="block text-xs font-bold text-[#111111]">
                    Your Review *
                  </label>
                  <span className="text-[11px] font-mono-num text-neutral-400">
                    {revComment.length}/1000
                  </span>
                </div>
                <textarea
                  id="rev-comment-input"
                  rows={4}
                  required
                  minLength={5}
                  maxLength={1000}
                  value={revComment}
                  onChange={(e) => setRevComment(e.target.value)}
                  placeholder="Share product quality, size, color match, or COD delivery experience..."
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#111111]"
                />
              </div>

              {/* Photo Upload (up to 3 images) */}
              <div className="space-y-1.5">
                <label htmlFor="rev-photo-upload" className="block text-xs font-bold text-[#111111]">
                  Add Photos (Optional, up to 3)
                </label>
                <div className="flex flex-wrap items-center gap-2.5">
                  {revImages.map((imgUrl, idx) => (
                    <div
                      key={`upload-prev-${idx}`}
                      className="relative w-20 h-20 rounded-lg border border-neutral-200 overflow-hidden bg-neutral-100"
                    >
                      <img
                        src={imgUrl}
                        alt={`Upload preview ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setRevImages((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="Remove photo"
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  ))}

                  {revImages.length < 3 && (
                    <button
                      type="button"
                      disabled={uploadingPhoto}
                      onClick={() => photoInputRef.current?.click()}
                      className="w-20 h-20 rounded-lg border-2 border-dashed border-neutral-300 hover:border-[#FB7701] bg-neutral-50 flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-neutral-600 hover:text-[#FB7701] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <ImagePlus className="w-5 h-5" aria-hidden="true" />
                      <span>{uploadingPhoto ? 'Adding...' : 'Add Photo'}</span>
                    </button>
                  )}

                  <input
                    id="rev-photo-upload"
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </div>
              </div>

              {/* Name, City & Highlight Tag */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label htmlFor="rev-name-input" className="block text-xs font-bold text-[#111111] mb-1">
                    Your Name *
                  </label>
                  <input
                    id="rev-name-input"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={revName}
                    onChange={(e) => setRevName(e.target.value)}
                    placeholder="e.g. Ayesha"
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#111111]"
                  />
                </div>
                <div>
                  <label htmlFor="rev-city-select" className="block text-xs font-bold text-[#111111] mb-1">
                    City
                  </label>
                  <select
                    id="rev-city-select"
                    value={revCity}
                    onChange={(e) => setRevCity(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 bg-white text-xs focus:outline-none focus:border-[#111111]"
                  >
                    {PAKISTAN_CITIES.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="rev-tag-select" className="block text-xs font-bold text-[#111111] mb-1">
                    Highlight
                  </label>
                  <select
                    id="rev-tag-select"
                    value={revTag}
                    onChange={(e) => setRevTag(e.target.value as ReviewTag)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 bg-white text-xs focus:outline-none focus:border-[#111111]"
                  >
                    <option value="Practical">Practical</option>
                    <option value="Quality">Quality</option>
                    <option value="Value">Great Value</option>
                    <option value="General">General</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 border-t border-neutral-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsWriteModalOpen(false)}
                  className="px-4 py-2 rounded-full border border-neutral-300 text-xs font-semibold text-neutral-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReview || uploadingPhoto}
                  className="px-6 py-2 rounded-full bg-[#FB7701] hover:bg-[#e56a00] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                >
                  {submittingReview ? 'Submitting...' : 'Submit Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* CUSTOMER PHOTO LIGHTBOX                                          */}
      {/* ================================================================ */}
      {lightboxState && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Customer photo by ${lightboxState.author}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxState(null);
          }}
        >
          <button
            type="button"
            onClick={() => setLightboxState(null)}
            aria-label="Close photo preview"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          {lightboxState.images.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setLightboxState((prev) =>
                    prev
                      ? {
                          ...prev,
                          index:
                            prev.index === 0 ? prev.images.length - 1 : prev.index - 1,
                        }
                      : null
                  )
                }
                aria-label="Previous photo"
                className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setLightboxState((prev) =>
                    prev
                      ? {
                          ...prev,
                          index:
                            prev.index === prev.images.length - 1 ? 0 : prev.index + 1,
                        }
                      : null
                  )
                }
                aria-label="Next photo"
                className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}

          <div className="max-w-2xl w-full flex flex-col items-center gap-3">
            <img
              src={lightboxState.images[lightboxState.index]}
              alt={`Customer review by ${lightboxState.author}`}
              referrerPolicy="no-referrer"
              className="max-h-[78vh] w-auto rounded-lg object-contain bg-black"
            />
            <p className="text-xs text-white/80">
              Photo by {lightboxState.author}
            </p>
          </div>
        </div>
      )}
    </section>
  );
};
