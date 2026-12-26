import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Code2,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  LayoutGrid,
  MessageSquare,
  MoreHorizontal,
  Settings,
  Volume2,
} from 'lucide-react';
import type { AppMode, SidebarPage } from '../types/chat';

export type BottomNavId = 'chat' | 'app' | 'website' | 'images' | 'voice' | 'more';

interface BottomNavItem {
  id: BottomNavId;
  label: string;
  icon: typeof MessageSquare;
}

const BOTTOM_NAV_ITEMS: BottomNavItem[] = [
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'app', label: 'App Build', icon: Code2 },
  { id: 'website', label: 'Website', icon: Globe },
  { id: 'images', label: 'Images', icon: ImageIcon },
  { id: 'voice', label: 'Voice Gen', icon: Volume2 },
  { id: 'more', label: 'More', icon: MoreHorizontal },
];

const MORE_MENU_ITEMS: Array<{
  page: Exclude<SidebarPage, 'workspace' | 'images'>;
  label: string;
  icon: typeof Settings;
}> = [
  { page: 'customize', label: 'Settings', icon: Settings },
  { page: 'library', label: 'Library', icon: BookOpen },
  { page: 'projects', label: 'Projects', icon: FolderOpen },
  { page: 'explore', label: 'Explore', icon: LayoutGrid },
];

interface BottomNavBarProps {
  activePage: SidebarPage;
  mode: AppMode;
  runningTabs?: Partial<Record<BottomNavId, number>>;
  onSelectTab: (tab: BottomNavId) => void;
  onSelectPage?: (page: Exclude<SidebarPage, 'workspace'>) => void;
}

export function BottomNavBar({
  activePage,
  mode,
  runningTabs,
  onSelectTab,
  onSelectPage,
}: BottomNavBarProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [lineStyle, setLineStyle] = useState<{ left: number; width: number; opacity: number }>({
    left: 0,
    width: 0,
    opacity: 0,
  });

  useEffect(() => {
    if (!moreOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [moreOpen]);

  const isMorePage =
    activePage === 'customize' ||
    activePage === 'library' ||
    activePage === 'projects' ||
    activePage === 'explore';

  const activeTab: BottomNavId | null =
    activePage === 'images'
      ? 'images'
      : isMorePage
        ? 'more'
        : activePage === 'workspace'
          ? mode === 'chat' || mode === 'app' || mode === 'website' || mode === 'voice'
            ? mode
            : 'more'
          : null;

  useEffect(() => {
    if (!activeTab) {
      setLineStyle((prev) => ({ ...prev, opacity: 0 }));
      return;
    }
    const updateLine = () => {
      const el = tabRefs.current[activeTab];
      if (!el) return;
      const lineWidth = Math.max(20, Math.round(el.offsetWidth * 0.65));
      const left = el.offsetLeft + Math.round((el.offsetWidth - lineWidth) / 2);
      setLineStyle({ left, width: lineWidth, opacity: 1 });
    };

    updateLine();
    const frameId = window.requestAnimationFrame(updateLine);
    window.addEventListener('resize', updateLine);
    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('resize', updateLine);
    };
  }, [activeTab]);

  return (
    <nav
      aria-label="Primary navigation"
      className="relative z-30 shrink-0 border-t border-neutral-200/80 bg-white/98 px-1.5 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-6px_24px_rgba(0,0,0,0.06)] backdrop-blur-md"
    >
      <div
        ref={moreRef}
        className="relative mx-auto flex max-w-2xl items-center gap-1 overflow-x-auto pb-1 sm:justify-center sm:gap-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {/* Sliding active indicator line */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 h-[2.5px] rounded-full bg-[#008982] transition-all duration-300 ease-out motion-reduce:transition-none"
          style={{
            transform: `translateX(${lineStyle.left}px)`,
            width: `${lineStyle.width}px`,
            opacity: lineStyle.opacity,
          }}
        />

        {BOTTOM_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const activeCount = runningTabs?.[item.id] ?? 0;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[item.id] = el;
              }}
              type="button"
              onClick={() => {
                if (item.id === 'more') {
                  setMoreOpen((prev) => !prev);
                } else {
                  setMoreOpen(false);
                  onSelectTab(item.id);
                }
              }}
              aria-current={isActive ? 'page' : undefined}
              aria-expanded={item.id === 'more' ? moreOpen : undefined}
              className={`relative flex min-h-[38px] shrink-0 items-center justify-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-all duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008982] sm:gap-1.5 sm:px-3.5 sm:text-xs ${
                isActive
                  ? 'bg-[#008982]/12 text-[#008982] shadow-2xs dark:bg-[#008982]/20 dark:text-[#14b8a6]'
                  : 'bg-transparent text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900'
              }`}
            >
              <Icon
                className={`h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4 ${
                  isActive ? 'text-[#008982] dark:text-[#14b8a6]' : 'text-neutral-500'
                }`}
                aria-hidden="true"
              />
              <span className="whitespace-nowrap">{item.label}</span>
              {activeCount > 0 && (
                <span
                  aria-label={`${activeCount} running`}
                  className={`h-2 w-2 animate-pulse rounded-full ${
                    isActive ? 'bg-[#008982]' : 'bg-[#008982]'
                  }`}
                />
              )}
            </button>
          );
        })}

        {moreOpen && (
          <div
            role="menu"
            aria-label="More options"
            className="animate-fade-up fixed right-3 bottom-16 z-50 w-48 overflow-hidden rounded-2xl border border-neutral-200 bg-white p-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.14)] sm:right-auto sm:left-1/2 sm:translate-x-28"
          >
            {MORE_MENU_ITEMS.map((entry) => {
              const Icon = entry.icon;
              const selected = activePage === entry.page;
              return (
                <button
                  key={entry.page}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMoreOpen(false);
                    if (onSelectPage) {
                      onSelectPage(entry.page);
                    } else {
                      onSelectTab('more');
                    }
                  }}
                  className={`flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold transition-colors ${
                    selected
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-neutral-800 hover:bg-neutral-100 hover:text-neutral-950'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      selected ? 'text-blue-600' : 'text-neutral-500'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{entry.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </nav>
  );
}
