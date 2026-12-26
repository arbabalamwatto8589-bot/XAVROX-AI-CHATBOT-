import { useMemo, useState } from 'react';
import {
  AppWindow,
  BookOpen,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  LayoutGrid,
  MessageSquare,
  Mic,
  Moon,
  PanelLeftClose,
  Plus,
  Search,
  SlidersHorizontal,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { AppTheme, ChatSession, SidebarPage } from '../types/chat';
import { isRtlText } from '../lib/text';
import { XavroxLogo } from './XavroxLogo';

interface SidebarProps {
  sessions: ChatSession[];
  activeChatId: string | null;
  activePage: SidebarPage;
  theme: AppTheme;
  mobileOpen: boolean;
  desktopOpen: boolean;
  onToggleTheme: () => void;
  onCloseMobile: () => void;
  onCollapseDesktop: () => void;
  onNewChat: () => void;
  onSelectPage: (page: SidebarPage) => void;
  onSelectChat: (chatId: string) => void;
  onDeleteChat: (chatId: string) => void;
  onRequestClearAll: () => void;
}

const MENU_ITEMS: Array<{
  id: Exclude<SidebarPage, 'workspace'>;
  label: string;
  icon: typeof ImageIcon;
}> = [
  { id: 'images', label: 'Images', icon: ImageIcon },
  { id: 'library', label: 'Library', icon: BookOpen },
  { id: 'customize', label: 'Settings', icon: SlidersHorizontal },
  { id: 'projects', label: 'Projects', icon: FolderOpen },
  { id: 'explore', label: 'Explore', icon: LayoutGrid },
];

interface GroupedSessions {
  label: string;
  items: ChatSession[];
}

function groupSessionsByDate(sessions: ChatSession[]): GroupedSessions[] {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOf7Days = startOfToday - 7 * 86_400_000;

  const groups: Record<string, ChatSession[]> = {
    Today: [],
    Yesterday: [],
    'Previous 7 days': [],
    Older: [],
  };

  for (const session of sessions) {
    const ts = new Date(session.updatedAt).getTime();
    if (ts >= startOfToday) groups.Today.push(session);
    else if (ts >= startOfYesterday) groups.Yesterday.push(session);
    else if (ts >= startOf7Days) groups['Previous 7 days'].push(session);
    else groups.Older.push(session);
  }

  return Object.entries(groups)
    .filter(([, items]) => items.length > 0)
    .map(([label, items]) => ({ label, items }));
}

export function Sidebar({
  sessions,
  activeChatId,
  activePage,
  theme,
  mobileOpen,
  desktopOpen,
  onToggleTheme,
  onCloseMobile,
  onCollapseDesktop,
  onNewChat,
  onSelectPage,
  onSelectChat,
  onDeleteChat,
  onRequestClearAll,
}: SidebarProps) {
  const [query, setQuery] = useState('');
  const isDark = theme === 'dark';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...sessions].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    if (!q) return sorted;
    return sorted.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [sessions, query]);

  const groups = useMemo(() => groupSessionsByDate(filtered), [filtered]);

  const sidebarContent = (
    <div className="flex h-full w-[280px] flex-col border-r border-neutral-200 bg-white text-neutral-950 transition-colors duration-200 dark:border-white/10 dark:bg-[#0b1220] dark:text-slate-100">
      {/* Brand header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <XavroxLogo size={48} className="shrink-0" />
          <span className="font-display truncate whitespace-nowrap text-[15px] font-semibold tracking-wide text-neutral-950 dark:text-slate-100">
            XAVROX <span className="text-[#0d9488]">AI</span>{' '}
            <span className="text-neutral-600 dark:text-slate-400">CHAT</span>
          </span>
        </div>

        <button
          type="button"
          onClick={onCollapseDesktop}
          className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-[#0d9488] lg:flex"
          aria-label="Collapse sidebar"
          title="Collapse sidebar"
        >
          <PanelLeftClose className="h-[18px] w-[18px]" />
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-[#0d9488] lg:hidden"
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* New Chat button */}
      <div className="px-3 pb-2.5">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 px-4 py-2 text-sm font-medium text-white transition-all duration-200 hover:bg-[#0d9488] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#0d9488]"
        >
          <Plus className="h-4 w-4 shrink-0 text-[#2dd4bf]" />
          <span className="whitespace-nowrap">New Chat</span>
        </button>
      </div>

      {/* Main scroll area containing Menu Items + Recent Chats */}
      <div className="flex-1 overflow-y-auto px-2.5 pb-2">
        {/* Main Menu Items below New Chat */}
        <nav aria-label="Main menu" className="space-y-0.5 pb-2.5">
          {MENU_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  onSelectPage(item.id);
                  onCloseMobile();
                }}
                className={`group flex min-h-[40px] w-full items-center gap-3 rounded-xl border px-3 py-2 text-left text-[14px] transition-all duration-200 focus-visible:outline-2 focus-visible:outline-[#0d9488] ${
                  isActive
                    ? 'border-[#0d9488]/30 bg-[#0d9488]/8 font-semibold text-neutral-950 dark:bg-[#131c2e] dark:text-slate-100'
                    : 'border-transparent font-medium text-neutral-900 hover:bg-neutral-100/90 dark:text-slate-200'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors ${
                    isActive
                      ? 'bg-[#0d9488] text-white'
                      : 'bg-[#0d9488]/10 text-[#0d9488]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mx-1.5 border-t border-neutral-100 dark:border-white/8" />

        {/* Recent Chats Header */}
        <div className="pt-3 pb-1.5">
          <p className="px-2.5 text-[11px] font-semibold tracking-wider text-neutral-400 uppercase">
            Recent Chats
          </p>
        </div>

        {/* Search chats */}
        {sessions.length > 0 && (
          <div className="px-0.5 pb-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search chats…"
                aria-label="Search chat history"
                className="min-h-[36px] w-full rounded-lg border border-neutral-200 bg-neutral-50 pr-3 pl-8 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-[#0d9488] focus:bg-white focus:outline-none dark:border-white/10 dark:bg-[#131c2e] dark:text-slate-100"
              />
            </div>
          </div>
        )}

        {/* Chat History list */}
        <nav aria-label="Chat history" className="py-1">
          {groups.length === 0 ? (
            <div className="px-3 py-5 text-center">
              <p className="text-xs leading-relaxed text-neutral-400">
                {sessions.length === 0
                  ? 'Your conversations will appear here'
                  : 'No chats match your search.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {groups.map((group) => (
                <div key={group.label}>
                  <p className="px-2.5 pb-1 text-[11px] font-medium tracking-wide text-neutral-400">
                    {group.label}
                  </p>
                  <ul className="space-y-0.5">
                    {group.items.map((chat) => {
                      const isActive = activePage === 'workspace' && chat.id === activeChatId;
                      const rtlTitle = isRtlText(chat.title);
                      const ItemIcon =
                        chat.mode === 'app'
                          ? AppWindow
                          : chat.mode === 'website'
                            ? Globe
                            : chat.mode === 'voice'
                              ? Mic
                              : MessageSquare;
                      return (
                        <li key={chat.id} className="group relative flex items-center">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectChat(chat.id);
                              onCloseMobile();
                            }}
                            className={`flex min-h-[40px] w-full items-center gap-2.5 rounded-xl py-2 pr-10 pl-2.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-[#0d9488] ${
                              isActive
                                ? 'bg-neutral-100 font-medium text-neutral-950 dark:bg-[#131c2e] dark:text-slate-100'
                                : 'text-neutral-700 hover:bg-neutral-100/80 hover:text-neutral-950 dark:text-slate-300'
                            }`}
                          >
                            <ItemIcon
                              className={`h-4 w-4 shrink-0 ${
                                isActive ? 'text-[#0d9488]' : 'text-neutral-400'
                              }`}
                            />
                            <span
                              dir={rtlTitle ? 'rtl' : 'ltr'}
                              className={`min-w-0 flex-1 truncate ${rtlTitle ? 'font-urdu text-right' : 'text-left'}`}
                            >
                              {chat.title}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteChat(chat.id);
                            }}
                            className="absolute right-1 flex h-8 w-8 items-center justify-center rounded-md text-neutral-400 opacity-80 transition-colors hover:bg-rose-50 hover:text-rose-600 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-rose-500 lg:opacity-0 lg:group-hover:opacity-100"
                            aria-label={`Delete chat ${chat.title}`}
                            title="Delete chat"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </nav>
      </div>

      {/* Dark mode toggle + Clear history + Footer */}
      <div className="space-y-2 border-t border-neutral-100 bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-white/8 dark:bg-[#0b1220]">
        <button
          type="button"
          role="switch"
          aria-checked={isDark}
          onClick={onToggleTheme}
          className="flex min-h-[40px] w-full items-center justify-between gap-2.5 rounded-xl border border-neutral-200 bg-neutral-50/80 px-3 py-2 text-left text-xs font-medium text-neutral-800 transition-all duration-200 hover:border-[#0d9488]/45 hover:bg-white focus-visible:outline-2 focus-visible:outline-[#0d9488] dark:border-white/10 dark:bg-[#131c2e] dark:text-slate-100"
        >
          <span className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0d9488]/10 text-[#0d9488]">
              {isDark ? (
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </span>
            <span>Dark Mode</span>
          </span>
          <span
            aria-hidden="true"
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 ${
              isDark ? 'bg-[#0d9488]' : 'bg-neutral-300'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                isDark ? 'translate-x-[18px]' : 'translate-x-[3px]'
              }`}
            />
          </span>
        </button>

        {sessions.length > 0 && (
          <button
            type="button"
            onClick={onRequestClearAll}
            className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium text-neutral-600 transition-colors hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-2 focus-visible:outline-rose-500"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear all history</span>
          </button>
        )}
        <p className="text-center text-[11px] font-medium text-neutral-500">
          👑 XAVROX AI, Built by Mr. Arbab, Version 1.0
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden h-full shrink-0 overflow-hidden transition-[width] duration-200 lg:block ${
          desktopOpen ? 'w-[280px]' : 'w-0'
        }`}
        aria-hidden={!desktopOpen}
      >
        {desktopOpen ? sidebarContent : null}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Chat menu"
        >
          <div
            className="animate-backdrop-fade fixed inset-0 bg-black/35 backdrop-blur-[3px] transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full max-w-[85vw] shadow-2xl">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
