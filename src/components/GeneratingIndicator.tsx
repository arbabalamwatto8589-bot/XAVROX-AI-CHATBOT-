import { useEffect, useState } from 'react';
import { Clapperboard, Image as ImageIcon } from 'lucide-react';
import type { AppMode, BackgroundTask, VoicePersona } from '../types/chat';
import { XavroxLogo } from './XavroxLogo';

interface GeneratingIndicatorProps {
  task: BackgroundTask;
  currentMode?: AppMode | string;
  voicePersona?: VoicePersona;
  onPause?: (taskId: string) => void;
  onResume?: (taskId: string) => void;
  onCancel?: (taskId: string) => void;
}

const TIME_SENSITIVE_REGEX =
  /\b(aj|aaj|abhi|price|qeemat|rate|petrol|diesel|gold|sona|dollar|news|khabar|mausam|weather|score|match|today|latest|current)\b/i;
const URDU_TIME_SENSITIVE =
  /(آج|ابھی|قیمت|ریٹ|پیٹرول|ڈیزل|گولڈ|سونا|ڈالر|خبر|موسم|میچ|تازہ)/;

function isLivePrompt(text: string): boolean {
  if (!text) return false;
  return TIME_SENSITIVE_REGEX.test(text) || URDU_TIME_SENSITIVE.test(text);
}

function getBaseLabel(task: BackgroundTask, elapsedSec: number, currentMode?: string): string {
  const stage = (task.stage || '').toLowerCase();
  const effectiveMode = currentMode || task.mode || (task.type as string);

  if (stage.includes('shorter version') || stage.includes('too long')) {
    return 'App was too long, making a shorter version...';
  }
  if (stage.includes('fixing')) {
    return task.stage;
  }
  if (stage.includes('reading your image') || stage.includes('reading photo')) {
    return 'Reading your image...';
  }

  // 1. App Build
  if (effectiveMode === 'app') {
    if (elapsedSec >= 16) return 'Almost ready...';
    if (elapsedSec >= 8) return 'Writing code...';
    return 'Building your app...';
  }

  // 2. Website
  if (effectiveMode === 'website') {
    if (elapsedSec >= 16) return 'Almost ready...';
    if (elapsedSec >= 8) return 'Designing layout...';
    return 'Building your website...';
  }

  // 3. Game Build
  if (effectiveMode === 'game') {
    if (elapsedSec >= 16) return 'Almost ready...';
    if (elapsedSec >= 8) return 'Writing game logic...';
    return 'Building your game...';
  }

  // 4. Images
  if (effectiveMode === 'images' || task.type === 'image' || stage.includes('creating image')) {
    if (elapsedSec >= 16) return 'Almost ready...';
    if (elapsedSec >= 8) return 'Adding details...';
    return 'Creating your image...';
  }

  // 5. Video Gen
  if (effectiveMode === 'video_gen') {
    if (elapsedSec >= 16) return 'Almost ready...';
    if (elapsedSec >= 8) return 'Rendering frames...';
    return 'Creating your video...';
  }

  // 6. Voice Gen
  if (effectiveMode === 'voice') {
    if (elapsedSec >= 16) return 'Almost ready...';
    if (elapsedSec >= 8) return 'Generating audio...';
    return 'Preparing voice...';
  }

  // 7. Deep Research
  if (effectiveMode === 'deep_research') {
    if (elapsedSec >= 16) return 'Almost ready...';
    if (elapsedSec >= 8) return 'Analyzing sources...';
    return 'Researching...';
  }

  // 8. PDF Chat
  if (effectiveMode === 'pdf_chat') {
    if (elapsedSec >= 16) return 'Almost ready...';
    if (elapsedSec >= 8) return 'Reading pages...';
    return 'Reading your PDF...';
  }

  // 9. Code Runner
  if (effectiveMode === 'code_runner') {
    if (elapsedSec >= 16) return 'Almost ready...';
    if (elapsedSec >= 8) return 'Preparing output...';
    return 'Running code...';
  }

  // 10. 3D Model
  if (effectiveMode === 'model3d') {
    if (elapsedSec >= 16) return 'Almost ready...';
    if (elapsedSec >= 8) return 'Assembling shapes...';
    return 'Building 3D model...';
  }

  // 11. Trading
  if (effectiveMode === 'trading') {
    if (elapsedSec >= 16) return 'Almost ready...';
    if (elapsedSec >= 8) return 'Analyzing prices...';
    return 'Checking the market...';
  }

  // 12. Assistant
  if (effectiveMode === 'assistant') {
    if (elapsedSec >= 16) return 'Almost ready...';
    if (elapsedSec >= 8) return 'Processing...';
    return 'Listening...';
  }

  // 13. Automation
  if (effectiveMode === 'automation') {
    if (elapsedSec >= 16) return 'Almost ready...';
    if (elapsedSec >= 8) return 'Configuring rules...';
    return 'Setting up automation...';
  }

  // 14. Music Gen
  if (effectiveMode === 'music_gen') {
    if (elapsedSec >= 16) return 'Almost ready...';
    if (elapsedSec >= 8) return 'Composing beat...';
    return 'Creating music...';
  }

  // 15. Canvas
  if (effectiveMode === 'canvas') {
    return 'Opening canvas...';
  }

  // 16. Memory
  if (effectiveMode === 'memory') {
    return 'Remembering...';
  }

  // 17. Projects
  if (effectiveMode === 'projects') {
    return 'Loading project...';
  }

  // 18. Library
  if (effectiveMode === 'library') {
    return 'Loading library...';
  }

  // Chat mode (default)
  const isLive = isLivePrompt(task.title || '') || stage.includes('searching') || stage.includes('search');
  if (isLive) {
    if (elapsedSec >= 16) return 'Almost ready...';
    if (elapsedSec >= 8) return 'Writing answer...';
    if (elapsedSec >= 2) return 'Searching the web...';
    return 'Thinking...';
  }

  if (elapsedSec >= 16) return 'Almost ready...';
  if (elapsedSec >= 8) return 'Writing answer...';
  return 'Thinking...';
}

