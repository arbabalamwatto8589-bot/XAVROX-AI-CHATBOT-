import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Mic, Square, X } from 'lucide-react';
import type { AppMode, AppTheme, ChatAttachment, FreeModelInfo, SavedImage } from '../types/chat';
import { isRtlText } from '../lib/text';
import { AttachmentStrip } from './AttachmentStrip';
import { ModelSelector } from './ModelSelector';
import { UploadMenuButton } from './UploadMenuButton';
import { ComposerMoreMenu, type MoreMenuModeId } from './ComposerMoreMenu';

interface ComposerProps {
  value: string;
  mode: AppMode;
  isGenerating: boolean;
  disabled: boolean;
  selectedModel: string;
  models: FreeModelInfo[];
  attachments: ChatAttachment[];
  editingImage?: SavedImage | null;
  focusKey?: number;
  onCancelEditImage?: () => void;
  onSelectImages: (files: File[]) => void;
  onSelectFiles: (files: File[]) => void;
  onCapturePhoto: (file: File) => void;
  onRemoveAttachment: (attachmentId: string) => void;
  onSelectModel: (modelId: string) => void;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  onOpenVoice: () => void;
  activeMoreModeId: MoreMenuModeId | null;
  activeMoreModelId: string;
  moreModelIsFallback?: boolean;
  onSelectMoreMode: (id: MoreMenuModeId) => void;
  theme?: AppTheme;
  onToggleTheme?: () => void;
}

const PLACEHOLDER_BY_MODE: Partial<Record<AppMode, string>> = {
  chat: 'Ask anything...',
  app: 'Describe the app you want...',
  website: 'Describe the website you want...',
  game: 'Describe the game you want...',
  code_runner: 'Describe code or an interactive tool to run in preview...',
  deep_research: 'Enter a research topic for a report with Google sources...',
  pdf_chat: 'Upload a PDF, TXT, or image (max 10MB) and ask a question...',
  model3d: 'What 3D model should I make? (e.g. modern house, car)...',
  trading: 'Ask about markets, coins, stocks, or gold prices...',
  assistant: 'Ask about reminders, to-do list, or saved memory...',
  automation: 'Write a rule (e.g. add a summary after every answer)...',
  video_gen: 'Describe your video scene',
  music_gen: 'Describe the song or beat mood (pop, hip hop, sufi, electronic)...',
  voice: 'Type text to convert to voice...',
};

