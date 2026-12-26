import { useState } from 'react';
import {
  AlertCircle,
  FileCode2,
  FileText,
  Loader2,
  X,
} from 'lucide-react';
import type { ChatAttachment } from '../types/chat';
import { formatBytes } from '../lib/uploads';

interface AttachmentStripProps {
  attachments: ChatAttachment[];
  onRemove?: (attachmentId: string) => void;
  variant?: 'composer' | 'bubble';
  className?: string;
}

const CODE_EXTS = new Set([
  'html', 'htm', 'css', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'json', 'xml', 'svg', 'py', 'sql', 'yml', 'yaml',
]);

export function AttachmentStrip({
  attachments,
  onRemove,
  variant = 'composer',
  className = '',
}: AttachmentStripProps) {
  const [previewImg, setPreviewImg] = useState<ChatAttachment | null>(null);

  if (attachments.length === 0) return null;

  return (
    <>
      <div className={`flex flex-wrap gap-2 ${className}`}>
        {attachments.map((att) => {
          const isImage = att.kind === 'image' && Boolean(att.dataUrl);
          const isReading = att.status === 'reading';
          const isError = att.status === 'error';
          const isCode = Boolean(att.extension && CODE_EXTS.has(att.extension));
          const FileIcon = isCode ? FileCode2 : FileText;

          if (isImage) {
            return (
              <div
                key={att.id}
                className={`group relative overflow-hidden rounded-2xl border bg-white shadow-xs ${
                  isError ? 'border-rose-300' : 'border-neutral-200'
                } ${variant === 'bubble' ? 'max-w-[260px] sm:max-w-[320px]' : 'h-20 w-20 sm:h-22 sm:w-22'}`}
              >
                <button
                  type="button"
                  onClick={() => setPreviewImg(att)}
                  aria-label="Expand photo preview"
                  className={`block overflow-hidden bg-neutral-100 ${
                    variant === 'bubble' ? 'w-full' : 'h-full w-full'
                  }`}
                >
                  <img
                    src={att.dataUrl}
                    alt="Uploaded photo"
                    referrerPolicy="no-referrer"
                    className={
                      variant === 'bubble'
                        ? 'max-h-80 w-full object-contain bg-neutral-50'
                        : 'h-full w-full object-cover'
                    }
                  />
                </button>
                {onRemove && (
                  <button
                    type="button"
                    onClick={() => onRemove(att.id)}
                    aria-label="Remove photo"
                    title="Remove photo"
                    className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-neutral-950/80 text-white shadow-sm transition-colors hover:bg-rose-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          }

          return (
            <div
              key={att.id}
              className={`relative flex max-w-[260px] min-w-[160px] items-start gap-2 rounded-2xl border px-2.5 py-2 ${
                isError
                  ? 'border-rose-200 bg-rose-50'
                  : 'border-neutral-200 bg-white'
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                  isError
                    ? 'bg-rose-100 text-rose-600'
                    : isCode
                      ? 'bg-[#008982]/10 text-[#008982]'
                      : 'bg-neutral-100 text-neutral-700'
                }`}
              >
                {isReading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isError ? (
                  <AlertCircle className="h-4 w-4" />
                ) : (
                  <FileIcon className="h-4 w-4" />
                )}
              </span>

              <div className="min-w-0 flex-1 pr-4">
                <p className="truncate text-xs font-semibold text-neutral-900">
                  {att.name}
                </p>
                <p className="text-[10px] text-neutral-500">
                  {isReading
                    ? 'Reading file…'
                    : isError
                      ? att.error || 'Upload error'
                      : `${att.extension ? `.${att.extension.toUpperCase()} · ` : ''}${formatBytes(att.sizeBytes)}`}
                </p>
                {att.previewText && !isError && !isReading && (
                  <p className="mt-0.5 line-clamp-2 font-mono-code text-[10px] leading-snug text-neutral-500">
                    {att.previewText}
                  </p>
                )}
              </div>

              {onRemove && (
                <button
                  type="button"
                  onClick={() => onRemove(att.id)}
                  aria-label={`Remove ${att.name}`}
                  title={`Remove ${att.name}`}
                  className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-neutral-100 text-neutral-500 transition-colors hover:bg-rose-100 hover:text-rose-600"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Lightbox preview for clicked uploaded image */}
      {previewImg && previewImg.dataUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewImg.name}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setPreviewImg(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-2xl overflow-hidden rounded-3xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-neutral-100 px-4 py-2.5">
              <p className="truncate text-xs font-semibold text-neutral-950">
                {previewImg.name}
              </p>
              <button
                type="button"
                onClick={() => setPreviewImg(null)}
                aria-label="Close image preview"
                className="flex h-7 w-7 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center justify-center bg-neutral-100 p-3">
              <img
                src={previewImg.dataUrl}
                alt={previewImg.name}
                referrerPolicy="no-referrer"
                className="max-h-[72vh] rounded-xl object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
