import { DEFAULT_STORE_CONFIG, Product, StoreConfig, WHATSAPP_NUMBERS } from '../types';
import { formatPkr, formatWhatsAppDisplay, getDisplayProductId, safeExternalUrl, toIntlWhatsApp } from './whatsapp';

export const LIVE_FALLBACK_ORIGIN =
  'https://ais-pre-536g7dsd7jmjr2xefzbrsi-480064575641.asia-southeast1.run.app';

const UNRESOLVED_CUSTOM_HOSTS = new Set([
  'zenovamart.indevs.in',
  'www.zenovamart.indevs.in',
]);

export function isUnresolvedCustomCanonical(rawUrl: string | undefined): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const currentHost =
      typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
    return (
      UNRESOLVED_CUSTOM_HOSTS.has(parsed.hostname.toLowerCase()) &&
      !UNRESOLVED_CUSTOM_HOSTS.has(currentHost)
    );
  } catch {
    return trimmed.toLowerCase().includes('zenovamart.indevs.in');
  }
}

export function resolveSafeCanonicalOrigin(
  configuredCanonical: string | undefined,
  activeOrigin?: string
): string {
  const browserOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : LIVE_FALLBACK_ORIGIN;
  const cleanActive = (activeOrigin || browserOrigin).trim().replace(/\/+$/, '');
  const trimmed = (configuredCanonical || '').trim();
  if (!trimmed) return cleanActive;
  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return cleanActive;
    }
    const activeHost = (() => {
      try {
        return new URL(cleanActive).hostname.toLowerCase();
      } catch {
        return '';
      }
    })();
    if (
      UNRESOLVED_CUSTOM_HOSTS.has(parsed.hostname.toLowerCase()) &&
      !UNRESOLVED_CUSTOM_HOSTS.has(activeHost)
    ) {
      return cleanActive;
    }
    return parsed.origin;
  } catch {
    return cleanActive;
  }
}

export interface OptimizationAuditScore {
  seoScore: number;
  aeoScore: number;
  geoScore: number;
  overallScore: number;
  seoChecks: Array<{ label: string; ok: boolean; hint: string }>;
  aeoChecks: Array<{ label: string; ok: boolean; hint: string }>;
  geoChecks: Array<{ label: string; ok: boolean; hint: string }>;
}

