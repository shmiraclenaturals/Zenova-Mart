import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  EyeOff,
  Flag,
  Loader2,
  MessageSquareText,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  removeProductReview,
  updateProductReviewStatus,
} from '../../services/firestoreService';
import { Product, ProductReview, ReviewStatus } from '../../types';

interface ReviewModerationTabProps {
  reviews: ProductReview[];
  products: Product[];
  loadError?: string;
  onNotify: (msg: string) => void;
}

const STATUS_BADGES: Record<ReviewStatus, string> = {
  Approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Pending: 'bg-blue-50 text-blue-800 border-blue-200',
  Hidden: 'bg-neutral-100 text-neutral-700 border-neutral-300',
  Flagged: 'bg-red-50 text-red-800 border-red-200',
};

function formatDate(ts: unknown): string {
  if (!ts) return '—';
  let ms = 0;
  if (typeof ts === 'number') ms = ts;
  else if (typeof ts === 'object') {
    const rec = ts as { toMillis?: () => number; seconds?: number };
    if (typeof rec.toMillis === 'function') ms = rec.toMillis();
    else if (typeof rec.seconds === 'number') ms = rec.seconds * 1000;
  }
  if (!ms) return '—';
  return new Date(ms).toLocaleDateString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getEffectiveStatus(review: ProductReview): ReviewStatus {
  return review.status || 'Approved';
}

export const ReviewModerationTab: React.FC<ReviewModerationTabProps> = ({
  reviews,
  products,
  loadError = '',
  onNotify,
}) => {
  const [statusFilter, setStatusFilter] = useState<'All' | ReviewStatus>('All');
  const [ratingFilter, setRatingFilter] = useState<'All' | '5' | '4' | '3' | 'low'>('All');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ProductReview | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState('');

  const productTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) {
      map.set(p.id, p.title);
    }
    return map;
  }, [products]);

  const counts = useMemo(() => {
    const tally = { All: reviews.length, Approved: 0, Pending: 0, Hidden: 0, Flagged: 0 };
    for (const r of reviews) {
      tally[getEffectiveStatus(r)] += 1;
    }
    return tally;
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reviews.filter((r) => {
      const st = getEffectiveStatus(r);
      if (statusFilter !== 'All' && st !== statusFilter) return false;
      if (ratingFilter === '5' && r.rating !== 5) return false;
      if (ratingFilter === '4' && r.rating !== 4) return false;
      if (ratingFilter === '3' && r.rating !== 3) return false;
      if (ratingFilter === 'low' && r.rating > 2) return false;
      if (q) {
        const prodTitle = (productTitleMap.get(r.productId) || '').toLowerCase();
        const hay = `${r.authorName} ${r.comment} ${r.headline || ''} ${r.productId} ${prodTitle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [reviews, statusFilter, ratingFilter, search, productTitleMap]);

  const handleStatusChange = async (review: ProductReview, nextStatus: ReviewStatus) => {
    setBusyId(review.id);
    setActionError('');
    try {
      await updateProductReviewStatus(review.id, nextStatus);
      onNotify(`Review by ${review.authorName} marked ${nextStatus}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update review status.';
      setActionError(msg);
      onNotify(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    setActionError('');
    try {
      await removeProductReview(pendingDelete.id);
      onNotify(`Review by ${pendingDelete.authorName} permanently deleted.`);
      setPendingDelete(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete review.';
      setActionError(msg);
      onNotify(msg);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section aria-label="Review moderation management" className="space-y-3">
      {/* Header & Summary */}
      <div className="bg-white border border-neutral-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-neutral-900 flex items-center gap-2">
              <MessageSquareText className="w-4 h-4 text-[#C94500]" />
              Review Moderation
            </h2>
            <p className="text-[11.5px] text-neutral-600">
              Approve genuine customer feedback, hide spam or flagged reviews from the storefront, or permanently delete them.
            </p>
          </div>
          <span className="text-[11px] font-mono-num font-bold text-neutral-700 bg-neutral-100 border border-neutral-200 px-2.5 py-1 rounded-full">
            {filteredReviews.length}/{reviews.length} reviews
          </span>
        </div>

        {/* Status Filter Pills */}
        <div
          role="tablist"
          aria-label="Filter reviews by moderation status"
          className="flex flex-wrap items-center gap-1.5"
        >
          {(['All', 'Flagged', 'Pending', 'Approved', 'Hidden'] as const).map((pill) => {
            const active = statusFilter === pill;
            return (
              <button
                key={pill}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(pill)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#111111] text-white'
                    : pill === 'Flagged' && counts.Flagged > 0
                    ? 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
                    : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                }`}
              >
                {pill} ({counts[pill]})
              </button>
            );
          })}
        </div>

        {/* Search & Rating Filter */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer name, comment, or product..."
              aria-label="Search reviews"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#FB7701]"
            />
          </div>
          <select
            aria-label="Filter reviews by rating"
            value={ratingFilter}
            onChange={(e) => setRatingFilter(e.target.value as typeof ratingFilter)}
            className="px-3 py-2 rounded-lg border border-neutral-300 bg-white text-xs font-semibold focus:outline-none focus:border-[#FB7701]"
          >
            <option value="All">All Ratings</option>
            <option value="5">5 Stars</option>
            <option value="4">4 Stars</option>
            <option value="3">3 Stars</option>
            <option value="low">1–2 Stars (Low)</option>
          </select>
        </div>

        {(loadError || actionError) && (
          <p
            role="alert"
            className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5 font-medium"
          >
            {loadError || actionError}
          </p>
        )}
      </div>

      {/* Dynamic Table / Cards */}
      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        {filteredReviews.length === 0 ? (
          <div className="p-10 text-center space-y-2 text-xs text-neutral-500">
            <MessageSquareText className="w-9 h-9 text-neutral-300 mx-auto" />
            <p className="font-bold text-neutral-800">No customer reviews match this filter</p>
            <p>Live reviews submitted on product pages appear here automatically.</p>
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-neutral-200">
              {filteredReviews.map((rev) => {
                const st = getEffectiveStatus(rev);
                const busy = busyId === rev.id;
                const prodTitle = productTitleMap.get(rev.productId) || rev.productId;
                return (
                  <article key={rev.id} className="p-4 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-extrabold text-neutral-900">{rev.authorName}</p>
                        <p className="text-[11px] text-neutral-500 truncate max-w-[200px]">
                          {prodTitle}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10.5px] font-bold ${STATUS_BADGES[st]}`}
                      >
                        {st}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-0.5 font-bold text-amber-600">
                        <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                        {rev.rating}/5
                      </span>
                      <span className="text-neutral-400">·</span>
                      <span className="text-[11px] text-neutral-500">{formatDate(rev.createdAt)}</span>
                      {rev.isVerifiedBuyer && (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                          Verified
                        </span>
                      )}
                    </div>

                    <p className="text-neutral-800 leading-snug bg-neutral-50 p-2.5 rounded-lg border border-neutral-100">
                      {rev.headline && <strong className="block mb-0.5">{rev.headline}</strong>}
                      {rev.comment}
                    </p>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        disabled={busy || st === 'Approved'}
                        onClick={() => void handleStatusChange(rev, 'Approved')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold disabled:opacity-45 cursor-pointer"
                      >
                        {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busy || st === 'Hidden'}
                        onClick={() => void handleStatusChange(rev, 'Hidden')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-neutral-100 border border-neutral-300 text-neutral-800 text-[11px] font-bold disabled:opacity-45 cursor-pointer"
                      >
                        <EyeOff className="w-3 h-3" />
                        Hide
                      </button>
                      <button
                        type="button"
                        disabled={busy || st === 'Flagged'}
                        onClick={() => void handleStatusChange(rev, 'Flagged')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold disabled:opacity-45 cursor-pointer"
                      >
                        <Flag className="w-3 h-3" />
                        Flag
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setActionError('');
                          setPendingDelete(rev);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[11px] font-bold ml-auto cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Delete
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-700">
                    <th className="py-3 px-4 font-bold">Customer &amp; Product</th>
                    <th className="py-3 px-3 font-bold">Rating</th>
                    <th className="py-3 px-4 font-bold">Comment</th>
                    <th className="py-3 px-3 font-bold whitespace-nowrap">Date</th>
                    <th className="py-3 px-3 font-bold">Status</th>
                    <th className="py-3 px-4 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filteredReviews.map((rev) => {
                    const st = getEffectiveStatus(rev);
                    const busy = busyId === rev.id;
                    const prodTitle = productTitleMap.get(rev.productId) || rev.productId;
                    return (
                      <tr key={rev.id} className="hover:bg-neutral-50/70 align-top">
                        <td className="py-3 px-4 max-w-[200px]">
                          <p className="font-bold text-neutral-900 flex items-center gap-1.5">
                            <span>{rev.authorName}</span>
                            {rev.isVerifiedBuyer && (
                              <span className="text-[9.5px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1 rounded">
                                Verified
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-neutral-500 truncate mt-0.5" title={prodTitle}>
                            {prodTitle}
                          </p>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 font-bold text-neutral-900">
                            <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                            {rev.rating}/5
                          </span>
                        </td>
                        <td className="py-3 px-4 max-w-md">
                          {rev.headline && (
                            <p className="font-bold text-neutral-900 mb-0.5">{rev.headline}</p>
                          )}
                          <p className="text-neutral-700 leading-snug line-clamp-3">{rev.comment}</p>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-[11px] text-neutral-600 font-mono-num">
                          {formatDate(rev.createdAt)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full border text-[10.5px] font-bold ${STATUS_BADGES[st]}`}
                          >
                            {st}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={busy || st === 'Approved'}
                              onClick={() => void handleStatusChange(rev, 'Approved')}
                              title="Approve & show publicly"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                            >
                              {busy ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3 h-3" />
                              )}
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={busy || st === 'Hidden'}
                              onClick={() => void handleStatusChange(rev, 'Hidden')}
                              title="Hide from storefront"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 text-neutral-800 text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                            >
                              <EyeOff className="w-3 h-3" />
                              Hide
                            </button>
                            <button
                              type="button"
                              disabled={busy || st === 'Flagged'}
                              onClick={() => void handleStatusChange(rev, 'Flagged')}
                              title="Flag for attention"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                            >
                              <Flag className="w-3 h-3" />
                              Flag
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setActionError('');
                                setPendingDelete(rev);
                              }}
                              title="Permanently delete review"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-[11px] font-bold cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Permanent Deletion Confirmation Modal */}
      {pendingDelete && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-review-title"
          aria-describedby="delete-review-desc"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            if (!deleting) setPendingDelete(null);
          }}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-neutral-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
              <h3
                id="delete-review-title"
                className="text-sm font-extrabold text-neutral-900 flex items-center gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-red-600" />
                Delete Review Permanently?
              </h3>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
                aria-label="Cancel deletion"
                className="p-1 rounded-full hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div id="delete-review-desc" className="p-5 space-y-3 text-xs text-neutral-700">
              <p>
                This will permanently remove the review by{' '}
                <strong className="text-neutral-900">{pendingDelete.authorName}</strong> (
                {pendingDelete.rating}/5 stars). This action cannot be undone.
              </p>
              <blockquote className="p-3 rounded-lg bg-neutral-50 border border-neutral-200 text-neutral-800 italic">
                &ldquo;{pendingDelete.comment.slice(0, 220)}
                {pendingDelete.comment.length > 220 ? '…' : ''}&rdquo;
              </blockquote>
            </div>
            <div className="px-5 py-3 bg-neutral-50 border-t border-neutral-200 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
                className="px-4 py-2 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-100 text-xs font-bold text-neutral-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {deleting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Permanently
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
