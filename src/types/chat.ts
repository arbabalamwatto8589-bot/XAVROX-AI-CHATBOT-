export type MessageRole = 'user' | 'assistant';

export type AppMode =
  | 'chat'
  | 'app'
  | 'website'
  | 'voice'
  | 'game'
  | 'code_runner'
  | 'deep_research'
  | 'pdf_chat'
  | 'presentation'
  | 'model3d'
  | 'trading'
  | 'assistant'
  | 'automation'
  | 'video_gen'
  | 'music_gen';

export type VoicePersona = 'ifret' | 'malika';

export type SidebarPage =
  | 'workspace'
  | 'images'
  | 'library'
  | 'customize'
  | 'projects'
  | 'explore';

export type AppTheme = 'light' | 'dark';

export type PreferredSpeechLang = 'en-IN' | 'en-US' | 'en-GB' | 'ur-PK';

export type ImageAspectRatio = '1:1' | '9:16' | '16:9';

export type VideoAspectRatio = '9:16' | '16:9' | '1:1';
export type VideoDurationSeconds = 4 | 5 | 8 | 10 | 12;

export interface SavedVideo {
  id: string;
  videoUrl: string;
  mimeType: string;
  title: string;
  prompt: string;
  aspectRatio: VideoAspectRatio;
  durationSec: VideoDurationSeconds;
  model: string;
  createdAt: string;
}

export interface SavedGame {
  id: string;
  title: string;
  html: string;
  createdAt: string;
}

export type PresentationTheme = 'dark' | 'light' | 'blue' | 'green';

export interface SlideItem {
  title: string;
  bullets: string[];
  emoji?: string;
}

export type Scene3DShape = 'box' | 'sphere' | 'cylinder' | 'cone' | 'torus';

export interface Scene3DObject {
  shape: Scene3DShape;
  size: [number, number, number];
  position: [number, number, number];
  color: string;
}

export interface Scene3DData {
  title: string;
  background: string;
  ground: string;
  objects: Scene3DObject[];
}

export interface Saved3DModel {
  id: string;
  title: string;
  scene: Scene3DData;
  createdAt: string;
}

export type LibraryItemType =
  | 'image'
  | 'video'
  | 'website'
  | 'app'
  | 'game'
  | 'presentation'
  | 'model3d'
  | 'report'
  | 'chat';

export interface LibraryItem {
  id: string;
  title: string;
  type: LibraryItemType;
  createdAt: string;
  content?: string;
  url?: string;
  preview?: string;
  slides?: SlideItem[];
  presentationTheme?: PresentationTheme;
  hidePresentationCredit?: boolean;
  scene3d?: Scene3DData;
  messages?: Array<{ role: 'user' | 'assistant'; content: string; createdAt?: string }>;
  mimeType?: string;
  aspectRatio?: string;
  durationSec?: number;
  sourceKey?: string;
}

export interface AssistantReminder {
  id: string;
  text: string;
  dueAt: string; // ISO string
  dismissed?: boolean;
  createdAt: string;
}

export interface AssistantTodo {
  id: string;
  text: string;
  done: boolean;
  createdAt: string;
}

export interface AutomationRule {
  id: string;
  name: string;
  instruction: string;
  enabled: boolean;
  createdAt: string;
}

export interface CanvasDoc {
  id: string;
  title: string;
  content: string;
  updatedAt: string;
  createdAt: string;
}

export interface CustomProject {
  id: string;
  name: string;
  description: string;
  updatedAt: string;
  createdAt: string;
}

export type BeatStyle = 'pop' | 'hip hop' | 'sufi' | 'electronic';

export interface MusicPromptCardData {
  title?: string;
  musicPrompt: string;
  lyrics?: string;
  beatStyle: BeatStyle;
}

export interface SavedImage {
  id: string;
  dataUrl: string;
  title: string;
  createdAt: string;
  prompt?: string;
  style?: string;
  enhancedPrompt?: string;
  sharePath?: string;
  replyMessage?: string;
  seed?: number;
  aspectRatio?: ImageAspectRatio;
  width?: number;
  height?: number;
  model?: string;
  upscaled?: boolean;
  originalImage?: string;
  originalImages?: string[];
  batchId?: string;
  variationIndex?: number;
}

export interface ModelAttempt {
  model: string;
  status:
    | 'ok'
    | 'rate_limit'
    | 'quota'
    | 'unavailable'
    | 'timeout'
    | 'provider_error'
    | 'empty'
    | 'auth_error';
  httpStatus?: number;
  detail?: string;
}