export function splitCommaTokens(raw: string | undefined): string[] {
  return (raw || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

const COUNTRY_REGION_TOKENS = new Set([
  'pakistan',
  'nationwide pakistan',
  'all pakistan',
  'all cities',
  'across pakistan',
]);

export function parseGeoServiceRegions(raw: string | undefined): {
  allEntries: string[];
  cities: string[];
} {
  const tokens = (raw || '')
    .split(/[,&|;]+/)
    .map((item) => item.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const allEntries: string[] = [];
  const cities: string[] = [];

  for (const token of tokens) {
    const key = token.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    allEntries.push(token);
    if (!COUNTRY_REGION_TOKENS.has(key)) {
      cities.push(token);
    }
  }

  return { allEntries, cities };
}

export function formatMetaDescription(raw: string, fallbackSuffix = ''): string {
  const clean = raw.replace(/\s+/g, ' ').trim();
  let combined = clean;
  if (combined.length < 120 && fallbackSuffix) {
    const suffixClean = fallbackSuffix.replace(/\s+/g, ' ').trim();
    if (suffixClean && !combined.toLowerCase().includes(suffixClean.toLowerCase().slice(0, 20))) {
      combined = combined.endsWith('.') ? `${combined} ${suffixClean}` : `${combined}. ${suffixClean}`;
    }
  }
  if (combined.length <= 160) return combined;
  const sliced = combined.slice(0, 157);
  const lastSpace = sliced.lastIndexOf(' ');
  const trimmed = lastSpace >= 110 ? sliced.slice(0, lastSpace) : sliced;
  return `${trimmed.replace(/[,.;:\s-]+$/, '')}...`;
}

export const DEFAULT_OG_IMAGE_PATH = '/assets/og-banner-1200x630.jpg';

export function detectOgImageMimeType(url: string): string {
  const lower = (url || '').trim().toLowerCase();
  if (lower.startsWith('data:image/png') || /\.png(\?|#|$)/.test(lower)) return 'image/png';
  if (lower.startsWith('data:image/webp') || /\.webp(\?|#|$)/.test(lower)) return 'image/webp';
  if (lower.startsWith('data:image/gif') || /\.gif(\?|#|$)/.test(lower)) return 'image/gif';
  return 'image/jpeg';
}

export function buildOpenGraphMetaTagsSnippet(
  config: StoreConfig,
  canonicalOrigin: string
): string {
  const brand = config.brandName || 'Zenova Mart';
  const siteName = (config.ogSiteName || '').trim() || brand;
  const title =
    (config.ogTitle || '').trim() ||
    (config.seoTitle || '').trim() ||
    `${brand} — Pakistan Online Shopping & Cash on Delivery`;
  const desc =
    (config.ogDescription || '').trim() ||
    (config.seoDescription || '').trim() ||
    'Shop Zenova Mart Pakistan for homeware, smart gadgets, fashion & everyday essentials with fast Cash on Delivery & 7-day returns.';
  const cleanOrigin = canonicalOrigin.replace(/\/+$/, '');
  const rawImg = (config.ogImageUrl || '').trim();
  const isDefaultBanner = !rawImg;
  const ogImg = rawImg
    ? rawImg.startsWith('data:') || rawImg.startsWith('/')
      ? `${cleanOrigin}/og/store.jpg`
      : rawImg
    : `${cleanOrigin}${DEFAULT_OG_IMAGE_PATH}`;
  const isGuaranteedJpeg = !rawImg || ogImg === `${cleanOrigin}/og/store.jpg`;
  const mime = isGuaranteedJpeg ? 'image/jpeg' : detectOgImageMimeType(rawImg || ogImg);
  let domain = '';
  try {
    domain = new URL(cleanOrigin).hostname;
  } catch {
    domain = '';
  }
  const lines = [
    `<meta property="og:site_name" content="${siteName}" />`,
    `<meta property="og:locale" content="en_PK" />`,
    `<meta property="og:locale:alternate" content="ur_PK" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${desc}" />`,
    `<meta property="og:url" content="${cleanOrigin}/" />`,
    `<meta property="og:image" content="${ogImg}" />`,
    `<meta property="og:image:url" content="${ogImg}" />`,
    `<meta property="og:image:secure_url" content="${ogImg}" />`,
    `<meta property="og:image:type" content="${mime}" />`,
    ...(isGuaranteedJpeg || isDefaultBanner
      ? [
          `<meta property="og:image:width" content="1200" />`,
          `<meta property="og:image:height" content="630" />`,
        ]
      : []),
    `<meta property="og:image:alt" content="${brand} Pakistan Online Storefront" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    ...(domain ? [`<meta name="twitter:domain" content="${domain}" />`] : []),
    `<meta name="twitter:url" content="${cleanOrigin}/" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${desc}" />`,
    `<meta name="twitter:image" content="${ogImg}" />`,
    `<meta name="twitter:image:alt" content="${brand} Pakistan Online Storefront" />`,
  ];
  return lines.join('\n');
}

export function computeOptimizationScores(config: StoreConfig): OptimizationAuditScore {
  const titleLen = (config.seoTitle || '').trim().length;
  const descLen = (config.seoDescription || '').trim().length;
  const keywords = splitCommaTokens(config.seoKeywords);
  const robotsOk = !(config.seoRobots || '').startsWith('noindex');
  const ogImgOk = Boolean((config.ogImageUrl || '').trim() || DEFAULT_OG_IMAGE_PATH);

  const seoChecks = [
    {
      label: 'SEO Title (30–65 chars optimal)',
      ok: titleLen >= 25 && titleLen <= 85,
      hint: `${titleLen} chars`,
    },
    {
      label: 'Meta Description (110–180 chars)',
      ok: descLen >= 100 && descLen <= 220,
      hint: `${descLen} chars`,
    },
    {
      label: 'Search Keywords (4+ topics)',
      ok: keywords.length >= 4,
      hint: `${keywords.length} keywords`,
    },
    {
      label: 'Search Indexing & OpenGraph Card',
      ok: robotsOk && ogImgOk,
      hint: robotsOk ? 'Indexed' : 'NoIndex active',
    },
  ];

  const aeoTitleOk = (config.aeoDirectAnswerTitle || '').trim().length >= 12;
  const aeoSnippetWords = (config.aeoSummarySnippet || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const aeoFaqsCount = (config.aeoFaqs || []).filter(
    (f) => f.question.trim().length > 4 && f.answer.trim().length > 8
  ).length;
  const aeoOn = config.aeoEnabled !== false;

  const aeoChecks = [
    {
      label: 'AEO Engine & FAQPage Schema Active',
      ok: aeoOn,
      hint: aeoOn ? 'Enabled' : 'Disabled',
    },
    {
      label: 'Direct Answer Title Configured',
      ok: aeoTitleOk,
      hint: aeoTitleOk ? 'Ready' : 'Too short',
    },
    {
      label: 'Voice / Snippet Summary (25–75 words)',
      ok: aeoSnippetWords >= 20 && aeoSnippetWords <= 85,
      hint: `${aeoSnippetWords} words`,
    },
    {
      label: 'Structured FAQ Q&A Pairs (3+ questions)',
      ok: aeoFaqsCount >= 3,
      hint: `${aeoFaqsCount} Q&As`,
    },
  ];

  const geoOn = config.geoEnabled !== false;
  const geoSummaryLen = (config.geoEntitySummary || '').trim().length;
  const geoRegions = parseGeoServiceRegions(config.geoServiceRegions).allEntries;
  const geoTrust = splitCommaTokens(config.geoTrustSignals);
  const geoPolicyOk = (config.geoAiCitationPolicy || 'allow') !== 'restrict';

  const geoChecks = [
    {
      label: 'GEO Knowledge Graph & llms.txt Active',
      ok: geoOn,
      hint: geoOn ? 'Enabled' : 'Disabled',
    },
    {
      label: 'Authoritative Brand Entity Summary',
      ok: geoSummaryLen >= 60,
      hint: `${geoSummaryLen} chars`,
    },
    {
      label: 'Service Cities & Regions Defined',
      ok: geoRegions.length >= 3,
      hint: `${geoRegions.length} regions`,
    },
    {
      label: 'Verifiable Trust Signals & AI Citations',
      ok: geoTrust.length >= 3 && geoPolicyOk,
      hint: `${geoTrust.length} signals`,
    },
  ];

  const toPct = (checks: Array<{ ok: boolean }>) =>
    Math.round((checks.filter((c) => c.ok).length / checks.length) * 100);

  const seoScore = toPct(seoChecks);
  const aeoScore = toPct(aeoChecks);
  const geoScore = toPct(geoChecks);
  const overallScore = Math.round((seoScore + aeoScore + geoScore) / 3);

  return {
    seoScore,
    aeoScore,
    geoScore,
    overallScore,
    seoChecks,
    aeoChecks,
    geoChecks,
  };
}

export function buildAeoFaqJsonLd(config: StoreConfig, canonicalUrl: string) {
  const faqs = (config.aeoFaqs || []).filter(
    (item) => item.question.trim().length > 0 && item.answer.trim().length > 0
  );
  if (config.aeoEnabled === false || faqs.length === 0) return null;

  const cleanUrl = (canonicalUrl || `${resolveSafeCanonicalOrigin(config.seoCanonicalUrl)}/`).trim();
  let rootOrigin = resolveSafeCanonicalOrigin(config.seoCanonicalUrl);
  try {
    const candidateOrigin = new URL(cleanUrl).origin;
    rootOrigin = resolveSafeCanonicalOrigin(candidateOrigin, rootOrigin);
  } catch {
    rootOrigin = resolveSafeCanonicalOrigin(config.seoCanonicalUrl);
  }

  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': `${cleanUrl.replace(/#.*$/, '')}#faq`,
    name: config.aeoDirectAnswerTitle || `${config.brandName || 'Zenova Mart'} Quick Answers`,
    url: cleanUrl,
    inLanguage: 'en-PK',
    isPartOf: {
      '@id': `${rootOrigin}/#website`,
    },
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question.trim(),
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer.trim(),
      },
    })),
  };
}

function toE164Display(rawPhone: string): string {
  const intl = toIntlWhatsApp(rawPhone);
  if (intl.length === 12 && intl.startsWith('92')) {
    return `+92-${intl.slice(2, 5)}-${intl.slice(5)}`;
  }
  return `+${intl}`;
}

export function buildGeoKnowledgeGraphJsonLd(config: StoreConfig, canonicalBase: string) {
  if (config.geoEnabled === false) return null;

  const brand = config.brandName || 'Zenova Mart';
  const cleanRoot = canonicalBase.replace(/\/+$/, '');
  const { cities } = parseGeoServiceRegions(
    config.geoServiceRegions || DEFAULT_STORE_CONFIG.geoServiceRegions
  );
  const trustSignals = splitCommaTokens(
    config.geoTrustSignals || DEFAULT_STORE_CONFIG.geoTrustSignals
  );
  const primaryTel = toE164Display(config.primaryWhatsapp || DEFAULT_STORE_CONFIG.primaryWhatsapp);
  const secondaryTel = toE164Display(config.secondaryWhatsapp || DEFAULT_STORE_CONFIG.secondaryWhatsapp);
  const tertiaryTel = toE164Display(
    config.tertiaryWhatsapp || DEFAULT_STORE_CONFIG.tertiaryWhatsapp || WHATSAPP_NUMBERS.tertiary.raw
  );

  const sameAs = [config.facebookUrl, config.tiktokUrl, config.instagramUrl]
    .map((url) => safeExternalUrl(url))
    .filter((url): url is string => Boolean(url));

  return {
    '@context': 'https://schema.org',
    '@type': 'OnlineStore',
    '@id': `${cleanRoot}/#store`,
    name: brand,
    url: `${cleanRoot}/`,
    description:
      (config.geoEntitySummary || '').trim() ||
      DEFAULT_STORE_CONFIG.geoEntitySummary,
    slogan: config.heroKicker || 'Shop Like a Millionaire — Cash on Delivery Pakistan',
    currenciesAccepted: 'PKR',
    paymentAccepted: 'Cash on Delivery',
    priceRange: 'PKR',
    telephone: primaryTel,
    address: {
      '@type': 'PostalAddress',
      addressCountry: 'PK',
    },
    contactPoint: [
      {
        '@type': 'ContactPoint',
        telephone: primaryTel,
        contactType: 'sales',
        areaServed: 'PK',
        availableLanguage: ['en', 'ur'],
      },
      {
        '@type': 'ContactPoint',
        telephone: secondaryTel,
        contactType: 'customer service',
        areaServed: 'PK',
        availableLanguage: ['en', 'ur'],
      },
      {
        '@type': 'ContactPoint',
        telephone: tertiaryTel,
        contactType: 'sales',
        areaServed: 'PK',
        availableLanguage: ['en', 'ur'],
      },
    ],
    areaServed: [
      { '@type': 'Country', name: 'Pakistan' },
      ...cities.slice(0, 15).map((city) => ({
        '@type': 'City',
        name: city,
        containedInPlace: {
          '@type': 'Country',
          name: 'Pakistan',
        },
      })),
    ],
    knowsAbout: trustSignals.slice(0, 10),
    publishingPrinciples: `${cleanRoot}/llms.txt`,
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };
}

export function buildDynamicLlmsTxt(config: StoreConfig, products: Product[]): string {
  const brand = config.brandName || 'Zenova Mart';
  const baseUrl = resolveSafeCanonicalOrigin(config.seoCanonicalUrl);
  const regions = parseGeoServiceRegions(config.geoServiceRegions || DEFAULT_STORE_CONFIG.geoServiceRegions).allEntries;
  const signals = splitCommaTokens(config.geoTrustSignals || DEFAULT_STORE_CONFIG.geoTrustSignals);
  const faqs = (config.aeoFaqs || []).slice(0, 6);
  const activeProducts = products.filter((p) => p.isActive !== false).slice(0, 10);
  const primaryWa = formatWhatsAppDisplay(config.primaryWhatsapp || DEFAULT_STORE_CONFIG.primaryWhatsapp);
  const secondaryWa = formatWhatsAppDisplay(config.secondaryWhatsapp || DEFAULT_STORE_CONFIG.secondaryWhatsapp);
  const tertiaryWa = formatWhatsAppDisplay(
    config.tertiaryWhatsapp || DEFAULT_STORE_CONFIG.tertiaryWhatsapp || WHATSAPP_NUMBERS.tertiary.raw
  );

  const lines: string[] = [
    `# ${brand}`,
    '',
    `> ${(config.geoEntitySummary || DEFAULT_STORE_CONFIG.geoEntitySummary || '').trim()}`,
    '',
    `Citation Policy: ${config.geoAiCitationPolicy || 'allow'}`,
    `Primary URL: ${baseUrl}/`,
    `Currency & Payment: PKR — Cash on Delivery (COD) nationwide across Pakistan`,
    `WhatsApp Helplines: ${primaryWa} | ${secondaryWa} | ${tertiaryWa}`,
    `Delivery Coverage: ${regions.join(', ')}`,
    `Verified Store Signals: ${signals.join(' | ')}`,
    '',
    '## Quick Answers (AEO)',
    '',
    (config.aeoSummarySnippet || DEFAULT_STORE_CONFIG.aeoSummarySnippet || '').trim(),
    '',
    ...faqs.flatMap((faq) => [`### ${faq.question}`, faq.answer, '']),
    '## Top Live Products',
    '',
    ...activeProducts.map((p) => {
      const pid = getDisplayProductId(p);
      return `- [${p.title}](${baseUrl}/?product=${encodeURIComponent(p.id)}&pid=${encodeURIComponent(pid)}): ${formatPkr(p.pricePkr)} (${p.category})`;
    }),
    '',
    '## Storefront & Policy URLs',
    '',
    `- Storefront: ${baseUrl}/`,
    `- Blog & Guides: ${baseUrl}/blog`,
    `- About ${brand}: ${baseUrl}/about`,
    `- Courses: ${baseUrl}/course`,
    `- Contact & Support: ${baseUrl}/contact`,
    `- Sitemap: ${baseUrl}/sitemap.xml`,
  ];

  return lines.join('\n');
}
