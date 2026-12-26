import { useRef, useState } from 'react';
import {
  AlertTriangle,
  AppWindow,
  Bookmark,
  BookmarkCheck,
  Box,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Gamepad2,
  Globe,
  Pause,
  Pencil,
  Play,
  Presentation,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import type {
  AppMode,
  ChatMessage,
  PresentationTheme,
  SavedImage,
  SavedVideo,
  Scene3DData,
  SlideItem,
} from '../types/chat';
import {
  buildHtmlFilename,
  downloadHtmlFile,
  extractHtmlFromMessage,
  extractHtmlTitle,
  limitBuildProseLines,
  stripHtmlBlocksForBuildChat,
} from '../lib/htmlExtractor';
import {
  formatModelLabel,
  formatShortTime,
  isRtlText,
} from '../lib/text';
import { AttachmentStrip } from './AttachmentStrip';
import { MarkdownRenderer } from './MarkdownRenderer';
import { MusicPromptCard } from './MusicPromptCard';
import { buildPresentationHtml } from './PresentationPreviewModal';
import { XavroxLogo } from './XavroxLogo';

interface MessageItemProps {
  message: ChatMessage;
  mode: AppMode;
  chatTitle: string;
  canRetry: boolean;
  onRetry: () => void;
  onSelectArtifact?: (html: string) => void;
  onSaveGame?: (html: string, title: string) => void;
  isGameSaved?: boolean;
  onSaveArtifact?: (html: string, mode: 'website' | 'app' | 'code_runner', title: string) => void;
  isArtifactSaved?: boolean;
  onSaveImage?: (image: SavedImage) => void;
  savedImageUrls?: Set<string>;
  onSaveVideo?: (video: SavedVideo) => void;
  savedVideoUrls?: Set<string>;
  onSelectSlides?: (slides: SlideItem[], title: string, theme?: PresentationTheme, hideCredit?: boolean) => void;
  onSaveSlides?: (slides: SlideItem[], title: string, theme?: PresentationTheme, hideCredit?: boolean) => void;
  isSlidesSaved?: boolean;
  onSelectScene3D?: (scene: Scene3DData, title: string) => void;
  onSave3DModel?: (scene: Scene3DData, title: string) => void;
  is3DModelSaved?: boolean;
  onSaveReport?: (content: string, title: string) => void;
  isReportSaved?: boolean;
  isSpeaking?: boolean;
  onToggleListen?: (message: ChatMessage) => void;
  onRemoveAttachment?: (messageId: string, attachmentId: string) => void;
  onRegenerateImage?: (image: SavedImage) => void;
  onEditImage?: (image: SavedImage) => void;
}

function BackupVideoPromptCard({ prompt }: { prompt: string }) {
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      setCopiedPrompt(false);
    }
  };

  return (
    <div className="mt-3 rounded-2xl border border-[#008982]/30 bg-white p-3.5 shadow-2xs">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#006B65]">
        <Sparkles className="h-3.5 w-3.5 text-[#008982]" aria-hidden="true" />
        <span>Ready Video Prompt</span>
      </div>
      <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-neutral-800">
        {prompt}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void handleCopyPrompt()}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-neutral-950 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#008982]"
        >
          {copiedPrompt ? (
            <>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copy Prompt</span>
            </>
          )}
        </button>
        <a
          href="https://labs.google/fx/tools/flow"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#008982]/40 bg-[#008982]/10 px-3.5 text-xs font-semibold text-[#006B65] transition-colors hover:bg-[#008982] hover:text-white"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Open Google Flow</span>
        </a>
      </div>
    </div>
  );
}

