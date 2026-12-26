const DAILY_VOICEOVER_LIMIT_KEY = 'xavrox_daily_voiceover_usage_v1';
export const DAILY_VOICEOVER_LIMIT = 10;

interface DailyVoiceoverUsageRecord {
  date: string;
  count: number;
}

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDailyVoiceoverCount(): number {
  try {
    const raw = window.localStorage.getItem(DAILY_VOICEOVER_LIMIT_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as Partial<DailyVoiceoverUsageRecord>;
    if (parsed.date !== getTodayKey()) return 0;
    const n = Number(parsed.count);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

export function incrementDailyVoiceoverCount(by = 1): number {
  const date = getTodayKey();
  const next = getDailyVoiceoverCount() + by;
  try {
    window.localStorage.setItem(
      DAILY_VOICEOVER_LIMIT_KEY,
      JSON.stringify({ date, count: next } satisfies DailyVoiceoverUsageRecord)
    );
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function getRemainingDailyVoiceovers(): number {
  return Math.max(0, DAILY_VOICEOVER_LIMIT - getDailyVoiceoverCount());
}
