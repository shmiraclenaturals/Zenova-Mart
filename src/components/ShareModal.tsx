import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Facebook,
  Linkedin,
  Send,
  Share2,
  X,
} from 'lucide-react';
import { logAnalyticsEvent } from '../services/firestoreService';
import { Product } from '../types';
import { imageSrcToPngBlob } from '../utils/imageProcessor';
import { buildSocialShareLinks, formatPkr } from '../utils/whatsapp';
import { WhatsAppIcon } from './WhatsAppIcon';

interface ShareModalProps {
  product: Product | null;
  onClose: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({ product, onClose }) => {
  const [copied, setCopied] = useState(false);
  const [sharingNative, setSharingNative] = useState(false);
  const [shareNote, setShareNote] = useState('');

  if (!product) return null;

  const links = buildSocialShareLinks(product);

  const trackShare = (platform: string) => {
    void logAnalyticsEvent({
      eventType: 'share_click',
      productId: product.id,
      productTitle: product.title,
      category: product.category,
      platform,
    });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${links.text}\n${links.url}`);
      setCopied(true);
      trackShare('copy_link');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleShareWithImage = async () => {
    setSharingNative(true);
    setShareNote('');
    try {
      const blob = await imageSrcToPngBlob(product.imageUrl);
      const file = new File([blob], `${product.id}.png`, { type: 'image/png' });

      if (
        typeof navigator !== 'undefined' &&
        'share' in navigator &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: product.title,
          text: links.text,
          url: links.url,
          files: [file],
        });
        trackShare('native_image_share');
        return;
      }

      // Desktop fallback: download crisp PNG image + copy caption & link
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = `${product.id}-zenova-mart.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);

      if (navigator.clipboard) {
        await navigator.clipboard.writeText(`${links.text}\n${links.url}`);
      }
      setShareNote('Product photo downloaded & share text copied — ready to paste in WhatsApp or Facebook!');
      trackShare('download_image_share');
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setShareNote('Link copied! Use WhatsApp or Facebook buttons below to share.');
      }
    } finally {
      setSharingNative(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-[#FB7701]" />
            <h3 className="text-sm font-bold text-neutral-900">Share Product & Photo</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-neutral-100 flex items-center justify-center text-neutral-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Rich Share Card Preview (matching what recipients see) */}
          <div className="rounded-xl border border-neutral-200 overflow-hidden bg-neutral-50">
            <div className="flex items-center gap-3.5 p-3">
              <img
                src={product.imageUrl}
                alt={product.title}
                referrerPolicy="no-referrer"
                draggable={false}
                className="w-20 h-20 rounded-lg object-cover bg-white border border-neutral-200 shrink-0"
              />
              <div className="min-w-0 space-y-1">
                <p className="text-[10px] font-mono-num font-bold text-neutral-600">
                  Product ID: {links.displayPid}
                </p>
                <p className="text-xs font-bold text-neutral-900 line-clamp-2">{product.title}</p>
                <p className="font-mono-num text-xs font-extrabold text-[#FB7701]">
                  {formatPkr(product.pricePkr)}{' '}
                  {product.discountPercent > 0 && (
                    <span className="text-[11px] font-semibold text-neutral-500">
                      (-{product.discountPercent}% · Cash on Delivery)
                    </span>
                  )}
                </p>
                <p className="text-[10px] text-neutral-500 truncate font-mono-num">{links.url}</p>
              </div>
            </div>
          </div>

          {/* One-Click Share Product Image + Link */}
          <button
            type="button"
            disabled={sharingNative}
            onClick={() => void handleShareWithImage()}
            className="w-full py-2.5 px-4 rounded-xl bg-[#111111] hover:bg-[#FB7701] text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {sharingNative
              ? 'Preparing Image...'
              : 'Share / Save Photo + Product Link'}
          </button>

          {shareNote && (
            <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 font-medium">
              {shareNote}
            </p>
          )}

          {/* Social Platforms Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <a
              href={links.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackShare('whatsapp')}
              className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold transition-colors"
            >
              <WhatsAppIcon className="w-5 h-5 text-[#25D366]" />
              WhatsApp
            </a>

            <a
              href={links.facebook}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackShare('facebook')}
              className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-900 text-xs font-semibold transition-colors"
            >
              <Facebook className="w-5 h-5 text-blue-600" />
              Facebook
            </a>

            <a
              href={links.twitter}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackShare('x_twitter')}
              className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-neutral-900 text-xs font-semibold transition-colors"
            >
              <span className="font-bold text-base leading-none">𝕏</span>
              X / Twitter
            </a>

            <a
              href={links.telegram}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackShare('telegram')}
              className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-900 text-xs font-semibold transition-colors"
            >
              <Send className="w-5 h-5 text-sky-600" />
              Telegram
            </a>

            <a
              href={links.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackShare('linkedin')}
              className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 text-xs font-semibold transition-colors"
            >
              <Linkedin className="w-5 h-5 text-indigo-600" />
              LinkedIn
            </a>

            <button
              type="button"
              onClick={() => void handleCopy()}
              className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border border-orange-200 bg-orange-50 hover:bg-orange-100 text-orange-950 text-xs font-semibold transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-5 h-5 text-emerald-600" />
                  Link Copied
                </>
              ) : (
                <>
                  <Copy className="w-5 h-5 text-[#FB7701]" />
                  Copy Link
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
