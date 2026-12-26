export const REAL_MODELS = {
  chat: {
    fast: 'gemini-3.5-flash-lite',
    smart: 'gemini-3.8-flash',
  },
  voice: {
    primary: 'gemini-3.8-live',
    fallback: 'gemini-4-live',
  },
  video: {
    primary: 'agnes-video-2.5-flash',
  },
  game: {
    primary: 'gemini-3.8-flash',
  },
  music: {
    primary: 'gemini-3.5-flash-lite',
  },
  images: {
    primary: 'agnes-image-2.5-flash',
  },
  voiceGen: {
    primary: 'gemini-3.8-flash-tts',
  },
} as const;

export const STORAGE_LIVE_VOICE_MODEL_KEY = 'xavrox_live_voice_model_v1';
export const STORAGE_VIDEO_MODEL_KEY = 'xavrox_video_model_v1';
export const STORAGE_IMAGE_MODEL_KEY = 'xavrox_image_model_v1';
export const STORAGE_VOICE_GEN_MODEL_KEY = 'xavrox_voice_gen_model_v1';

export type PillModelCategory = 'chat' | 'voice' | 'video' | 'images' | 'voice_gen';

export interface ActiveModelOption {
  id: string;
  shortName: string;
  subtitle: string;
  category: PillModelCategory;
}

export const CHAT_MODEL_OPTIONS: ActiveModelOption[] = [
  {
    id: REAL_MODELS.chat.fast,
    shortName: '3.5-flash-lite',
    subtitle: 'Free Fast',
    category: 'chat',
  },
  {
    id: REAL_MODELS.chat.smart,
    shortName: '3.8-flash',
    subtitle: 'Free Smart',
    category: 'chat',
  },
];

export const LIVE_VOICE_MODEL_OPTIONS: ActiveModelOption[] = [
  {
    id: REAL_MODELS.voice.primary,
    shortName: '3.8-live',
    subtitle: 'Live Voice',
    category: 'voice',
  },
  {
    id: REAL_MODELS.voice.fallback,
    shortName: '4-live',
    subtitle: 'Live Voice',
    category: 'voice',
  },
];

export const VIDEO_MODEL_OPTIONS: ActiveModelOption[] = [
  {
    id: REAL_MODELS.video.primary,
    shortName: 'agnes-2.5',
    subtitle: 'Agnes Video (Free)',
    category: 'video',
  },
];

export const IMAGE_MODEL_OPTIONS: ActiveModelOption[] = [
  {
    id: REAL_MODELS.images.primary,
    shortName: 'agnes-image-2.5',
    subtitle: 'Agnes Image 2K',
    category: 'images',
  },
];

export const VOICE_GEN_MODEL_OPTIONS: ActiveModelOption[] = [
  {
    id: REAL_MODELS.voiceGen.primary,
    shortName: '3.8-tts',
    subtitle: 'Free TTS',
    category: 'voice_gen',
  },
];

export const ALL_MODEL_OPTIONS: ActiveModelOption[] = [
  ...CHAT_MODEL_OPTIONS,
  ...LIVE_VOICE_MODEL_OPTIONS,
  ...VIDEO_MODEL_OPTIONS,
  ...IMAGE_MODEL_OPTIONS,
  ...VOICE_GEN_MODEL_OPTIONS,
];

export function stripModelProviderPrefix(modelId: string): string {
  return modelId.replace(/^gemini\//i, '').trim();
}

export function getShortModelName(modelId: string): string {
  const clean = stripModelProviderPrefix(modelId);
  const match = ALL_MODEL_OPTIONS.find((m) => m.id === clean);
  if (match) return match.shortName;
  return clean.replace(/^gemini-/i, '').slice(0, 14);
}

export function getModelSubtitle(modelId: string): string {
  const clean = stripModelProviderPrefix(modelId);
  return ALL_MODEL_OPTIONS.find((m) => m.id === clean)?.subtitle ?? '';
}

export function loadSavedModelId(storageKey: string, validIds: readonly string[], fallback: string): string {
  try {
    const raw = window.localStorage.getItem(storageKey)?.trim() || '';
    if (raw && validIds.includes(raw)) return raw;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

export function saveModelId(storageKey: string, modelId: string): void {
  try {
    window.localStorage.setItem(storageKey, modelId);
  } catch {
    // ignore storage errors
  }
}
