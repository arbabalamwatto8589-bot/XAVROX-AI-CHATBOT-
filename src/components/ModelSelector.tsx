import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Zap } from 'lucide-react';
import type { FreeModelInfo } from '../types/chat';

export const FAST_MODEL_PRESETS = [
  {
    id: 'auto',
    shortLabel: 'Auto',
    name: 'Auto',
    description: 'Automatically chooses the best free model for your mode',
  },
  {
    id: 'gemini-3.8-flash',
    shortLabel: 'Flash',
    name: 'Flash',
    description: 'Smart free model for apps, code, research, and trading',
  },
  {
    id: 'gemini-3.5-flash-lite',
    shortLabel: 'Flash Lite',
    name: 'Flash Lite',
    description: 'Fastest free model for everyday chat and assistant replies',
  },
] as const;

interface ModelSelectorProps {
  selectedModel: string;
  models: FreeModelInfo[];
  onSelect: (modelId: string) => void;
  openUpward?: boolean;
}

export function ModelSelector({
  selectedModel,
  onSelect,
  openUpward = false,
}: ModelSelectorProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const activePreset =
    FAST_MODEL_PRESETS.find((p) => p.id === selectedModel) ?? FAST_MODEL_PRESETS[0];
  const buttonLabel = activePreset.shortLabel;

  return (
    <div ref={containerRef} className="relative min-w-0 max-w-[140px] sm:max-w-[180px]">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Selected mode: ${activePreset.name}`}
        className={`relative flex min-h-[34px] max-w-full items-center gap-1 rounded-full border bg-white px-2.5 py-1 text-left text-xs font-semibold text-neutral-800 transition-all duration-200 hover:border-[#0d9488]/50 hover:bg-neutral-50 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-[#0d9488] dark:border-white/10 dark:bg-[#182338] dark:text-slate-200 ${
          open ? 'z-50 border-[#0d9488]' : 'border-neutral-200'
        }`}
      >
        <Zap className="h-3.5 w-3.5 shrink-0 text-[#0d9488]" aria-hidden="true" />
        <span className="truncate whitespace-nowrap">{buttonLabel}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-neutral-500 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setOpen(false)}
            className="animate-backdrop-fade fixed inset-0 z-40 bg-black/15 backdrop-blur-[3px] dark:bg-black/45"
          />
          <div
            role="listbox"
            aria-label="XAVROX AI Model"
            className={`animate-menu-enter absolute left-0 z-50 w-[min(300px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl shadow-black/15 dark:border-white/10 dark:bg-[#131c2e] ${
              openUpward ? 'bottom-full mb-2' : 'top-full mt-2'
            }`}
          >
            <div className="border-b border-neutral-100 px-3.5 py-2.5 dark:border-white/8">
              <p className="text-xs font-semibold text-neutral-900 dark:text-slate-100">XAVROX AI Model</p>
              <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-slate-400">
                Automatic smart switching stays enabled
              </p>
            </div>

            <div className="space-y-1 p-1.5">
              {FAST_MODEL_PRESETS.map((preset) => {
                const isSelected =
                  selectedModel === preset.id ||
                  (!FAST_MODEL_PRESETS.some((p) => p.id === selectedModel) &&
                    preset.id === 'auto');
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onSelect(preset.id);
                      setOpen(false);
                    }}
                    className={`flex w-full items-start justify-between gap-2.5 rounded-xl border px-3 py-2 text-left transition-all duration-200 ${
                      isSelected
                        ? 'border-[#0d9488] bg-[#0d9488]/10 text-[#0f766e] dark:text-[#2dd4bf]'
                        : 'border-transparent text-neutral-800 hover:bg-neutral-100 dark:text-slate-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-[13px] font-semibold ${
                          isSelected
                            ? 'text-[#0f766e] dark:text-[#2dd4bf]'
                            : 'text-neutral-900 dark:text-slate-100'
                        }`}
                      >
                        {preset.name}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-snug text-neutral-500 dark:text-slate-400">
                        {preset.description}
                      </p>
                    </div>
                    {isSelected && (
                      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#0d9488] text-white">
                        <Check className="h-2.5 w-2.5" aria-hidden="true" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
