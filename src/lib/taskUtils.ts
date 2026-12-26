import type { BackgroundTask, BackgroundTaskType } from '../types/chat';

export const STORAGE_TASKS_KEY = 'xavrox_bg_tasks_v1';

export function getTaskTypeLabel(type: BackgroundTaskType): string {
  switch (type) {
    case 'image':
      return 'Image';
    case 'app':
      return 'App';
    case 'website':
      return 'Website';
    case 'game':
      return 'Game';
    case 'code_runner':
      return 'Code Runner';
    case 'deep_research':
      return 'Deep Research';
    case 'pdf_chat':
      return 'PDF Chat';
    case 'presentation':
      return 'Presentation';
    case 'model3d':
      return '3D Model';
    case 'trading':
      return 'Trading';
    case 'assistant':
      return 'Assistant';
    case 'automation':
      return 'Automation';
    case 'video_gen':
      return 'Video Gen';
    case 'music_gen':
      return 'Music Gen';
    case 'voice':
      return 'Voice';
    case 'upload':
      return 'Upload';
    case 'chat':
    default:
      return 'Chat';
  }
}

export function getTaskReadyMessage(type: BackgroundTaskType): string {
  switch (type) {
    case 'image':
      return 'Your image is ready!';
    case 'website':
      return 'Your website is ready!';
    case 'app':
      return 'Your app is ready!';
    case 'game':
      return 'Your game is ready!';
    case 'code_runner':
      return 'Your code is ready!';
    case 'deep_research':
      return 'Research report is ready!';
    case 'pdf_chat':
      return 'Your document answer is ready!';
    case 'presentation':
      return 'Your presentation is ready!';
    case 'model3d':
      return 'Your 3D model is ready!';
    case 'video_gen':
      return 'Your video is ready!';
    case 'music_gen':
      return 'Music prompt and beat are ready!';
    case 'voice':
      return 'Your voiceover is ready!';
    case 'upload':
      return 'File is ready!';
    case 'trading':
    case 'assistant':
    case 'automation':
    case 'chat':
    default:
      return 'Reply is ready!';
  }
}

export function getTaskEstimatedDurationMs(type: BackgroundTaskType): number {
  switch (type) {
    case 'image':
      return 16_000;
    case 'app':
      return 26_000;
    case 'website':
      return 28_000;
    case 'game':
    case 'code_runner':
    case 'presentation':
    case 'model3d':
      return 24_000;
    case 'deep_research':
    case 'pdf_chat':
    case 'trading':
      return 18_000;
    case 'video_gen':
      return 45_000;
    case 'music_gen':
      return 10_000;
    case 'voice':
      return 8_000;
    case 'upload':
      return 3_500;
    case 'assistant':
    case 'automation':
    case 'chat':
    default:
      return 11_000;
  }
}

/**
 * Compute smooth non-linear progress % approaching 92% until actual completion sets 100%.
 */
export function advanceTaskProgress(
  current: number,
  type: BackgroundTaskType,
  tickMs = 500
): number {
  if (current >= 94) return current;
  const est = getTaskEstimatedDurationMs(type);
  const baseStep = (100 * tickMs) / est;
  // Decelerate smoothly as progress nears completion so it never stalls at 99% prematurely
  const factor = current < 45 ? 1.15 : current < 72 ? 0.72 : current < 86 ? 0.36 : 0.16;
  const next = current + Math.max(0.4, baseStep * factor);
  return Math.min(94, Math.round(next * 10) / 10);
}

export function loadPersistedTasks(): BackgroundTask[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_TASKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is BackgroundTask =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as BackgroundTask).id === 'string' &&
        typeof (item as BackgroundTask).type === 'string' &&
        typeof (item as BackgroundTask).status === 'string' &&
        typeof (item as BackgroundTask).title === 'string'
    );
  } catch {
    return [];
  }
}

/**
 * Persist up to 40 tasks safely. If quota fills up due to base64 reference images,
 * gracefully strip large image payloads before retrying.
 */
export function savePersistedTasks(tasks: BackgroundTask[]): void {
  const trimmed = tasks.slice(0, 40).map((t) => {
    if (!t.streamingContent) return t;
    const { streamingContent: _drop, ...rest } = t;
    return rest;
  });
  try {
    window.localStorage.setItem(STORAGE_TASKS_KEY, JSON.stringify(trimmed));
    return;
  } catch {
    // Strip heavy base64 images from resume payloads and retry
  }

  try {
    const compact = trimmed.map((t) => {
      if (t.resumePayload?.kind === 'image' && t.resumePayload.referenceImage) {
        return {
          ...t,
          resumePayload: { ...t.resumePayload, referenceImage: undefined },
        };
      }
      if (t.resumePayload?.kind === 'completion') {
        return {
          ...t,
          resumePayload: {
            ...t.resumePayload,
            messages: t.resumePayload.messages.slice(-20).map((m) => ({
              role: m.role,
              content: m.content.slice(0, 4000),
            })),
          },
        };
      }
      return t;
    });
    window.localStorage.setItem(STORAGE_TASKS_KEY, JSON.stringify(compact.slice(0, 25)));
  } catch {
    // Storage unavailable or strictly full — keep working in memory
  }
}