export function GeneratingIndicator({ task, currentMode, onCancel }: GeneratingIndicatorProps) {
  const activeMode = currentMode || task.mode || (task.type as string);
  const [elapsedSec, setElapsedSec] = useState(() => {
    const start = new Date(task.createdAt).getTime();
    return Number.isFinite(start) ? Math.max(0, Math.floor((Date.now() - start) / 1000)) : 0;
  });

  // When mode changes, reset elapsed seconds immediately so the text resets
  useEffect(() => {
    setElapsedSec(0);
  }, [activeMode]);

  useEffect(() => {
    if (task.type === 'image') return;
    const startMs = new Date(task.createdAt).getTime();
    const tick = () => {
      if (Number.isFinite(startMs)) {
        setElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
      } else {
        setElapsedSec((s) => s + 1);
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [task.type, task.createdAt, activeMode]);

  if (task.type === 'video_gen') {
    const isQueueWait =
      (task.stage || '').toLowerCase().includes('queue') ||
      (task.stage || '').toLowerCase().includes('waiting in the video');
    const attempt = task.attempt ?? 1;
    const total = task.total ?? 18;
    const pct = Math.min(95, Math.max(10, Math.round(task.progress || 12)));
    return (
      <div
        className="animate-message-enter flex items-start gap-3"
        role="status"
        aria-live="polite"
      >
        <XavroxLogo size={28} className="mt-1 shrink-0" />
        <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#0d9488]/25 bg-white shadow-xs dark:border-white/10 dark:bg-[#131c2e]">
          <div className="animate-shimmer flex aspect-video w-full flex-col items-center justify-center gap-2 border-b border-neutral-100 px-4 dark:border-white/8">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0d9488]/12 text-[#0d9488]">
              <Clapperboard className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="text-xs font-medium text-neutral-600 dark:text-slate-300">
              {isQueueWait ? 'Waiting in the video queue...' : 'Generating video...'}
            </p>
          </div>

          <div className="p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-neutral-950 dark:text-slate-100">
                <span className="truncate">
                  {isQueueWait ? `Attempt ${attempt}/${total}` : 'Generating video...'}
                </span>
              </div>
              <span className="shrink-0 font-mono text-xs font-semibold text-[#0d9488] tabular-nums">
                {elapsedSec}s
              </span>
            </div>

            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-[#0d9488] transition-all duration-700 ease-out"
                style={{ width: `${pct}%` }}
              />
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2">
              <p className="text-[11px] text-neutral-500 dark:text-slate-400">
                {isQueueWait
                  ? 'Automatically retrying every 10 seconds.'
                  : 'You can keep using other modes while your video generates.'}
              </p>
              {onCancel && (
                <button
                  type="button"
                  onClick={() => onCancel(task.id)}
                  className="shrink-0 rounded-full border border-neutral-300 bg-white px-3 py-1 text-[11px] font-semibold text-neutral-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-white/15 dark:bg-[#182338] dark:text-slate-200"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (task.type === 'image') {
    const pct = Math.min(94, Math.max(18, Math.round(task.progress || 35)));
    return (
      <div
        className="animate-message-enter flex items-start gap-3"
        role="status"
        aria-live="polite"
      >
        <XavroxLogo size={28} className="mt-1 shrink-0" />
        <div className="w-full max-w-xs overflow-hidden rounded-2xl border border-[#0d9488]/25 bg-white shadow-xs dark:border-white/10 dark:bg-[#131c2e]">
          <div className="animate-shimmer flex aspect-square w-full flex-col items-center justify-center gap-2 px-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0d9488]/12 text-[#0d9488]">
              <ImageIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="text-xs font-medium text-neutral-600 dark:text-slate-300">
              Creating your image...
            </p>
          </div>
          <div className="space-y-2 border-t border-neutral-100 p-3 dark:border-white/8">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-[#0d9488] transition-all duration-700 ease-out"
                style={{ width: `${pct}%` }}
              />
            </div>
            {onCancel && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => onCancel(task.id)}
                  className="rounded-full border border-neutral-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-neutral-600 hover:border-rose-300 hover:text-rose-600 dark:border-white/15 dark:bg-[#182338] dark:text-slate-300"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const baseLabel = getBaseLabel(task, elapsedSec, currentMode);

  return (
    <div
      className="animate-message-enter flex items-start gap-3"
      role="status"
      aria-live="polite"
    >
      <XavroxLogo size={28} className="mt-1 shrink-0" />
      <div className="min-w-0 flex-1 pt-1">
        <div className="flex items-center gap-2 text-[15px] font-medium tracking-wide text-neutral-500 select-none dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <span className="animate-dot-bounce-1 inline-block h-2 w-2 rounded-full bg-[#0d9488]" />
            <span className="animate-dot-bounce-2 inline-block h-2 w-2 rounded-full bg-[#0d9488]" />
            <span className="animate-dot-bounce-3 inline-block h-2 w-2 rounded-full bg-[#0d9488]" />
          </span>
          <span>{baseLabel}</span>
        </div>
      </div>
    </div>
  );
}
