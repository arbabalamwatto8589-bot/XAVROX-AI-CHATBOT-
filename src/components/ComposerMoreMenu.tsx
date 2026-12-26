import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Box,
  Brain,
  Check,
  Clapperboard,
  Code2,
  FileText,
  FolderKanban,
  Gamepad2,
  Globe,
  Image as ImageIcon,
  Layers,
  MessageSquare,
  Moon,
  MoreHorizontal,
  Music,
  Search,
  ShieldCheck,
  Sun,
  Terminal,
  Telescope,
  TrendingUp,
  Volume2,
  Zap,
} from 'lucide-react';
import type { AppTheme } from '../types/chat';

export type MoreMenuModeId =
  | 'chat'
  | 'app'
  | 'website'
  | 'images'
  | 'voice'
  | 'library'
  | 'deep_research'
  | 'projects'
  | 'canvas'
  | 'memory'
  | 'pdf_chat'
  | 'code_runner'
  | 'game'
  | 'model3d'
  | 'trading'
  | 'assistant'
  | 'automation'
  | 'video_gen'
  | 'music_gen'
  | 'privacy';

export const MORE_MENU_MODES: Array<{
  id: MoreMenuModeId;
  label: string;
  icon: typeof MessageSquare;
}> = [
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'app', label: 'App Build', icon: Code2 },
  { id: 'website', label: 'Website', icon: Globe },
  { id: 'images', label: 'Images', icon: ImageIcon },
  { id: 'voice', label: 'Voice Gen', icon: Volume2 },
  { id: 'library', label: 'Library', icon: BookOpen },
  { id: 'deep_research', label: 'Deep Research', icon: Telescope },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'canvas', label: 'Canvas', icon: Layers },
  { id: 'memory', label: 'Memory', icon: Brain },
  { id: 'pdf_chat', label: 'PDF Chat', icon: FileText },
  { id: 'code_runner', label: 'Code Runner', icon: Terminal },
  { id: 'game', label: 'Game Build', icon: Gamepad2 },
  { id: 'model3d', label: '3D Model', icon: Box },
  { id: 'trading', label: 'Trading', icon: TrendingUp },
  { id: 'assistant', label: 'Assistant', icon: Bot },
  { id: 'automation', label: 'Automation', icon: Zap },
  { id: 'video_gen', label: 'Video Gen', icon: Clapperboard },
  { id: 'music_gen', label: 'Music Gen', icon: Music },
  { id: 'privacy', label: 'Privacy', icon: ShieldCheck },
];

interface ComposerMoreMenuProps {
  activeId: MoreMenuModeId | null;
  activeModelId: string;
  isFallback?: boolean;
  onSelectMode: (id: MoreMenuModeId) => void;
  /** 'up' attaches above the composer box (full width on mobile); 'down' drops from top header */
  placement?: 'up' | 'down';
  theme?: AppTheme;
  onToggleTheme?: () => void;
}

