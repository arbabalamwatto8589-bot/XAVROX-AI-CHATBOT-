import { AppWindow, Globe, MessageSquare } from 'lucide-react';
import type { AppMode } from '../types/chat';

interface ModeTabsProps {
  mode: AppMode;
  onChange: (mode: AppMode) => void;
  className?: string;
}

const TABS: Array<{ id: AppMode; label: string; shortLabel: string; icon: typeof MessageSquare }> = [
  { id: 'chat', label: 'Chat', shortLabel: 'Chat', icon: MessageSquare },
  { id: 'app', label: 'App Build', shortLabel: 'App Build', icon: AppWindow },
  { id: 'website', label: 'Website Build', shortLabel: 'Website', icon: Globe },
];

export function ModeTabs({ mode, onChange, className = '' }: ModeTabsProps) {
  const activeIndex = TABS.findIndex((t) => t.id === mode);

  return (
    <div
      role="tablist"
      aria-label="Workspace mode"
      className={`relative grid grid-cols-3 rounded-xl bg-neutral-100 p-1 ${className}`}
    >
      {/* Smooth sliding active indicator */}
      {activeIndex >= 0 && (
        <span
          aria-hidden="true"
          style={{
            transform: `translateX(${activeIndex * 100}%)`,
          }}
          className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/3)] rounded-lg bg-white shadow-sm ring-1 ring-black/5 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
        />
      )}

      {TABS.map((tab) => {
        const Icon = tab.icon;
        const isActive = mode === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={`relative z-10 flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#008982] sm:px-3 ${
              isActive
                ? 'text-neutral-950'
                : 'text-neutral-500 hover:text-neutral-800'
            }`}
          >
            <Icon
              className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                isActive ? 'text-[#008982]' : 'text-neutral-400'
              }`}
              aria-hidden="true"
            />
            <span className="sm:hidden">{tab.shortLabel}</span>
            <span className="hidden sm:inline">{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
