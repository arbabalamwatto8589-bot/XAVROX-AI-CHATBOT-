import { useEffect, useRef, useState } from 'react';
import { Check, Cpu } from 'lucide-react';
import {
  getShortModelName,
  stripModelProviderPrefix,
  type ActiveModelOption,
} from '../lib/models';

interface ActiveModelPillProps {
  /** Exact real model ID currently active / used by the API */
  activeModelId: string;
  /** Currently selected model ID (matches checkmark in dropdown) */
  selectedModelId: string;
  /** True when primary model failed and fallback model is active (orange dot) */
  isFallback?: boolean;
  /** Options shown in the compact dropdown for the current mode */
  options: ActiveModelOption[];
  /** Optional heading shown inside the compact popup */
  heading: string;
  onSelect: (modelId: string) => void;
}

export function ActiveModelPill({
  activeModelId,
  selectedModelId,
  isFallback = false,
  options,
  heading,
  onSelect,
}: ActiveModelPillProps) {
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

  const cleanActiveId = stripModelProviderPrefix(activeModelId);
  const cleanSelectedId = stripModelProviderPrefix(selectedModelId);
  const shortLabel = getShortModelName(cleanActiveId);

  return (
    <div ref={containerRef} className="relative min-w-0 shrink">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={isFallback ? `${cleanActiveId} (fallback active)` : cleanActiveId}
        aria-label={`Active model: ${cleanActiveId}${isFallback ? ' (fallback)' : ''}`}
        className="flex min-h-[30px] max-w-full sm:max-w-[205px] items-center gap-1 rounded-full border border-neutral-300/75 bg-neutral-200/75 px-2 py-0.5 text-[10.5px] font-medium text-neutral-700 transition-colors hover:bg-neutral-200 hover:text-neutral-950 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#008982]"
      >
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            isFallback ? 'bg-amber-500' : 'bg-emerald-500'
          }`}
        />
        <Cpu className="h-3 w-3 shrink-0 text-neutral-500" aria-hidden="true" />
        <span className="truncate font-mono sm:hidden">{shortLabel}</span>
        <span className="hidden truncate font-mono sm:inline">{cleanActiveId}</span>
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={heading}
          className="animate-fade-up absolute bottom-full left-0 z-50 mb-2 w-[min(268px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl shadow-black/15 sm:left-auto sm:right-0"
        >
          <div className="border-b border-neutral-100 px-3 py-2">
            <p className="text-[11px] font-semibold text-neutral-900">{heading}</p>
          </div>

          <div className="max-h-64 space-y-0.5 overflow-y-auto p-1.5">
            {options.map((opt) => {
              const isSelected = cleanSelectedId === opt.id;
              const isFallbackActiveHere = isFallback && cleanActiveId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onSelect(opt.id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
                    isSelected
                      ? 'bg-[#008982]/10 text-[#006B65]'
                      : 'text-neutral-800 hover:bg-neutral-100'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          isFallbackActiveHere ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                      />
                      <span className="truncate font-mono text-[11.5px] font-semibold">
                        {opt.id}
                      </span>
                    </div>
                    <p className="mt-0.5 pl-3 text-[10.5px] text-neutral-500">
                      {opt.subtitle}
                    </p>
                  </div>
                  {isSelected && (
                    <Check className="h-3.5 w-3.5 shrink-0 text-[#008982]" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
