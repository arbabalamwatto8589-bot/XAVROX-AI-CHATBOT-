import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppWindow,
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  MessageSquare,
  Mic,
  Moon,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Sun,
  Trash2,
} from 'lucide-react';
import type {
  AppMode,
  AppTheme,
  BackgroundTask,
  ChatAttachment,
  ChatSession,
  CustomProject,
  FreeModelInfo,
  ImageAspectRatio,
  LibraryItem,
  PreferredSpeechLang,
  SavedImage,
  SidebarPage,
  VoicePersona,
} from '../types/chat';
import {
  buildHtmlFilename,
  downloadHtmlFile,
  findLatestHtmlArtifact,
} from '../lib/htmlExtractor';
import { formatShortTime } from '../lib/text';
import { ImagesTabView } from './ImagesTabView';
import { LibraryView } from './LibraryView';
import { ShareLinkModal } from './ShareLinkModal';
import { XavroxLogo } from './XavroxLogo';

interface SidebarPagesProps {
  page: Exclude<SidebarPage, 'workspace'>;
  sessions: ChatSession[];
  libraryItems: LibraryItem[];
  savedImages: SavedImage[];
  savedLibraryUrls?: Set<string>;
  tasks: BackgroundTask[];
  imageRefAttachments: ChatAttachment[];
  theme: AppTheme;
  voicePersona: VoicePersona;
  speechLang: PreferredSpeechLang;
  selectedModel: string;
  models: FreeModelInfo[];
  onChangeTheme: (theme: AppTheme) => void;
  onChangeVoicePersona: (persona: VoicePersona) => void;
  onChangeSpeechLang: (lang: PreferredSpeechLang) => void;
  onSelectModel: (modelId: string) => void;
  onStartImageTask: (opts: {
    prompt: string;
    style: string;
    aspectRatio?: ImageAspectRatio;
    count?: 1 | 4;
    seed?: number;
    referenceImage?: string;
    referenceImages?: string[];
  }) => void;
  onPauseTask: (taskId: string) => void;
  onResumeTask: (taskId: string) => void;
  onCancelTask: (taskId: string) => void;
  onSelectRefImages: (files: File[]) => void;
  onSelectRefFiles: (files: File[]) => void;
  onCaptureRefPhoto: (file: File) => void;
  onRemoveRefAttachment: (attachmentId: string) => void;
  onDeleteImage: (id: string) => void;
  onUpdateImage: (updated: SavedImage) => void;
  onSaveImageToLibrary?: (img: SavedImage) => void;
  onDeleteLibraryItem: (id: string) => void;
  onOpenLibraryGame: (item: LibraryItem) => void;
  onOpenLibraryPresentation: (item: LibraryItem) => void;
  onOpenLibrary3DModel: (item: LibraryItem) => void;
  onOpenChat: (chatId: string) => void;
  onRenameChat?: (chatId: string, title: string) => void;
  onDeleteChat: (chatId: string) => void;
  customProjects?: CustomProject[];
  onCreateCustomProject?: (name: string, description: string) => void;
  onRenameCustomProject?: (id: string, name: string) => void;
  onDeleteCustomProject?: (id: string) => void;
  onStartMode: (mode: AppMode) => void;
  onRunTemplate: (mode: AppMode, prompt: string) => void;
  initialImagePrompt?: string;
  onConsumeInitialImagePrompt?: () => void;
  latestImageError?: string | null;
  latestImageDebugCode?: string | null;
  onClearImageError?: () => void;
  onScrollTopChange?: (scrolled: boolean) => void;
}

interface ExploreTemplate {
  id: string;
  title: string;
  description: string;
  prompt: string;
  mode: AppMode;
  category: 'website' | 'app' | 'chat' | 'voice';
  badge: string;
}

