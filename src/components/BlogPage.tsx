import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import { BLOG_CATEGORIES, BLOG_POSTS, BlogCategory, BlogPost } from '../data/editorialContent';
import { DEFAULT_STORE_CONFIG, StoreConfig } from '../types';
import { getPublicShareOrigin } from '../utils/whatsapp';
import { WhatsAppIcon } from './WhatsAppIcon';

interface BlogPageProps {
  storeConfig?: StoreConfig;
  initialPostSlug?: string;
  onBackToStore: () => void;
  onShopCategory: (categoryName: string) => void;
  onOpenContact: () => void;
  onActivePostChange?: (post: { slug: string; title: string; excerpt: string } | null) => void;
  onOpenPost?: (slug: string) => void;
  onClosePost?: () => void;
}

export const BlogPage: React.FC<BlogPageProps> = ({
  storeConfig = DEFAULT_STORE_CONFIG,
  initialPostSlug = '',
  onBackToStore,
  onShopCategory,
  onOpenContact,
  onActivePostChange,
  onOpenPost,
  onClosePost,
}) => {
  const brand = (storeConfig.brandName || 'Zenova Mart').trim();
  const [selectedCategory, setSelectedCategory] = useState<'All' | BlogCategory>('All');
  const [query, setQuery] = useState('');
  const [activePostSlug, setActivePostSlug] = useState<string>(initialPostSlug);
  const [copiedSlug, setCopiedSlug] = useState(false);

  useEffect(() => {
    setActivePostSlug(initialPostSlug);
  }, [initialPostSlug]);

  const filteredPosts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return BLOG_POSTS.filter((post) => {
      const catMatch = selectedCategory === 'All' || post.category === selectedCategory;
      const textMatch =
        !q ||
        post.title.toLowerCase().includes(q) ||
        post.excerpt.toLowerCase().includes(q) ||
        post.category.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [selectedCategory, query]);

  const activePost: BlogPost | undefined = useMemo(
    () => BLOG_POSTS.find((p) => p.slug === activePostSlug),
    [activePostSlug]
  );

  useEffect(() => {
    onActivePostChange?.(
      activePost
        ? { slug: activePost.slug, title: activePost.title, excerpt: activePost.excerpt }
        : null
    );
  }, [activePost, onActivePostChange]);

  const openArticle = (slug: string) => {
    if (activePostSlug === slug) return;
    setActivePostSlug(slug);
    if (onOpenPost) {
      onOpenPost(slug);
      return;
    }
    try {
      const url = new URL(window.location.href);
      url.pathname = '/blog';
      url.searchParams.set('post', slug);
      window.history.pushState({ zmBlogArticle: true }, '', url.pathname + url.search);
    } catch {
      // ignore history errors
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeArticle = () => {
    setActivePostSlug('');
    if (onClosePost) {
      onClosePost();
      return;
    }
    try {
      if (
        window.history.state &&
        typeof window.history.state === 'object' &&
        (window.history.state as { zmBlogArticle?: boolean }).zmBlogArticle
      ) {
        window.history.back();
      } else {
        window.history.replaceState(null, '', '/blog');
      }
    } catch {
      // ignore history errors
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCopyArticleLink = async (post: BlogPost) => {
    try {
      const origin = getPublicShareOrigin();
      const shareUrl = `${origin}/blog?post=${encodeURIComponent(post.slug)}`;
      await navigator.clipboard?.writeText(shareUrl);
      setCopiedSlug(true);
      window.setTimeout(() => setCopiedSlug(false), 1800);
    } catch {
      setCopiedSlug(false);
    }
  };

  const buildWhatsAppShareUrl = (post: BlogPost) => {
    const origin = getPublicShareOrigin();
    const shareUrl = `${origin}/blog?post=${encodeURIComponent(post.slug)}`;
    return `https://wa.me/?text=${encodeURIComponent(`${post.title} — ${brand} Blog\n${shareUrl}`)}`;
  };

  return (
    <main className="flex-1 bg-[#F6F6F6]">
      {/* Breadcrumb Bar */}
      <div className="bg-white border-b border-neutral-200">
        <div className="max-w-[1440px] mx-auto px-4 py-3 flex items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 text-neutral-500 min-w-0">
            <button
              type="button"
              onClick={onBackToStore}
              className="hover:text-[#FB7701] font-medium cursor-pointer shrink-0"
            >
              Home
            </button>
            <span>/</span>
            <button
              type="button"
              onClick={closeArticle}
              className={`cursor-pointer shrink-0 ${
                activePost ? 'hover:text-[#FB7701] font-medium' : 'font-semibold text-neutral-900'
              }`}
            >
              Blog
            </button>
            {activePost && (
              <>
                <span>/</span>
                <span className="font-semibold text-neutral-900 truncate">{activePost.title}</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={activePost ? closeArticle : onBackToStore}
            className="inline-flex items-center gap-1.5 font-semibold text-neutral-800 hover:text-[#FB7701] cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {activePost ? 'All Articles' : 'Back to Storefront'}
          </button>
        </div>
      </div>

      {activePost ? (
        /* Full Article Reader View */
        <article className="max-w-4xl mx-auto px-4 py-8 sm:py-10 space-y-6">
          <div className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
            <div className="h-56 sm:h-72 bg-neutral-100 overflow-hidden">
              <img
                src={activePost.coverImage}
                alt={activePost.title}
                loading="eager"
                decoding="async"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="p-6 sm:p-8 space-y-6">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                  <span className="font-semibold text-[#C94500]">{activePost.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activePost.publishedAt}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activePost.readTime}</span>
                  <span aria-hidden="true">·</span>
                  <span>By {activePost.author}</span>
                </div>

                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-neutral-950 tracking-tight text-balance">
                  {activePost.title}
                </h1>

                <p className="text-sm sm:text-base text-neutral-600 leading-relaxed">
                  {activePost.excerpt}
                </p>
              </div>

              {/* Key Takeaways */}
              <div className="border-y border-neutral-200 py-5 space-y-2.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-700">
                  Key Takeaways
                </h2>
                <ul className="space-y-2 text-sm text-neutral-700">
                  {activePost.keyTakeaways.map((point, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="font-mono-num text-xs font-bold text-[#FB7701] pt-0.5 shrink-0">
                        0{idx + 1}.
                      </span>
                      <span className="leading-relaxed">{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Article Sections */}
              <div className="space-y-6">
                {activePost.sections.map((section) => (
                  <section key={section.heading} className="space-y-2.5">
                    <h2 className="text-lg sm:text-xl font-bold text-neutral-900">
                      {section.heading}
                    </h2>
                    {section.paragraphs.map((para, pIdx) => (
                      <p
                        key={pIdx}
                        className="text-sm sm:text-[15px] text-neutral-700 leading-relaxed max-w-[70ch]"
                      >
                        {para}
                      </p>
                    ))}
                  </section>
                ))}
              </div>

              {/* Actions Footer */}
              <div className="pt-5 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyArticleLink(activePost)}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg border border-neutral-300 hover:border-neutral-900 text-xs font-semibold text-neutral-800 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedSlug ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        Link Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy Article Link
                      </>
                    )}
                  </button>
                  <a
                    href={buildWhatsAppShareUrl(activePost)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#25D366] hover:bg-[#1EBE5D] text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <WhatsAppIcon className="w-4 h-4" />
                    Share on WhatsApp
                  </a>
                </div>

                {activePost.shopCategory && (
                  <button
                    type="button"
                    onClick={() => onShopCategory(activePost.shopCategory!)}
                    className="min-h-[42px] px-5 py-2 rounded-full bg-[#FB7701] hover:bg-[#e56a00] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    Shop {activePost.shopCategory}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Related Next Articles */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-neutral-900">More From the {brand} Blog</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {BLOG_POSTS.filter((p) => p.slug !== activePost.slug)
                .slice(0, 2)
                .map((post) => (
                  <button
                    key={post.slug}
                    type="button"
                    onClick={() => openArticle(post.slug)}
                    className="bg-white border border-neutral-200 hover:border-neutral-900 rounded-xl p-4 text-left space-y-1.5 transition-colors cursor-pointer"
                  >
                    <p className="text-xs text-neutral-500">
                      {post.category} · {post.readTime}
                    </p>
                    <p className="text-sm font-bold text-neutral-900 line-clamp-2">{post.title}</p>
                  </button>
                ))}
            </div>
          </div>
        </article>
      ) : (
        /* Blog Directory View */
        <>
          {/* Header Banner */}
          <section className="bg-white border-b border-neutral-200">
            <div className="max-w-[1440px] mx-auto px-4 py-8 sm:py-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <p className="text-xs font-semibold text-[#C94500] inline-flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" />
                  {brand} Journal &amp; Buying Guides
                </p>
                <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-neutral-950 tracking-tight text-balance">
                  Smart shopping tips, home setup guides &amp; COD insights.
                </h1>
                <p className="text-sm text-neutral-600 leading-relaxed">
                  Practical guides crafted for shoppers across Pakistan—covering parcel
                  verification, budget space organization, electronics care, and everyday living.
                </p>
              </div>

              <div className="w-full lg:w-80">
                <div className="relative flex items-center">
                  <Search className="w-4 h-4 text-neutral-400 absolute left-3" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search articles..."
                    aria-label="Search blog articles"
                    className="w-full h-10 pl-9 pr-9 rounded-lg border border-neutral-300 bg-white text-xs text-neutral-900 focus:outline-none focus:border-[#FB7701]"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Clear blog search"
                      className="absolute right-2.5 text-neutral-400 hover:text-neutral-800 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>

          <div className="max-w-[1440px] mx-auto px-4 py-8 space-y-6">
            {/* Category Filter Tabs */}
            <div className="flex flex-wrap items-center gap-1.5">
              {BLOG_CATEGORIES.map((cat) => {
                const isActive = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#111111] text-white'
                        : 'bg-white border border-neutral-200 text-neutral-700 hover:border-neutral-900'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {filteredPosts.length === 0 ? (
              <div className="bg-white border border-neutral-200 rounded-2xl p-10 text-center space-y-3">
                <p className="text-sm font-bold text-neutral-900">No articles match your search.</p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('All');
                    setQuery('');
                  }}
                  className="px-4 py-2 rounded-full bg-[#FB7701] text-white text-xs font-bold cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredPosts.map((post) => (
                  <article
                    key={post.slug}
                    className="bg-white border border-neutral-200 rounded-xl overflow-hidden flex flex-col justify-between hover:border-neutral-900 transition-colors"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => openArticle(post.slug)}
                        className="block w-full h-48 bg-neutral-100 overflow-hidden cursor-pointer"
                      >
                        <img
                          src={post.coverImage}
                          alt={post.title}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                        />
                      </button>

                      <div className="p-5 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
                          <span className="font-semibold text-[#C94500]">{post.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{post.publishedAt}</span>
                          <span aria-hidden="true">·</span>
                          <span>{post.readTime}</span>
                        </div>

                        <h2 className="text-base font-bold text-neutral-950 leading-snug">
                          <button
                            type="button"
                            onClick={() => openArticle(post.slug)}
                            className="text-left hover:text-[#FB7701] transition-colors cursor-pointer"
                          >
                            {post.title}
                          </button>
                        </h2>

                        <p className="text-xs text-neutral-600 leading-relaxed line-clamp-3">
                          {post.excerpt}
                        </p>
                      </div>
                    </div>

                    <div className="px-5 pb-5 pt-2 flex items-center justify-between gap-2 border-t border-neutral-100">
                      <span className="text-[11px] text-neutral-500">{post.author}</span>
                      <button
                        type="button"
                        onClick={() => openArticle(post.slug)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-neutral-900 hover:text-[#FB7701] cursor-pointer"
                      >
                        Read Article
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {/* Editorial Footer Prompt */}
            <div className="bg-white border border-neutral-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-neutral-900">
                  Have a product question or bulk order request?
                </p>
                <p className="text-xs text-neutral-600">
                  Message our support desk anytime for product recommendations or COD guidance.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenContact}
                className="min-h-[42px] px-5 py-2 rounded-full bg-[#111111] hover:bg-[#FB7701] text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
              >
                Ask Customer Care
              </button>
            </div>
          </div>
        </>
      )}
    </main>
  );
};
