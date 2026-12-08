import React from 'react';
import { Cookie, ShieldCheck } from 'lucide-react';

interface CookieConsentBannerProps {
  onAcceptAll: () => void;
  onEssentialOnly: () => void;
  onOpenPrivacy: () => void;
}

export const CookieConsentBanner: React.FC<CookieConsentBannerProps> = ({
  onAcceptAll,
  onEssentialOnly,
  onOpenPrivacy,
}) => {
  return (
    <aside
      role="dialog"
      aria-label="Cookie preferences"
      className="fixed bottom-[74px] sm:bottom-4 left-3 right-3 sm:left-4 sm:right-auto sm:max-w-md z-40 bg-white border border-neutral-300 rounded-2xl shadow-2xl p-4 space-y-3"
    >
      <div className="flex items-start gap-2.5">
        <span className="w-8 h-8 rounded-xl bg-orange-50 border border-orange-200 text-[#C94500] inline-flex items-center justify-center shrink-0">
          <Cookie className="w-4 h-4" />
        </span>
        <div className="space-y-1 min-w-0">
          <p className="text-xs font-extrabold text-neutral-950 flex items-center gap-1.5">
            Your Privacy &amp; Cookie Choices
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
          </p>
          <p className="text-[11px] leading-relaxed text-neutral-700">
            We use essential storage for your COD cart and optional analytics cookies to improve
            storefront speed &amp; deals.{' '}
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="font-bold text-[#B43C00] underline hover:text-neutral-950 cursor-pointer"
            >
              Read Privacy Policy
            </button>
          </p>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onEssentialOnly}
          className="px-3.5 py-2 min-h-[40px] rounded-xl border border-neutral-300 hover:border-neutral-900 text-xs font-bold text-neutral-800 cursor-pointer transition-colors"
        >
          Essential Only
        </button>
        <button
          type="button"
          onClick={onAcceptAll}
          className="px-4 py-2 min-h-[40px] rounded-xl bg-[#C94500] hover:bg-[#B43C00] text-white text-xs font-extrabold cursor-pointer transition-colors"
        >
          Accept All
        </button>
      </div>
    </aside>
  );
};