const EXPLORE_TEMPLATES: ExploreTemplate[] = [
  {
    id: 'shop-website',
    title: 'Online Shop Website',
    description: 'Modern e-commerce storefront with product grid, cart, and checkout UI.',
    prompt: 'Build a modern online shop website with products, search, and a shopping cart.',
    mode: 'website',
    category: 'website',
    badge: 'Trending',
  },
  {
    id: 'todo-app',
    title: 'Todo App',
    description: 'Clean daily task manager with filters, priorities, and local save.',
    prompt: 'Build a clean todo app with add, complete, delete, and filter options.',
    mode: 'app',
    category: 'app',
    badge: 'Popular',
  },
  {
    id: 'portfolio-website',
    title: 'Portfolio Website',
    description: 'Sleek personal portfolio with hero, projects grid, and contact form.',
    prompt: 'Build a professional portfolio website with projects and a contact section.',
    mode: 'website',
    category: 'website',
    badge: 'Pro',
  },
  {
    id: 'expense-app',
    title: 'Expense Tracker App',
    description: 'Track income, daily expenses, categories, and remaining balance.',
    prompt: 'Build an expense tracker app to track income, expenses, and categories.',
    mode: 'app',
    category: 'app',
    badge: 'Useful',
  },
  {
    id: 'restaurant-website',
    title: 'Restaurant Website',
    description: 'Appetizing menu showcase, featured dishes, and table booking form.',
    prompt: 'Build a stylish restaurant website with menu cards and a table booking form.',
    mode: 'website',
    category: 'website',
    badge: 'New',
  },
  {
    id: 'quiz-app',
    title: 'Quiz Game App',
    description: 'Interactive multiple-choice quiz with timer, score, and restart.',
    prompt: 'Build an interactive quiz game app with score tracking and a countdown timer.',
    mode: 'app',
    category: 'app',
    badge: 'Fun',
  },
  {
    id: 'cv-app',
    title: 'CV / Resume Builder',
    description: 'Fill details on the left and preview/print a crisp resume on the right.',
    prompt: 'Build a clean resume and CV builder app with live preview and a print button.',
    mode: 'app',
    category: 'app',
    badge: 'Career',
  },
  {
    id: 'short-story',
    title: 'Creative Short Story',
    description: 'Inspiring creative short story with memorable characters and vivid scenes.',
    prompt: 'Write a short inspiring story about courage and friendship.',
    mode: 'chat',
    category: 'chat',
    badge: 'Story',
  },
  {
    id: 'business-plan',
    title: 'Business Plan',
    description: 'Step-by-step online business roadmap, pricing, and launch checklist.',
    prompt: 'Create a simple step-by-step plan to launch a small online business.',
    mode: 'chat',
    category: 'chat',
    badge: 'Strategy',
  },
  {
    id: 'voice-gen-tool',
    title: 'Voiceover Generator',
    description: 'Generate natural studio-quality voices from text with custom styles and speed.',
    prompt: '',
    mode: 'voice',
    category: 'voice',
    badge: 'Voice Gen',
  },
];

function PageHeader({
  icon: Icon,
  title,
  subtitle,
  action,
}: {
  icon: typeof ImageIcon;
  title: string;
  subtitle: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-100 pb-5">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-neutral-200 bg-neutral-50 text-[#008982]">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h1 className="font-display text-xl font-semibold tracking-tight text-neutral-950 sm:text-2xl">
            {title}
          </h1>
          <p className="mt-0.5 text-sm text-neutral-500">{subtitle}</p>
        </div>
      </div>
      {action}
    </div>
  );
}

