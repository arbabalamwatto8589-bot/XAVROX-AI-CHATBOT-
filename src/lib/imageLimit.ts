const LEGACY_DAILY_LIMIT_KEY = 'xavrox_daily_image_usage_v1';
const TODAY_IMAGE_COUNT_KEY = 'xavrox_today_image_count_v1';

interface TodayImageRecord {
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

export function clearLegacyDailyLimitStorage(): void {
  try {
    window.localStorage.removeItem(LEGACY_DAILY_LIMIT_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getTodayImageCount(): number {
  clearLegacyDailyLimitStorage();
  try {
    const raw = window.localStorage.getItem(TODAY_IMAGE_COUNT_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as Partial<TodayImageRecord>;
    if (parsed.date !== getTodayKey()) return 0;
    const n = Number(parsed.count);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

export function incrementTodayImageCount(by = 1): number {
  clearLegacyDailyLimitStorage();
  const date = getTodayKey();
  const next = getTodayImageCount() + Math.max(1, Math.floor(by));
  try {
    window.localStorage.setItem(
      TODAY_IMAGE_COUNT_KEY,
      JSON.stringify({ date, count: next } satisfies TodayImageRecord)
    );
  } catch {
    // Ignore storage quota errors
  }
  return next;
}
