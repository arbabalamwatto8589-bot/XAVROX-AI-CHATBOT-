import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkCheck,
  BookmarkPlus,
  Eraser,
  Menu,
  PanelLeftOpen,
  SquarePen,
} from 'lucide-react';
import type {
  AppMode,
  AppTheme,
  AssistantReminder,
  AssistantTodo,
  AutomationRule,
  BackgroundTask,
  BackgroundTaskType,
  BeatStyle,
  CanvasDoc,
  ChatAttachment,
  ChatMessage,
  ChatSession,
  CompletionResumePayload,
  CustomProject,
  ImageAspectRatio,
  ImageResumePayload,
  LibraryItem,
  PreferredSpeechLang,
  PresentationTheme,
  Saved3DModel,
  SavedGame,
  SavedImage,
  SavedVideo,
  Scene3DData,
  ServerStatus,
  SidebarPage,
  SlideItem,
  VideoAspectRatio,
  VoicePersona,
} from './types/chat';
import { FALLBACK_HOUSE_SCENE, parseScene3DJson } from './lib/scene3d';
import {
  extractHtmlFromMessage,
  extractHtmlTitle,
  findLatestHtmlArtifact,
  isCompleteHtmlReply,
} from './lib/htmlExtractor';
import {
  buildHtmlPreviewSnippet,
  buildTextPreview,
  clearLibraryDb,
  createImageThumbnail,
  deleteLibraryItemFromDb,
  getAllLibraryItems,
  migrateLegacyLocalStorageToIndexedDb,
  putLibraryItem,
} from './lib/libraryDb';
import {
  detectSpeechLanguage,
  getSpeechProsody,
  pickBestSpeechVoice,
  splitIntoSentences,
  stripMarkdownForSpeech,
} from './lib/speech';
import {
  advanceTaskProgress,
  getTaskReadyMessage,
  loadPersistedTasks,
  savePersistedTasks,
} from './lib/taskUtils';
import {
  clearLegacyDailyLimitStorage,
  incrementTodayImageCount,
} from './lib/imageLimit';
import { createId, deriveChatTitle } from './lib/text';
import {
  buildApiMessageContent,
  detectImageStyleFromPrompt,
  findHtmlInAttachments,
  processDocumentFile,
  processImageFile,
  wantsChatImageGeneration,
  wantsImageFollowUpEdit,
} from './lib/uploads';
import { Sidebar } from './components/Sidebar';
import { BuilderPreview } from './components/BuilderPreview';
import { WelcomeScreen } from './components/WelcomeScreen';
import { MessageItem } from './components/MessageItem';
import { GeneratingIndicator } from './components/GeneratingIndicator';
import { Composer } from './components/Composer';
import { ComposerMoreMenu, type MoreMenuModeId } from './components/ComposerMoreMenu';
import { ConfirmModal } from './components/ConfirmModal';
import { XavroxLogo } from './components/XavroxLogo';
import { VoiceModeView } from './components/VoiceModeView';
import {
  LiveVoiceChat,
  unlockLiveAudioOnUserClick,
  type LiveTranscriptTurn,
} from './components/LiveVoiceChat';
import {
  REAL_MODELS,
  STORAGE_LIVE_VOICE_MODEL_KEY,
  loadSavedModelId,
  saveModelId,
} from './lib/models';
import { SidebarPages } from './components/SidebarPages';
import { GamePreviewModal } from './components/GamePreviewModal';
import { PresentationPreviewModal } from './components/PresentationPreviewModal';
import { Model3DPreviewModal } from './components/Model3DPreviewModal';
import { PrivacyPanelModal } from './components/PrivacyPanelModal';
import {
  AssistantStrip,
  AutomationPanel,
  DueRemindersBanner,
} from './components/AssistantAutomationPanel';
import { CanvasPanel, MemoryPanel } from './components/CanvasMemoryPanels';

const STORAGE_SESSIONS_KEY = 'xavrox_chat_sessions_v1';
const STORAGE_MODEL_KEY = 'xavrox_selected_model_v1';
const STORAGE_VOICE_KEY = 'xavrox_voice_persona_v1';
const STORAGE_THEME_KEY = 'xavrox_theme_v1';
const STORAGE_LANG_KEY = 'xavrox_speech_lang_v1';
const STORAGE_IMAGES_KEY = 'xavrox_saved_images_v1';
const STORAGE_VIDEOS_KEY = 'xavrox_saved_videos_v1';
const STORAGE_GAMES_KEY = 'xavrox_saved_games_v1';
const STORAGE_3D_MODELS_KEY = 'xavrox_saved_3d_models_v1';
const STORAGE_REMINDERS_KEY = 'xavrox_assistant_reminders_v1';
const STORAGE_TODOS_KEY = 'xavrox_assistant_todos_v1';
const STORAGE_MEMORIES_KEY = 'xavrox_memory_facts_v1';
const STORAGE_AUTOMATIONS_KEY = 'xavrox_automations_v1';
const STORAGE_CANVAS_KEY = 'xavrox_canvas_docs_v1';
const STORAGE_PROJECTS_KEY = 'xavrox_custom_projects_v1';
const STORAGE_VIDEO_DAILY_LIMIT_KEY = 'xavrox_video_daily_limit_v1';
const VIDEO_DAILY_LIMIT = 5;

function getTodayLocalDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function loadTodayVideoCount(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_VIDEO_DAILY_LIMIT_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { date?: string; count?: number };
    if (parsed && parsed.date === getTodayLocalDateKey() && typeof parsed.count === 'number') {
      return Math.max(0, Math.floor(parsed.count));
    }
  } catch {
    // ignore storage errors
  }
  return 0;
}

function saveTodayVideoCount(count: number): void {
  try {
    window.localStorage.setItem(
      STORAGE_VIDEO_DAILY_LIMIT_KEY,
      JSON.stringify({ date: getTodayLocalDateKey(), count: Math.max(0, Math.floor(count)) })
    );
  } catch {
    // ignore storage errors
  }
}

function loadJsonArray<T>(key: string): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function loadVoicePersona(): VoicePersona {
  try {
    const raw = window.localStorage.getItem(STORAGE_VOICE_KEY);
    return raw === 'malika' ? 'malika' : 'ifret';
  } catch {
    return 'ifret';
  }
}

function loadTheme(): AppTheme {
  try {
    return window.localStorage.getItem(STORAGE_THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function loadSpeechLang(): PreferredSpeechLang {
  try {
    const raw = window.localStorage.getItem(STORAGE_LANG_KEY);
    if (raw === 'en-US' || raw === 'ur-PK' || raw === 'en-IN') return raw;
    return 'en-IN';
  } catch {
    return 'en-IN';
  }
}

function loadSavedImages(): SavedImage[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_IMAGES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is SavedImage => {
      if (
        !item ||
        typeof item !== 'object' ||
        typeof (item as SavedImage).id !== 'string' ||
        typeof (item as SavedImage).dataUrl !== 'string'
      ) {
        return false;
      }
      const img = item as SavedImage;
      const m = (img.model || '').toLowerCase();
      const d = img.dataUrl.toLowerCase();
      if (
        m.includes('pollinations') ||
        m.startsWith('hf-') ||
        d.includes('pollinations.ai')
      ) {
        return false;
      }
      return true;
    });
  } catch {
    return [];
  }
}

function loadSavedVideos(): SavedVideo[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_VIDEOS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedVideo =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as SavedVideo).id === 'string' &&
        typeof (item as SavedVideo).videoUrl === 'string'
    );
  } catch {
    return [];
  }
}

function loadSessions(): ChatSession[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ChatSession =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as ChatSession).id === 'string' &&
          typeof (item as ChatSession).title === 'string' &&
          Array.isArray((item as ChatSession).messages)
      )
      .map((session) => ({
        ...session,
        messages: session.messages.map((msg) => {
          const m = (msg.model || '').toLowerCase();
          if (m.includes('pollinations') || m.startsWith('hf-')) {
            return { ...msg, model: undefined };
          }
          return msg;
        }),
      }));
  } catch {
    return [];
  }
}

const VALID_CHAT_MODEL_IDS = [
  'auto',
  REAL_MODELS.chat.fast,
  REAL_MODELS.chat.smart,
] as const;

