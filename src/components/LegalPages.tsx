import React from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Cookie,
  FileText,
  Lock,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { StoreConfig } from '../types';
import { formatWhatsAppDisplay, toIntlWhatsApp, buildWhatsAppSupportUrl } from '../utils/whatsapp';
import { WhatsAppIcon } from './WhatsAppIcon';

interface LegalPagesProps {
  section: 'privacy' | 'terms';
  storeConfig: StoreConfig;
  onBackToStore: () => void;
  onOpenContact: () => void;
  onSwitchSection: (next: 'privacy' | 'terms') => void;
}

export const LegalPages: React.FC<LegalPagesProps> = ({
  section,
  storeConfig,
  onBackToStore,
  onOpenContact,
  onSwitchSection,
}) => {
  const brand = storeConfig.brandName || 'Zenova Mart';
  const primaryWaDisplay = formatWhatsAppDisplay(storeConfig.primaryWhatsapp);
  const primaryWaIntl = toIntlWhatsApp(storeConfig.primaryWhatsapp);
  const supportEmail = 'support@zenovamart.pk';

  return (
    <main className="flex-1 bg-[#F6F6F6] py-6 sm:py-10 px-3 sm:px-4">
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl bg-white border border-neutral-200 hover:border-[#C94500] text-xs font-bold text-neutral-900 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-[#C94500]" />
            Back to {brand} Store
          </button>

          <div className="inline-flex rounded-xl bg-white border border-neutral-200 p-1 gap-1">
            <button
              type="button"
              onClick={() => onSwitchSection('privacy')}
              className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                section === 'privacy'
                  ? 'bg-[#C94500] text-white'
                  : 'text-neutral-800 hover:bg-neutral-100'
              }`}
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => onSwitchSection('terms')}
              className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                section === 'terms'
                  ? 'bg-[#C94500] text-white'
                  : 'text-neutral-800 hover:bg-neutral-100'
              }`}
            >
              Terms of Use
            </button>
          </div>
        </div>

        <article className="bg-white border border-neutral-200 rounded-2xl p-5 sm:p-8 shadow-2xs space-y-6 text-neutral-800">
          {section === 'privacy' ? (
            <>
              <header className="border-b border-neutral-100 pb-5 space-y-2">
                <div className="inline-flex items-center gap-2 text-xs font-bold text-[#B43C00]">
                  <Lock className="w-4 h-4" />
                  <span>LEGAL &amp; DATA PROTECTION</span>
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-neutral-950">
                  Privacy Policy — {brand} Pakistan
                </h1>
                <p className="text-xs text-neutral-600">
                  Effective Date: December 2026 · Applicable across all Cash on Delivery orders,
                  WhatsApp support chats, and online storefront visits.
                </p>
              </header>

              <section className="space-y-2.5 text-sm leading-relaxed">
                <h2 className="text-base font-bold text-neutral-950">1. Information We Collect</h2>
                <p>
                  When you place a Cash on Delivery (COD) order or submit a support inquiry on{' '}
                  <strong>{brand}</strong>, we collect only the details required to verify, pack,
                  and deliver your parcel reliably across Pakistan:
                </p>
                <ul className="list-disc pl-5 space-y-1 text-neutral-700">
                  <li>Full name, Pakistani mobile / WhatsApp number, and complete street delivery address.</li>
                  <li>Order item details, variant choices, and courier tracking history (PostEx, Speedaf, TCS).</li>
                  <li>Support messages or complaint details submitted through our Support Center.</li>
                </ul>
              </section>

              <section className="space-y-2.5 text-sm leading-relaxed">
                <h2 className="text-base font-bold text-neutral-950">
                  2. How We Use &amp; Protect Your Data
                </h2>
                <p>
                  All connections to {brand} are encrypted over HTTPS/TLS. We never sell or rent
                  customer phone numbers or addresses to third-party marketers. Courier partners
                  receive only the dispatch information required to complete doorstep Cash on
                  Delivery.
                </p>
              </section>

              <section className="space-y-2.5 text-sm leading-relaxed">
                <h2 className="text-base font-bold text-neutral-950 flex items-center gap-2">
                  <Cookie className="w-4 h-4 text-[#C94500]" />
                  3. Cookies &amp; Analytics Consent
                </h2>
                <p>
                  We use essential browser storage to keep your Cash on Delivery cart intact between
                  visits. Optional Google Analytics (GA4) measurement runs only in accordance with
                  your cookie banner preference, and you can update or withdraw consent anytime by
                  clearing browser site storage or contacting our support team.
                </p>
              </section>

              <section className="space-y-2.5 text-sm leading-relaxed">
                <h2 className="text-base font-bold text-neutral-950">4. Your Privacy Rights</h2>
                <p>
                  You may request access, correction, or deletion of your order contact records at
                  any time by reaching out via email at{' '}
                  <a
                    href={`mailto:${supportEmail}`}
                    className="font-semibold text-[#B43C00] underline"
                  >
                    {supportEmail}
                  </a>{' '}
                  or WhatsApp helpline{' '}
                  <span className="font-mono-num font-semibold">{primaryWaDisplay}</span>.
                </p>
              </section>
            </>
          ) : (
            <>
              <header className="border-b border-neutral-100 pb-5 space-y-2">
                <div className="inline-flex items-center gap-2 text-xs font-bold text-[#B43C00]">
                  <FileText className="w-4 h-4" />
                  <span>STOREFRONT AGREEMENT</span>
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-neutral-950">
                  Terms of Use — {brand} Pakistan
                </h1>
                <p className="text-xs text-neutral-600">
                  Effective Date: December 2026 · Please review these clear rules governing orders,
                  shipping, returns, and site usage.
                </p>
              </header>

              <section className="space-y-2.5 text-sm leading-relaxed">
                <h2 className="text-base font-bold text-neutral-950">
                  1. Orders, Pricing &amp; Cash on Delivery
                </h2>
                <p>
                  All storefront prices are displayed in Pakistani Rupees (PKR). Cash on Delivery
                  (COD) orders are confirmed via valid mobile number verification. Any applicable
                  delivery charge or free-shipping offer is clearly shown prior to checkout.
                </p>
              </section>

              <section className="space-y-2.5 text-sm leading-relaxed">
                <h2 className="text-base font-bold text-neutral-950 flex items-center gap-2">
                  <Truck className="w-4 h-4 text-[#C94500]" />
                  2. Nationwide Dispatch &amp; Delivery Windows
                </h2>
                <p>
                  Parcels are dispatched nationwide through trusted couriers including PostEx,
                  Speedaf, and TCS. Typical delivery takes 2–5 working days depending on city and
                  courier routing.
                </p>
              </section>

              <section className="space-y-2.5 text-sm leading-relaxed">
                <h2 className="text-base font-bold text-neutral-950 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  3. 7-Day Returns &amp; 30-Day Price Adjustment
                </h2>
                <p>
                  Eligible unused non-electronic items in original packaging qualify for return or
                  replacement assistance within 7 days of delivery.{' '}
                  <strong>
                    Electronics and electrical items are strictly non-returnable (no return or
                    refund policy applies to electronics).
                  </strong>{' '}
                  If a catalog item drops in promotional price within 30 days of order
                  confirmation, contact support with your order code for review.
                </p>
              </section>

              <section className="space-y-2.5 text-sm leading-relaxed">
                <h2 className="text-base font-bold text-neutral-950">
                  4. Acceptable Use &amp; Anti-Spam Protection
                </h2>
                <p>
                  Automated scraping, fake COD order submissions, spam reviews, or abusive requests
                  are automatically rate-limited and blocked to keep {brand} fast and reliable for
                  genuine shoppers across Pakistan.
                </p>
              </section>
            </>
          )}

          <div className="pt-4 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="w-4 h-4" />
              <span>SSL Encrypted · Nationwide Cash on Delivery</span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onOpenContact}
                className="px-4 py-2 min-h-[44px] rounded-xl border border-neutral-300 hover:border-neutral-900 text-xs font-bold text-neutral-900 cursor-pointer"
              >
                Open Support Center
              </button>
              <a
                href={buildWhatsAppSupportUrl(primaryWaIntl)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold"
              >
                <WhatsAppIcon className="w-4 h-4" />
                Chat on WhatsApp
              </a>
            </div>
          </div>
        </article>
      </div>
    </main>
  );
};
