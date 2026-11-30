import React from 'react';
import { safeExternalUrl } from '../utils/whatsapp';

export const FacebookSvg: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M13.5 22v-8.2h2.75l.41-3.2H13.5V8.55c0-.93.26-1.56 1.59-1.56h1.7V4.12A22.7 22.7 0 0 0 14.32 4c-2.45 0-4.12 1.5-4.12 4.24v2.36H7.45v3.2h2.75V22h3.3z" />
  </svg>
);

export const TikTokSvg: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.73a8.19 8.19 0 0 0 4.76 1.52V6.8a4.84 4.84 0 0 1-1-.11z" />
  </svg>
);

export const InstagramSvg: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2zm0 1.9A3.85 3.85 0 0 0 3.9 7.75v8.5a3.85 3.85 0 0 0 3.85 3.85h8.5a3.85 3.85 0 0 0 3.85-3.85v-8.5a3.85 3.85 0 0 0-3.85-3.85h-8.5zm8.88 1.52a1.18 1.18 0 1 1 0 2.36 1.18 1.18 0 0 1 0-2.36zM12 7.1a4.9 4.9 0 1 1 0 9.8 4.9 4.9 0 0 1 0-9.8zm0 1.9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />
  </svg>
);

interface SocialLinksRowProps {
  facebookUrl?: string;
  tiktokUrl?: string;
  instagramUrl?: string;
  variant?: 'dark' | 'light' | 'compact';
}

export const SocialLinksRow: React.FC<SocialLinksRowProps> = ({
  facebookUrl,
  tiktokUrl,
  instagramUrl,
  variant = 'dark',
}) => {
  const fb = safeExternalUrl(facebookUrl);
  const tt = safeExternalUrl(tiktokUrl);
  const ig = safeExternalUrl(instagramUrl);

  if (!fb && !tt && !ig) return null;

  const items = [
    fb && {
      id: 'facebook',
      label: 'Facebook',
      href: fb,
      Icon: FacebookSvg,
      pillClass:
        variant === 'dark'
          ? 'bg-[#1877F2]/20 hover:bg-[#1877F2] text-white border-[#1877F2]/40'
          : 'bg-[#1877F2] hover:bg-[#1465D1] text-white border-[#1877F2]',
    },
    tt && {
      id: 'tiktok',
      label: 'TikTok',
      href: tt,
      Icon: TikTokSvg,
      pillClass:
        variant === 'dark'
          ? 'bg-neutral-800 hover:bg-white hover:text-[#111111] text-white border-neutral-700'
          : 'bg-[#111111] hover:bg-neutral-800 text-white border-[#111111]',
    },
    ig && {
      id: 'instagram',
      label: 'Instagram',
      href: ig,
      Icon: InstagramSvg,
      pillClass:
        variant === 'dark'
          ? 'bg-gradient-to-r from-[#833AB4]/40 via-[#E1306C]/40 to-[#F77737]/40 hover:from-[#833AB4] hover:via-[#E1306C] hover:to-[#F77737] text-white border-[#E1306C]/40'
          : 'bg-gradient-to-r from-[#833AB4] via-[#E1306C] to-[#F77737] hover:opacity-90 text-white border-transparent',
    },
  ].filter(Boolean) as Array<{
    id: string;
    label: string;
    href: string;
    Icon: React.FC<{ className?: string }>;
    pillClass: string;
  }>;

  if (variant === 'compact') {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {items.map(({ id, label, href, Icon, pillClass }) => (
          <a
            key={id}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={label}
            className={`min-h-[34px] px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors ${pillClass}`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{label}</span>
          </a>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {items.map(({ id, label, href, Icon, pillClass }) => (
        <a
          key={id}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={`min-h-[36px] px-3 py-1.5 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${pillClass}`}
        >
          <Icon className="w-3.5 h-3.5 shrink-0" />
          <span>{label}</span>
        </a>
      ))}
    </div>
  );
};