function loadSelectedModel(): string {
  try {
    window.localStorage.setItem('xavrox_live_search_enabled_v1', 'true');
    const saved = window.localStorage.getItem(STORAGE_MODEL_KEY)?.trim() || '';
    if (saved && (VALID_CHAT_MODEL_IDS as readonly string[]).includes(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'auto';
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError';
}

export default function App() {
  const [sessions, setSessions] = useState<ChatSession[]>(() => loadSessions());
  const [activeChatId, setActiveChatId] = useState<string | null>(() => {
    const initial = loadSessions();
    if (initial.length === 0) return null;
    initial.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return initial[0].id;
  });
  const [mode, setMode] = useState<AppMode>(() => {
    const initial = loadSessions();
    if (initial.length === 0) return 'chat';
    initial.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    const m = initial[0].mode ?? 'chat';
    return m === 'presentation' ? 'chat' : m;
  });
  useEffect(() => {
    if (mode === 'presentation') {
      setMode('chat');
    }
  }, [mode]);
  const [selectedArtifactHtml, setSelectedArtifactHtml] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState<string>(() => loadSelectedModel());
  const [voicePersona, setVoicePersona] = useState<VoicePersona>(() => loadVoicePersona());
  const [theme, setTheme] = useState<AppTheme>(() => loadTheme());
  const [speechLang, setSpeechLang] = useState<PreferredSpeechLang>(() => loadSpeechLang());
  const [savedImages, setSavedImages] = useState<SavedImage[]>(() => loadSavedImages());
  const [savedVideos, setSavedVideos] = useState<SavedVideo[]>(() => loadSavedVideos());
  const [savedGames, setSavedGames] = useState<SavedGame[]>(() =>
    loadJsonArray<SavedGame>(STORAGE_GAMES_KEY)
  );
  const [saved3DModels, setSaved3DModels] = useState<Saved3DModel[]>(() =>
    loadJsonArray<Saved3DModel>(STORAGE_3D_MODELS_KEY)
  );
  const [libraryItems, setLibraryItems] = useState<LibraryItem[]>([]);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [reminders, setReminders] = useState<AssistantReminder[]>(() =>
    loadJsonArray<AssistantReminder>(STORAGE_REMINDERS_KEY)
  );
  const [todos, setTodos] = useState<AssistantTodo[]>(() =>
    loadJsonArray<AssistantTodo>(STORAGE_TODOS_KEY)
  );
  const [memories, setMemories] = useState<string[]>(() =>
    loadJsonArray<string>(STORAGE_MEMORIES_KEY)
  );
  const [automations, setAutomations] = useState<AutomationRule[]>(() =>
    loadJsonArray<AutomationRule>(STORAGE_AUTOMATIONS_KEY)
  );
  const [canvasDocs, setCanvasDocs] = useState<CanvasDoc[]>(() =>
    loadJsonArray<CanvasDoc>(STORAGE_CANVAS_KEY)
  );
  const [customProjects, setCustomProjects] = useState<CustomProject[]>(() =>
    loadJsonArray<CustomProject>(STORAGE_PROJECTS_KEY)
  );
  const [gamePreview, setGamePreview] = useState<{
    open: boolean;
    html: string;
    title: string;
  }>({ open: false, html: '', title: '' });
  const [slidesPreview, setSlidesPreview] = useState<{
    open: boolean;
    slides: SlideItem[];
    title: string;
    theme: PresentationTheme;
    hideCredit?: boolean;
    fromLibrary?: boolean;
  }>({ open: false, slides: [], title: '', theme: 'dark' });
  const [presentationSlideCount, setPresentationSlideCount] = useState<5 | 8 | 12>(8);
  const [presentationTheme, setPresentationTheme] = useState<PresentationTheme>('dark');
  const [model3dPreview, setModel3dPreview] = useState<{
    open: boolean;
    scene: Scene3DData | null;
    title: string;
  }>({ open: false, scene: null, title: '' });
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [videoAspectRatio, setVideoAspectRatio] = useState<VideoAspectRatio>('16:9');
  const [videoDurationSec, setVideoDurationSec] = useState<4 | 8 | 12>(8);
  const [videoDailyCount, setVideoDailyCount] = useState<number>(() => loadTodayVideoCount());
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [activePage, setActivePage] = useState<SidebarPage>('workspace');
  const [input, setInput] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
  const [imageRefAttachments, setImageRefAttachments] = useState<ChatAttachment[]>([]);
  const [imageDraftPrompt, setImageDraftPrompt] = useState<string>('');
  const [latestImagesPageError, setLatestImagesPageError] = useState<string | null>(null);
  const [latestImagesPageDebugCode, setLatestImagesPageDebugCode] = useState<string | null>(null);
  const [editingChatImage, setEditingChatImage] = useState<SavedImage | null>(null);
  const [composerFocusKey, setComposerFocusKey] = useState<number>(0);
  const [status, setStatus] = useState<ServerStatus | null>(null);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [confirmState, setConfirmState] = useState<'clear-chat' | 'clear-all' | null>(null);
  const [liveVoiceOpen, setLiveVoiceOpen] = useState(false);
  const [selectedLiveVoiceModel] = useState<string>(() =>
    loadSavedModelId(
      STORAGE_LIVE_VOICE_MODEL_KEY,
      [REAL_MODELS.voice.primary, REAL_MODELS.voice.fallback],
      REAL_MODELS.voice.primary
    )
  );
  const [runtimeLiveVoiceModel, setRuntimeLiveVoiceModel] = useState<string>(
    REAL_MODELS.voice.primary
  );
  const [runtimeLiveVoiceFallback, setRuntimeLiveVoiceFallback] = useState(false);
  const [selectedExtraMode, setSelectedExtraMode] = useState<MoreMenuModeId | null>(null);

  // Persist selected model choices in localStorage
  useEffect(() => {
    saveModelId(STORAGE_MODEL_KEY, selectedModel);
  }, [selectedModel]);

  useEffect(() => {
    saveModelId(STORAGE_LIVE_VOICE_MODEL_KEY, selectedLiveVoiceModel);
  }, [selectedLiveVoiceModel]);

  // Universal Parallel Background Task Engine state
  const [tasks, setTasks] = useState<BackgroundTask[]>(() => loadPersistedTasks());

  // Per-task AbortControllers so multiple tasks run in parallel without ever cancelling each other
  const taskControllersRef = useRef<Map<string, AbortController>>(new Map());
  const tasksRef = useRef<BackgroundTask[]>(tasks);
  const statusRef = useRef<ServerStatus | null>(status);
  const sessionsRef = useRef<ChatSession[]>(sessions);
  const memoriesRef = useRef<string[]>(memories);
  const todosRef = useRef<AssistantTodo[]>(todos);
  const remindersRef = useRef<AssistantReminder[]>(reminders);
  const automationsRef = useRef<AutomationRule[]>(automations);
  const libraryItemsRef = useRef<LibraryItem[]>(libraryItems);
  const speechRunIdRef = useRef(0);
  const hasAutoResumedRef = useRef(false);
  const lastChatByModeRef = useRef<Partial<Record<AppMode, string>>>({});
  const lastCompletionPayloadByChatRef = useRef<Record<string, CompletionResumePayload>>({});
  const imageRunTrackerRef = useRef<
    Map<string, { total: number; succeeded: number; failed: number; lastError: string | null }>
  >(new Map());
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const shouldStickToBottomRef = useRef(true);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    setLatestImagesPageError(null);
    setIsScrolled(false);
  }, [activePage]);

  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);
  useEffect(() => {
    statusRef.current = status;
  }, [status]);
  useEffect(() => {
    sessionsRef.current = sessions;
  }, [sessions]);
  useEffect(() => {
    memoriesRef.current = memories;
  }, [memories]);
  useEffect(() => {
    todosRef.current = todos;
  }, [todos]);
  useEffect(() => {
    remindersRef.current = reminders;
  }, [reminders]);
  useEffect(() => {
    automationsRef.current = automations;
  }, [automations]);
  useEffect(() => {
    libraryItemsRef.current = libraryItems;
  }, [libraryItems]);
  useEffect(() => {
    if (activeChatId) {
      lastChatByModeRef.current[mode] = activeChatId;
    }
  }, [activeChatId, mode]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const loaded = await getAllLibraryItems();
      const migrated = await migrateLegacyLocalStorageToIndexedDb(loaded);
      if (!cancelled) {
        setLibraryItems(migrated);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const upsertLibraryEntry = useCallback(
    async (
      draft: Omit<LibraryItem, 'id' | 'createdAt'> & {
        id?: string;
        createdAt?: string;
      }
    ) => {
      const existing = draft.sourceKey
        ? libraryItemsRef.current.find((item) => item.sourceKey === draft.sourceKey)
        : undefined;
      const now = draft.createdAt || new Date().toISOString();
      let preview = draft.preview;
      if (draft.type === 'image' && draft.url && (!preview || preview === draft.url)) {
        preview = await createImageThumbnail(draft.url);
      }
      const entry: LibraryItem = {
        ...existing,
        ...draft,
        id: existing?.id ?? draft.id ?? createId(),
        createdAt: existing?.createdAt ?? now,
        preview: preview ?? existing?.preview,
      };
      setLibraryItems((prev) => {
        const filtered = prev.filter(
          (i) => i.id !== entry.id && (!entry.sourceKey || i.sourceKey !== entry.sourceKey)
        );
        return [entry, ...filtered];
      });
      try {
        await putLibraryItem(entry);
      } catch {
        // Ignore IndexedDB quota/write error silently
      }
    },
    []
  );

  const handleDeleteLibraryItem = useCallback((id: string) => {
    setLibraryItems((prev) => prev.filter((item) => item.id !== id));
    void deleteLibraryItemFromDb(id).catch(() => undefined);
  }, []);

  const stopChatSpeech = useCallback(() => {
    speechRunIdRef.current += 1;
    setSpeakingMessageId(null);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore speech synthesis cancellation errors
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore cleanup errors
        }
      }
    };
  }, []);

  useEffect(() => {
    stopChatSpeech();
  }, [activeChatId, mode, activePage, stopChatSpeech]);

  const handleToggleListenMessage = useCallback(
    (msg: ChatMessage) => {
      if (speakingMessageId === msg.id) {
        stopChatSpeech();
        return;
      }
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }
      stopChatSpeech();
      const clean = stripMarkdownForSpeech(msg.content);
      const chunks = splitIntoSentences(clean);
      if (chunks.length === 0) return;

      const lang = detectSpeechLanguage(clean);
      const voices = window.speechSynthesis.getVoices();
      const voiceChoice = voicePersona === 'malika' ? 'female' : 'narrator';
      const picked = pickBestSpeechVoice(voices, lang.code, voiceChoice);
      const prosody = getSpeechProsody(voiceChoice, 'normal');

      const runId = ++speechRunIdRef.current;
      setSpeakingMessageId(msg.id);

      const speakNext = (idx: number) => {
        if (speechRunIdRef.current !== runId) return;
        if (idx >= chunks.length) {
          setSpeakingMessageId(null);
          return;
        }
        const utt = new SpeechSynthesisUtterance(chunks[idx]);
        utt.lang = lang.bcp47;
        utt.rate = prosody.rate;
        utt.pitch = prosody.pitch;
        if (picked.voice) utt.voice = picked.voice;
        utt.onend = () => {
          if (speechRunIdRef.current !== runId) return;
          speakNext(idx + 1);
        };
        utt.onerror = () => {
          if (speechRunIdRef.current !== runId) return;
          setSpeakingMessageId(null);
        };
        window.speechSynthesis.speak(utt);
      };

      speakNext(0);
    },
    [speakingMessageId, stopChatSpeech, voicePersona]
  );

  const activeChat = useMemo(
    () => sessions.find((s) => s.id === activeChatId) ?? null,
    [sessions, activeChatId]
  );

  // Persist chat sessions locally
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_SESSIONS_KEY, JSON.stringify(sessions.slice(0, 60)));
    } catch {
      // Ignore quota errors on restricted storage
    }
  }, [sessions]);

  // Persist universal background tasks locally (debounced so live token streaming stays silky fast)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      savePersistedTasks(tasks);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [tasks]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_MODEL_KEY, selectedModel);
    } catch {
      // Ignore storage errors
    }
  }, [selectedModel]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_VOICE_KEY, voicePersona);
    } catch {
      // Ignore storage errors
    }
  }, [voicePersona]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_LANG_KEY, speechLang);
    } catch {
      // Ignore storage errors
    }
  }, [speechLang]);

  useEffect(() => {
    const limits = [24, 12, 6, 3, 1];
    for (const limit of limits) {
      try {
        window.localStorage.setItem(
          STORAGE_IMAGES_KEY,
          JSON.stringify(savedImages.slice(0, limit))
        );
        return;
      } catch {
        // Retry with fewer cached images when quota fills
      }
    }
  }, [savedImages]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_VIDEOS_KEY,
        JSON.stringify(savedVideos.slice(0, 24))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [savedVideos]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_GAMES_KEY, JSON.stringify(savedGames.slice(0, 40)));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedGames]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_3D_MODELS_KEY,
        JSON.stringify(saved3DModels.slice(0, 40))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [saved3DModels]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_REMINDERS_KEY, JSON.stringify(reminders.slice(0, 100)));
    } catch {
      // Ignore storage quota errors
    }
  }, [reminders]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_TODOS_KEY, JSON.stringify(todos.slice(0, 100)));
    } catch {
      // Ignore storage quota errors
    }
  }, [todos]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_MEMORIES_KEY, JSON.stringify(memories.slice(0, 100)));
    } catch {
      // Ignore storage quota errors
    }
  }, [memories]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_AUTOMATIONS_KEY,
        JSON.stringify(automations.slice(0, 50))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [automations]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_CANVAS_KEY,
        JSON.stringify(canvasDocs.slice(0, 60))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [canvasDocs]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_PROJECTS_KEY,
        JSON.stringify(customProjects.slice(0, 60))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [customProjects]);

  // Periodically check due reminders
  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const dueReminders = useMemo(
    () =>
      reminders.filter((r) => {
        if (r.dismissed) return false;
        const t = new Date(r.dueAt).getTime();
        return Number.isFinite(t) && t <= nowTick;
      }),
    [reminders, nowTick]
  );

  // Smooth live progress ticker for all running background tasks
  const hasRunningTask = useMemo(
    () => tasks.some((t) => t.status === 'running'),
    [tasks]
  );

  useEffect(() => {
    if (!hasRunningTask) return;
    const timer = window.setInterval(() => {
      setTasks((prev) =>
        prev.map((t) => {
          if (t.status !== 'running' || t.type === 'upload') return t;
          const nextPct = advanceTaskProgress(t.progress, t.type, 500);
          if (nextPct === t.progress) return t;
          return { ...t, progress: nextPct, updatedAt: new Date().toISOString() };
        })
      );
    }, 500);
    return () => window.clearInterval(timer);
  }, [hasRunningTask]);

  const updateTask = useCallback(
    (taskId: string, patch: Partial<BackgroundTask>) => {
      const now = new Date().toISOString();
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, ...patch, updatedAt: now } : t))
      );
    },
    []
  );

  const upsertTask = useCallback((task: BackgroundTask) => {
    setTasks((prev) => {
      const idx = prev.findIndex((t) => t.id === task.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = task;
        return next;
      }
      return [task, ...prev].slice(0, 40);
    });
  }, []);

  const appendAssistantMessage = useCallback(
    (chatId: string, msg: ChatMessage) => {
      setSessions((prev) =>
        prev.map((session) => {
          if (session.id !== chatId) return session;
          if (session.messages.some((m) => m.id === msg.id)) return session;
          return {
            ...session,
            updatedAt: msg.createdAt,
            messages: [...session.messages, msg],
          };
        })
      );
    },
    []
  );

  const fetchServerStatus = useCallback(async () => {
    try {
      const resp = await fetch('/api/status', { method: 'GET' });
      if (!resp.ok) return;
      const data = (await resp.json()) as ServerStatus;
      setStatus(data);
      setSelectedModel((prev) => {
        if (prev === 'auto') return 'auto';
        if (data.models.some((m) => m.id === prev)) return prev;
        return 'auto';
      });
    } catch {
      setStatus(null);
    }
  }, []);

  useEffect(() => {
    void fetchServerStatus();
  }, [fetchServerStatus]);

  // Track whether user scrolled up from bottom & whether top header should apply scroll glass blur
  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    setIsScrolled(el.scrollTop > 6);
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    shouldStickToBottomRef.current = distanceFromBottom < 120;
  }, []);

  // Auto-scroll on new messages in current chat
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || !shouldStickToBottomRef.current) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [activeChat?.messages.length, activeChatId]);

  // Cleanup active controllers strictly on full app unmount (never on tab changes!)
  useEffect(() => {
    const controllers = taskControllersRef.current;
    return () => {
      for (const ctrl of controllers.values()) {
        ctrl.abort();
      }
      controllers.clear();
    };
  }, []);

  // Execute a completion task (Chat, App Build, Website Build, or Voice Reply)
  // Sends a single non-streaming POST /api/chat request and displays the full reply at once.
  const executeCompletionTask = useCallback(
    async (
      taskId: string,
      payload: CompletionResumePayload,
      title: string,
      initialProgress = 12
    ) => {
      taskControllersRef.current.get(taskId)?.abort();
      const controller = new AbortController();
      taskControllersRef.current.set(taskId, controller);

      const isCurrentController = () => taskControllersRef.current.get(taskId) === controller;
      const now = new Date().toISOString();
      const taskType: BackgroundTaskType = payload.mode;
      const readyText = getTaskReadyMessage(taskType);
      const typingLabel = 'Thinking...';

      upsertTask({
        id: taskId,
        type: taskType,
        title,
        status: 'running',
        progress: Math.max(initialProgress, 12),
        stage: typingLabel,
        createdAt: tasksRef.current.find((t) => t.id === taskId)?.createdAt ?? now,
        updatedAt: now,
        chatId: payload.chatId,
        mode: payload.mode,
        currentModel: 'XAVROX AI',
        attempt: 1,
        total: 1,
        switchedFrom: null,
        switchReason: null,
        resumePayload: payload,
      });

      const defaultFailMsg =
        payload.mode === 'video_gen'
          ? 'Video generation requires billing to be enabled.'
          : payload.mode === 'music_gen'
            ? 'Could not generate music prompt. Please try again.'
            : 'All models are busy right now. Please wait 1 minute and tap Retry.';

      try {
        // Dedicated Agnes AI Video Gen endpoint with automatic 18x queue retry (10s interval) & background polling
        if (payload.mode === 'video_gen') {
          const lastUserText =
            [...payload.messages].reverse().find((m) => m.role === 'user')?.content || '';
          const reqAspectRatio: VideoAspectRatio = payload.videoAspectRatio || '16:9';
          const reqDurationSec =
            payload.videoDurationSec === 4 || payload.videoDurationSec === 12
              ? payload.videoDurationSec
              : 8;

          // Daily limit check (max 5 videos per day)
          const todayCount = loadTodayVideoCount();
          setVideoDailyCount(todayCount);
          if (todayCount >= VIDEO_DAILY_LIMIT) {
            let enhancedPrompt = lastUserText;
            try {
              const promptResp = await fetch('/api/video/enhance-prompt', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ prompt: lastUserText }),
                signal: controller.signal,
              });
              const promptData = (await promptResp.json().catch(() => null)) as {
                enhancedPrompt?: string;
              } | null;
              if (promptData?.enhancedPrompt) {
                enhancedPrompt = promptData.enhancedPrompt;
              }
            } catch {
              // keep raw idea as fallback
            }
            if (!isCurrentController()) return;
            const limitMsg = 'Daily limit of 5 videos reached. Try again tomorrow.';
            appendAssistantMessage(payload.chatId, {
              id: `reply-${taskId}`,
              role: 'assistant',
              content: limitMsg,
              createdAt: new Date().toISOString(),
              isError: true,
              errorCode: 'VIDEO_LIMIT',
              backupVideoPrompt: enhancedPrompt,
            });
            updateTask(taskId, { status: 'failed', stage: limitMsg, errorMessage: limitMsg });
            return;
          }

          const MAX_QUEUE_RETRIES = 18;
          const QUEUE_RETRY_DELAY_MS = 10_000;

          interface AgnesStartResponse {
            jobId?: string;
            videoId?: string;
            status?: string;
            enhancedPrompt?: string;
            aspectRatio?: VideoAspectRatio;
            durationSec?: 4 | 8 | 12;
            title?: string;
            error?: string;
            errorType?: 'auth' | 'queue_full' | 'billing' | 'failed';
            retryable?: boolean;
            debugCode?: string;
            showPromptCard?: boolean;
          }

          let cachedEnhancedPrompt: string | undefined;
          let startData: AgnesStartResponse | null = null;
          let lastDebugCode: string | undefined;

          updateTask(taskId, {
            stage: 'Generating video...',
            progress: 10,
            attempt: 1,
            total: MAX_QUEUE_RETRIES,
            currentModel: REAL_MODELS.video.primary,
          });

          for (let attempt = 1; attempt <= MAX_QUEUE_RETRIES; attempt++) {
            if (!isCurrentController()) return;

            const startResp = await fetch('/api/video/generate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                prompt: lastUserText,
                ...(cachedEnhancedPrompt ? { enhancedPrompt: cachedEnhancedPrompt } : {}),
                aspectRatio: reqAspectRatio,
                durationSec: reqDurationSec,
              }),
              signal: controller.signal,
            }).catch(() => null);

            if (!isCurrentController()) return;

            const parsed = startResp
              ? ((await startResp.json().catch(() => null)) as AgnesStartResponse | null)
              : null;

            if (parsed?.enhancedPrompt && !cachedEnhancedPrompt) {
              cachedEnhancedPrompt = parsed.enhancedPrompt;
            }
            if (parsed?.debugCode) {
              lastDebugCode = parsed.debugCode;
            }

            if (startResp?.ok && parsed?.jobId) {
              startData = parsed;
              break;
            }

            const isQueueFull =
              parsed?.errorType === 'queue_full' || parsed?.retryable === true || !startResp;

            if (!isQueueFull) {
              // Immediate non-queue error (401 auth, billing, etc.)
              startData = parsed;
              break;
            }

            // Queue is full: do NOT show an error yet — show queue progress card and wait 10s
            if (attempt < MAX_QUEUE_RETRIES) {
              updateTask(taskId, {
                stage: 'Waiting in the video queue...',
                attempt,
                total: MAX_QUEUE_RETRIES,
                progress: Math.min(88, Math.round((attempt / MAX_QUEUE_RETRIES) * 85)),
              });
              await new Promise<void>((resolve) => {
                const timer = window.setTimeout(resolve, QUEUE_RETRY_DELAY_MS);
                controller.signal.addEventListener(
                  'abort',
                  () => {
                    window.clearTimeout(timer);
                    resolve();
                  },
                  { once: true }
                );
              });
              if (!isCurrentController()) return;
            } else {
              startData = parsed;
            }
          }

          if (!isCurrentController()) return;

          if (!startData?.jobId) {
            const isQueueExhausted =
              !startData || startData.errorType === 'queue_full' || startData.retryable;
            const errText = isQueueExhausted
              ? 'The queue is still full. Please try again later.'
              : startData?.error || 'Could not generate video right now. Please try again in 2 minutes.';
            const errorCode =
              startData?.errorType === 'billing'
                ? 'BILLING_REQUIRED'
                : isQueueExhausted
                  ? 'QUEUE_FULL'
                  : 'VIDEO_ERROR';
            const showBackup = Boolean(
              isQueueExhausted || startData?.showPromptCard
            );
            appendAssistantMessage(payload.chatId, {
              id: `reply-${taskId}`,
              role: 'assistant',
              content: errText,
              createdAt: new Date().toISOString(),
              isError: true,
              errorCode,
              debugText: lastDebugCode || startData?.debugCode,
              ...(showBackup && (cachedEnhancedPrompt || startData?.enhancedPrompt)
                ? { backupVideoPrompt: cachedEnhancedPrompt || startData?.enhancedPrompt }
                : {}),
            });
            updateTask(taskId, { status: 'failed', stage: errText, errorMessage: errText });
            return;
          }

          // Task was successfully created on Agnes — count it in the daily 5 video limit now
          const nextCount = loadTodayVideoCount() + 1;
          saveTodayVideoCount(nextCount);
          setVideoDailyCount(nextCount);

          updateTask(taskId, {
            stage: 'Generating video...',
            progress: 14,
            attempt: 1,
            total: 1,
            currentModel: REAL_MODELS.video.primary,
          });

          // Poll backend job status every 3s (backend polls Agnes every 5s up to 5 min)
          const pollStarted = Date.now();
          const maxClientPollMs = 5 * 60 * 1000 + 30_000;
          interface AgnesJobSnapshot {
            status?: 'processing' | 'completed' | 'failed';
            videoUrl?: string;
            enhancedPrompt?: string;
            aspectRatio?: VideoAspectRatio;
            durationSec?: 4 | 8 | 12;
            title?: string;
            error?: string;
            errorType?: 'auth' | 'queue_full' | 'billing' | 'failed';
            debugCode?: string;
            showPromptCard?: boolean;
          }
          let finalJob: AgnesJobSnapshot | null = null;
          const setFinalJob = (next: AgnesJobSnapshot) => {
            finalJob = next;
          };

          while (Date.now() - pollStarted < maxClientPollMs && isCurrentController()) {
            await new Promise<void>((resolve) => {
              const timer = window.setTimeout(resolve, 3000);
              controller.signal.addEventListener(
                'abort',
                () => {
                  window.clearTimeout(timer);
                  resolve();
                },
                { once: true }
              );
            });
            if (!isCurrentController()) return;

            const elapsed = Math.floor((Date.now() - pollStarted) / 1000);
            const smoothPct = Math.min(92, Math.round(14 + (elapsed / 90) * 76));
            updateTask(taskId, {
              stage: 'Generating video...',
              progress: smoothPct,
            });

            const jobResp = await fetch(`/api/video/job/${startData.jobId}`, {
              method: 'GET',
              signal: controller.signal,
            }).catch(() => null);
            if (!isCurrentController()) return;
            if (!jobResp) continue;

            const jobData = (await jobResp.json().catch(() => null)) as AgnesJobSnapshot | null;
            if (!jobData) continue;

            if (jobData.status === 'completed' && jobData.videoUrl) {
              setFinalJob(jobData);
              break;
            }
            if (jobData.status === 'failed') {
              setFinalJob(jobData);
              break;
            }
          }

          if (!isCurrentController()) return;
          const resolvedJob = finalJob as AgnesJobSnapshot | null;

          if (resolvedJob?.status === 'completed' && resolvedJob.videoUrl) {
            const finishedAt = new Date().toISOString();
            const vidTitle = resolvedJob.title || startData.title || title;
            const vidRatio = resolvedJob.aspectRatio || reqAspectRatio;
            const vidDuration = resolvedJob.durationSec || reqDurationSec;
            appendAssistantMessage(payload.chatId, {
              id: `reply-${taskId}`,
              role: 'assistant',
              content: 'Your video is ready!',
              createdAt: finishedAt,
              model: REAL_MODELS.video.primary,
              generatedVideo: {
                url: resolvedJob.videoUrl,
                mimeType: 'video/mp4',
                title: vidTitle,
                aspectRatio: vidRatio,
                durationSec: vidDuration,
                prompt: lastUserText,
              },
            });
            void upsertLibraryEntry({
              title: vidTitle || lastUserText || 'Generated Video',
              type: 'video',
              url: resolvedJob.videoUrl,
              preview: `${vidRatio} · ${vidDuration}s`,
              mimeType: 'video/mp4',
              aspectRatio: vidRatio,
              durationSec: vidDuration,
              sourceKey: `video:${resolvedJob.videoUrl}`,
              createdAt: finishedAt,
            });
            updateTask(taskId, {
              status: 'completed',
              progress: 100,
              stage: readyText,
              completedAt: finishedAt,
              notificationText: readyText,
              resumePayload: undefined,
            });
            return;
          }

          const failText =
            resolvedJob?.error || 'The queue is still full. Please try again later.';
          const failCode =
            resolvedJob?.errorType === 'billing'
              ? 'BILLING_REQUIRED'
              : resolvedJob?.errorType === 'queue_full'
                ? 'QUEUE_FULL'
                : 'VIDEO_ERROR';
          appendAssistantMessage(payload.chatId, {
            id: `reply-${taskId}`,
            role: 'assistant',
            content: failText,
            createdAt: new Date().toISOString(),
            isError: true,
            errorCode: failCode,
            debugText: resolvedJob?.debugCode,
            ...(resolvedJob?.showPromptCard &&
            (resolvedJob.enhancedPrompt || cachedEnhancedPrompt || startData.enhancedPrompt)
              ? {
                  backupVideoPrompt:
                    resolvedJob.enhancedPrompt ||
                    cachedEnhancedPrompt ||
                    startData.enhancedPrompt,
                }
              : {}),
          });
          updateTask(taskId, { status: 'failed', stage: failText, errorMessage: failText });
          return;
        }

        // Dedicated FREE Music Gen prompt + lyrics + Web Audio beat player endpoint
        if (payload.mode === 'music_gen') {
          const lastUserText =
            [...payload.messages].reverse().find((m) => m.role === 'user')?.content || '';
          const resp = await fetch('/api/music/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt: lastUserText }),
            signal: controller.signal,
          });
          if (!isCurrentController()) return;
          const data = (await resp.json().catch(() => null)) as {
            ok?: boolean;
            musicPrompt?: string;
            lyrics?: string;
            beatStyle?: BeatStyle;
            title?: string;
            reply?: string;
            model?: string;
            error?: string;
            debugCode?: string;
          } | null;
          if (!resp.ok || !data?.ok || !data.musicPrompt) {
            const errText = data?.error || defaultFailMsg;
            appendAssistantMessage(payload.chatId, {
              id: `reply-${taskId}`,
              role: 'assistant',
              content: errText,
              createdAt: new Date().toISOString(),
              isError: true,
              debugText: data?.debugCode,
            });
            updateTask(taskId, { status: 'failed', stage: errText, errorMessage: errText });
            return;
          }
          const finishedAt = new Date().toISOString();
          appendAssistantMessage(payload.chatId, {
            id: `reply-${taskId}`,
            role: 'assistant',
            content:
              data.reply ||
              'Your free music prompt and beat player are ready! Press Play below or copy the prompt.',
            createdAt: finishedAt,
            model: data.model || REAL_MODELS.music.primary,
            musicCard: {
              title: data.title || title,
              musicPrompt: data.musicPrompt,
              lyrics: data.lyrics || undefined,
              beatStyle: data.beatStyle || 'pop',
            },
          });
          updateTask(taskId, {
            status: 'completed',
            progress: 100,
            stage: readyText,
            completedAt: finishedAt,
            notificationText: readyText,
            resumePayload: undefined,
          });
          return;
        }

        const existingSession = sessionsRef.current.find((s) => s.id === payload.chatId);
        const priorMessages = existingSession?.messages ?? [];

        // Dedicated JSON 3D Model mode: parse response, retry once automatically, and fall back to built-in house scene
        if (payload.mode === 'model3d') {
          let previous3DScene: Scene3DData | undefined;
          for (let i = priorMessages.length - 1; i >= 0; i--) {
            if (priorMessages[i].role === 'assistant' && priorMessages[i].scene3d) {
              previous3DScene = priorMessages[i].scene3d;
              break;
            }
          }

          let resolvedScene: Scene3DData | null = null;
          let resolvedModel: string = REAL_MODELS.chat.fast;
          let lastReason = '';
          let lastDebugCode: string | undefined;

          for (let attempt = 1; attempt <= 2; attempt++) {
            if (!isCurrentController()) return;
            updateTask(taskId, {
              stage: attempt === 1 ? 'Thinking...' : 'Retrying 3D scene...',
              attempt,
              total: 2,
              currentModel: REAL_MODELS.chat.fast,
            });

            const resp = await fetch('/api/chat', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                messages: payload.messages.slice(-20),
                mode: 'model3d',
                ...(previous3DScene ? { previous3DScene } : {}),
              }),
              signal: controller.signal,
            }).catch((err) => {
              lastReason = err instanceof Error ? err.message : 'Network error';
              return null;
            });

            if (!isCurrentController()) return;
            if (!resp) continue;

            const data = (await resp.json().catch(() => null)) as {
              ok?: boolean;
              reply?: string;
              scene3d?: unknown;
              error?: string;
              debugCode?: string;
              model?: string;
            } | null;

            if (data?.debugCode) lastDebugCode = data.debugCode;
            if (data?.model) resolvedModel = data.model;

            const candidate = data?.scene3d ?? data?.reply;
            const parsed = parseScene3DJson(candidate);
            if (resp.ok && data?.ok !== false && parsed.scene) {
              resolvedScene = parsed.scene;
              break;
            }
            lastReason = parsed.reason || data?.error || 'Could not parse 3D scene JSON';
          }

          if (!isCurrentController()) return;

          const usedFallback = !resolvedScene;
          const finalScene = resolvedScene ?? FALLBACK_HOUSE_SCENE;
          const finishedAt = new Date().toISOString();
          const summaryReply = usedFallback
            ? `Loaded the built-in Modern House 3D preview because custom generation could not finish.`
            : `${finalScene.title} — 3D preview is ready (${finalScene.objects.length} shapes).`;

          appendAssistantMessage(payload.chatId, {
            id: `reply-${taskId}`,
            role: 'assistant',
            content: summaryReply,
            createdAt: finishedAt,
            model: resolvedModel,
            scene3d: finalScene,
            ...(usedFallback
              ? { debugText: lastDebugCode || `Code: 3d_fallback (${lastReason || 'invalid_json'})` }
              : {}),
          });

          setModel3dPreview({
            open: true,
            scene: finalScene,
            title: finalScene.title || title || '3D Model',
          });

          if (resolvedScene) {
            const serialized = JSON.stringify(finalScene.objects);
            void upsertLibraryEntry({
              title: finalScene.title || title || '3D Model',
              type: 'model3d',
              content: JSON.stringify(finalScene, null, 2),
              scene3d: finalScene,
              preview: `${finalScene.objects.length} 3D shapes`,
              sourceKey: `model3d:${serialized.slice(0, 120)}:${serialized.length}`,
              createdAt: finishedAt,
            });
          }

          updateTask(taskId, {
            status: 'completed',
            progress: 100,
            stage: readyText,
            completedAt: finishedAt,
            notificationText: readyText,
            resumePayload: undefined,
          });
          return;
        }

        lastCompletionPayloadByChatRef.current[payload.chatId] = payload;

        const isHtmlRetryMode =
          payload.mode === 'app' ||
          payload.mode === 'website' ||
          payload.mode === 'game';

        let previousArtifactHtml: string | undefined = payload.previousArtifactHtml;
        let previousPresentation:
          | { title?: string; theme?: PresentationTheme; hideCredit?: boolean; slides: SlideItem[] }
          | undefined;

        if (!previousArtifactHtml && isHtmlRetryMode) {
          const latestUserText =
            [...payload.messages].reverse().find((m) => m.role === 'user')?.content || '';
          const wantsBrandNewBuild =
            /\b(brand\s+new|from\s+scratch|new\s+app|new\s+website|new\s+game|another\s+app|another\s+website|another\s+game|different\s+app|different\s+game)\b/i.test(
              latestUserText
            );
          const wantsEditBuild =
            !wantsBrandNewBuild &&
            /\b(edit|change|update|modify|fix|adjust|add|remove|delete|replace|make\s+it|color|theme|dark\s*mode|light\s*mode|button|buttons|faster|slower|harder|easier|bigger|smaller|rename|font|layout|score|level|sound|previous|this\s+app|this\s+website|this\s+game|current)\b/i.test(
              latestUserText
            );
          if (wantsEditBuild) {
            previousArtifactHtml = findLatestHtmlArtifact(priorMessages)?.html;
          }
        } else if (payload.mode === 'presentation') {
          for (let i = priorMessages.length - 1; i >= 0; i--) {
            if (priorMessages[i].role === 'assistant' && priorMessages[i].slides?.length) {
              previousPresentation = {
                title: priorMessages[i].presentationTitle || existingSession?.title || 'Presentation',
                theme:
                  priorMessages[i].presentationTheme ||
                  payload.presentationTheme ||
                  'dark',
                hideCredit: priorMessages[i].hidePresentationCredit,
                slides: priorMessages[i].slides!,
              };
              break;
            }
          }
        }

        const activeAutomations = automationsRef.current
          .filter((r) => r.enabled)
          .map((r) => r.instruction);

        interface ChatApiResponseData {
          ok?: boolean;
          reply?: string;
          error?: string;
          debugCode?: string;
          model?: string;
          searchSources?: Array<{ title: string; url: string }>;
          slides?: SlideItem[];
          title?: string;
          theme?: PresentationTheme;
          hideCredit?: boolean;
          actions?: {
            reminders?: Array<{ text: string; dueAt: string }>;
            todos?: string[];
            memories?: string[];
          };
          automationRule?: { name: string; instruction: string };
        }

        const maxHtmlAttempts = isHtmlRetryMode ? 3 : 1; // initial attempt + up to 2 hidden retries
        let resp: Response | null = null;
        let data: ChatApiResponseData | null = null;
        let incompleteHtmlFailure = false;

        for (let htmlAttempt = 1; htmlAttempt <= maxHtmlAttempts; htmlAttempt++) {
          if (!isCurrentController()) return;

          if (htmlAttempt > 1) {
            updateTask(taskId, {
              stage: 'App was too long, making a shorter version...',
              attempt: htmlAttempt,
              total: maxHtmlAttempts,
              progress: Math.min(82, 40 + htmlAttempt * 18),
            });
          }

          const baseMessages = isHtmlRetryMode
            ? payload.messages.slice(-1)
            : payload.messages.slice(-20);
          const attemptMessages =
            htmlAttempt === 1
              ? baseMessages
              : (() => {
                  const lastUser = baseMessages[baseMessages.length - 1];
                  const origPrompt = lastUser?.content || 'Build the requested app';
                  return [
                    {
                      role: 'user' as const,
                      content: `${origPrompt}\n\nYour last code was cut off. Rewrite the same app with shorter code, under 400 lines, and finish all closing tags.`,
                      ...(lastUser?.images ? { images: lastUser.images } : {}),
                      ...(lastUser?.files ? { files: lastUser.files } : {}),
                    },
                  ];
                })();

          resp = await fetch('/api/chat', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messages: attemptMessages,
              mode: payload.mode,
              ...(payload.extraMode ? { extraMode: payload.extraMode } : {}),
              ...(htmlAttempt === 1 && previousArtifactHtml
                ? { previousArtifactHtml }
                : {}),
              ...(previousPresentation ? { previousPresentation } : {}),
              ...(payload.mode === 'presentation'
                ? {
                    presentationSlideCount: payload.presentationSlideCount ?? 8,
                    presentationTheme: payload.presentationTheme ?? 'dark',
                  }
                : {}),
              ...(payload.mode === 'chat' || payload.mode === 'assistant'
                ? {
                    memoryFacts: memoriesRef.current,
                  }
                : {}),
              ...(payload.mode === 'assistant'
                ? {
                    todos: todosRef.current.map((t) => ({ text: t.text, done: t.done })),
                    reminders: remindersRef.current.map((r) => ({
                      text: r.text,
                      dueAt: r.dueAt,
                      dismissed: r.dismissed,
                    })),
                  }
                : {}),
              ...(activeAutomations.length > 0 ? { activeAutomations } : {}),
            }),
            signal: controller.signal,
          });

          if (!isCurrentController()) return;

          data = (await resp.json().catch(() => null)) as ChatApiResponseData | null;

          const hasValidReply =
            resp.ok &&
            data &&
            data.ok !== false &&
            typeof data.reply === 'string' &&
            data.reply.trim().length > 0;

          if (!hasValidReply || !isHtmlRetryMode) {
            break;
          }

          const htmlCheck = isCompleteHtmlReply(data!.reply!);
          if (htmlCheck.complete) {
            incompleteHtmlFailure = false;
            break;
          }

          if (htmlAttempt < maxHtmlAttempts) {
            incompleteHtmlFailure = true;
            continue;
          }

          incompleteHtmlFailure = true;
        }

        if (!isCurrentController()) return;

        const missingPresentationSlides =
          payload.mode === 'presentation' &&
          (!Array.isArray(data?.slides) || data.slides.length === 0);

        if (
          !resp ||
          !resp.ok ||
          !data ||
          data.ok === false ||
          typeof data.reply !== 'string' ||
          !data.reply.trim() ||
          missingPresentationSlides ||
          incompleteHtmlFailure
        ) {
          const errText = incompleteHtmlFailure
            ? 'The generated code was too long and cut off before finishing. Please try a simpler prompt or tap Retry.'
            : data?.error || defaultFailMsg;
          appendAssistantMessage(payload.chatId, {
            id: `reply-${taskId}`,
            role: 'assistant',
            content: errText,
            createdAt: new Date().toISOString(),
            isError: true,
            debugText: incompleteHtmlFailure
              ? 'Code: incomplete_html'
              : data?.debugCode || (missingPresentationSlides ? 'Code: invalid_slides' : undefined),
          });
          updateTask(taskId, {
            status: 'failed',
            stage: errText,
            errorMessage: errText,
          });
          return;
        }

        const finishedAt = new Date().toISOString();
        const usedModel =
          data.model ||
          (payload.mode === 'app' ||
          payload.mode === 'website' ||
          payload.mode === 'game' ||
          payload.mode === 'code_runner' ||
          payload.mode === 'deep_research' ||
          payload.mode === 'pdf_chat' ||
          payload.mode === 'presentation' ||
          payload.mode === 'trading' ||
          payload.mode === 'automation'
            ? REAL_MODELS.game.primary
            : REAL_MODELS.chat.fast);

        const resolvedDeckTheme: PresentationTheme =
          data.theme === 'light' || data.theme === 'blue' || data.theme === 'green' || data.theme === 'dark'
            ? data.theme
            : payload.presentationTheme ?? 'dark';

        appendAssistantMessage(payload.chatId, {
          id: `reply-${taskId}`,
          role: 'assistant',
          content: data.reply,
          createdAt: finishedAt,
          model: usedModel,
          ...(data.slides && data.slides.length > 0
            ? {
                slides: data.slides,
                presentationTitle: data.title || title || 'Presentation',
                presentationTheme: resolvedDeckTheme,
                hidePresentationCredit: Boolean(data.hideCredit),
              }
            : {}),
          ...(data.searchSources && data.searchSources.length > 0
            ? { searchSources: data.searchSources }
            : {}),
        });

        // Auto-open previews & save extracted structured items
        if (payload.mode === 'game') {
          const gameHtml = extractHtmlFromMessage(data.reply);
          if (gameHtml) {
            const gameTitle = extractHtmlTitle(gameHtml, title || 'XAVROX Game');
            setGamePreview({ open: true, html: gameHtml, title: gameTitle });
            void upsertLibraryEntry({
              title: gameTitle,
              type: 'game',
              content: gameHtml,
              preview: buildHtmlPreviewSnippet(gameHtml),
              sourceKey: `game:${gameHtml.slice(0, 120)}:${gameHtml.length}`,
              createdAt: finishedAt,
            });
          }
        } else if (
          payload.mode === 'app' ||
          payload.mode === 'website' ||
          payload.mode === 'code_runner'
        ) {
          const builtHtml = extractHtmlFromMessage(data.reply);
          if (builtHtml) {
            setSelectedArtifactHtml(builtHtml);
            if ((payload.mode === 'app' || payload.mode === 'website') && window.innerWidth < 1024) {
              window.setTimeout(() => {
                document
                  .getElementById('mobile-builder-preview')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 80);
            }
            const libType = payload.mode === 'website' ? 'website' : 'app';
            const builtTitle = extractHtmlTitle(
              builtHtml,
              title || (libType === 'website' ? 'XAVROX Website' : 'XAVROX App')
            );
            void upsertLibraryEntry({
              title: builtTitle,
              type: libType,
              content: builtHtml,
              preview: buildHtmlPreviewSnippet(builtHtml),
              sourceKey: `${libType}:${builtHtml.slice(0, 120)}:${builtHtml.length}`,
              createdAt: finishedAt,
            });
          }
        } else if (payload.mode === 'presentation' && data.slides && data.slides.length > 0) {
          const deckTitle = data.title || title || 'Presentation';
          const hideCredit = Boolean(data.hideCredit);
          setSlidesPreview({
            open: true,
            slides: data.slides,
            title: deckTitle,
            theme: resolvedDeckTheme,
            hideCredit,
            fromLibrary: false,
          });
          const slidesJson = JSON.stringify(data.slides);
          void upsertLibraryEntry({
            title: deckTitle,
            type: 'presentation',
            slides: data.slides,
            presentationTheme: resolvedDeckTheme,
            hidePresentationCredit: hideCredit,
            preview: `${data.slides.length} slides · ${data.slides[0]?.title || ''}`.trim(),
            sourceKey: `presentation:${slidesJson.slice(0, 120)}:${data.slides.length}`,
            createdAt: finishedAt,
          });
        } else if (payload.mode === 'deep_research') {
          void upsertLibraryEntry({
            title: data.title || title || 'Research Report',
            type: 'report',
            content: data.reply,
            preview: buildTextPreview(data.reply),
            sourceKey: `report:${data.reply.slice(0, 120)}:${data.reply.length}`,
            createdAt: finishedAt,
          });
        } else if (payload.mode === 'assistant' && data.actions) {
          if (Array.isArray(data.actions.reminders) && data.actions.reminders.length > 0) {
            const addedReminders: AssistantReminder[] = data.actions.reminders
              .filter((r) => r && r.text)
              .map((r) => ({
                id: createId(),
                text: String(r.text).trim(),
                dueAt: r.dueAt || new Date().toISOString(),
                dismissed: false,
                createdAt: finishedAt,
              }));
            if (addedReminders.length > 0) {
              setReminders((prev) => [...addedReminders, ...prev]);
            }
          }
          if (Array.isArray(data.actions.todos) && data.actions.todos.length > 0) {
            const addedTodos: AssistantTodo[] = data.actions.todos
              .filter((t) => typeof t === 'string' && t.trim())
              .map((t) => ({
                id: createId(),
                text: t.trim(),
                done: false,
                createdAt: finishedAt,
              }));
            if (addedTodos.length > 0) {
              setTodos((prev) => [...addedTodos, ...prev]);
            }
          }
          if (Array.isArray(data.actions.memories) && data.actions.memories.length > 0) {
            const addedFacts = data.actions.memories
              .filter((f) => typeof f === 'string' && f.trim())
              .map((f) => f.trim());
            if (addedFacts.length > 0) {
              setMemories((prev) => {
                const seen = new Set(prev.map((p) => p.toLowerCase()));
                const next = [...prev];
                for (const fact of addedFacts) {
                  if (!seen.has(fact.toLowerCase())) {
                    seen.add(fact.toLowerCase());
                    next.unshift(fact);
                  }
                }
                return next;
              });
            }
          }
        } else if (payload.mode === 'automation' && data.automationRule?.instruction) {
          const newRule: AutomationRule = {
            id: createId(),
            name: data.automationRule.name || 'Custom Rule',
            instruction: data.automationRule.instruction,
            enabled: true,
            createdAt: finishedAt,
          };
          setAutomations((prev) => [newRule, ...prev]);
        }

        updateTask(taskId, {
          status: 'completed',
          progress: 100,
          stage: readyText,
          completedAt: finishedAt,
          notificationText: readyText,
          resumePayload: undefined,
        });
      } catch (err) {
        if (isAbortError(err) || !isCurrentController()) return;
        const errText = defaultFailMsg;
        const errDebug =
          err instanceof Error && err.message
            ? `Code: ${err.message.replace(/\s+/g, '_').replace(/[^A-Za-z0-9_:-]/g, '').slice(0, 36) || 'network_error'}`
            : 'Code: network_error';
        appendAssistantMessage(payload.chatId, {
          id: `reply-${taskId}`,
          role: 'assistant',
          content: errText,
          createdAt: new Date().toISOString(),
          isError: true,
          debugText: errDebug,
        });
        updateTask(taskId, {
          status: 'failed',
          stage: errText,
          errorMessage: errText,
        });
      } finally {
        if (isCurrentController()) {
          taskControllersRef.current.delete(taskId);
        }
      }
    },
    [appendAssistantMessage, updateTask, upsertLibraryEntry, upsertTask]
  );

  // Execute an Image Generation task via Agnes Image API (agnes-image-2.5-flash, 2K)
  const executeImageTask = useCallback(
    async (
      taskId: string,
      payload: ImageResumePayload,
      initialProgress = 10,
      staggerDelayMs = 0
    ): Promise<boolean> => {
      taskControllersRef.current.get(taskId)?.abort();
      const controller = new AbortController();
      taskControllersRef.current.set(taskId, controller);

      const isCurrentController = () => taskControllersRef.current.get(taskId) === controller;
      const now = new Date().toISOString();
      const title = (payload.title || payload.prompt).slice(0, 60);
      const readyText = getTaskReadyMessage('image');
      const runKey = !payload.chatId ? payload.batchId || taskId : null;

      if (runKey && !imageRunTrackerRef.current.has(runKey)) {
        imageRunTrackerRef.current.set(runKey, {
          total: 1,
          succeeded: 0,
          failed: 0,
          lastError: null,
        });
      }

      const waitWithAbort = (ms: number) =>
        new Promise<void>((resolve, reject) => {
          if (ms <= 0) {
            resolve();
            return;
          }
          if (controller.signal.aborted) {
            reject(new DOMException('Aborted', 'AbortError'));
            return;
          }
          const timer = window.setTimeout(() => {
            controller.signal.removeEventListener('abort', onAbort);
            resolve();
          }, ms);
          const onAbort = () => {
            window.clearTimeout(timer);
            reject(new DOMException('Aborted', 'AbortError'));
          };
          controller.signal.addEventListener('abort', onAbort, { once: true });
        });

      const rawRefImages = (
        payload.referenceImages && payload.referenceImages.length > 0
          ? payload.referenceImages
          : payload.referenceImage
            ? [payload.referenceImage]
            : []
      ).slice(0, 4);
      const initialModel = REAL_MODELS.images.primary;

      const failTask = (msg: string, code: string, debugCode?: string) => {
        if (payload.chatId) {
          appendAssistantMessage(payload.chatId, {
            id: `reply-${taskId}`,
            role: 'assistant',
            content: msg,
            createdAt: new Date().toISOString(),
            isError: true,
            errorCode: code,
            debugText: debugCode,
          });
        } else if (runKey) {
          const tracker = imageRunTrackerRef.current.get(runKey);
          if (tracker) {
            tracker.failed += 1;
            tracker.lastError = msg;
            if (tracker.succeeded === 0 && tracker.succeeded + tracker.failed >= tracker.total) {
              setLatestImagesPageError(msg);
              setLatestImagesPageDebugCode(debugCode || null);
              imageRunTrackerRef.current.delete(runKey);
            } else if (tracker.succeeded + tracker.failed >= tracker.total) {
              setLatestImagesPageError(null);
              setLatestImagesPageDebugCode(null);
              imageRunTrackerRef.current.delete(runKey);
            }
          }
        }
        upsertTask({
          id: taskId,
          type: 'image',
          title,
          status: 'failed',
          progress: 0,
          stage: msg,
          createdAt: tasksRef.current.find((t) => t.id === taskId)?.createdAt ?? now,
          updatedAt: new Date().toISOString(),
          chatId: payload.chatId,
          currentModel: initialModel,
          errorMessage: msg,
        });
      };

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        failTask('Check your internet connection and try again.', 'NETWORK_ERROR', 'Code: offline');
        taskControllersRef.current.delete(taskId);
        return false;
      }

      upsertTask({
        id: taskId,
        type: 'image',
        title,
        status: 'running',
        progress: Math.max(initialProgress, 10),
        stage: 'Generating image...',
        createdAt: tasksRef.current.find((t) => t.id === taskId)?.createdAt ?? now,
        updatedAt: now,
        chatId: payload.chatId,
        currentModel: initialModel,
        resumePayload: payload,
      });

      const MAX_AUTO_RETRIES = 1;
      let lastFailCode = 'IMAGE_ERROR';
      let lastFailMsg = 'Could not generate image right now. Please try again.';
      let lastDebugCode: string | undefined;

      try {
        if (staggerDelayMs > 0) {
          await waitWithAbort(staggerDelayMs);
        }
        if (!isCurrentController()) return false;

        for (let attempt = 0; attempt <= MAX_AUTO_RETRIES; attempt++) {
          if (!isCurrentController()) return false;
          if (attempt > 0) {
            await waitWithAbort(1000);
            if (!isCurrentController()) return false;
          }

          let resp: Response;
          try {
            resp = await fetch('/api/images/generate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                prompt: payload.prompt,
                previousImagePrompt: payload.previousImagePrompt,
                style: payload.style,
                aspectRatio: payload.aspectRatio ?? '16:9',
                seed: payload.seed,
              }),
              signal: controller.signal,
            });
          } catch (fetchErr) {
            if (isAbortError(fetchErr) || !isCurrentController()) return false;
            lastFailCode = 'NETWORK_ERROR';
            lastFailMsg = 'Internet or server is busy. Please try again.';
            lastDebugCode = 'Code: network_error';
            continue;
          }

          if (!isCurrentController()) return false;

          const data = (await resp.json().catch(() => ({}))) as {
            ok?: boolean;
            code?: string;
            debugCode?: string;
            id?: string;
            dataUrl?: string;
            model?: string;
            sharePath?: string;
            prompt?: string;
            enhancedPrompt?: string;
            style?: string;
            aspectRatio?: ImageAspectRatio;
            width?: number;
            height?: number;
            message?: string;
            createdAt?: string;
            error?: string;
          };

          if (!resp.ok || !data.ok || !data.dataUrl) {
            const code = data.code || 'IMAGE_ERROR';
            lastFailCode = code;
            lastDebugCode = data.debugCode || `Code: ${resp.status} ${code}`;
            lastFailMsg =
              data.error ||
              (code === 'IMAGE_SERVICE_NOT_SET_UP'
                ? 'Image service is not configured yet.'
                : code === 'FREE_LIMIT_REACHED'
                  ? "Today's free limit is finished. Try again tomorrow."
                  : 'Could not generate image right now. Please try again.');

            if (
              code === 'IMAGE_SERVICE_NOT_SET_UP' ||
              code === 'FREE_LIMIT_REACHED' ||
              code === 'EMPTY_PROMPT' ||
              code === 'PROMPT_TOO_LONG'
            ) {
              break;
            }
            continue;
          }

          const resolvedAspect: ImageAspectRatio = data.aspectRatio ?? payload.aspectRatio ?? '16:9';
          const resolvedWidth =
            data.width ?? (resolvedAspect === '9:16' ? 768 : resolvedAspect === '16:9' ? 1344 : 1024);
          const resolvedHeight =
            data.height ?? (resolvedAspect === '9:16' ? 1344 : resolvedAspect === '16:9' ? 768 : 1024);

          incrementTodayImageCount(1);
          setLatestImagesPageDebugCode(null);

          const usedModel = data.model || initialModel;
          const finishedAt = data.createdAt || new Date().toISOString();
          const generated: SavedImage = {
            id: data.id || createId(),
            dataUrl: data.dataUrl,
            title,
            prompt: data.prompt || payload.prompt,
            style: data.style || payload.style,
            enhancedPrompt: data.enhancedPrompt,
            sharePath: data.sharePath,
            replyMessage: data.message,
            aspectRatio: resolvedAspect,
            width: resolvedWidth,
            height: resolvedHeight,
            model: usedModel,
            originalImage: rawRefImages[0],
            originalImages: rawRefImages.length > 0 ? rawRefImages : undefined,
            batchId: payload.batchId,
            variationIndex: payload.variationIndex,
            createdAt: finishedAt,
          };

          setSavedImages((prev) => [generated, ...prev]);
          void upsertLibraryEntry({
            id: generated.id,
            title: generated.prompt || generated.title || 'Generated Image',
            type: 'image',
            url: generated.dataUrl,
            preview: generated.dataUrl,
            aspectRatio: generated.aspectRatio,
            sourceKey: `image:${generated.dataUrl.slice(0, 120)}:${generated.dataUrl.length}`,
            createdAt: finishedAt,
          });

          if (runKey) {
            const tracker = imageRunTrackerRef.current.get(runKey);
            if (tracker) {
              tracker.succeeded += 1;
              if (tracker.succeeded + tracker.failed >= tracker.total) {
                imageRunTrackerRef.current.delete(runKey);
              }
            }
            setLatestImagesPageError(null);
          }

          if (payload.chatId) {
            appendAssistantMessage(payload.chatId, {
              id: `reply-${taskId}`,
              role: 'assistant',
              content:
                data.message ||
                'Here is your image. Want any changes?',
              createdAt: finishedAt,
              model: usedModel,
              generatedImage: generated,
            });
          }

          updateTask(taskId, {
            status: 'completed',
            progress: 100,
            stage: readyText,
            completedAt: finishedAt,
            imageId: generated.id,
            notificationText: readyText,
            resumePayload: undefined,
          });
          return true;
        }

        failTask(lastFailMsg, lastFailCode, lastDebugCode);
        return false;
      } catch (err) {
        if (isAbortError(err) || !isCurrentController()) return false;
        failTask('Could not generate image right now. Please try again.', 'NETWORK_ERROR', 'Code: network_error');
        return false;
      } finally {
        if (isCurrentController()) {
          taskControllersRef.current.delete(taskId);
        }
      }
    },
    [appendAssistantMessage, updateTask, upsertLibraryEntry, upsertTask]
  );

  // Auto-resume any tasks that were still running when the user closed/reloaded the app
  useEffect(() => {
    clearLegacyDailyLimitStorage();
    if (hasAutoResumedRef.current) return;
    hasAutoResumedRef.current = true;
    const persisted = loadPersistedTasks();
    if (persisted.length === 0) return;

    for (const task of persisted) {
      if (task.status !== 'running') continue;
      if (task.resumePayload?.kind === 'completion') {
        void executeCompletionTask(
          task.id,
          task.resumePayload,
          task.title,
          task.progress
        );
      } else if (task.resumePayload?.kind === 'image') {
        void executeImageTask(task.id, task.resumePayload, task.progress);
      } else if (task.type === 'upload') {
        updateTask(task.id, {
          status: 'failed',
          stage: 'Interrupted by reload — please re-upload file',
          errorMessage: 'Interrupted by reload — please re-upload file',
        });
      }
    }
  }, [executeCompletionTask, executeImageTask, updateTask]);

  // Universal Task Controls: Pause, Resume, Cancel, Open, Clear Finished
  const handlePauseTask = useCallback(
    (taskId: string) => {
      const ctrl = taskControllersRef.current.get(taskId);
      taskControllersRef.current.delete(taskId);
      ctrl?.abort();
      updateTask(taskId, { status: 'paused', stage: 'Paused' });
    },
    [updateTask]
  );

  const handleResumeTask = useCallback(
    (taskId: string) => {
      const task = tasksRef.current.find((t) => t.id === taskId);
      if (!task) return;
      if (task.resumePayload?.kind === 'completion') {
        void executeCompletionTask(
          task.id,
          task.resumePayload,
          task.title,
          task.progress
        );
      } else if (task.resumePayload?.kind === 'image') {
        void executeImageTask(task.id, task.resumePayload, task.progress);
      }
    },
    [executeCompletionTask, executeImageTask]
  );

  const handleCancelTask = useCallback(
    (taskId: string) => {
      const ctrl = taskControllersRef.current.get(taskId);
      taskControllersRef.current.delete(taskId);
      ctrl?.abort();
      updateTask(taskId, {
        status: 'cancelled',
        stage: 'Cancelled',
        resumePayload: undefined,
      });
    },
    [updateTask]
  );

  // Background file/image upload processor shared by Workspace & Images Tab
  const runUploadTask = useCallback(
    async (
      files: File[],
      target: 'workspace' | 'images',
      kind: 'image' | 'file'
    ) => {
      if (files.length === 0) return;
      const taskId = createId();
      const label =
        files.length === 1 ? files[0].name : `${files.length} files`;
      const now = new Date().toISOString();
      const maxSlots = target === 'images' ? 6 : 8;
      const setTargetAttachments =
        target === 'images' ? setImageRefAttachments : setPendingAttachments;

      const placeholders: ChatAttachment[] = files.map((f) => ({
        id: createId(),
        kind: kind === 'image' || f.type.startsWith('image/') ? 'image' : 'file',
        name: f.name,
        mimeType: f.type || 'application/octet-stream',
        sizeBytes: f.size,
        status: 'reading',
      }));
      setTargetAttachments((prev) => [...prev, ...placeholders].slice(0, maxSlots));

      const controller = new AbortController();
      taskControllersRef.current.set(taskId, controller);
      const isCurrentController = () => taskControllersRef.current.get(taskId) === controller;

      upsertTask({
        id: taskId,
        type: 'upload',
        title: label,
        status: 'running',
        progress: 12,
        stage: `Processing ${label} in background…`,
        createdAt: now,
        updatedAt: now,
        chatId: target === 'workspace' ? activeChatId ?? undefined : undefined,
        resumePayload: {
          kind: 'upload',
          fileCount: files.length,
          fileNames: files.map((f) => f.name),
          target,
        },
      });

      try {
        let doneCount = 0;
        const results: ChatAttachment[] = new Array(files.length);

        await Promise.all(
          files.map(async (file, idx) => {
            const processed =
              kind === 'image'
                ? await processImageFile(file)
                : await processDocumentFile(file);
            results[idx] = processed;
            doneCount += 1;
            if (!isCurrentController()) return;
            const pct = Math.min(96, Math.round((doneCount / files.length) * 90) + 8);
            updateTask(taskId, {
              progress: pct,
              stage: `Processed ${doneCount}/${files.length} files…`,
            });
            setTargetAttachments((prev) =>
              prev.map((item) => (item.id === placeholders[idx].id ? processed : item))
            );
          })
        );

        if (!isCurrentController()) return;
        const readyText = getTaskReadyMessage('upload');
        updateTask(taskId, {
          status: 'completed',
          progress: 100,
          stage: readyText,
          completedAt: new Date().toISOString(),
          notificationText: readyText,
          resumePayload: undefined,
        });
      } catch {
        if (!isCurrentController()) return;
        updateTask(taskId, {
          status: 'failed',
          stage: 'Upload failed',
          errorMessage: 'Could not process uploaded file.',
        });
      } finally {
        if (isCurrentController()) {
          taskControllersRef.current.delete(taskId);
        }
      }
    },
    [activeChatId, updateTask, upsertTask]
  );

  // Navigation handlers NEVER stop/cancel/reset running background tasks!
  const handleNewChat = useCallback(() => {
    setActivePage('workspace');
    setActiveChatId(null);
    setSelectedArtifactHtml(null);
    setEditingChatImage(null);
    setInput('');
    shouldStickToBottomRef.current = true;
  }, []);

  const handleSwitchMode = useCallback(
    (nextMode: AppMode) => {
      setActivePage('workspace');
      if (nextMode === mode) return;
      setMode(nextMode);
      setSelectedArtifactHtml(null);
      setEditingChatImage(null);

      // Restore the last active session for this mode (e.g. a running App/Website build!)
      const rememberedId = lastChatByModeRef.current[nextMode];
      const rememberedExists =
        rememberedId && sessionsRef.current.some((s) => s.id === rememberedId);
      if (rememberedExists) {
        setActiveChatId(rememberedId);
      } else {
        const latestForMode = [...sessionsRef.current]
          .filter((s) => (s.mode ?? 'chat') === nextMode)
          .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())[0];
        setActiveChatId(latestForMode?.id ?? null);
      }
      shouldStickToBottomRef.current = true;
    },
    [mode]
  );

  const handleOpenVoice = useCallback(() => {
    handleSwitchMode('voice');
  }, [handleSwitchMode]);

  const handleOpenLiveVoice = useCallback(() => {
    unlockLiveAudioOnUserClick();
    setLiveVoiceOpen(true);
  }, []);

  const handleEndLiveVoice = useCallback(
    (transcript: LiveTranscriptTurn[]) => {
      setLiveVoiceOpen(false);
      if (transcript.length === 0) return;

      const now = new Date().toISOString();
      const newMessages: ChatMessage[] = transcript.map((turn, idx) => ({
        id: `live-${Date.now()}-${idx}`,
        role: turn.role,
        content: turn.text,
        createdAt: turn.createdAt || now,
        ...(turn.role === 'assistant' ? { model: 'XAVROX AI' } : {}),
      }));

      const firstUserText =
        transcript.find((t) => t.role === 'user')?.text || transcript[0].text;
      const targetMode: AppMode = mode === 'voice' ? 'chat' : mode;
      const existing = activeChatId
        ? sessionsRef.current.find((s) => s.id === activeChatId && (s.mode ?? 'chat') === targetMode)
        : undefined;

      setActivePage('workspace');
      if (mode === 'voice') {
        setMode('chat');
      }

      if (existing) {
        const nextTitle =
          existing.messages.length === 0
            ? deriveChatTitle(firstUserText)
            : existing.title;
        setSessions((prev) =>
          prev.map((s) =>
            s.id === existing.id
              ? {
                  ...s,
                  title: nextTitle,
                  updatedAt: now,
                  messages: [...s.messages, ...newMessages],
                }
              : s
          )
        );
        setActiveChatId(existing.id);
        lastChatByModeRef.current[targetMode] = existing.id;
      } else {
        const newChatId = createId();
        const newSession: ChatSession = {
          id: newChatId,
          title: deriveChatTitle(firstUserText),
          mode: targetMode,
          createdAt: now,
          updatedAt: now,
          messages: newMessages,
        };
        setSessions((prev) => [newSession, ...prev]);
        setActiveChatId(newChatId);
        lastChatByModeRef.current[targetMode] = newChatId;
      }

      shouldStickToBottomRef.current = true;
      window.setTimeout(() => {
        const sc = scrollContainerRef.current;
        if (sc) sc.scrollTop = sc.scrollHeight;
      }, 60);
    },
    [activeChatId, mode]
  );

  const handleSwitchVoiceToText = useCallback(() => {
    setActivePage('workspace');
    setMode('chat');
    setSelectedArtifactHtml(null);
    if (activeChatId) {
      setSessions((prev) =>
        prev.map((s) => (s.id === activeChatId ? { ...s, mode: 'chat' } : s))
      );
    }
    shouldStickToBottomRef.current = true;
  }, [activeChatId]);

  const handleSelectChat = useCallback(
    (chatId: string) => {
      setActivePage('workspace');
      if (chatId === activeChatId) return;
      const target = sessions.find((s) => s.id === chatId);
      setActiveChatId(chatId);
      setSelectedArtifactHtml(null);
      setEditingChatImage(null);
      if (target) {
        setMode(target.mode ?? 'chat');
      }
      shouldStickToBottomRef.current = true;
    },
    [activeChatId, sessions]
  );

  const handleDeleteChat = useCallback(
    (chatId: string) => {
      for (const task of tasksRef.current) {
        if (task.chatId === chatId && (task.status === 'running' || task.status === 'paused')) {
          handleCancelTask(task.id);
        }
      }
      setSessions((prev) => prev.filter((s) => s.id !== chatId));
      setActiveChatId((prev) => (prev === chatId ? null : prev));
    },
    [handleCancelTask]
  );

  const handleStopCurrentChat = useCallback(() => {
    if (!activeChatId) return;
    for (const task of tasksRef.current) {
      if (task.chatId === activeChatId && task.status === 'running') {
        handleCancelTask(task.id);
      }
    }
  }, [activeChatId, handleCancelTask]);

  const handleStartImageTask = useCallback(
    (opts: {
      prompt: string;
      style: string;
      aspectRatio?: ImageAspectRatio;
      count?: 1 | 4;
      seed?: number;
      referenceImage?: string;
      referenceImages?: string[];
    }) => {
      const runCount = opts.count === 4 ? 4 : 1;
      const baseSeed = opts.seed ?? Math.floor(Math.random() * 8_000_000);
      const aspectRatio: ImageAspectRatio = opts.aspectRatio ?? '1:1';
      const batchId = runCount > 1 ? `batch-${createId()}` : undefined;
      const singleTaskId = runCount === 1 ? createId() : null;
      const runKey = batchId || singleTaskId!;
      const refs =
        opts.referenceImages && opts.referenceImages.length > 0
          ? opts.referenceImages.slice(0, 4)
          : opts.referenceImage
            ? [opts.referenceImage]
            : undefined;

      setLatestImagesPageError(null);
      imageRunTrackerRef.current.set(runKey, {
        total: runCount,
        succeeded: 0,
        failed: 0,
        lastError: null,
      });

      // Stagger 4-image calls slightly (650ms apart) so Cloudflare rate/concurrency doesn't drop one
      for (let i = 0; i < runCount; i++) {
        const taskId = runCount === 1 && singleTaskId ? singleTaskId : createId();
        const variationSeed = (baseSeed + i * 7919) % 9_999_999;
        void executeImageTask(
          taskId,
          {
            kind: 'image',
            prompt: opts.prompt,
            style: opts.style,
            aspectRatio,
            seed: variationSeed,
            referenceImage: refs?.[0],
            referenceImages: refs,
            batchId,
            variationIndex: runCount > 1 ? i + 1 : undefined,
            title:
              runCount > 1
                ? `${opts.prompt.slice(0, 48)} (${i + 1}/${runCount})`
                : opts.prompt.slice(0, 60),
          },
          10,
          runCount > 1 ? i * 650 : 0
        );
      }
    },
    [executeImageTask]
  );

  const handleUpdateImage = useCallback((updated: SavedImage) => {
    setSavedImages((prev) =>
      prev.map((img) => (img.id === updated.id ? updated : img))
    );
  }, []);

  const handleRemovePendingAttachment = useCallback((attachmentId: string) => {
    setPendingAttachments((prev) => prev.filter((a) => a.id !== attachmentId));
  }, []);

  const handleRemoveRefAttachment = useCallback((attachmentId: string) => {
    setImageRefAttachments((prev) => prev.filter((a) => a.id !== attachmentId));
  }, []);

  const handleRemoveMessageAttachment = useCallback(
    (messageId: string, attachmentId: string) => {
      setSessions((prev) =>
        prev.map((session) => {
          if (session.id !== activeChatId) return session;
          return {
            ...session,
            updatedAt: new Date().toISOString(),
            messages: session.messages.map((msg) => {
              if (msg.id !== messageId || !msg.attachments) return msg;
              return {
                ...msg,
                attachments: msg.attachments.filter((a) => a.id !== attachmentId),
              };
            }),
          };
        })
      );
    },
    [activeChatId]
  );

  const buildCompletionPayload = useCallback(
    (chatId: string, historyForApi: ChatMessage[], targetMode: AppMode): CompletionResumePayload => {
      const isSingleTurnBuild =
        targetMode === 'app' || targetMode === 'website' || targetMode === 'game';
      const cleanedHistory = historyForApi.filter(
        (m) => !m.isError && (m.role === 'user' || m.role === 'assistant')
      );
      const lastUserOnly = [...cleanedHistory].reverse().find((m) => m.role === 'user');
      const filteredHistory = isSingleTurnBuild
        ? lastUserOnly
          ? [lastUserOnly]
          : cleanedHistory.slice(-1)
        : cleanedHistory.slice(-20);
      const messages = filteredHistory.map((m, idx) => {
        const content =
          m.role === 'user' ? buildApiMessageContent(m.content, m.attachments) : m.content;
        const isLast = idx === filteredHistory.length - 1;
        const imageUrls =
          m.role === 'user' && isLast
            ? (m.attachments ?? [])
                .filter((a) => a.kind === 'image' && a.status === 'ready' && a.dataUrl)
                .map((a) => a.dataUrl as string)
                .slice(0, 4)
            : [];
        const inlineFiles =
          m.role === 'user' && isLast
            ? (m.attachments ?? [])
                .filter(
                  (a) =>
                    a.kind === 'file' &&
                    a.status === 'ready' &&
                    typeof a.dataUrl === 'string' &&
                    a.dataUrl.startsWith('data:') &&
                    (a.extension === 'pdf' ||
                      a.extension === 'txt' ||
                      a.mimeType === 'application/pdf' ||
                      a.mimeType.startsWith('text/'))
                )
                .map((a) => ({
                  name: a.name,
                  mimeType:
                    a.extension === 'pdf'
                      ? 'application/pdf'
                      : a.mimeType || 'text/plain',
                  dataUrl: a.dataUrl as string,
                }))
                .slice(0, 3)
            : [];
        return {
          role: m.role,
          content,
          ...(imageUrls.length > 0 ? { images: imageUrls } : {}),
          ...(inlineFiles.length > 0 ? { files: inlineFiles } : {}),
        };
      });

      return {
        kind: 'completion',
        chatId,
        mode: targetMode,
        ...(targetMode === 'chat' &&
        (selectedExtraMode === 'canvas' || selectedExtraMode === 'memory')
          ? { extraMode: selectedExtraMode }
          : {}),
        selectedModel,
        voicePersona,
        messages,
        ...(targetMode === 'video_gen'
          ? {
              videoAspectRatio,
              videoDurationSec,
            }
          : {}),
        ...(targetMode === 'presentation'
          ? {
              presentationSlideCount,
              presentationTheme,
            }
          : {}),
      };
    },
    [
      selectedExtraMode,
      selectedModel,
      voicePersona,
      videoAspectRatio,
      videoDurationSec,
      presentationSlideCount,
      presentationTheme,
    ]
  );

  const handleSend = useCallback(
    (overrideText?: string, overrideMode?: AppMode, forceNewSession = false) => {
      const text = (overrideText ?? input).trim();
      const targetMode = overrideMode ?? mode;
      const readyAttachments = forceNewSession
        ? []
        : pendingAttachments.filter((a) => a.status === 'ready');
      if (!text && readyAttachments.length === 0) return;

      const now = new Date().toISOString();
      const fallbackTitle = text || readyAttachments[0]?.name || 'Uploaded file';

      const userMessage: ChatMessage = {
        id: createId(),
        role: 'user',
        content: text,
        createdAt: now,
        ...(readyAttachments.length > 0 ? { attachments: readyAttachments } : {}),
      };

      const uploadedHtml = findHtmlInAttachments(readyAttachments);
      if (uploadedHtml && (targetMode === 'app' || targetMode === 'website')) {
        setSelectedArtifactHtml(uploadedHtml);
      }

      const uploadedFiles = readyAttachments.filter((a) => a.kind === 'file');
      const uploadedImages = readyAttachments.filter(
        (a) => a.kind === 'image' && Boolean(a.dataUrl)
      );
      const isFileOnlyInBuild =
        (targetMode === 'app' || targetMode === 'website') &&
        uploadedFiles.length > 0 &&
        text.length === 0;

      const autoFileAckMessage: ChatMessage | null = isFileOnlyInBuild
        ? {
            id: `ack-${createId()}`,
            role: 'assistant',
            content: 'Your file has been received. What changes would you like to make?',
            createdAt: new Date().toISOString(),
            model: 'file-reader',
          }
        : null;

      let targetChatId = forceNewSession ? null : activeChatId;
      let nextHistory: ChatMessage[] = [];
      let chatTitle = deriveChatTitle(fallbackTitle);

      const messagesToAppend = autoFileAckMessage
        ? [userMessage, autoFileAckMessage]
        : [userMessage];

      if (!targetChatId || !sessionsRef.current.some((s) => s.id === targetChatId)) {
        targetChatId = createId();
        const newSession: ChatSession = {
          id: targetChatId,
          title: chatTitle,
          mode: targetMode,
          createdAt: now,
          updatedAt: now,
          messages: messagesToAppend,
        };
        nextHistory = messagesToAppend;
        setSessions((prev) => [newSession, ...prev]);
        setActiveChatId(targetChatId);
        lastChatByModeRef.current[targetMode] = targetChatId;
      } else {
        const existing = sessionsRef.current.find((s) => s.id === targetChatId)!;
        chatTitle = existing.messages.length === 0 ? chatTitle : existing.title;
        nextHistory = [...existing.messages, ...messagesToAppend];
        setSessions((prev) =>
          prev.map((s) =>
            s.id === targetChatId
              ? {
                  ...s,
                  mode: s.mode ?? targetMode,
                  title: s.messages.length === 0 ? deriveChatTitle(fallbackTitle) : s.title,
                  updatedAt: now,
                  messages: nextHistory,
                }
              : s
          )
        );
        lastChatByModeRef.current[targetMode] = targetChatId;
      }

      setInput('');
      if (!forceNewSession && readyAttachments.length > 0) {
        setPendingAttachments([]);
      }
      shouldStickToBottomRef.current = true;

      if (autoFileAckMessage) return;

      const latestChatGeneratedImage = (() => {
        for (let i = nextHistory.length - 1; i >= 0; i--) {
          const item = nextHistory[i];
          if (item.role === 'assistant' && item.generatedImage) {
            return item.generatedImage;
          }
        }
        return null;
      })();

      const activeEditTarget =
        targetMode === 'chat' ? editingChatImage ?? null : null;

      const uploadedImageUrls = uploadedImages
        .map((a) => a.dataUrl as string)
        .slice(0, 4);

      const isUploadedPhotoImageRequest =
        targetMode === 'chat' &&
        uploadedImageUrls.length > 0 &&
        wantsChatImageGeneration(text, true, uploadedImageUrls.length);

      const isTextImageRequest =
        targetMode === 'chat' &&
        uploadedImageUrls.length === 0 &&
        wantsChatImageGeneration(text, false, 0);

      const isFollowUpEditRequest =
        targetMode === 'chat' &&
        uploadedImageUrls.length === 0 &&
        Boolean(activeEditTarget || wantsImageFollowUpEdit(text, Boolean(latestChatGeneratedImage)));

      if (isUploadedPhotoImageRequest || isTextImageRequest || isFollowUpEditRequest) {
        const refImg = activeEditTarget ?? latestChatGeneratedImage;
        const promptStyle = detectImageStyleFromPrompt(text);
        const resolvedStyle =
          isFollowUpEditRequest && refImg && promptStyle === 'realistic' && !/\brealistic\b/i.test(text)
            ? refImg.style || 'realistic'
            : promptStyle;

        const taskId = createId();
        setEditingChatImage(null);
        void executeImageTask(taskId, {
          kind: 'image',
          prompt:
            text ||
            (uploadedImageUrls.length >= 2
              ? 'Combine these uploaded photos realistically into one scene'
              : 'Transform this photo'),
          previousImagePrompt:
            isFollowUpEditRequest && refImg
              ? refImg.enhancedPrompt || refImg.prompt
              : undefined,
          style: resolvedStyle,
          aspectRatio: isFollowUpEditRequest && refImg ? refImg.aspectRatio ?? '1:1' : '1:1',
          referenceImage: isUploadedPhotoImageRequest ? uploadedImageUrls[0] : undefined,
          referenceImages: isUploadedPhotoImageRequest ? uploadedImageUrls : undefined,
          chatId: targetChatId,
          title: (text || 'Generated image').slice(0, 60),
        });
        return;
      }

      const taskId = createId();
      const payload = buildCompletionPayload(targetChatId, nextHistory, targetMode);
      void executeCompletionTask(taskId, payload, chatTitle);
    },
    [
      activeChatId,
      buildCompletionPayload,
      editingChatImage,
      executeCompletionTask,
      executeImageTask,
      input,
      mode,
      pendingAttachments,
    ]
  );

  const handleRegenerateChatImage = useCallback(
    (chatId: string, img: SavedImage) => {
      const taskId = createId();
      const freshSeed = Math.floor(Math.random() * 9_999_999) + 1;
      const refs =
        img.originalImages && img.originalImages.length > 0
          ? img.originalImages
          : img.originalImage
            ? [img.originalImage]
            : undefined;
      void executeImageTask(taskId, {
        kind: 'image',
        prompt: img.prompt || img.title,
        style: img.style || 'realistic',
        aspectRatio: img.aspectRatio ?? '1:1',
        seed: freshSeed,
        referenceImage: refs?.[0],
        referenceImages: refs,
        chatId,
        title: (img.prompt || img.title).slice(0, 60),
      });
    },
    [executeImageTask]
  );

  const handleEditChatImage = useCallback((img: SavedImage) => {
    setEditingChatImage(img);
    setComposerFocusKey((k) => k + 1);
  }, []);

  // Running a template starts a NEW parallel task without cancelling existing tasks!
  const handleRunTemplate = useCallback(
    (targetMode: AppMode, prompt: string) => {
      setActivePage('workspace');
      setSelectedArtifactHtml(null);
      setMode(targetMode);
      handleSend(prompt, targetMode, true);
    },
    [handleSend]
  );

  const handleFixArtifact = useCallback(
    (brokenHtml: string, errorMessage: string, targetMode: 'app' | 'website' | 'game') => {
      if (!activeChatId) return;
      const targetLabel =
        targetMode === 'website' ? 'website' : targetMode === 'game' ? 'game' : 'app';
      const fixPrompt = `Fix the JavaScript error in this ${targetLabel}: ${errorMessage}. Return the complete working single-file HTML code ending with </html> (under 600 lines) with the bug repaired.`;
      const now = new Date().toISOString();
      const userMessage: ChatMessage = {
        id: createId(),
        role: 'user',
        content: `Fix error: ${errorMessage}`,
        createdAt: now,
      };
      const existing = sessionsRef.current.find((s) => s.id === activeChatId);
      const nextHistory = [...(existing?.messages ?? []), userMessage];
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeChatId
            ? { ...s, updatedAt: now, messages: nextHistory }
            : s
        )
      );
      shouldStickToBottomRef.current = true;
      const taskId = createId();
      const payload = buildCompletionPayload(activeChatId, nextHistory, targetMode);
      payload.previousArtifactHtml = brokenHtml;
      if (payload.messages.length > 0) {
        payload.messages = [
          ...payload.messages.slice(0, -1),
          { ...payload.messages[payload.messages.length - 1], content: fixPrompt },
        ];
      }
      void executeCompletionTask(taskId, payload, existing?.title || 'Fix App');
    },
    [activeChatId, buildCompletionPayload, executeCompletionTask]
  );

  const handleRetryLast = useCallback(() => {
    if (!activeChat) return;
    const msgs = [...activeChat.messages];
    if (msgs.length === 0) return;

    if (msgs[msgs.length - 1].role === 'assistant') {
      msgs.pop();
    }
    if (msgs.length === 0 || msgs[msgs.length - 1].role !== 'user') return;

    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeChat.id
          ? { ...s, messages: msgs, updatedAt: new Date().toISOString() }
          : s
      )
    );
    const taskId = createId();
    const targetMode = activeChat.mode ?? mode;
    const cachedPayload = lastCompletionPayloadByChatRef.current[activeChat.id];
    const payload =
      cachedPayload && cachedPayload.mode === targetMode
        ? { ...cachedPayload }
        : buildCompletionPayload(activeChat.id, msgs, targetMode);
    void executeCompletionTask(taskId, payload, activeChat.title);
  }, [activeChat, buildCompletionPayload, executeCompletionTask, mode]);

  const handleConfirmClearChat = useCallback(() => {
    if (!activeChatId) {
      setConfirmState(null);
      return;
    }
    handleStopCurrentChat();
    setSelectedArtifactHtml(null);
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeChatId
          ? { ...s, messages: [], updatedAt: new Date().toISOString() }
          : s
      )
    );
    setConfirmState(null);
  }, [activeChatId, handleStopCurrentChat]);

  const handleConfirmClearAll = useCallback(() => {
    for (const task of tasksRef.current) {
      if (task.status === 'running' || task.status === 'paused') {
        handleCancelTask(task.id);
      }
    }
    setSelectedArtifactHtml(null);
    setSessions([]);
    setActiveChatId(null);
    setConfirmState(null);
  }, [handleCancelTask]);

  const handleSaveImageToLibrary = useCallback(
    (img: SavedImage) => {
      if (!img?.dataUrl) return;
      setSavedImages((prev) =>
        prev.some((s) => s.dataUrl === img.dataUrl) ? prev : [img, ...prev]
      );
      void upsertLibraryEntry({
        id: img.id,
        title: img.prompt || img.title || 'Generated Image',
        type: 'image',
        url: img.dataUrl,
        preview: img.dataUrl,
        aspectRatio: img.aspectRatio,
        sourceKey: `image:${img.dataUrl.slice(0, 120)}:${img.dataUrl.length}`,
        createdAt: img.createdAt,
      });
    },
    [upsertLibraryEntry]
  );

  const handleSaveVideoToLibrary = useCallback(
    (vid: SavedVideo) => {
      if (!vid?.videoUrl) return;
      setSavedVideos((prev) => [
        vid,
        ...prev.filter((v) => v.videoUrl !== vid.videoUrl),
      ]);
      void upsertLibraryEntry({
        title: vid.title || vid.prompt || 'Generated Video',
        type: 'video',
        url: vid.videoUrl,
        preview: `${vid.aspectRatio} · ${vid.durationSec}s`,
        mimeType: vid.mimeType || 'video/mp4',
        aspectRatio: vid.aspectRatio,
        durationSec: vid.durationSec,
        sourceKey: `video:${vid.videoUrl}`,
        createdAt: vid.createdAt,
      });
    },
    [upsertLibraryEntry]
  );

  const handleSaveArtifactToLibrary = useCallback(
    (html: string, artifactMode: 'website' | 'app' | 'code_runner', title: string) => {
      if (!html) return;
      const libType = artifactMode === 'website' ? 'website' : 'app';
      void upsertLibraryEntry({
        title: title || (libType === 'website' ? 'XAVROX Website' : 'XAVROX App'),
        type: libType,
        content: html,
        preview: buildHtmlPreviewSnippet(html),
        sourceKey: `${libType}:${html.slice(0, 120)}:${html.length}`,
      });
    },
    [upsertLibraryEntry]
  );

  const handleSaveGameToLibrary = useCallback(
    (html: string, title: string) => {
      if (!html) return;
      setSavedGames((prev) => {
        if (prev.some((g) => g.html === html)) return prev;
        return [
          {
            id: createId(),
            title: title || 'XAVROX Game',
            html,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ];
      });
      void upsertLibraryEntry({
        title: title || 'XAVROX Game',
        type: 'game',
        content: html,
        preview: buildHtmlPreviewSnippet(html),
        sourceKey: `game:${html.slice(0, 120)}:${html.length}`,
      });
    },
    [upsertLibraryEntry]
  );

  const handleSavePresentationToLibrary = useCallback(
    (
      slides: SlideItem[],
      title: string,
      deckTheme: PresentationTheme = presentationTheme,
      hideCredit = false
    ) => {
      if (!slides || slides.length === 0) return;
      const slidesJson = JSON.stringify(slides);
      void upsertLibraryEntry({
        title: title || slides[0]?.title || 'Presentation',
        type: 'presentation',
        slides,
        presentationTheme: deckTheme,
        hidePresentationCredit: hideCredit,
        preview: `${slides.length} slides · ${slides[0]?.title || ''}`.trim(),
        sourceKey: `presentation:${slidesJson.slice(0, 120)}:${slides.length}`,
      });
    },
    [presentationTheme, upsertLibraryEntry]
  );

  const handleSave3DModelToLibrary = useCallback(
    (scene: Scene3DData, title: string) => {
      if (!scene) return;
      const serialized = JSON.stringify(scene.objects);
      setSaved3DModels((prev) => {
        if (prev.some((m) => JSON.stringify(m.scene.objects) === serialized)) return prev;
        return [
          {
            id: createId(),
            title: title || scene.title || '3D Model',
            scene,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ];
      });
      void upsertLibraryEntry({
        title: title || scene.title || '3D Model',
        type: 'model3d',
        content: JSON.stringify(scene, null, 2),
        scene3d: scene,
        preview: `${scene.objects.length} 3D shapes`,
        sourceKey: `model3d:${serialized.slice(0, 120)}:${serialized.length}`,
      });
    },
    [upsertLibraryEntry]
  );

  const handleSaveReportToLibrary = useCallback(
    (content: string, title: string) => {
      if (!content.trim()) return;
      void upsertLibraryEntry({
        title: title || 'Research Report',
        type: 'report',
        content,
        preview: buildTextPreview(content),
        sourceKey: `report:${content.slice(0, 120)}:${content.length}`,
      });
    },
    [upsertLibraryEntry]
  );

  const handleSaveChatToLibrary = useCallback(
    (chat: ChatSession) => {
      if (!chat || chat.messages.length === 0) return;
      const transcript = chat.messages
        .filter((m) => m.content.trim())
        .map((m) => `${m.role === 'user' ? 'You' : 'XAVROX AI'}:\n${m.content}`)
        .join('\n\n');
      if (!transcript) return;
      void upsertLibraryEntry({
        title: chat.title || 'Saved Chat',
        type: 'chat',
        content: transcript,
        preview: buildTextPreview(transcript),
        sourceKey: `chat:${chat.id}`,
        createdAt: chat.updatedAt,
      });
    },
    [upsertLibraryEntry]
  );

  const handleOpenLibraryGame = useCallback((item: LibraryItem) => {
    if (!item.content) return;
    setGamePreview({ open: true, html: item.content, title: item.title });
  }, []);

  const handleOpenLibraryPresentation = useCallback((item: LibraryItem) => {
    if (!item.slides || item.slides.length === 0) return;
    setSlidesPreview({
      open: true,
      slides: item.slides,
      title: item.title,
      theme: item.presentationTheme || 'dark',
      hideCredit: Boolean(item.hidePresentationCredit),
      fromLibrary: true,
    });
  }, []);

  const handleOpenLibrary3DModel = useCallback((item: LibraryItem) => {
    if (!item.scene3d) return;
    setModel3dPreview({ open: true, scene: item.scene3d, title: item.title });
  }, []);

  const handleDeleteAllData = useCallback(() => {
    for (const task of tasksRef.current) {
      if (task.status === 'running' || task.status === 'paused') {
        handleCancelTask(task.id);
      }
    }
    stopChatSpeech();
    try {
      window.localStorage.clear();
    } catch {
      // Ignore storage errors
    }
    void clearLibraryDb();
    setLibraryItems([]);
    setSessions([]);
    setActiveChatId(null);
    setSelectedArtifactHtml(null);
    setSavedImages([]);
    setSavedVideos([]);
    setVideoDailyCount(0);
    setSavedGames([]);
    setSaved3DModels([]);
    setReminders([]);
    setTodos([]);
    setMemories([]);
    setAutomations([]);
    setCanvasDocs([]);
    setCustomProjects([]);
    setLatestImagesPageError(null);
    setLatestImagesPageDebugCode(null);
    setTasks([]);
    setGamePreview({ open: false, html: '', title: '' });
    setSlidesPreview({ open: false, slides: [], title: '', theme: 'dark' });
    setModel3dPreview({ open: false, scene: null, title: '' });
  }, [handleCancelTask, stopChatSpeech]);

  // Active task(s) specifically for the currently displayed chat
  const currentChatActiveTask = useMemo(
    () =>
      activeChatId
        ? tasks.find(
            (t) =>
              t.chatId === activeChatId &&
              (t.status === 'running' || t.status === 'paused') &&
              t.type !== 'upload'
          ) ?? null
        : null,
    [activeChatId, tasks]
  );

  const isGeneratingCurrent = Boolean(
    currentChatActiveTask && currentChatActiveTask.status === 'running'
  );

  const activeMoreModeId: MoreMenuModeId | null = useMemo(() => {
    if (activePage === 'images') return 'images';
    if (activePage === 'library') return 'library';
    if (activePage === 'projects') return 'projects';
    if (activePage === 'workspace') {
      if (selectedExtraMode === 'canvas' || selectedExtraMode === 'memory') {
        return selectedExtraMode;
      }
      return mode as MoreMenuModeId;
    }
    return null;
  }, [activePage, mode, selectedExtraMode]);

  const activeMoreModelId: string = useMemo(() => {
    if (liveVoiceOpen) return runtimeLiveVoiceModel;
    if (activePage === 'images') return REAL_MODELS.images.primary;
    if (activePage === 'workspace' && mode === 'voice') {
      return REAL_MODELS.voiceGen.primary;
    }
    if (
      activePage === 'workspace' &&
      (mode === 'app' ||
        mode === 'website' ||
        mode === 'game' ||
        mode === 'code_runner' ||
        mode === 'deep_research' ||
        mode === 'pdf_chat' ||
        mode === 'presentation' ||
        mode === 'trading' ||
        mode === 'automation')
    ) {
      return REAL_MODELS.game.primary;
    }
    if (activePage === 'workspace' && mode === 'video_gen') {
      return REAL_MODELS.video.primary;
    }
    if (activePage === 'workspace' && mode === 'music_gen') {
      return REAL_MODELS.music.primary;
    }
    if (activePage === 'workspace' && (mode === 'assistant' || mode === 'model3d')) {
      return REAL_MODELS.chat.fast;
    }
    return selectedModel !== 'auto' ? selectedModel : REAL_MODELS.chat.fast;
  }, [activePage, liveVoiceOpen, mode, runtimeLiveVoiceModel, selectedModel]);

  const moreModelIsFallback = liveVoiceOpen ? runtimeLiveVoiceFallback : false;

  const handleSelectMoreMode = useCallback(
    (id: MoreMenuModeId) => {
      if (id === 'privacy') {
        setPrivacyOpen(true);
        return;
      }
      if (id === 'images' || id === 'library' || id === 'projects') {
        setSelectedExtraMode(null);
        setActivePage(id);
        return;
      }
      if (id === 'canvas' || id === 'memory') {
        setSelectedExtraMode(id);
        setActivePage('workspace');
        handleSwitchMode('chat');
        return;
      }
      setSelectedExtraMode(null);
      setActivePage('workspace');
      if (id === 'voice') {
        handleOpenVoice();
      } else {
        handleSwitchMode(id);
      }
    },
    [handleOpenVoice, handleSwitchMode]
  );

  const messages = activeChat?.messages ?? [];
  const isBuildMode = mode === 'app' || mode === 'website' || mode === 'code_runner';
  const latestArtifact = useMemo(
    () => (isBuildMode ? findLatestHtmlArtifact(messages) : null),
    [isBuildMode, messages]
  );
  const activePreviewHtml = selectedArtifactHtml ?? latestArtifact?.html ?? null;
  const chatTitle = activeChat?.title ?? (mode === 'website' ? 'xavrox-website' : 'xavrox-app');
  const lastUserMessage = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'user') return messages[i].content;
    }
    return '';
  }, [messages]);

  const lastAiReply = useMemo(() => {
    const findInSession = (s: ChatSession | null | undefined) => {
      if (!s) return '';
      for (let i = s.messages.length - 1; i >= 0; i--) {
        const m = s.messages[i];
        if (m.role === 'assistant' && !m.isError && m.content.trim()) {
          return stripMarkdownForSpeech(m.content);
        }
      }
      return '';
    };
    const fromActive = findInSession(activeChat);
    if (fromActive) return fromActive;
    const sorted = [...sessions].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    for (const s of sorted) {
      const found = findInSession(s);
      if (found) return found;
    }
    return '';
  }, [activeChat, sessions]);

  const librarySourceKeys = useMemo(
    () =>
      new Set(
        libraryItems
          .map((item) => item.sourceKey)
          .filter((key): key is string => Boolean(key))
      ),
    [libraryItems]
  );

  const savedLibraryImageUrls = useMemo(
    () =>
      new Set(
        libraryItems
          .filter((item) => item.type === 'image' && item.url)
          .map((item) => item.url as string)
      ),
    [libraryItems]
  );

  const savedLibraryVideoUrls = useMemo(
    () =>
      new Set(
        libraryItems
          .filter((item) => item.type === 'video' && item.url)
          .map((item) => item.url as string)
      ),
    [libraryItems]
  );

  const activeArtifactType = mode === 'website' ? 'website' : 'app';
  const isActiveArtifactSaved = Boolean(
    activePreviewHtml &&
      librarySourceKeys.has(
        `${activeArtifactType}:${activePreviewHtml.slice(0, 120)}:${activePreviewHtml.length}`
      )
  );
  const isActiveChatSaved = Boolean(
    activeChat && librarySourceKeys.has(`chat:${activeChat.id}`)
  );

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return (
    <div className="flex h-full w-full overflow-hidden bg-white text-neutral-950 transition-colors duration-200 dark:bg-[#0b1220] dark:text-slate-100">
      <Sidebar
        sessions={sessions}
        activeChatId={activeChatId}
        activePage={activePage}
        theme={theme}
        mobileOpen={mobileMenuOpen}
        desktopOpen={desktopSidebarOpen}
        onToggleTheme={handleToggleTheme}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onCollapseDesktop={() => setDesktopSidebarOpen(false)}
        onNewChat={handleNewChat}
        onSelectPage={(page) => setActivePage(page)}
        onSelectChat={handleSelectChat}
        onDeleteChat={handleDeleteChat}
        onRequestClearAll={() => setConfirmState('clear-all')}
      />

      <main className="xavrox-canvas relative flex min-w-0 flex-1 flex-col">
        {/* Clean top header (56px) with subtle glass blur on scroll and thin bottom border */}
        <header
          className={`z-20 flex h-14 shrink-0 items-center justify-between gap-2 border-b px-2.5 transition-all duration-200 sm:px-4 ${
            isScrolled
              ? 'border-neutral-200/90 bg-white/80 backdrop-blur-xl shadow-[0_2px_14px_rgba(15,23,42,0.06)] dark:border-white/10 dark:bg-[#0b1220]/80'
              : 'border-neutral-200/70 bg-white/95 backdrop-blur-md dark:border-white/8 dark:bg-[#0b1220]/95'
          }`}
        >
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-neutral-700 transition-colors hover:bg-neutral-100 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-[#0d9488] lg:hidden"
              aria-label="Open chat menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            {!desktopSidebarOpen && (
              <button
                type="button"
                onClick={() => setDesktopSidebarOpen(true)}
                className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-[#0d9488] lg:flex"
                aria-label="Open sidebar"
                title="Open sidebar"
              >
                <PanelLeftOpen className="h-[18px] w-[18px]" />
              </button>
            )}

            <div className="flex min-w-0 items-center gap-2.5">
              <XavroxLogo size={38} className="shrink-0" />
              <span className="font-display truncate whitespace-nowrap text-[15px] font-semibold tracking-wide text-neutral-950 dark:text-slate-100">
                XAVROX <span className="text-[#0d9488]">AI</span>{' '}
                <span className="text-neutral-600 dark:text-slate-400">CHAT</span>
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            {(activePage !== 'workspace' || mode === 'voice') && (
              <ComposerMoreMenu
                activeId={activeMoreModeId}
                activeModelId={activeMoreModelId}
                isFallback={moreModelIsFallback}
                onSelectMode={handleSelectMoreMode}
                placement="down"
                theme={theme}
                onToggleTheme={handleToggleTheme}
              />
            )}

            {mode === 'chat' && activeChat && messages.length > 0 && activePage === 'workspace' && (
              <button
                type="button"
                onClick={() => handleSaveChatToLibrary(activeChat)}
                className={`flex h-10 items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#008982] ${
                  isActiveChatSaved
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950'
                }`}
                aria-label={isActiveChatSaved ? 'Saved to Library' : 'Save chat to Library'}
                title={isActiveChatSaved ? 'Saved to Library' : 'Save chat to Library'}
              >
                {isActiveChatSaved ? (
                  <BookmarkCheck className="h-4 w-4 shrink-0" />
                ) : (
                  <BookmarkPlus className="h-4 w-4 shrink-0" />
                )}
                <span className="hidden sm:inline">
                  {isActiveChatSaved ? 'Saved' : 'Save to Library'}
                </span>
              </button>
            )}

            {messages.length > 0 && activePage === 'workspace' && (
              <button
                type="button"
                onClick={() => setConfirmState('clear-chat')}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-rose-600 focus-visible:outline-2 focus-visible:outline-[#008982] sm:h-10 sm:w-auto sm:gap-1.5 sm:px-3"
                aria-label="Clear chat"
                title="Clear chat"
              >
                <Eraser className="h-[18px] w-[18px]" />
                <span className="hidden text-xs font-medium whitespace-nowrap md:inline">
                  Clear
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleNewChat}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-neutral-700 transition-colors hover:bg-neutral-100 hover:text-[#008982] focus-visible:outline-2 focus-visible:outline-[#008982] lg:hidden"
              aria-label="New chat"
              title="New chat"
            >
              <SquarePen className="h-[18px] w-[18px]" />
            </button>
          </div>
        </header>

        {/* Due reminders banner shown across workspace when due */}
        {dueReminders.length > 0 && (
          <DueRemindersBanner
            reminders={dueReminders}
            onDismiss={(id) =>
              setReminders((prev) =>
                prev.map((r) => (r.id === id ? { ...r, dismissed: true } : r))
              )
            }
            onDismissAll={() =>
              setReminders((prev) => {
                const dueIds = new Set(dueReminders.map((d) => d.id));
                return prev.map((r) => (dueIds.has(r.id) ? { ...r, dismissed: true } : r));
              })
            }
          />
        )}

        {/* Mode Content Area */}
        {activePage !== 'workspace' ? (
          <SidebarPages
            key={activePage}
            page={activePage}
            sessions={sessions}
            libraryItems={libraryItems}
            savedImages={savedImages}
            savedLibraryUrls={savedLibraryImageUrls}
            tasks={tasks}
            imageRefAttachments={imageRefAttachments}
            theme={theme}
            voicePersona={voicePersona}
            speechLang={speechLang}
            selectedModel={selectedModel}
            models={status?.models ?? []}
            onChangeTheme={setTheme}
            onChangeVoicePersona={setVoicePersona}
            onChangeSpeechLang={setSpeechLang}
            onSelectModel={setSelectedModel}
            onStartImageTask={handleStartImageTask}
            onPauseTask={handlePauseTask}
            onResumeTask={handleResumeTask}
            onCancelTask={handleCancelTask}
            onSelectRefImages={(files) => void runUploadTask(files, 'images', 'image')}
            onSelectRefFiles={(files) => void runUploadTask(files, 'images', 'file')}
            onCaptureRefPhoto={(file) => void runUploadTask([file], 'images', 'image')}
            onRemoveRefAttachment={handleRemoveRefAttachment}
            onDeleteImage={(id) => setSavedImages((prev) => prev.filter((i) => i.id !== id))}
            onUpdateImage={handleUpdateImage}
            onSaveImageToLibrary={handleSaveImageToLibrary}
            onDeleteLibraryItem={handleDeleteLibraryItem}
            onOpenLibraryGame={handleOpenLibraryGame}
            onOpenLibraryPresentation={handleOpenLibraryPresentation}
            onOpenLibrary3DModel={handleOpenLibrary3DModel}
            onOpenChat={handleSelectChat}
            onRenameChat={(chatId, nextTitle) =>
              setSessions((prev) =>
                prev.map((s) => (s.id === chatId ? { ...s, title: nextTitle } : s))
              )
            }
            onDeleteChat={handleDeleteChat}
            customProjects={customProjects}
            onCreateCustomProject={(name, description) =>
              setCustomProjects((prev) => [
                {
                  id: createId(),
                  name,
                  description,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                },
                ...prev,
              ])
            }
            onRenameCustomProject={(id, name) =>
              setCustomProjects((prev) =>
                prev.map((p) =>
                  p.id === id ? { ...p, name, updatedAt: new Date().toISOString() } : p
                )
              )
            }
            onDeleteCustomProject={(id) =>
              setCustomProjects((prev) => prev.filter((p) => p.id !== id))
            }
            onStartMode={(nextMode) => {
              setSelectedExtraMode(null);
              setActivePage('workspace');
              if (nextMode === 'voice') {
                handleOpenVoice();
              } else {
                handleSwitchMode(nextMode);
              }
            }}
            onRunTemplate={handleRunTemplate}
            initialImagePrompt={imageDraftPrompt}
            onConsumeInitialImagePrompt={() => setImageDraftPrompt('')}
            latestImageError={latestImagesPageError}
            latestImageDebugCode={latestImagesPageDebugCode}
            onClearImageError={() => {
              setLatestImagesPageError(null);
              setLatestImagesPageDebugCode(null);
            }}
            onScrollTopChange={setIsScrolled}
          />
        ) : mode === 'voice' ? (
          <div key="voice" className="animate-fade-up flex min-h-0 flex-1 flex-col">
            <VoiceModeView
              messages={messages}
              isThinking={isGeneratingCurrent}
              voicePersona={voicePersona}
              speechLang={speechLang}
              attachments={pendingAttachments}
              lastAiReply={lastAiReply}
              onSelectImages={(files) => void runUploadTask(files, 'workspace', 'image')}
              onSelectFiles={(files) => void runUploadTask(files, 'workspace', 'file')}
              onCapturePhoto={(file) => void runUploadTask([file], 'workspace', 'image')}
              onRemovePendingAttachment={handleRemovePendingAttachment}
              onRemoveMessageAttachment={handleRemoveMessageAttachment}
              onChangeVoicePersona={setVoicePersona}
              onChangeSpeechLang={setSpeechLang}
              onSendVoiceMessage={(text) => handleSend(text, 'voice')}
              onStopGeneration={handleStopCurrentChat}
              onSwitchToTextChat={handleSwitchVoiceToText}
            />
          </div>
        ) : (
          <div
            key={mode}
            className={`animate-fade-up flex min-h-0 flex-1 flex-col ${
              isBuildMode ? 'lg:flex-row' : ''
            }`}
          >
            {/* Chat Pane */}
            <div
              className={`flex min-h-0 min-w-0 flex-col bg-white dark:bg-[#0b1220] ${
                isBuildMode
                  ? 'flex-1 lg:w-[44%] lg:flex-none lg:border-r lg:border-neutral-200 dark:lg:border-white/10 xl:w-[42%]'
                  : 'flex-1'
              }`}
            >
              {mode === 'assistant' && (
                <AssistantStrip
                  todos={todos}
                  reminders={reminders}
                  memories={memories}
                  onAddTodo={(text) =>
                    setTodos((prev) => [
                      { id: createId(), text, done: false, createdAt: new Date().toISOString() },
                      ...prev,
                    ])
                  }
                  onToggleTodo={(id) =>
                    setTodos((prev) =>
                      prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t))
                    )
                  }
                  onDeleteTodo={(id) => setTodos((prev) => prev.filter((t) => t.id !== id))}
                  onDeleteReminder={(id) => setReminders((prev) => prev.filter((r) => r.id !== id))}
                  onAddMemory={(fact) =>
                    setMemories((prev) =>
                      prev.some((m) => m.toLowerCase() === fact.toLowerCase())
                        ? prev
                        : [fact, ...prev]
                    )
                  }
                  onDeleteMemory={(idx) =>
                    setMemories((prev) => prev.filter((_, i) => i !== idx))
                  }
                />
              )}

              {mode === 'automation' && (
                <AutomationPanel
                  rules={automations}
                  onCreateRule={(name, instruction) =>
                    setAutomations((prev) => [
                      {
                        id: createId(),
                        name,
                        instruction,
                        enabled: true,
                        createdAt: new Date().toISOString(),
                      },
                      ...prev,
                    ])
                  }
                  onRenameRule={(id, name) =>
                    setAutomations((prev) =>
                      prev.map((r) => (r.id === id ? { ...r, name } : r))
                    )
                  }
                  onToggleRule={(id) =>
                    setAutomations((prev) =>
                      prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))
                    )
                  }
                  onDeleteRule={(id) =>
                    setAutomations((prev) => prev.filter((r) => r.id !== id))
                  }
                />
              )}

              {selectedExtraMode === 'canvas' && (
                <CanvasPanel
                  docs={canvasDocs}
                  onCreateDoc={(title) => {
                    const doc: CanvasDoc = {
                      id: createId(),
                      title,
                      content: '',
                      createdAt: new Date().toISOString(),
                      updatedAt: new Date().toISOString(),
                    };
                    setCanvasDocs((prev) => [doc, ...prev]);
                    return doc;
                  }}
                  onUpdateDoc={(id, patch) =>
                    setCanvasDocs((prev) =>
                      prev.map((d) =>
                        d.id === id
                          ? { ...d, ...patch, updatedAt: new Date().toISOString() }
                          : d
                      )
                    )
                  }
                  onDeleteDoc={(id) =>
                    setCanvasDocs((prev) => prev.filter((d) => d.id !== id))
                  }
                />
              )}

              {selectedExtraMode === 'memory' && (
                <MemoryPanel
                  memories={memories}
                  onAddMemory={(fact) =>
                    setMemories((prev) =>
                      prev.some((m) => m.toLowerCase() === fact.toLowerCase())
                        ? prev
                        : [fact, ...prev]
                    )
                  }
                  onUpdateMemory={(idx, nextValue) =>
                    setMemories((prev) =>
                      prev.map((m, i) => (i === idx ? nextValue : m))
                    )
                  }
                  onDeleteMemory={(idx) =>
                    setMemories((prev) => prev.filter((_, i) => i !== idx))
                  }
                />
              )}

              <div
                ref={scrollContainerRef}
                onScroll={handleScroll}
                className="flex-1 overflow-y-auto overscroll-contain bg-white dark:bg-[#0b1220]"
              >
                {messages.length === 0 && !currentChatActiveTask ? (
                  <WelcomeScreen
                    mode={mode}
                    compact={isBuildMode}
                    onSelectPrompt={(p) => handleSend(p)}
                    onSelectImagePrompt={(p) => {
                      setImageDraftPrompt(p);
                      setActivePage('images');
                    }}
                  />
                ) : (
                  <div
                    className={`mx-auto space-y-6 px-3.5 py-6 sm:px-6 ${
                      isBuildMode ? 'max-w-xl' : 'max-w-2xl sm:py-8'
                    }`}
                  >
                    {messages.map((msg, idx) => {
                      const msgHtml =
                        msg.role === 'assistant' && (mode === 'game' || isBuildMode)
                          ? extractHtmlFromMessage(msg.content)
                          : null;
                      const isMsgGameSaved = Boolean(
                        msgHtml &&
                          librarySourceKeys.has(
                            `game:${msgHtml.slice(0, 120)}:${msgHtml.length}`
                          )
                      );
                      const isMsgArtifactSaved = Boolean(
                        msgHtml &&
                          librarySourceKeys.has(
                            `${activeArtifactType}:${msgHtml.slice(0, 120)}:${msgHtml.length}`
                          )
                      );
                      const isMsgSlidesSaved = Boolean(
                        msg.slides &&
                          msg.slides.length > 0 &&
                          librarySourceKeys.has(
                            `presentation:${JSON.stringify(msg.slides).slice(0, 120)}:${msg.slides.length}`
                          )
                      );
                      const isMsg3DSaved = Boolean(
                        msg.scene3d &&
                          (() => {
                            const s = JSON.stringify(msg.scene3d.objects);
                            return librarySourceKeys.has(
                              `model3d:${s.slice(0, 120)}:${s.length}`
                            );
                          })()
                      );
                      const isMsgReportSaved = Boolean(
                        mode === 'deep_research' &&
                          msg.role === 'assistant' &&
                          librarySourceKeys.has(
                            `report:${msg.content.slice(0, 120)}:${msg.content.length}`
                          )
                      );
                      return (
                        <MessageItem
                          key={msg.id}
                          message={msg}
                          mode={mode}
                          chatTitle={chatTitle}
                          canRetry={
                            !isGeneratingCurrent &&
                            idx === messages.length - 1 &&
                            msg.role === 'assistant'
                          }
                          onRetry={handleRetryLast}
                          onRemoveAttachment={handleRemoveMessageAttachment}
                          onRegenerateImage={
                            mode === 'chat' && activeChatId
                              ? (img) => handleRegenerateChatImage(activeChatId, img)
                              : undefined
                          }
                          onEditImage={mode === 'chat' ? handleEditChatImage : undefined}
                          onSaveGame={
                            mode === 'game'
                              ? (html, gameTitle) => handleSaveGameToLibrary(html, gameTitle)
                              : undefined
                          }
                          isGameSaved={isMsgGameSaved}
                          onSaveArtifact={
                            isBuildMode
                              ? (html, artMode, artTitle) =>
                                  handleSaveArtifactToLibrary(html, artMode, artTitle)
                              : undefined
                          }
                          isArtifactSaved={isMsgArtifactSaved}
                          onSaveImage={handleSaveImageToLibrary}
                          savedImageUrls={savedLibraryImageUrls}
                          onSaveVideo={
                            mode === 'video_gen' ? handleSaveVideoToLibrary : undefined
                          }
                          savedVideoUrls={
                            mode === 'video_gen' ? savedLibraryVideoUrls : undefined
                          }
                          onSelectSlides={
                            mode === 'presentation'
                              ? (slides, deckTitle, deckTheme, hideCredit) =>
                                  setSlidesPreview({
                                    open: true,
                                    slides,
                                    title: deckTitle,
                                    theme: deckTheme || 'dark',
                                    hideCredit: Boolean(hideCredit),
                                    fromLibrary: false,
                                  })
                              : undefined
                          }
                          onSaveSlides={
                            mode === 'presentation'
                              ? (slides, deckTitle, deckTheme, hideCredit) =>
                                  handleSavePresentationToLibrary(
                                    slides,
                                    deckTitle,
                                    deckTheme || presentationTheme,
                                    Boolean(hideCredit)
                                  )
                              : undefined
                          }
                          isSlidesSaved={isMsgSlidesSaved}
                          onSelectScene3D={
                            msg.scene3d
                              ? (scene, sceneTitle) =>
                                  setModel3dPreview({ open: true, scene, title: sceneTitle })
                              : undefined
                          }
                          onSave3DModel={
                            msg.scene3d
                              ? (scene, sceneTitle) =>
                                  handleSave3DModelToLibrary(scene, sceneTitle)
                              : undefined
                          }
                          is3DModelSaved={isMsg3DSaved}
                          onSaveReport={
                            mode === 'deep_research'
                              ? (content, reportTitle) =>
                                  handleSaveReportToLibrary(content, reportTitle)
                              : undefined
                          }
                          isReportSaved={isMsgReportSaved}
                          isSpeaking={speakingMessageId === msg.id}
                          onToggleListen={
                            mode === 'chat' ? handleToggleListenMessage : undefined
                          }
                          onSelectArtifact={
                            mode === 'game'
                              ? (html) => setGamePreview({ open: true, html, title: chatTitle })
                              : isBuildMode
                                ? (html) => {
                                    setSelectedArtifactHtml(html);
                                    if (window.innerWidth < 1024) {
                                      window.requestAnimationFrame(() => {
                                        document
                                          .getElementById('mobile-builder-preview')
                                          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                      });
                                    }
                                  }
                                : undefined
                          }
                        />
                      );
                    })}

                    {currentChatActiveTask && (
                      <GeneratingIndicator
                        task={currentChatActiveTask}
                        currentMode={mode}
                        voicePersona={voicePersona}
                        onPause={handlePauseTask}
                        onResume={handleResumeTask}
                        onCancel={handleCancelTask}
                      />
                    )}
                  </div>
                )}

                {isBuildMode && activePreviewHtml && (
                  <div
                    id="mobile-builder-preview"
                    className="h-[540px] border-t border-neutral-200 lg:hidden dark:border-white/10"
                  >
                    <BuilderPreview
                      mode={mode === 'website' ? 'website' : 'app'}
                      html={activePreviewHtml}
                      chatTitle={chatTitle}
                      lastUserMessage={lastUserMessage}
                      isGenerating={isGeneratingCurrent}
                      onRegenerate={handleRetryLast}
                      onFixApp={(brokenHtml, errMsg) =>
                        handleFixArtifact(
                          brokenHtml,
                          errMsg,
                          mode === 'website' ? 'website' : 'app'
                        )
                      }
                      onSaveToLibrary={() =>
                        handleSaveArtifactToLibrary(
                          activePreviewHtml,
                          mode === 'website' ? 'website' : 'app',
                          chatTitle
                        )
                      }
                      isSaved={isActiveArtifactSaved}
                    />
                  </div>
                )}
              </div>



              {mode === 'video_gen' && (
                <div className="mx-auto w-full max-w-2xl px-3.5 pt-2 sm:px-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-neutral-200 bg-neutral-50/90 px-3 py-2 text-xs dark:border-white/10 dark:bg-[#131c2e]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-neutral-500">Ratio:</span>
                      {(['16:9', '9:16', '1:1'] as const).map((ratio) => (
                        <button
                          key={ratio}
                          type="button"
                          onClick={() => setVideoAspectRatio(ratio)}
                          className={`min-h-[28px] rounded-full border px-2.5 text-[11px] font-semibold transition-colors ${
                            videoAspectRatio === ratio
                              ? 'border-[#0d9488] bg-[#0d9488]/10 text-[#0f766e] dark:text-[#2dd4bf]'
                              : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-100'
                          }`}
                        >
                          {ratio}
                        </button>
                      ))}
                      <span className="ml-1.5 font-medium text-neutral-500">Time:</span>
                      {([4, 8, 12] as const).map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setVideoDurationSec(sec)}
                          className={`min-h-[28px] rounded-full border px-2.5 text-[11px] font-semibold transition-colors ${
                            videoDurationSec === sec
                              ? 'border-[#0d9488] bg-[#0d9488]/10 text-[#0f766e] dark:text-[#2dd4bf]'
                              : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-100'
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>
                    <span
                      className={`font-semibold tabular-nums ${
                        videoDailyCount >= VIDEO_DAILY_LIMIT
                          ? 'text-amber-700'
                          : 'text-[#0f766e] dark:text-[#2dd4bf]'
                      }`}
                    >
                      Videos today: {Math.min(videoDailyCount, VIDEO_DAILY_LIMIT)}/{VIDEO_DAILY_LIMIT}
                    </span>
                  </div>
                  {videoDailyCount >= VIDEO_DAILY_LIMIT && (
                    <p className="mt-1.5 px-1 text-[11px] font-medium text-amber-700">
                      Daily limit of 5 videos reached. Try again tomorrow.
                    </p>
                  )}
                </div>
              )}

              <Composer
                value={input}
                mode={mode}
                isGenerating={isGeneratingCurrent}
                disabled={false}
                selectedModel={selectedModel}
                models={status?.models ?? []}
                attachments={pendingAttachments}
                editingImage={mode === 'chat' ? editingChatImage : null}
                focusKey={composerFocusKey}
                onCancelEditImage={() => setEditingChatImage(null)}
                onSelectImages={(files) => void runUploadTask(files, 'workspace', 'image')}
                onSelectFiles={(files) => void runUploadTask(files, 'workspace', 'file')}
                onCapturePhoto={(file) => void runUploadTask([file], 'workspace', 'image')}
                onRemoveAttachment={handleRemovePendingAttachment}
                onSelectModel={(nextModel) => {
                  setSelectedModel(nextModel);
                }}
                onChange={setInput}
                onSend={() => handleSend()}
                onStop={handleStopCurrentChat}
                onOpenVoice={handleOpenLiveVoice}
                activeMoreModeId={activeMoreModeId}
                activeMoreModelId={activeMoreModelId}
                moreModelIsFallback={moreModelIsFallback}
                onSelectMoreMode={handleSelectMoreMode}
                theme={theme}
                onToggleTheme={handleToggleTheme}
              />
            </div>

            {isBuildMode && (
              <div className="hidden min-h-0 min-w-0 flex-1 lg:block">
                <BuilderPreview
                  mode={mode === 'website' ? 'website' : 'app'}
                  html={activePreviewHtml}
                  chatTitle={chatTitle}
                  lastUserMessage={lastUserMessage}
                  isGenerating={isGeneratingCurrent}
                  onRegenerate={handleRetryLast}
                  onFixApp={(brokenHtml, errMsg) =>
                    handleFixArtifact(
                      brokenHtml,
                      errMsg,
                      mode === 'website' ? 'website' : 'app'
                    )
                  }
                  onSaveToLibrary={
                    activePreviewHtml
                      ? () =>
                          handleSaveArtifactToLibrary(
                            activePreviewHtml,
                            mode === 'website' ? 'website' : 'app',
                            chatTitle
                          )
                      : undefined
                  }
                  isSaved={isActiveArtifactSaved}
                />
              </div>
            )}
          </div>
        )}
      </main>

      <ConfirmModal
        open={confirmState === 'clear-chat'}
        title="Clear this conversation?"
        description="This removes all messages in the current chat from this browser."
        confirmLabel="Clear chat"
        onConfirm={handleConfirmClearChat}
        onCancel={() => setConfirmState(null)}
      />

      <ConfirmModal
        open={confirmState === 'clear-all'}
        title="Clear all chat history?"
        description="This permanently removes all saved conversations stored in this browser."
        confirmLabel="Clear all"
        onConfirm={handleConfirmClearAll}
        onCancel={() => setConfirmState(null)}
      />
      <LiveVoiceChat
        open={liveVoiceOpen}
        preferredModel={selectedLiveVoiceModel}
        onActiveModelChange={(active, isFallback) => {
          setRuntimeLiveVoiceModel(active);
          setRuntimeLiveVoiceFallback(isFallback);
        }}
        onEnd={handleEndLiveVoice}
      />

      <GamePreviewModal
        open={gamePreview.open}
        html={gamePreview.html}
        title={gamePreview.title}
        isFixing={isGeneratingCurrent}
        isSaved={Boolean(
          gamePreview.html &&
            librarySourceKeys.has(
              `game:${gamePreview.html.slice(0, 120)}:${gamePreview.html.length}`
            )
        )}
        onClose={() => setGamePreview((prev) => ({ ...prev, open: false }))}
        onFixGame={(brokenHtml, errMsg) => handleFixArtifact(brokenHtml, errMsg, 'game')}
        onSaveToLibrary={() => handleSaveGameToLibrary(gamePreview.html, gamePreview.title)}
      />

      <PresentationPreviewModal
        open={slidesPreview.open}
        slides={slidesPreview.slides}
        title={slidesPreview.title}
        theme={slidesPreview.theme}
        hideCredit={slidesPreview.hideCredit}
        isRegenerating={isGeneratingCurrent}
        isSaved={Boolean(
          slidesPreview.slides.length > 0 &&
            librarySourceKeys.has(
              `presentation:${JSON.stringify(slidesPreview.slides).slice(0, 120)}:${slidesPreview.slides.length}`
            )
        )}
        onSaveToLibrary={() =>
          handleSavePresentationToLibrary(
            slidesPreview.slides,
            slidesPreview.title,
            slidesPreview.theme,
            slidesPreview.hideCredit
          )
        }
        onRegenerate={
          !slidesPreview.fromLibrary && mode === 'presentation' && activeChat
            ? handleRetryLast
            : undefined
        }
        onClose={() => setSlidesPreview((prev) => ({ ...prev, open: false }))}
      />

      <Model3DPreviewModal
        open={model3dPreview.open}
        scene={model3dPreview.scene}
        title={model3dPreview.title}
        isSaved={Boolean(
          model3dPreview.scene &&
            (() => {
              const s = JSON.stringify(model3dPreview.scene.objects);
              return librarySourceKeys.has(`model3d:${s.slice(0, 120)}:${s.length}`);
            })()
        )}
        onClose={() => setModel3dPreview((prev) => ({ ...prev, open: false }))}
        onSaveToLibrary={
          model3dPreview.scene
            ? () => handleSave3DModelToLibrary(model3dPreview.scene!, model3dPreview.title)
            : undefined
        }
      />

      <PrivacyPanelModal
        open={privacyOpen}
        onClose={() => setPrivacyOpen(false)}
        onDeleteAllData={handleDeleteAllData}
      />
    </div>
  );
}
