import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Loader2,
  MessageCircle,
  X,
} from 'lucide-react';
import type { AppMode } from '../types/chat';

interface ShareLinkModalProps {
  open: boolean;
  mode: AppMode;
  shareUrl: string | null;
  isLocalFallback: boolean;
  loading: boolean;
  lastUserMessage: string;
  onDownload: () => void;
  onClose: () => void;
}

export function ShareLinkModal({
  open,
  mode,
  shareUrl,
  isLocalFallback,
  loading,
  lastUserMessage,
  onDownload,
  onClose,
}: ShareLinkModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const isWebsite = mode === 'website';

  const heading = isWebsite
    ? 'Your website is ready — here is your link:'
    : 'Your app is ready — here is your link:';

  const isRtl = false;

  const whatsappText = shareUrl
    ? `${heading} ${shareUrl}`
    : heading;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(whatsappText)}`;

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-link-title"
    >
      <div
        className="fixed inset-0 bg-black/35 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="animate-fade-up relative z-10 w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-5 shadow-2xl shadow-black/15">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#008982]/10 text-[#008982]">
              <Link2 className="h-4 w-4" />
            </div>
            <h2
              id="share-link-title"
              dir={isRtl ? 'rtl' : 'ltr'}
              className={`font-display text-[15px] font-semibold leading-snug text-neutral-950 ${
                isRtl ? 'font-urdu text-right' : 'text-left'
              }`}
            >
              {heading}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-[#008982]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Shareable Link Box */}
        <div className="mt-4">
          {loading ? (
            <div className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-xs font-medium text-neutral-600">
              <Loader2 className="h-4 w-4 animate-spin text-[#008982]" />
              <span>Generating link…</span>
            </div>
          ) : shareUrl ? (
            <div className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-[#F9F9F9] p-1.5 pl-3">
              <input
                type="text"
                readOnly
                value={shareUrl}
                aria-label="Shareable preview link"
                onFocus={(e) => e.currentTarget.select()}
                className="font-mono-code min-w-0 flex-1 bg-transparent text-xs text-neutral-800 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg bg-neutral-950 px-3 py-1.5 text-xs font-medium whitespace-nowrap text-white transition-colors hover:bg-[#008982] focus-visible:outline-2 focus-visible:outline-[#008982]"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#2DD4BF]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              Could not generate a link. Please try downloading the .html file instead.
            </p>
          )}

          {isLocalFallback && shareUrl && (
            <p className="mt-2 text-[11px] leading-relaxed text-neutral-500">
              Local browser preview link created (works on this device). Download the .html file to share across devices.
            </p>
          )}
        </div>

        {/* Action buttons: Open in New Tab, Share on WhatsApp, Download as .html */}
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {shareUrl && (
            <a
              href={shareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-800 transition-colors hover:border-[#008982]/45 hover:bg-neutral-50 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-[#008982]"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#008982]" />
              <span>Open in New Tab</span>
            </a>
          )}

          {shareUrl && !isLocalFallback && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#16A34A] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#15803D] focus-visible:outline-2 focus-visible:outline-[#16A34A]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Share on WhatsApp</span>
            </a>
          )}

          <button
            type="button"
            onClick={onDownload}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-medium text-neutral-800 transition-colors hover:bg-neutral-100 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-[#008982] ${
              shareUrl && !isLocalFallback ? 'sm:col-span-2' : ''
            }`}
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download as .html</span>
          </button>
        </div>
      </div>
    </div>
  );
}