export interface ChatAttachment {
  id: string;
  kind: 'image' | 'file';
  name: string;
  mimeType: string;
  sizeBytes: number;
  extension?: string;
  dataUrl?: string;
  textContent?: string;
  previewText?: string;
  truncated?: boolean;
  status?: 'reading' | 'ready' | 'error';
  error?: string;
}

export interface SearchSource {
  title: string;
  url: string;
  publishedDate?: string;
  content?: string;
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  createdAt: string;
  model?: string;
  requestedModel?: string;
  attempts?: ModelAttempt[];
  isError?: boolean;
  errorCode?: string;
  errorName?: string;
  errorStatus?: number;
  attachments?: ChatAttachment[];
  generatedImage?: SavedImage;
  searchSources?: SearchSource[];
  searchedQuery?: string;
  searchTimePkt?: string;
  slides?: SlideItem[];
  presentationTitle?: string;
  presentationTheme?: PresentationTheme;
  hidePresentationCredit?: boolean;
  scene3d?: Scene3DData;
  generatedVideo?: {
    url: string;
    mimeType: string;
    title: string;
    aspectRatio?: VideoAspectRatio;
    durationSec?: VideoDurationSeconds;
    prompt?: string;
  };
  backupVideoPrompt?: string;
  debugText?: string;
  generatedAudio?: { url: string; mimeType: string; title: string };
  musicCard?: MusicPromptCardData;
}

export interface ChatSession {
  id: string;
  title: string;
  mode?: AppMode;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface FreeModelInfo {
  id: string;
  name: string;
  contextLength: number | null;
  source: 'live' | 'curated';
}

export interface ServerStatus {
  configured: boolean;
  verified: boolean;
  lastVerifiedAt: string | null;
  lastVerifiedModel: string | null;
  lastError: string | null;
  catalogSource: 'live' | 'curated';
  models: FreeModelInfo[];
  rateLimitNote: string;
}

export interface ActiveGeneration {
  requestId: string;
  chatId: string;
  currentModel: string;
  attempt: number;
  total: number;
  switchedFrom: string | null;
  switchReason: string | null;
}

export type BackgroundTaskType =
  | 'chat'
  | 'app'
  | 'website'
  | 'game'
  | 'code_runner'
  | 'deep_research'
  | 'pdf_chat'
  | 'presentation'
  | 'model3d'
  | 'trading'
  | 'assistant'
  | 'automation'
  | 'video_gen'
  | 'music_gen'
  | 'image'
  | 'voice'
  | 'upload';

export type BackgroundTaskStatus =
  | 'running'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface CompletionResumePayload {
  kind: 'completion';
  chatId: string;
  mode: AppMode;
  extraMode?: 'canvas' | 'memory';
  selectedModel: string;
  voicePersona: VoicePersona;
  messages: Array<{
    role: 'user' | 'assistant';
    content: string;
    images?: string[];
    files?: Array<{ name: string; mimeType: string; dataUrl: string }>;
  }>;
  videoAspectRatio?: VideoAspectRatio;
  videoDurationSec?: VideoDurationSeconds;
  presentationSlideCount?: 5 | 8 | 12;
  presentationTheme?: PresentationTheme;
  previousArtifactHtml?: string;
}

export interface ImageResumePayload {
  kind: 'image';
  prompt: string;
  previousImagePrompt?: string;
  style: string;
  seed?: number;
  aspectRatio?: ImageAspectRatio;
  width?: number;
  height?: number;
  referenceImage?: string;
  referenceImages?: string[];
  chatId?: string;
  title?: string;
  batchId?: string;
  variationIndex?: number;
}

export interface UploadResumePayload {
  kind: 'upload';
  fileCount: number;
  fileNames: string[];
  target: 'workspace' | 'images';
}

export type TaskResumePayload =
  | CompletionResumePayload
  | ImageResumePayload
  | UploadResumePayload;

export interface BackgroundTask {
  id: string;
  type: BackgroundTaskType;
  title: string;
  status: BackgroundTaskStatus;
  progress: number;
  stage: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  chatId?: string;
  mode?: AppMode;
  imageId?: string;
  currentModel?: string;
  attempt?: number;
  total?: number;
  switchedFrom?: string | null;
  switchReason?: string | null;
  streamingContent?: string;
  notificationText?: string;
  errorMessage?: string;
  resumePayload?: TaskResumePayload;
}

