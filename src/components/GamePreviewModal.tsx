import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  Download,
  Gamepad2,
  Maximize2,
  Minimize2,
  RotateCcw,
  Wrench,
  X,
} from 'lucide-react';
import {
  buildHtmlFilename,
  downloadHtmlFile,
  injectIframeErrorBridge,
} from '../lib/htmlExtractor';

interface GamePreviewModalProps {
  open: boolean;
  html: string;
  title: string;
  isSaved: boolean;
  isFixing?: boolean;
  onClose: () => void;
  onSaveToLibrary: () => void;
  onFixGame?: (brokenHtml: string, errorMessage: string) => void;
}

interface PreviewRuntimeError {
  message: string;
  line?: number;
}

export function GamePreviewModal({
  open,
  html,
  title,
  isSaved,
  isFixing = false,
  onClose,
  onSaveToLibrary,
  onFixGame,
}: GamePreviewModalProps) {
  const [restartKey, setRestartKey] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [previewError, setPreviewError] = useState<PreviewRuntimeError | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (!open) return;
    setPreviewError(null);
    setRestartKey((k) => k + 1);
  }, [open, html]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const payload = event.data as
        | { source?: string; message?: string; line?: number }
        | undefined;
      if (!payload || payload.source !== 'xavrox-preview-error') return;
      setPreviewError({
        message:
          typeof payload.message === 'string' && payload.message.trim()
            ? payload.message.trim()
            : 'JavaScript error',
        line: typeof payload.line === 'number' ? payload.line : undefined,
      });
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement && open) {
        onClose();
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open, onClose]);

  const srcDocHtml = useMemo(() => (html ? injectIframeErrorBridge(html) : ''), [html]);

  if (!open || !html) return null;

  const handleRestart = () => {
    setPreviewError(null);
    setRestartKey((prev) => prev + 1);
  };

  const handleTriggerFix = () => {
    if (!html || !previewError || !onFixGame || isFixing) return;
    const lineInfo =
      typeof previewError.line === 'number' ? ` (line ${previewError.line})` : '';
    onFixGame(html, `${previewError.message}${lineInfo}`);
  };

  const handleToggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Browser or iframe sandbox may block fullscreen API; keep full-viewport modal active
    }
  };

  const handleDownload = () => {
    downloadHtmlFile(html, buildHtmlFilename(title || 'xavrox-game', 'game'));
  };

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Game Preview: ${title}`}
      className="fixed inset-0 z-50 flex flex-col bg-neutral-950 text-white"
    >
      {/* Top Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-neutral-900 px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0d9488]/25 text-[#2dd4bf]">
            <Gamepad2 className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="truncate text-sm font-semibold text-white">
            {title || 'XAVROX Game'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleRestart}
            className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20 active:scale-95"
            aria-label="Restart game"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Restart</span>
          </button>

          <button
            type="button"
            onClick={onSaveToLibrary}
            className={`flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors active:scale-95 ${
              isSaved
                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                : 'border-[#2dd4bf]/50 bg-[#0d9488]/25 text-[#7ef2e2] hover:bg-[#0d9488]/40'
            }`}
            aria-label={isSaved ? 'Saved to Library' : 'Save to Library'}
          >
            {isSaved ? (
              <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isSaved ? 'Saved' : 'Save to Library'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20 active:scale-95"
            aria-label="Download HTML"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download HTML</span>
          </button>

          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20 active:scale-95"
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {isFullscreen ? 'Exit' : 'Fullscreen'}
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[36px] items-center gap-1.5 rounded-xl bg-rose-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-rose-500 active:scale-95"
            aria-label="Close game preview"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            <span>Close</span>
          </button>
        </div>
      </div>

      {previewError && (
        <div
          role="alert"
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-rose-500/30 bg-rose-950/80 px-4 py-2 text-xs text-rose-100"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span className="font-semibold">This app has an error. Tap Fix App.</span>
            <span className="truncate font-mono text-[11px] text-rose-200/80">
              {previewError.message}
              {typeof previewError.line === 'number' ? ` (line ${previewError.line})` : ''}
            </span>
          </div>
          {onFixGame && (
            <button
              type="button"
              onClick={handleTriggerFix}
              disabled={isFixing}
              className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-lg bg-[#0d9488] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0f766e] disabled:opacity-50"
            >
              <Wrench className={`h-3.5 w-3.5 ${isFixing ? 'animate-spin' : ''}`} />
              <span>{isFixing ? 'Fixing...' : 'Fix App'}</span>
            </button>
          )}
        </div>
      )}

      {/* Sandboxed Live Game Canvas */}
      <div className="relative min-h-0 flex-1 bg-black">
        <iframe
          ref={iframeRef}
          key={restartKey}
          title={title || 'XAVROX Game Preview'}
          srcDoc={srcDocHtml}
          sandbox="allow-scripts allow-pointer-lock"
          allow="fullscreen"
          className="h-full w-full border-0 bg-black"
        />
      </div>
    </div>
  );
}