export function Composer({
  value,
  mode,
  isGenerating,
  disabled,
  selectedModel,
  models,
  attachments,
  editingImage = null,
  focusKey = 0,
  onCancelEditImage,
  onSelectImages,
  onSelectFiles,
  onCapturePhoto,
  onRemoveAttachment,
  onSelectModel,
  onChange,
  onSend,
  onStop,
  onOpenVoice,
  activeMoreModeId,
  activeMoreModelId,
  moreModelIsFallback = false,
  onSelectMoreMode,
  theme,
  onToggleTheme,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [sendPopping, setSendPopping] = useState(false);

  useEffect(() => {
    if (focusKey > 0) {
      textareaRef.current?.focus();
    }
  }, [focusKey]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, 160);
    el.style.height = `${Math.max(44, nextHeight)}px`;
  }, [value]);

  const rtlInput = isRtlText(value);
  const hasReadyAttachment = attachments.some((a) => a.status === 'ready');
  const isReadingAttachment = attachments.some((a) => a.status === 'reading');
  const canSend =
    (value.trim().length > 0 || hasReadyAttachment) &&
    !disabled &&
    !isReadingAttachment;

  const triggerSend = () => {
    if (!canSend) return;
    setSendPopping(true);
    window.setTimeout(() => setSendPopping(false), 260);
    onSend();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      triggerSend();
    }
  };

  return (
    <div className="shrink-0 bg-white px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] transition-colors duration-200 dark:bg-[#0b1220] sm:px-6">
      <div className="mx-auto max-w-2xl">
        <div className="relative rounded-3xl border border-neutral-200 bg-[#F4F4F5] p-2 shadow-sm transition-all duration-200 focus-within:border-[#0d9488]/60 focus-within:bg-white focus-within:shadow-[0_6px_24px_rgba(13,148,136,0.1)] dark:border-white/10 dark:bg-[#131c2e] dark:focus-within:border-[#0d9488]/70 dark:focus-within:bg-[#131c2e]">
          {editingImage && (
            <div className="mx-2 mt-1 mb-1 flex items-center justify-between gap-2 rounded-2xl border border-[#0d9488]/30 bg-white px-3 py-1.5 text-xs text-neutral-700 dark:bg-[#182338] dark:text-slate-200">
              <div className="flex min-w-0 items-center gap-2">
                <img
                  src={editingImage.dataUrl}
                  alt={editingImage.title}
                  className="h-6 w-6 shrink-0 rounded-md object-cover"
                />
                <span className="truncate">
                  Describe changes for: <strong>{editingImage.prompt || editingImage.title}</strong>
                </span>
              </div>
              {onCancelEditImage && (
                <button
                  type="button"
                  onClick={onCancelEditImage}
                  aria-label="Cancel image edit"
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          {attachments.length > 0 && (
            <AttachmentStrip
              attachments={attachments}
              onRemove={onRemoveAttachment}
              variant="composer"
              className="px-2 pt-1.5 pb-1"
            />
          )}

          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            dir="auto"
            maxLength={12000}
            placeholder={PLACEHOLDER_BY_MODE[mode]}
            aria-label="Message input"
            disabled={disabled && !isGenerating}
            className={`max-h-[160px] min-h-[44px] w-full resize-none bg-transparent px-3 pt-2 pb-1 text-[15px] leading-relaxed text-neutral-950 placeholder:text-neutral-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-100 dark:placeholder:text-slate-400 ${
              rtlInput ? 'font-urdu text-right' : 'text-left'
            }`}
          />

          {/* Exact row order: + , Flash Lite (ModelSelector), Voice, More, Send */}
          <div className="flex items-center justify-between gap-1.5 px-1 pt-1 sm:gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1 sm:flex-nowrap sm:gap-1.5">
              <UploadMenuButton
                onSelectImages={onSelectImages}
                onSelectFiles={onSelectFiles}
                onCapturePhoto={onCapturePhoto}
                openUpward
                iconVariant="plus"
                disabled={disabled}
              />

              <ModelSelector
                selectedModel={selectedModel}
                models={models}
                onSelect={onSelectModel}
                openUpward
              />

              <button
                type="button"
                onClick={onOpenVoice}
                aria-label="Start live voice chat"
                title="Live voice chat"
                className="flex min-h-[34px] shrink-0 items-center gap-1 rounded-full border border-neutral-200 bg-white px-2.5 py-1 text-xs font-medium whitespace-nowrap text-neutral-700 transition-all duration-200 hover:border-[#0d9488]/50 hover:bg-neutral-50 hover:text-neutral-950 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0d9488] dark:border-white/10 dark:bg-[#182338] dark:text-slate-200 sm:gap-1.5 sm:px-3"
              >
                <Mic className="h-3.5 w-3.5 shrink-0 text-[#0d9488]" aria-hidden="true" />
                <span>Voice</span>
              </button>

              <ComposerMoreMenu
                activeId={activeMoreModeId}
                activeModelId={activeMoreModelId}
                isFallback={moreModelIsFallback}
                onSelectMode={onSelectMoreMode}
                placement="up"
                theme={theme}
                onToggleTheme={onToggleTheme}
              />
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {isGenerating && (
                <button
                  type="button"
                  onClick={onStop}
                  className="flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-neutral-300 bg-neutral-950 px-3.5 text-xs font-semibold text-white transition-all duration-200 hover:border-rose-600 hover:bg-rose-600 focus-visible:outline-2 focus-visible:outline-[#0d9488]"
                  aria-label="Stop"
                  title="Stop"
                >
                  <Square className="h-3 w-3 fill-current" />
                  <span>Stop</span>
                </button>
              )}
              <button
                type="button"
                onClick={triggerSend}
                disabled={!canSend}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-all duration-200 focus-visible:outline-2 focus-visible:outline-[#0d9488] ${
                  sendPopping ? 'animate-send-pop' : ''
                } ${
                  canSend
                    ? 'animate-send-pulse bg-[#0d9488] text-white shadow-sm shadow-[#0d9488]/25 hover:bg-[#0f766e]'
                    : 'cursor-not-allowed bg-neutral-200 text-neutral-400 dark:bg-slate-800 dark:text-slate-500'
                }`}
                aria-label="Send message"
                title="Send message"
              >
                <ArrowUp className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>
        <p className="mt-1.5 text-center text-[11px] text-neutral-400">
          Built by Mr. Arbab
        </p>
      </div>
    </div>
  );
}
