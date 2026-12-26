import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AppWindow,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  Globe,
  Link2,
  Monitor,
  RotateCw,
  Smartphone,
  Wrench,
} from 'lucide-react';
import type { AppMode } from '../types/chat';
import {
  buildHtmlFilename,
  downloadHtmlFile,
  injectIframeErrorBridge,
} from '../lib/htmlExtractor';
import { ShareLinkModal } from './ShareLinkModal';

interface BuilderPreviewProps {
  mode: AppMode;
  html: string | null;
  chatTitle: string;
  lastUserMessage: string;
  isGenerating: boolean;
  onRegenerate?: () => void;
  onSaveToLibrary?: () => void;
  onFixApp?: (brokenHtml: string, errorMessage: string) => void;
  isSaved?: boolean;
}

interface PreviewRuntimeError {
  message: string;
  line?: number;
  col?: number;
}

export function BuilderPreview({
  mode,
  html,
  chatTitle,
  lastUserMessage,
  isGenerating,
  onRegenerate,
  onSaveToLibrary,
  onFixApp,
  isSaved = false,
}: BuilderPreviewProps) {
  const [view, setView] = useState<'preview' | 'code'>('preview');
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [refreshKey, setRefreshKey] = useState(0);
  const [copied, setCopied] = useState(false);
  const [previewError, setPreviewError] = useState<PreviewRuntimeError | null>(null);

  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareIsLocal, setShareIsLocal] = useState(false);
  const [shareLoading, setShareLoading] = useState(false);
  const lastSharedHtmlRef = useRef<string | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Automatically switch to Preview tab and clear stale errors whenever new HTML arrives
  useEffect(() => {
    if (html) {
      setView('preview');
      setPreviewError(null);
    }
  }, [html]);

  // Listen for runtime JS errors reported by the sandboxed preview iframe
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const payload = event.data as
        | { source?: string; message?: string; line?: number; col?: number }
        | undefined;
      if (!payload || payload.source !== 'xavrox-preview-error') return;
      setPreviewError({
        message: typeof payload.message === 'string' && payload.message.trim()
          ? payload.message.trim()
          : 'JavaScript error',
        line: typeof payload.line === 'number' ? payload.line : undefined,
        col: typeof payload.col === 'number' ? payload.col : undefined,
      });
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  // Clean up any fallback Blob URL on unmount or HTML change
  useEffect(() => {
    if (lastSharedHtmlRef.current !== html) {
      lastSharedHtmlRef.current = null;
      setShareUrl(null);
      setShareIsLocal(false);
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    }
  }, [html]);

  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, []);

  const srcDocHtml = useMemo(() => (html ? injectIframeErrorBridge(html) : ''), [html]);

  const isWebsite = mode === 'website';
  const emptyTitle = isWebsite ? 'Website Preview' : 'App Preview';
  const emptySubtitle = isWebsite
    ? 'Send a prompt like "Build a modern portfolio website" to generate and preview your responsive site here.'
    : 'Send a prompt like "Build a clean todo app" to build and test your live interactive app here.';
  const EmptyIcon = isWebsite ? Globe : AppWindow;

  const handleCopyCode = async () => {
    if (!html) return;
    try {
      await navigator.clipboard.writeText(html);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    if (!html) return;
    const filename = buildHtmlFilename(chatTitle, mode);
    downloadHtmlFile(html, filename);
  };

  const handlePreviewClick = () => {
    setView('preview');
    if (html) {
      setPreviewError(null);
      setRefreshKey((k) => k + 1);
    }
  };

  const handleReload = () => {
    setPreviewError(null);
    setRefreshKey((k) => k + 1);
  };

  const handleTriggerFix = () => {
    if (!html || !previewError || !onFixApp || isGenerating) return;
    const lineInfo =
      typeof previewError.line === 'number' ? ` (line ${previewError.line})` : '';
    onFixApp(html, `${previewError.message}${lineInfo}`);
  };

  const handleGetLink = async () => {
    if (!html) return;
    setShareModalOpen(true);

    if (lastSharedHtmlRef.current === html && shareUrl) {
      return;
    }

    setShareLoading(true);
    setShareIsLocal(false);
    try {
      const resp = await fetch('/api/shares', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          html,
          title: chatTitle,
          mode: isWebsite ? 'website' : 'app',
        }),
      });

      if (resp.ok) {
        const data = (await resp.json()) as { path?: string };
        if (data.path) {
          const fullUrl = `${window.location.origin}${data.path}`;
          setShareUrl(fullUrl);
          setShareIsLocal(false);
          lastSharedHtmlRef.current = html;
          return;
        }
      }
      throw new Error('Share endpoint unavailable');
    } catch {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
      }
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const localUrl = URL.createObjectURL(blob);
      blobUrlRef.current = localUrl;
      setShareUrl(localUrl);
      setShareIsLocal(true);
      lastSharedHtmlRef.current = html;
    } finally {
      setShareLoading(false);
    }
  };

  return (
    <section
      aria-label={emptyTitle}
      className="flex h-full min-h-0 flex-col bg-[#F9F9F9] dark:bg-[#0b1220]"
    >
      {/* Clean top toolbar */}
      <div className="flex items-center justify-between gap-2 border-b border-neutral-200 bg-white px-3 py-2 sm:px-4 dark:border-white/10 dark:bg-[#131c2e]">
        {/* Preview / Code toggle */}
        <div className="flex items-center gap-1 rounded-lg bg-neutral-100 p-0.5 dark:bg-white/8">
          <button
            type="button"
            onClick={() => setView('preview')}
            className={`flex min-h-[32px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#0d9488] ${
              view === 'preview'
                ? 'bg-white text-neutral-950 shadow-xs dark:bg-[#0b1220] dark:text-slate-100'
                : 'text-neutral-600 hover:text-neutral-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Preview</span>
          </button>
          <button
            type="button"
            onClick={() => setView('code')}
            className={`flex min-h-[32px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#0d9488] ${
              view === 'code'
                ? 'bg-white text-neutral-950 shadow-xs dark:bg-[#0b1220] dark:text-slate-100'
                : 'text-neutral-600 hover:text-neutral-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>Code</span>
          </button>
        </div>

        {/* Viewport & reload controls */}
        {view === 'preview' && html && (
          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-0.5 rounded-lg border border-neutral-200 bg-white p-0.5 dark:border-white/10 dark:bg-[#0b1220]">
              <button
                type="button"
                onClick={() => setViewport('desktop')}
                aria-label="Desktop preview width"
                title="Desktop view"
                className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                  viewport === 'desktop'
                    ? 'bg-neutral-900 text-white dark:bg-[#0d9488]'
                    : 'text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-slate-400 dark:hover:bg-white/10'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewport('mobile')}
                aria-label="Mobile preview width"
                title="Mobile view"
                className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                  viewport === 'mobile'
                    ? 'bg-neutral-900 text-white dark:bg-[#0d9488]'
                    : 'text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-slate-400 dark:hover:bg-white/10'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleReload}
              aria-label="Reload preview"
              title="Reload preview"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-[#0d9488] dark:border-white/10 dark:bg-[#0b1220] dark:text-slate-300 dark:hover:bg-white/10"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Main Preview / Code Viewport */}
      <div className="relative flex flex-1 min-h-0 flex-col overflow-hidden p-3 sm:p-4">
        {!html ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-300 bg-white p-6 text-center dark:border-white/15 dark:bg-[#131c2e]">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-neutral-100 text-[#0d9488] dark:bg-white/8 dark:text-[#2dd4bf]">
              <EmptyIcon className="h-6 w-6" />
            </div>
            <h2 className="font-display mt-3.5 text-base font-semibold text-neutral-900 dark:text-slate-100">
              {isGenerating
                ? isWebsite
                  ? 'Building your website...'
                  : 'Building your app...'
                : emptyTitle}
            </h2>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-neutral-500 dark:text-slate-400">
              {isGenerating
                ? 'Your live interactive preview will appear here automatically once ready.'
                : emptySubtitle}
            </p>
          </div>
        ) : view === 'preview' ? (
          <div className="flex flex-1 min-h-0 flex-col gap-2.5">
            {previewError && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-100"
              >
                <div className="flex min-w-0 flex-1 items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <div className="min-w-0">
                    <p className="font-semibold">This app has an error. Tap Fix App.</p>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-rose-700/90 dark:text-rose-300/90">
                      {previewError.message}
                      {typeof previewError.line === 'number' ? ` (line ${previewError.line})` : ''}
                    </p>
                  </div>
                </div>
                {onFixApp && (
                  <button
                    type="button"
                    onClick={handleTriggerFix}
                    disabled={isGenerating}
                    className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-lg bg-[#0d9488] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0f766e] disabled:opacity-50"
                  >
                    <Wrench className={`h-3.5 w-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
                    <span>{isGenerating ? 'Fixing...' : 'Fix App'}</span>
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-1 min-h-0 items-stretch justify-center overflow-auto">
              <div
                className={`h-full min-h-[300px] overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm transition-all duration-200 dark:border-white/10 ${
                  viewport === 'mobile' ? 'w-[390px] max-w-full' : 'w-full'
                }`}
              >
                {/* Strictly sandboxed opaque-origin iframe (no allow-same-origin) */}
                <iframe
                  ref={iframeRef}
                  key={`${refreshKey}-${html.length}`}
                  title={emptyTitle}
                  srcDoc={srcDocHtml}
                  sandbox="allow-scripts allow-forms allow-modals"
                  className="h-full w-full border-0 bg-white"
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 min-h-0 flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#131c2e]">
            <div className="flex items-center justify-between border-b border-neutral-100 bg-neutral-50 px-3.5 py-2 text-[11px] text-neutral-500 dark:border-white/10 dark:bg-[#0b1220] dark:text-slate-400">
              <span className="font-mono-code truncate">
                {buildHtmlFilename(chatTitle, mode)}
              </span>
              <span className="tabular-nums">
                {html.split('\n').length} lines
              </span>
            </div>
            <pre className="flex-1 overflow-auto p-4 text-[12.5px] leading-relaxed text-neutral-900 dark:text-slate-100">
              <code className="font-mono-code whitespace-pre">{html}</code>
            </pre>
          </div>
        )}
      </div>

      {/* Action buttons BELOW the Live Preview once built */}
      {html && (
        <div
          className="grid shrink-0 grid-cols-2 gap-2 border-t border-neutral-200 bg-white p-3 sm:flex sm:flex-wrap sm:items-center sm:px-4 dark:border-white/10 dark:bg-[#131c2e]"
        >
          <button
            type="button"
            onClick={handlePreviewClick}
            className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#0d9488] ${
              view === 'preview'
                ? 'border-[#0d9488]/45 bg-[#0d9488]/10 text-[#0f766e] dark:text-[#2dd4bf]'
                : 'border-neutral-200 bg-white text-neutral-800 hover:bg-neutral-50 dark:border-white/10 dark:bg-[#0b1220] dark:text-slate-200'
            }`}
          >
            <Eye className="h-3.5 w-3.5 shrink-0" />
            <span>Preview</span>
          </button>

          <button
            type="button"
            onClick={handleCopyCode}
            className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-medium whitespace-nowrap text-neutral-800 transition-colors hover:bg-neutral-50 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-[#0d9488] dark:border-white/10 dark:bg-[#0b1220] dark:text-slate-200 dark:hover:bg-white/10"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 shrink-0 text-[#0d9488]" />
                <span className="text-[#0d9488]">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 shrink-0" />
                <span>Copy Code</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-medium whitespace-nowrap text-neutral-800 transition-colors hover:bg-neutral-50 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-[#0d9488] dark:border-white/10 dark:bg-[#0b1220] dark:text-slate-200 dark:hover:bg-white/10"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span>Download</span>
          </button>

          {onSaveToLibrary && (
            <button
              type="button"
              onClick={onSaveToLibrary}
              className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#0d9488] ${
                isSaved
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-emerald-300'
                  : 'border-neutral-200 bg-white text-neutral-800 hover:bg-neutral-50 hover:text-neutral-950 dark:border-white/10 dark:bg-[#0b1220] dark:text-slate-200 dark:hover:bg-white/10'
              }`}
            >
              {isSaved ? (
                <>
                  <BookmarkCheck className="h-3.5 w-3.5 shrink-0" />
                  <span>Saved</span>
                </>
              ) : (
                <>
                  <BookmarkPlus className="h-3.5 w-3.5 shrink-0" />
                  <span>Save to Library</span>
                </>
              )}
            </button>
          )}

          {onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              disabled={isGenerating}
              className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-medium whitespace-nowrap text-neutral-800 transition-colors hover:bg-neutral-50 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-[#0d9488] disabled:opacity-50 dark:border-white/10 dark:bg-[#0b1220] dark:text-slate-200 dark:hover:bg-white/10"
            >
              <RotateCw className="h-3.5 w-3.5 shrink-0" />
              <span>Create Again</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleGetLink}
            className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-neutral-950 px-3 py-2 text-xs font-medium whitespace-nowrap text-white transition-colors hover:bg-[#0d9488] focus-visible:outline-2 focus-visible:outline-[#0d9488] dark:bg-[#0d9488] dark:hover:bg-[#0f766e]"
          >
            <Link2 className="h-3.5 w-3.5 shrink-0 text-[#2dd4bf] dark:text-white" />
            <span>Open / Link</span>
          </button>
        </div>
      )}

      <ShareLinkModal
        open={shareModalOpen}
        mode={mode}
        shareUrl={shareUrl}
        isLocalFallback={shareIsLocal}
        loading={shareLoading}
        lastUserMessage={lastUserMessage}
        onDownload={handleDownload}
        onClose={() => setShareModalOpen(false)}
      />
    </section>
  );
}
