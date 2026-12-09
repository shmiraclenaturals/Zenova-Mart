import { DEFAULT_STORE_CONFIG, Product, StoreConfig } from '../types';
import { formatPkr, formatWhatsAppDisplay, getDisplayProductId } from './whatsapp';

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

export function computeOptimizationScores(config: StoreConfig): OptimizationAuditScore {
  const titleLen = (config.seoTitle || '').trim().length;
  const descLen = (config.seoDescription || '').trim().length;
  const keywords = splitCommaTokens(config.seoKeywords);
  const robotsOk = !(config.seoRobots || '').startsWith('noindex');
  const ogImgOk = Boolean((config.ogImageUrl || '').trim() || '/assets/hero-banner-studio.jpg');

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
  const geoRegions = splitCommaTokens(config.geoServiceRegions);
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

export function buildAeoFaqJsonLd(config: StoreConfig, canonicalBase: string) {
  const faqs = (config.aeoFaqs || []).filter(
    (item) => item.question.trim().length > 0 && item.answer.trim().length > 0
  );
  if (config.aeoEnabled === false || faqs.length === 0) return null;

  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    name: config.aeoDirectAnswerTitle || `${config.brandName || 'Zenova Mart'} Quick Answers`,
    url: canonicalBase,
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

export function buildGeoKnowledgeGraphJsonLd(config: StoreConfig, canonicalBase: string) {
  if (config.geoEnabled === false) return null;

  const brand = config.brandName || 'Zenova Mart';
  const regions = splitCommaTokens(
    config.geoServiceRegions || DEFAULT_STORE_CONFIG.geoServiceRegions
  );
  const trustSignals = splitCommaTokens(
    config.geoTrustSignals || DEFAULT_STORE_CONFIG.geoTrustSignals
  );
  const primaryWa = formatWhatsAppDisplay(config.primaryWhatsapp || DEFAULT_STORE_CONFIG.primaryWhatsapp);

  return {
    '@context': 'https://schema.org',
    '@type': 'OnlineStore',
    '@id': `${canonicalBase.replace(/\/+$/, '')}/#geo-entity`,
    name: brand,
    url: canonicalBase,
    description:
      (config.geoEntitySummary || '').trim() ||
      DEFAULT_STORE_CONFIG.geoEntitySummary,
    slogan: config.heroKicker || 'Shop Like a Millionaire — Cash on Delivery Pakistan',
    currenciesAccepted: 'PKR',
    paymentAccepted: 'Cash on Delivery',
    priceRange: 'PKR',
    telephone: primaryWa,
    areaServed: [
      { '@type': 'Country', name: 'Pakistan' },
      ...regions.slice(0, 12).map((city) => ({
        '@type': 'City',
        name: city,
      })),
    ],
    knowsAbout: trustSignals.slice(0, 10),
    publishingPrinciples: `${canonicalBase.replace(/\/+$/, '')}/llms.txt`,
  };
}

export function buildDynamicLlmsTxt(config: StoreConfig, products: Product[]): string {
  const brand = config.brandName || 'Zenova Mart';
  const baseUrl = (config.seoCanonicalUrl || '').trim().replace(/\/+$/, '') || 'https://zenovamart.indevs.in';
  const regions = splitCommaTokens(config.geoServiceRegions || DEFAULT_STORE_CONFIG.geoServiceRegions);
  const signals = splitCommaTokens(config.geoTrustSignals || DEFAULT_STORE_CONFIG.geoTrustSignals);
  const faqs = (config.aeoFaqs || []).slice(0, 6);
  const activeProducts = products.filter((p) => p.isActive !== false).slice(0, 10);

  const lines: string[] = [
    `# ${brand}`,
    '',
    `> ${(config.geoEntitySummary || DEFAULT_STORE_CONFIG.geoEntitySummary || '').trim()}`,
    '',
    `Citation Policy: ${config.geoAiCitationPolicy || 'allow'}`,
    `Primary URL: ${baseUrl}/`,
    `Currency & Payment: PKR — Cash on Delivery (COD) nationwide across Pakistan`,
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