export function MessageItem({
  message,
  mode,
  chatTitle,
  canRetry,
  onRetry,
  onSelectArtifact,
  onSaveGame,
  isGameSaved = false,
  onSaveArtifact,
  isArtifactSaved = false,
  onSaveImage,
  savedImageUrls,
  onSaveVideo,
  savedVideoUrls,
  onSelectSlides,
  onSaveSlides,
  isSlidesSaved = false,
  onSelectScene3D,
  onSave3DModel,
  is3DModelSaved = false,
  onSaveReport,
  isReportSaved = false,
  isSpeaking = false,
  onToggleListen,
  onRemoveAttachment,
  onRegenerateImage,
  onEditImage,
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [codeExpanded, setCodeExpanded] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const handleCopy = async (textToCopy: string) => {
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleCopyArtifactCode = async (codeText: string) => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCodeCopied(true);
      window.setTimeout(() => setCodeCopied(false), 1800);
    } catch {
      setCodeCopied(false);
    }
  };

  if (message.role === 'user') {
    const rtl = isRtlText(message.content);
    const hasAttachments = Boolean(message.attachments && message.attachments.length > 0);
    return (
      <div className="animate-message-enter flex justify-end">
        <div className="flex max-w-[86%] flex-col items-end sm:max-w-[78%]">
          {hasAttachments && (
            <AttachmentStrip
              attachments={message.attachments!}
              variant="bubble"
              onRemove={
                onRemoveAttachment
                  ? (attId) => onRemoveAttachment(message.id, attId)
                  : undefined
              }
              className="mb-1.5 justify-end"
            />
          )}
          {message.content.trim() && (
            <div
              dir={rtl ? 'rtl' : 'ltr'}
              className={`whitespace-pre-wrap break-words rounded-3xl bg-[#F4F4F5] px-4 py-2.5 text-[15px] text-neutral-950 ${
                rtl ? 'font-urdu text-right leading-[1.95]' : 'text-left leading-relaxed'
              }`}
            >
              {message.content}
            </div>
          )}
          <div className="mt-1 flex items-center justify-end gap-2 px-1.5 text-[11px] text-neutral-400 tabular-nums">
            <span>{formatShortTime(message.createdAt)}</span>
          </div>
        </div>
      </div>
    );
  }

  if (message.isError) {
    const isSoftNotice =
      message.errorCode === 'BILLING_REQUIRED' ||
      message.errorCode === 'VIDEO_LIMIT' ||
      message.errorCode === 'QUEUE_FULL';
    const hideRetry =
      message.errorCode === 'BILLING_REQUIRED' ||
      message.errorCode === 'VIDEO_LIMIT';
    return (
      <div className="animate-message-enter flex items-start gap-3">
        <XavroxLogo size={28} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <div
            className={`rounded-2xl border px-4 py-3.5 ${
              isSoftNotice
                ? 'border-amber-200 bg-amber-50'
                : 'border-rose-200 bg-rose-50'
            }`}
          >
            <div
              className={`flex items-start gap-2.5 ${
                isSoftNotice ? 'text-amber-900' : 'text-rose-900'
              }`}
            >
              <AlertTriangle
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  isSoftNotice ? 'text-amber-600' : 'text-rose-600'
                }`}
              />
              <div className="min-w-0 flex-1">
                <p
                  className={`text-sm font-medium ${
                    isSoftNotice ? 'text-amber-950' : 'text-rose-950'
                  }`}
                >
                  {message.content || 'All models are busy right now. Please wait 1 minute and tap Retry.'}
                </p>
                {message.debugText && (
                  <p className="mt-1 font-mono text-[11px] text-neutral-500">
                    {message.debugText}
                  </p>
                )}

                {canRetry && !hideRetry && (
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onRetry}
                      className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-800 transition-colors hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-rose-500"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Retry</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
          {message.backupVideoPrompt && (
            <BackupVideoPromptCard prompt={message.backupVideoPrompt} />
          )}
        </div>
      </div>
    );
  }

  const isHtmlArtifactMode =
    mode === 'app' ||
    mode === 'website' ||
    mode === 'game' ||
    mode === 'code_runner';
  const artifactHtml = isHtmlArtifactMode ? extractHtmlFromMessage(message.content) : null;
  const rawStrippedProse = artifactHtml
    ? stripHtmlBlocksForBuildChat(message.content)
    : isHtmlArtifactMode
      ? stripHtmlBlocksForBuildChat(message.content)
      : message.content;
  const proseContent = artifactHtml
    ? limitBuildProseLines(rawStrippedProse, 3)
    : rawStrippedProse;
  const ArtifactIcon =
    mode === 'game'
      ? Gamepad2
      : mode === 'code_runner'
        ? Code2
        : mode === 'website'
          ? Globe
          : AppWindow;
  const fallbackArtifactName =
    mode === 'game'
      ? 'XAVROX Game'
      : mode === 'code_runner'
        ? 'XAVROX Code'
        : mode === 'website'
          ? 'XAVROX Website'
          : 'XAVROX App';
  const artifactDisplayName = artifactHtml
    ? extractHtmlTitle(artifactHtml, chatTitle || fallbackArtifactName)
    : chatTitle || fallbackArtifactName;
  const filename = buildHtmlFilename(artifactDisplayName, mode);

  return (
    <div className="animate-message-enter flex items-start gap-3">
      <XavroxLogo size={28} className="mt-1 shrink-0" />
      <div className="min-w-0 flex-1">
        {proseContent ? (
          <MarkdownRenderer content={proseContent} />
        ) : artifactHtml ? (
          <p className="text-[15px] text-neutral-800 dark:text-slate-200">
            {mode === 'game'
              ? 'Your playable game is ready! Tap Open Preview to play.'
              : mode === 'code_runner'
                ? 'Your code is ready and running in the preview.'
                : mode === 'website'
                  ? 'Your website is ready in the preview panel.'
                  : 'Your app is ready in the preview panel.'}
          </p>
        ) : null}

        {/* Generated image card inside Chat with Download, Create Again, and Edit buttons */}
        {message.generatedImage && (
          <div className="animate-image-reveal mt-3 max-w-md overflow-hidden rounded-3xl border border-neutral-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#131c2e]">
            <img
              src={message.generatedImage.dataUrl}
              alt={message.generatedImage.prompt || message.generatedImage.title}
              referrerPolicy="no-referrer"
              className={`w-full bg-neutral-100 object-cover ${
                message.generatedImage.aspectRatio === '9:16'
                  ? 'aspect-[9/16] max-h-[420px] object-contain'
                  : message.generatedImage.aspectRatio === '16:9'
                    ? 'aspect-video'
                    : 'aspect-square'
              }`}
            />
            <div className="space-y-2.5 border-t border-neutral-100 p-3">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-neutral-900">
                  {message.generatedImage.title}
                </p>
                {(message.generatedImage.style || message.generatedImage.model) && (
                  <p className="text-[11px] text-neutral-500">
                    {message.generatedImage.style ? (
                      <span className="capitalize">{message.generatedImage.style} style</span>
                    ) : null}
                    {message.generatedImage.style && message.generatedImage.model ? ' · ' : null}
                    {message.generatedImage.model ? (
                      <span className="font-mono-code text-[#008982]">
                        Model: {message.generatedImage.model}
                      </span>
                    ) : null}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <a
                  href={message.generatedImage.dataUrl}
                  download={`xavrox-${message.generatedImage.style || 'image'}.${
                    message.generatedImage.dataUrl.startsWith('data:image/png') ? 'png' : 'jpg'
                  }`}
                  target={message.generatedImage.dataUrl.startsWith('http') ? '_blank' : undefined}
                  rel={message.generatedImage.dataUrl.startsWith('http') ? 'noopener noreferrer' : undefined}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-neutral-950 px-3 text-xs font-semibold text-white transition-all duration-150 hover:bg-[#008982] active:scale-95"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </a>
                {onSaveImage && (
                  <button
                    type="button"
                    onClick={() => onSaveImage(message.generatedImage!)}
                    className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-all duration-150 active:scale-95 ${
                      savedImageUrls?.has(message.generatedImage.dataUrl)
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                        : 'border-[#008982]/40 bg-[#008982]/10 text-[#006B65] hover:bg-[#008982]/20'
                    }`}
                  >
                    {savedImageUrls?.has(message.generatedImage.dataUrl) ? (
                      <>
                        <BookmarkCheck className="h-3.5 w-3.5" />
                        <span>Saved</span>
                      </>
                    ) : (
                      <>
                        <Bookmark className="h-3.5 w-3.5" />
                        <span>Save to Library</span>
                      </>
                    )}
                  </button>
                )}
                {onRegenerateImage && (
                  <button
                    type="button"
                    onClick={() => onRegenerateImage(message.generatedImage!)}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3 text-xs font-semibold text-neutral-800 transition-all duration-150 hover:border-[#008982] hover:bg-neutral-50 active:scale-95"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Create Again</span>
                  </button>
                )}
                {onEditImage && (
                  <button
                    type="button"
                    onClick={() => onEditImage(message.generatedImage!)}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3 text-xs font-semibold text-neutral-800 transition-all duration-150 hover:border-[#008982] hover:bg-neutral-50 active:scale-95"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Compact artifact summary card in App / Website / Game / Code Runner tabs */}
        {artifactHtml && (
          <div className="mt-3 overflow-hidden rounded-2xl border border-neutral-200 bg-[#F9F9F9] dark:border-white/10 dark:bg-[#131c2e]">
            <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#0d9488] ring-1 ring-neutral-200 dark:bg-[#0b1220] dark:text-[#2dd4bf] dark:ring-white/10">
                  <ArtifactIcon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-neutral-950 dark:text-slate-100">
                    {artifactDisplayName}
                  </p>
                  <p className="font-mono-code truncate text-[11px] text-neutral-500 dark:text-slate-400">
                    {filename}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {onSelectArtifact && (
                  <button
                    type="button"
                    onClick={() => onSelectArtifact(artifactHtml)}
                    className="flex min-h-[32px] items-center gap-1.5 rounded-lg bg-[#0d9488] px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#0f766e]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Open Preview</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => downloadHtmlFile(artifactHtml, filename)}
                  className="flex min-h-[32px] items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-xs font-medium text-neutral-800 transition-colors hover:border-[#0d9488]/45 hover:text-[#0d9488] dark:border-white/10 dark:bg-[#0b1220] dark:text-slate-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </button>

                {mode === 'game' && onSaveGame && (
                  <button
                    type="button"
                    onClick={() => onSaveGame(artifactHtml, artifactDisplayName)}
                    className={`flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      isGameSaved
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-emerald-300'
                        : 'border-[#0d9488]/40 bg-[#0d9488]/10 text-[#0f766e] hover:bg-[#0d9488]/20 dark:text-[#2dd4bf]'
                    }`}
                  >
                    {isGameSaved ? (
                      <>
                        <BookmarkCheck className="h-3.5 w-3.5" />
                        <span>Saved</span>
                      </>
                    ) : (
                      <>
                        <Bookmark className="h-3.5 w-3.5" />
                        <span>Save to Library</span>
                      </>
                    )}
                  </button>
                )}

                {(mode === 'website' || mode === 'app' || mode === 'code_runner') &&
                  onSaveArtifact && (
                    <button
                      type="button"
                      onClick={() =>
                        onSaveArtifact(artifactHtml, mode, artifactDisplayName)
                      }
                      className={`flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                        isArtifactSaved
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-emerald-300'
                          : 'border-[#0d9488]/40 bg-[#0d9488]/10 text-[#0f766e] hover:bg-[#0d9488]/20 dark:text-[#2dd4bf]'
                      }`}
                    >
                      {isArtifactSaved ? (
                        <>
                          <BookmarkCheck className="h-3.5 w-3.5" />
                          <span>Saved</span>
                        </>
                      ) : (
                        <>
                          <Bookmark className="h-3.5 w-3.5" />
                          <span>Save to Library</span>
                        </>
                      )}
                    </button>
                  )}

                <button
                  type="button"
                  onClick={() => setCodeExpanded((prev) => !prev)}
                  aria-expanded={codeExpanded}
                  className="flex min-h-[32px] items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-xs font-medium text-neutral-700 transition-colors hover:border-[#0d9488]/45 hover:text-[#0d9488] dark:border-white/10 dark:bg-[#0b1220] dark:text-slate-300"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  <span>{codeExpanded ? 'Hide Code' : 'View Code'}</span>
                </button>
              </div>
            </div>

            {codeExpanded && (
              <div className="border-t border-neutral-200 bg-white dark:border-white/10 dark:bg-[#0b1220]">
                <div className="flex items-center justify-between border-b border-neutral-100 bg-neutral-50 px-3.5 py-1.5 text-[11px] text-neutral-500 dark:border-white/8 dark:bg-[#131c2e] dark:text-slate-400">
                  <span className="tabular-nums">
                    {artifactHtml.split('\n').length} lines
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyArtifactCode(artifactHtml)}
                    className="inline-flex items-center gap-1 font-medium text-[#0d9488] hover:text-[#0f766e] dark:text-[#2dd4bf]"
                  >
                    {codeCopied ? (
                      <>
                        <Check className="h-3 w-3" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy Code</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="max-h-72 overflow-auto p-3.5 text-[12px] leading-relaxed text-neutral-900 dark:text-slate-100">
                  <code className="font-mono-code whitespace-pre">{artifactHtml}</code>
                </pre>
              </div>
            )}
          </div>
        )}

        {/* Interactive 3D Scene card */}
        {message.scene3d && (
          <div className="mt-3 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-neutral-200 bg-[#F9F9F9] px-3.5 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#008982] ring-1 ring-neutral-200">
                  <Box className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-neutral-950">
                    {message.scene3d.title || '3D Model Ready'}
                  </p>
                  <p className="truncate text-[11px] text-neutral-500">
                    {message.scene3d.objects.length} 3D shapes
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {onSelectScene3D && (
                  <button
                    type="button"
                    onClick={() =>
                      onSelectScene3D(message.scene3d!, message.scene3d!.title || chatTitle || '3D Model')
                    }
                    className="flex min-h-[32px] items-center gap-1.5 rounded-lg bg-neutral-950 px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-[#008982]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Open 3D Viewer</span>
                  </button>
                )}
                {onSave3DModel && (
                  <button
                    type="button"
                    onClick={() =>
                      onSave3DModel(message.scene3d!, message.scene3d!.title || chatTitle || '3D Model')
                    }
                    className={`flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      is3DModelSaved
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                        : 'border-[#008982]/40 bg-[#008982]/10 text-[#006B65] hover:bg-[#008982]/20'
                    }`}
                  >
                    {is3DModelSaved ? (
                      <>
                        <BookmarkCheck className="h-3.5 w-3.5" />
                        <span>Saved</span>
                      </>
                    ) : (
                      <>
                        <Bookmark className="h-3.5 w-3.5" />
                        <span>Save to Library</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
            <p className="px-1 text-[11px] font-medium text-amber-700">
              This is a 3D preview, not an actual 3D model file.
            </p>
            {message.debugText && (
              <p className="px-1 font-mono text-[11px] text-neutral-500">
                {message.debugText}
              </p>
            )}
          </div>
        )}

        {/* Presentation slides card */}
        {message.slides && message.slides.length > 0 && (() => {
          const deckTitle = message.presentationTitle || chatTitle || 'Presentation';
          const deckTheme = message.presentationTheme || 'dark';
          return (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-neutral-200 bg-[#F9F9F9] px-3.5 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#008982] ring-1 ring-neutral-200">
                  <Presentation className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-neutral-950">
                    {deckTitle}
                  </p>
                  <p className="truncate text-[11px] capitalize text-neutral-500">
                    {message.slides.length} slides · {deckTheme} theme
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {onSelectSlides && (
                  <button
                    type="button"
                    onClick={() =>
                      onSelectSlides(
                        message.slides!,
                        deckTitle,
                        deckTheme,
                        Boolean(message.hidePresentationCredit)
                      )
                    }
                    className="flex min-h-[32px] items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-xs font-medium text-neutral-800 transition-colors hover:border-[#008982]/45 hover:text-[#008982]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Open Slides</span>
                  </button>
                )}
                {onSaveSlides && (
                  <button
                    type="button"
                    onClick={() =>
                      onSaveSlides(
                        message.slides!,
                        deckTitle,
                        deckTheme,
                        Boolean(message.hidePresentationCredit)
                      )
                    }
                    className={`flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      isSlidesSaved
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                        : 'border-[#008982]/40 bg-[#008982]/10 text-[#006B65] hover:bg-[#008982]/20'
                    }`}
                  >
                    {isSlidesSaved ? (
                      <>
                        <BookmarkCheck className="h-3.5 w-3.5" />
                        <span>Saved</span>
                      </>
                    ) : (
                      <>
                        <Bookmark className="h-3.5 w-3.5" />
                        <span>Save to Library</span>
                      </>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const slug =
                      deckTitle
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, '-')
                        .replace(/^-+|-+$/g, '')
                        .slice(0, 40) || 'xavrox-presentation';
                    downloadHtmlFile(
                      buildPresentationHtml(
                        deckTitle,
                        message.slides!,
                        deckTheme,
                        Boolean(message.hidePresentationCredit)
                      ),
                      `${slug}.html`
                    );
                  }}
                  className="flex min-h-[32px] items-center gap-1.5 rounded-lg bg-neutral-950 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-[#008982]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>.html</span>
                </button>
              </div>
            </div>
          );
        })()}

        {/* Generated Video inline player */}
        {message.generatedVideo && (() => {
          const vid = message.generatedVideo;
          const isSaved = Boolean(savedVideoUrls?.has(vid.url));
          const downloadHref = vid.url.startsWith('/api/media/')
            ? `${vid.url}?download=1`
            : vid.url;
          const handleTogglePlay = () => {
            const el = videoRef.current;
            if (!el) return;
            if (el.paused) {
              void el.play().catch(() => {});
            } else {
              el.pause();
            }
          };
          return (
            <div className="animate-image-reveal mt-3 max-w-md overflow-hidden rounded-3xl border border-neutral-200 bg-white shadow-sm dark:border-white/10 dark:bg-[#131c2e]">
              <video
                ref={videoRef}
                controls
                playsInline
                preload="metadata"
                src={vid.url}
                onPlay={() => setIsVideoPlaying(true)}
                onPause={() => setIsVideoPlaying(false)}
                onEnded={() => setIsVideoPlaying(false)}
                className="aspect-video w-full bg-neutral-950 object-contain"
              />
              <div className="space-y-2.5 border-t border-neutral-100 p-3">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-neutral-900">
                    {vid.title || 'Generated Video'}
                  </p>
                  {(vid.aspectRatio || vid.durationSec) && (
                    <p className="text-[11px] text-neutral-500">
                      {vid.aspectRatio ? vid.aspectRatio : null}
                      {vid.aspectRatio && vid.durationSec ? ' · ' : null}
                      {vid.durationSec ? `${vid.durationSec}s` : null}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-[#008982] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#006B65]"
                  >
                    {isVideoPlaying ? (
                      <>
                        <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        <span>Play</span>
                      </>
                    )}
                  </button>
                  <a
                    href={downloadHref}
                    download="xavrox-video.mp4"
                    target={vid.url.startsWith('/api/media/') ? undefined : '_blank'}
                    rel={vid.url.startsWith('/api/media/') ? undefined : 'noopener noreferrer'}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-neutral-950 px-3 text-xs font-semibold text-white transition-colors hover:bg-[#008982]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Download</span>
                  </a>
                  {onSaveVideo && (
                    <button
                      type="button"
                      onClick={() =>
                        onSaveVideo({
                          id: message.id,
                          videoUrl: vid.url,
                          mimeType: vid.mimeType || 'video/mp4',
                          title: vid.title || chatTitle || 'XAVROX Video',
                          prompt: vid.prompt || vid.title || '',
                          aspectRatio: vid.aspectRatio || '16:9',
                          durationSec: vid.durationSec || 8,
                          model: message.model || 'agnes-video-2.5-flash',
                          createdAt: message.createdAt,
                        })
                      }
                      className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors ${
                        isSaved
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                          : 'border-neutral-200 bg-white text-neutral-800 hover:border-[#008982] hover:text-[#006B65]'
                      }`}
                    >
                      {isSaved ? (
                        <>
                          <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Saved</span>
                        </>
                      ) : (
                        <>
                          <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Save to Library</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {!message.isError && message.backupVideoPrompt && (
          <BackupVideoPromptCard prompt={message.backupVideoPrompt} />
        )}

        {/* Free Music Prompt + Web Audio Beat Player */}
        {message.musicCard && <MusicPromptCard data={message.musicCard} />}

        {/* Generated Music/Audio inline player */}
        {message.generatedAudio && (
          <div className="mt-3 max-w-md overflow-hidden rounded-3xl border border-neutral-200 bg-white p-3.5 shadow-sm space-y-2.5">
            <p className="truncate text-xs font-semibold text-neutral-900">
              {message.generatedAudio.title || 'Generated Audio'}
            </p>
            <audio
              controls
              preload="metadata"
              src={message.generatedAudio.url}
              className="w-full"
            />
            <div className="flex justify-end">
              <a
                href={`${message.generatedAudio.url}?download=1`}
                download={`xavrox-audio.${
                  message.generatedAudio.mimeType.includes('wav') ? 'wav' : 'mp3'
                }`}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-neutral-950 px-3 text-xs font-semibold text-white transition-colors hover:bg-[#008982]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download</span>
              </a>
            </div>
          </div>
        )}

        {/* Clean unboxed metadata & action bar */}
        <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-neutral-500">
          {message.model && (
            <span className="truncate text-[11px] font-medium text-[#008982]">
              {formatModelLabel(message.model)}
            </span>
          )}

          <span aria-hidden="true" className="text-neutral-300">·</span>
          <span className="tabular-nums text-[11px] text-neutral-400">
            {formatShortTime(message.createdAt)}
          </span>

          {message.searchSources && message.searchSources.length > 0 && (
            <div className="w-full pt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-neutral-500">
              {message.searchSources.map((src, i) => (
                <a
                  key={`${src.url}-${i}`}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex max-w-xs items-center gap-1 hover:text-[#008982] hover:underline"
                  title={src.title}
                >
                  <Globe className="h-3 w-3 shrink-0 text-[#008982]/80" />
                  <span className="truncate">Source: {src.title}</span>
                  <ExternalLink className="h-2.5 w-2.5 shrink-0 text-neutral-400" />
                </a>
              ))}
            </div>
          )}

          <div className="ml-auto flex flex-wrap items-center gap-1">
            {mode === 'chat' && message.content.trim().length > 0 && onToggleListen && (
              <button
                type="button"
                onClick={() => onToggleListen(message)}
                className={`flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#008982] ${
                  isSpeaking
                    ? 'bg-[#008982]/12 text-[#006B65]'
                    : 'text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900'
                }`}
                aria-label={isSpeaking ? 'Stop listening' : 'Listen to reply'}
              >
                {isSpeaking ? (
                  <>
                    <Square className="h-3 w-3 fill-current text-[#008982]" />
                    <span className="text-[#006B65]">Stop</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Listen</span>
                  </>
                )}
              </button>
            )}

            {mode === 'deep_research' && message.content.trim().length > 0 && onSaveReport && (
              <button
                type="button"
                onClick={() => onSaveReport(message.content, chatTitle || 'Research Report')}
                className={`flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  isReportSaved
                    ? 'text-emerald-700'
                    : 'text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900'
                }`}
              >
                {isReportSaved ? (
                  <>
                    <BookmarkCheck className="h-3.5 w-3.5" />
                    <span>Saved</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="h-3.5 w-3.5" />
                    <span>Save to Library</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => handleCopy(artifactHtml ?? message.content)}
              className="flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-[#008982]"
              aria-label={artifactHtml ? 'Copy code' : 'Copy response'}
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#008982]" />
                  <span className="text-[#008982]">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>{artifactHtml ? 'Copy Code' : 'Copy'}</span>
                </>
              )}
            </button>

            {canRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-[#008982]"
                aria-label="Retry response"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Retry</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