export function SidebarPages({
  page,
  sessions,
  libraryItems,
  savedImages,
  savedLibraryUrls,
  tasks,
  imageRefAttachments,
  theme,
  speechLang,
  onChangeTheme,
  onChangeSpeechLang,
  onStartImageTask,
  onPauseTask,
  onResumeTask,
  onCancelTask,
  onSelectRefImages,
  onSelectRefFiles,
  onCaptureRefPhoto,
  onRemoveRefAttachment,
  onDeleteImage,
  onUpdateImage,
  onSaveImageToLibrary,
  onDeleteLibraryItem,
  onOpenLibraryGame,
  onOpenLibraryPresentation,
  onOpenLibrary3DModel,
  onOpenChat,
  onRenameChat,
  onDeleteChat,
  customProjects = [],
  onCreateCustomProject,
  onRenameCustomProject,
  onDeleteCustomProject,
  onStartMode,
  onRunTemplate,
  initialImagePrompt,
  onConsumeInitialImagePrompt,
  latestImageError = null,
  latestImageDebugCode = null,
  onClearImageError,
  onScrollTopChange,
}: SidebarPagesProps) {
  const [exploreFilter, setExploreFilter] = useState<'all' | 'website' | 'app' | 'chat' | 'voice'>('all');
  const [exploreQuery, setExploreQuery] = useState('');
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectDesc, setNewProjectDesc] = useState('');
  const [renamingKey, setRenamingKey] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [shareProject, setShareProject] = useState<{
    mode: 'app' | 'website';
    html: string;
    title: string;
    lastUserMessage: string;
  } | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareIsLocal, setShareIsLocal] = useState(false);
  const [shareLoading, setShareLoading] = useState(false);
  const blobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, []);

  const handleCloseShare = () => {
    setShareProject(null);
    setShareUrl(null);
    setShareIsLocal(false);
    setShareLoading(false);
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
  };

  const handleOpenProjectShare = async (proj: {
    mode: 'app' | 'website';
    html: string;
    title: string;
    lastUserMessage: string;
  }) => {
    setShareProject(proj);
    setShareLoading(true);
    setShareUrl(null);
    setShareIsLocal(false);
    try {
      const resp = await fetch('/api/shares', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          html: proj.html,
          title: proj.title,
          mode: proj.mode,
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { path?: string };
        if (data.path) {
          setShareUrl(`${window.location.origin}${data.path}`);
          setShareIsLocal(false);
          return;
        }
      }
      throw new Error('Share endpoint unavailable');
    } catch {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
      }
      const blob = new Blob([proj.html], { type: 'text/html;charset=utf-8' });
      const localUrl = URL.createObjectURL(blob);
      blobUrlRef.current = localUrl;
      setShareUrl(localUrl);
      setShareIsLocal(true);
    } finally {
      setShareLoading(false);
    }
  };

  // Built projects extracted from real chat sessions
  const projects = useMemo(() => {
    const items: Array<{
      chatId: string;
      title: string;
      mode: 'app' | 'website';
      updatedAt: string;
      html: string;
      lastUserMessage: string;
    }> = [];
    const sorted = [...sessions].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    for (const session of sorted) {
      const artifact = findLatestHtmlArtifact(session.messages);
      if (!artifact) continue;
      let lastUser = '';
      for (let i = session.messages.length - 1; i >= 0; i--) {
        if (session.messages[i].role === 'user') {
          lastUser = session.messages[i].content;
          break;
        }
      }
      items.push({
        chatId: session.id,
        title: session.title,
        mode: session.mode === 'website' ? 'website' : 'app',
        updatedAt: session.updatedAt,
        html: artifact.html,
        lastUserMessage: lastUser,
      });
    }
    return items;
  }, [sessions]);

  const filteredExplore = useMemo(() => {
    const q = exploreQuery.trim().toLowerCase();
    return EXPLORE_TEMPLATES.filter((t) => {
      if (exploreFilter !== 'all' && t.category !== exploreFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.badge.toLowerCase().includes(q)
      );
    });
  }, [exploreFilter, exploreQuery]);

  const renderPage = () => {
    if (page === 'images') {
      const activeImageTasks = tasks.filter(
        (t) =>
          t.type === 'image' &&
          (t.status === 'running' || t.status === 'paused')
      );
      return (
        <ImagesTabView
          savedImages={savedImages}
          activeImageTasks={activeImageTasks}
          latestImageError={activeImageTasks.length === 0 ? latestImageError : null}
          latestImageDebugCode={activeImageTasks.length === 0 ? latestImageDebugCode : null}
          referenceAttachments={imageRefAttachments}
          onStartImageTask={onStartImageTask}
          onPauseTask={onPauseTask}
          onResumeTask={onResumeTask}
          onCancelTask={onCancelTask}
          onSelectRefImages={onSelectRefImages}
          onSelectRefFiles={onSelectRefFiles}
          onCaptureRefPhoto={onCaptureRefPhoto}
          onRemoveRefAttachment={onRemoveRefAttachment}
          onDeleteImage={onDeleteImage}
          onUpdateImage={onUpdateImage}
          onSaveToLibrary={onSaveImageToLibrary}
          savedLibraryUrls={savedLibraryUrls}
          initialPrompt={initialImagePrompt}
          onConsumeInitialPrompt={onConsumeInitialImagePrompt}
          onClearImageError={onClearImageError}
        />
      );
    }

    if (page === 'library') {
      return (
        <LibraryView
          items={libraryItems}
          onDeleteItem={onDeleteLibraryItem}
          onOpenGame={onOpenLibraryGame}
          onOpenPresentation={onOpenLibraryPresentation}
          onOpen3DModel={onOpenLibrary3DModel}
        />
      );
    }

    if (page === 'customize') {
      const voiceLangOptions: Array<{
        id: PreferredSpeechLang;
        label: string;
        description: string;
      }> = [
        { id: 'en-US', label: 'English (US)', description: 'American English' },
        { id: 'en-GB', label: 'English (UK)', description: 'British English' },
        { id: 'en-IN', label: 'English (Clear)', description: 'Neutral clear English' },
      ];

      return (
        <div className="space-y-6">
          <PageHeader
            icon={SlidersHorizontal}
            title="Settings"
            subtitle="Manage appearance theme and preferred voice language."
          />

          {/* Theme */}
          <section className="rounded-3xl border border-neutral-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-neutral-950">Appearance Theme</h2>
            <p className="mt-0.5 text-xs text-neutral-500">
              Choose between clean pure white or sleek dark workspace.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3 max-w-md">
              <button
                type="button"
                onClick={() => onChangeTheme('light')}
                className={`relative flex items-center gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                  theme === 'light'
                    ? 'border-[#0d9488] bg-white ring-2 ring-[#0d9488]/20 shadow-[0_0_16px_rgba(13,148,136,0.16)]'
                    : 'border-neutral-200 bg-neutral-50 hover:bg-white'
                }`}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-neutral-200 bg-white text-[#0d9488]">
                  <Sun className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-neutral-950">White</p>
                  <p className="text-[11px] text-neutral-500">Clean & bright</p>
                </div>
                {theme === 'light' && (
                  <CheckCircle2 className="absolute top-2.5 right-2.5 h-4 w-4 text-[#0d9488]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => onChangeTheme('dark')}
                className={`relative flex items-center gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                  theme === 'dark'
                    ? 'border-[#0d9488] bg-white ring-2 ring-[#0d9488]/20 shadow-[0_0_16px_rgba(13,148,136,0.16)]'
                    : 'border-neutral-200 bg-neutral-50 hover:bg-white'
                }`}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0b1220] text-[#0d9488]">
                  <Moon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-neutral-950">Dark</p>
                  <p className="text-[11px] text-neutral-500">Low-light mode</p>
                </div>
                {theme === 'dark' && (
                  <CheckCircle2 className="absolute top-2.5 right-2.5 h-4 w-4 text-[#0d9488]" />
                )}
              </button>
            </div>
          </section>

          {/* Preferred Voice Language */}
          <section className="rounded-3xl border border-neutral-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-neutral-950">Preferred Voice Language</h2>
            <p className="mt-0.5 text-xs text-neutral-500">
              Choose the language used for voice input and spoken replies.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3 max-w-xl">
              {voiceLangOptions.map((option) => {
                const isSelected = speechLang === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => onChangeSpeechLang(option.id)}
                    className={`relative flex flex-col rounded-2xl border p-3.5 text-left transition-all ${
                      isSelected
                        ? 'border-[#008982] bg-[#008982]/8 ring-2 ring-[#008982]/15'
                        : 'border-neutral-200 bg-neutral-50 hover:bg-white'
                    }`}
                  >
                    <span className="text-sm font-semibold text-neutral-950">
                      {option.label}
                    </span>
                    <span className="mt-0.5 text-[11px] text-neutral-500">
                      {option.description}
                    </span>
                    {isSelected && (
                      <CheckCircle2 className="absolute top-2.5 right-2.5 h-4 w-4 text-[#008982]" />
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* About */}
          <section className="flex items-center gap-3.5 rounded-3xl border border-neutral-200 bg-white p-5 dark:border-white/10 dark:bg-[#131c2e]">
            <XavroxLogo size={48} className="shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-neutral-950 dark:text-slate-100">About</h2>
              <p className="mt-0.5 text-xs font-medium text-neutral-600 dark:text-slate-400">
                XAVROX AI, Built by Mr. Arbab, Version 1.0
              </p>
            </div>
          </section>
        </div>
      );
    }

    if (page === 'projects') {
      return (
        <div className="space-y-6">
          <PageHeader
            icon={FolderOpen}
            title="Projects"
            subtitle="Create, open, rename, download, and delete your local projects, apps, and websites."
            action={
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onStartMode('app')}
                  className="min-h-[38px] rounded-full bg-neutral-950 px-4 text-xs font-semibold text-white hover:bg-[#008982]"
                >
                  + New App
                </button>
                <button
                  type="button"
                  onClick={() => onStartMode('website')}
                  className="min-h-[38px] rounded-full border border-neutral-200 bg-white px-4 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
                >
                  + New Website
                </button>
              </div>
            }
          />

          {/* Create custom local project */}
          {onCreateCustomProject && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newProjectName.trim()) return;
                onCreateCustomProject(newProjectName.trim(), newProjectDesc.trim());
                setNewProjectName('');
                setNewProjectDesc('');
              }}
              className="grid grid-cols-1 gap-2 rounded-2xl border border-neutral-200 bg-neutral-50 p-3.5 sm:grid-cols-[1fr_1fr_auto]"
            >
              <input
                type="text"
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                placeholder="New project name..."
                className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs focus:border-[#008982] focus:outline-none"
              />
              <input
                type="text"
                value={newProjectDesc}
                onChange={(e) => setNewProjectDesc(e.target.value)}
                placeholder="Short detail (optional)..."
                className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs focus:border-[#008982] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#008982] px-4 text-xs font-semibold text-white hover:bg-[#006B65]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create Project</span>
              </button>
            </form>
          )}

          {customProjects.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
                My Projects ({customProjects.length})
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {customProjects.map((cp) => (
                  <div
                    key={cp.id}
                    className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        {renamingKey === `cp:${cp.id}` ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              autoFocus
                              className="min-w-0 flex-1 rounded-lg border border-[#008982] px-2 py-0.5 text-xs focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (renameDraft.trim() && onRenameCustomProject) {
                                  onRenameCustomProject(cp.id, renameDraft.trim());
                                }
                                setRenamingKey(null);
                              }}
                              className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#008982] text-white"
                              aria-label="Save project name"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <p className="truncate text-sm font-semibold text-neutral-950">
                            {cp.name}
                          </p>
                        )}
                        {cp.description && (
                          <p className="mt-0.5 text-xs text-neutral-500">{cp.description}</p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {onRenameCustomProject && renamingKey !== `cp:${cp.id}` && (
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingKey(`cp:${cp.id}`);
                              setRenameDraft(cp.name);
                            }}
                            aria-label={`Rename ${cp.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:bg-neutral-100 hover:text-neutral-900"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {onDeleteCustomProject && (
                          <button
                            type="button"
                            onClick={() => onDeleteCustomProject(cp.id)}
                            aria-label={`Delete ${cp.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onRunTemplate('app', `Project: ${cp.name}. ${cp.description || 'Build this app.'}`)
                        }
                        className="inline-flex items-center gap-1.5 rounded-full bg-neutral-950 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#008982]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Open in Builder</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {projects.length === 0 && customProjects.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-neutral-200 bg-neutral-50/60 px-6 py-16 text-center">
              <FolderOpen className="mb-3 h-8 w-8 text-neutral-400" />
              <h2 className="text-base font-semibold text-neutral-950">No projects built yet</h2>
              <p className="mt-1 max-w-sm text-sm text-neutral-500">
                Create a new project above or use the App or Website builder.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => onStartMode('app')}
                  className="rounded-full bg-neutral-950 px-5 py-2 text-xs font-semibold text-white hover:bg-[#008982]"
                >
                  Build an App
                </button>
                <button
                  type="button"
                  onClick={() => onStartMode('website')}
                  className="rounded-full border border-neutral-200 bg-white px-5 py-2 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
                >
                  Build a Website
                </button>
              </div>
            </div>
          ) : projects.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {projects.map((proj) => {
                const isWebsite = proj.mode === 'website';
                const Icon = isWebsite ? Globe : AppWindow;
                return (
                  <div
                    key={proj.chatId}
                    className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white p-4 transition-all hover:border-[#008982]/40 hover:shadow-sm"
                  >
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-neutral-950 text-[#2DD4BF]">
                        <Icon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        {renamingKey === `proj:${proj.chatId}` ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              autoFocus
                              className="min-w-0 flex-1 rounded-lg border border-[#008982] px-2 py-0.5 text-xs focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (renameDraft.trim() && onRenameChat) {
                                  onRenameChat(proj.chatId, renameDraft.trim());
                                }
                                setRenamingKey(null);
                              }}
                              className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#008982] text-white"
                              aria-label="Save project title"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <p className="truncate text-sm font-semibold text-neutral-950">
                            {proj.title}
                          </p>
                        )}
                        <p className="mt-0.5 text-[11px] text-neutral-500">
                          {isWebsite ? 'Website' : 'App'} · Updated {formatShortTime(proj.updatedAt)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {onRenameChat && renamingKey !== `proj:${proj.chatId}` && (
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingKey(`proj:${proj.chatId}`);
                              setRenameDraft(proj.title);
                            }}
                            aria-label={`Rename ${proj.title}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:bg-neutral-100 hover:text-neutral-900"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteChat(proj.chatId)}
                          aria-label={`Delete ${proj.title}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenChat(proj.chatId)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-neutral-950 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#008982]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Open Preview</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleOpenProjectShare({
                            mode: proj.mode,
                            html: proj.html,
                            title: proj.title,
                            lastUserMessage: proj.lastUserMessage,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#008982]/40 bg-[#008982]/8 px-3.5 py-1.5 text-xs font-semibold text-[#008982] hover:bg-[#008982] hover:text-white"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                        <span>Get Link</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadHtmlFile(
                            proj.html,
                            buildHtmlFilename(proj.title, proj.mode)
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>.html</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}

          {shareProject && (
            <ShareLinkModal
              open
              mode={shareProject.mode}
              shareUrl={shareUrl}
              isLocalFallback={shareIsLocal}
              loading={shareLoading}
              lastUserMessage={shareProject.lastUserMessage}
              onDownload={() =>
                downloadHtmlFile(
                  shareProject.html,
                  buildHtmlFilename(shareProject.title, shareProject.mode)
                )
              }
              onClose={handleCloseShare}
            />
          )}
        </div>
      );
    }

    // Explore page
    const exploreFilters: Array<{ id: 'all' | 'website' | 'app' | 'chat' | 'voice'; label: string }> = [
      { id: 'all', label: 'All' },
      { id: 'website', label: 'Websites' },
      { id: 'app', label: 'Apps' },
      { id: 'chat', label: 'Chat' },
      { id: 'voice', label: 'Voice' },
    ];

    return (
      <div className="space-y-6">
        <PageHeader
          icon={LayoutGrid}
          title="Explore"
          subtitle="Trending prompts and ready-to-build templates to launch in one tap."
        />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {exploreFilters.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setExploreFilter(f.id)}
                className={`min-h-[34px] rounded-full border px-3.5 text-xs font-medium transition-colors ${
                  exploreFilter === f.id
                    ? 'border-neutral-950 bg-neutral-950 text-white'
                    : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50 hover:text-neutral-950'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <input
              type="search"
              value={exploreQuery}
              onChange={(e) => setExploreQuery(e.target.value)}
              placeholder="Search templates…"
              className="min-h-[38px] w-full rounded-full border border-neutral-200 bg-neutral-50 pr-3 pl-9 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-[#008982] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredExplore.map((tpl) => {
            const Icon =
              tpl.mode === 'website'
                ? Globe
                : tpl.mode === 'app'
                  ? AppWindow
                  : tpl.mode === 'voice'
                    ? Mic
                    : MessageSquare;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  if (tpl.mode === 'voice' || !tpl.prompt) {
                    onStartMode('voice');
                  } else {
                    onRunTemplate(tpl.mode, tpl.prompt);
                  }
                }}
                className="group flex flex-col items-start rounded-2xl border border-neutral-200 bg-white p-4 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-[#008982]/50 hover:shadow-md hover:shadow-black/5 focus-visible:outline-2 focus-visible:outline-[#008982]"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-neutral-100 text-[#008982] transition-colors group-hover:bg-neutral-950 group-hover:text-[#2DD4BF]">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-[10px] font-semibold tracking-wide text-neutral-600 uppercase">
                    {tpl.badge}
                  </span>
                </div>
                <h3 className="mt-3 text-sm font-semibold text-neutral-950">{tpl.title}</h3>
                <p className="mt-1 flex-1 text-xs leading-relaxed text-neutral-500">
                  {tpl.description}
                </p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#008982]">
                  <span>{tpl.mode === 'voice' ? 'Start Voice' : 'Try Template'}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div
      onScroll={(e) => onScrollTopChange?.(e.currentTarget.scrollTop > 6)}
      className="flex-1 overflow-y-auto bg-white dark:bg-[#0b1220]"
    >
      <div className="animate-fade-up mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
        {renderPage()}
      </div>
    </div>
  );
}