export function ComposerMoreMenu({
  activeId,
  activeModelId: _activeModelId,
  isFallback: _isFallback = false,
  onSelectMode,
  placement = 'up',
  theme,
  onToggleTheme,
}: ComposerMoreMenuProps) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      setSearchQuery('');
      return;
    }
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

  const filteredModes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return MORE_MENU_MODES;
    return MORE_MENU_MODES.filter((item) => item.label.toLowerCase().includes(q));
  }, [searchQuery]);

  return (
    <div
      ref={containerRef}
      className={placement === 'down' ? 'relative shrink-0' : 'shrink-0'}
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="More modes"
        title="More modes"
        className={`relative z-50 flex min-h-[34px] shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-all duration-200 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#0d9488] sm:gap-1.5 sm:px-3 ${
          open
            ? 'border-[#0d9488] bg-[#0d9488]/10 text-[#0f766e] dark:text-[#2dd4bf]'
            : 'border-neutral-200 bg-white text-neutral-700 hover:border-[#0d9488]/45 hover:bg-neutral-50 hover:text-neutral-950 dark:border-white/10 dark:bg-[#182338] dark:text-slate-200'
        }`}
      >
        <MoreHorizontal className="h-3.5 w-3.5 shrink-0 text-neutral-600 dark:text-slate-300" aria-hidden="true" />
        <span>More</span>
      </button>

      {open && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setOpen(false)}
            className="animate-backdrop-fade fixed inset-0 z-40 bg-black/15 backdrop-blur-[3px] dark:bg-black/45"
          />
          <div
            role="menu"
            aria-label="Modes and tools"
            className={
              placement === 'up'
                ? 'animate-menu-enter absolute inset-x-0 bottom-full z-50 mb-2 flex max-h-[55vh] w-full flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl shadow-black/15 dark:border-white/10 dark:bg-[#131c2e] sm:left-auto sm:right-0 sm:w-[360px]'
                : 'animate-menu-enter fixed left-3 right-3 top-14 z-50 flex max-h-[55vh] flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl shadow-black/15 dark:border-white/10 dark:bg-[#131c2e] sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[360px]'
            }
          >
            {/* Fixed top line showing optional theme toggle aligned right */}
            {onToggleTheme && theme && (
              <div className="flex shrink-0 items-center justify-end gap-2 border-b border-neutral-100 bg-neutral-50/90 px-3.5 py-2 dark:border-white/8 dark:bg-[#182338]">
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-neutral-200 bg-white px-2 py-0.5 text-[11px] font-medium text-neutral-700 transition-all duration-200 hover:border-[#0d9488]/50 hover:text-[#0d9488] dark:border-white/10 dark:bg-[#131c2e] dark:text-slate-200"
                >
                  {theme === 'dark' ? (
                    <Sun className="h-3 w-3 text-[#0d9488]" aria-hidden="true" />
                  ) : (
                    <Moon className="h-3 w-3 text-[#0d9488]" aria-hidden="true" />
                  )}
                  <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
                </button>
              </div>
            )}

            {/* Search box at the top of the grid */}
            <div className="shrink-0 border-b border-neutral-100 bg-white px-2.5 py-2 dark:border-white/8 dark:bg-[#131c2e]">
              <div className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 transition-colors focus-within:border-[#0d9488]/60 focus-within:bg-white dark:border-white/10 dark:bg-[#182338]">
                <Search className="h-3.5 w-3.5 shrink-0 text-neutral-400" aria-hidden="true" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search modes..."
                  aria-label="Search modes..."
                  className="min-w-0 flex-1 bg-transparent text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none dark:text-slate-100"
                />
              </div>
            </div>

            {/* Scrollable 2-Column Mode Grid */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5">
              {filteredModes.length === 0 ? (
                <p className="py-6 text-center text-xs text-neutral-400">
                  No modes found
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {filteredModes.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isActive}
                        onClick={() => {
                          onSelectMode(item.id);
                          setOpen(false);
                          setSearchQuery('');
                        }}
                        className={`relative flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-center transition-all duration-200 active:scale-[0.97] ${
                          isActive
                            ? 'border-[#0d9488] bg-[#0d9488]/10 text-[#0f766e] shadow-[0_2px_10px_rgba(13,148,136,0.14)] dark:text-[#2dd4bf]'
                            : 'border-neutral-200/80 bg-white text-neutral-700 hover:border-[#0d9488]/40 hover:bg-neutral-50 hover:text-neutral-950 dark:border-white/10 dark:bg-[#182338] dark:text-slate-200'
                        }`}
                      >
                        {isActive && (
                          <span className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#0d9488] text-white">
                            <Check className="h-2.5 w-2.5" aria-hidden="true" />
                          </span>
                        )}
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
                            isActive
                              ? 'bg-[#0d9488] text-white'
                              : 'bg-[#0d9488]/10 text-[#0d9488]'
                          }`}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span
                          className={`text-xs leading-tight ${
                            isActive
                              ? 'font-semibold text-[#0f766e] dark:text-[#2dd4bf]'
                              : 'font-medium text-neutral-800 dark:text-slate-200'
                          }`}
                        >
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
