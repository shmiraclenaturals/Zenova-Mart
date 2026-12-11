import React, { useState } from 'react';
import { Check, Copy, ExternalLink, ShieldAlert } from 'lucide-react';
import {
  FIREBASE_AUTH_DOMAINS_URL,
  ParsedFirebaseAuthError,
} from '../utils/firebaseErrors';

interface FirebaseAuthErrorBannerProps {
  error: ParsedFirebaseAuthError | string | null;
}

export const FirebaseAuthErrorBanner: React.FC<FirebaseAuthErrorBannerProps> = ({
  error,
}) => {
  const [copiedDomain, setCopiedDomain] = useState(false);

  if (!error) return null;

  const parsed: ParsedFirebaseAuthError =
    typeof error === 'string'
      ? {
          code: 'error',
          title: 'Sign-In Notice',
          message: error,
          isUnauthorizedDomain: error.toLowerCase().includes('unauthorized-domain'),
          currentHostname:
            typeof window !== 'undefined' ? window.location.hostname || '' : '',
        }
      : error;

  const handleCopyHostname = async () => {
    if (!parsed.currentHostname) return;
    try {
      await navigator.clipboard.writeText(parsed.currentHostname);
      setCopiedDomain(true);
      window.setTimeout(() => setCopiedDomain(false), 2200);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  };

  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-left text-xs text-red-900 space-y-2">
      <div className="flex items-start gap-2">
        <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
        <div className="space-y-1 min-w-0">
          {parsed.isUnauthorizedDomain && (
            <p className="font-bold text-red-950">{parsed.title}</p>
          )}
          <p className="leading-relaxed break-words">{parsed.message}</p>
        </div>
      </div>

      {parsed.isUnauthorizedDomain && (
        <div className="rounded-lg bg-white border border-red-200 p-2.5 space-y-2 text-[11px] text-neutral-700">
          <p className="font-semibold text-neutral-900">
            Quick 1-Step Fix (Site Owner):
          </p>
          <ol className="list-decimal pl-4 space-y-1">
            <li>
              Copy this domain:{' '}
              <span className="font-mono-num font-bold text-neutral-900 break-all">
                {parsed.currentHostname ||
                  (typeof window !== 'undefined'
                    ? window.location.hostname
                    : 'ais-pre-536g7dsd7jmjr2xefzbrsi-480064575641.asia-southeast1.run.app')}
              </span>
            </li>
            <li>
              Open <strong>Firebase Console → Authentication → Settings → Authorized domains</strong>
            </li>
            <li>
              Click <strong>Add domain</strong>, paste it, and click <strong>Add</strong>.
            </li>
          </ol>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {parsed.currentHostname && (
              <button
                type="button"
                onClick={handleCopyHostname}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-neutral-50 hover:bg-neutral-100 text-[11px] font-semibold text-neutral-800 cursor-pointer"
              >
                {copiedDomain ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Copied Domain
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy {parsed.currentHostname}
                  </>
                )}
              </button>
            )}
            <a
              href={FIREBASE_AUTH_DOMAINS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FB7701] hover:bg-[#e56a00] text-white text-[11px] font-bold transition-colors"
            >
              Open Firebase Authorized Domains
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
