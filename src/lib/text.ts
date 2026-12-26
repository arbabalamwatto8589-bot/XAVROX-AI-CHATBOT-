const RTL_CHAR_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
const LTR_CHAR_REGEX = /[A-Za-z]/g;

/**
 * Determines whether a text block is predominantly Urdu/Arabic script
 * so bubbles and paragraphs align naturally right-to-left while keeping code LTR.
 */
export function isRtlText(text: string): boolean {
  const withoutCode = text.replace(/```[\s\S]*?```/g, '').replace(/`[^`]*`/g, '');
  const rtlMatches = withoutCode.match(RTL_CHAR_REGEX)?.length ?? 0;
  if (rtlMatches === 0) return false;
  const ltrMatches = withoutCode.match(LTR_CHAR_REGEX)?.length ?? 0;
  return rtlMatches >= ltrMatches * 0.45;
}

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function deriveChatTitle(firstUserMessage: string): string {
  const cleaned = firstUserMessage.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New chat';
  return cleaned.length > 48 ? `${cleaned.slice(0, 48)}…` : cleaned;
}

export function formatShortTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString('en-PK', {
      timeZone: 'Asia/Karachi',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '';
  }
}

export function formatModelLabel(modelId: string): string {
  if (!modelId) return 'XAVROX AI';
  if (modelId === 'auto') {
    return 'XAVROX AI';
  }
  if (modelId === 'gemini-3.8-flash' || modelId === 'gemini/gemini-3.8-flash') {
    return 'XAVROX AI';
  }
  if (modelId === 'gemini-3.5-flash-lite' || modelId === 'gemini/gemini-3.5-flash-lite') {
    return 'XAVROX AI';
  }
  return 'XAVROX AI';
}

export function formatReasonLabel(reason: string | null): string {
  switch (reason) {
    case 'rate_limit':
    case 'quota':
      return 'auto-switching';
    case 'unavailable':
      return 'switching model';
    case 'timeout':
      return 'switching for speed';
    case 'empty':
      return 'retrying response';
    case 'provider_error':
      return 'auto-switching';
    case 'auth_error':
      return 'switching provider';
    default:
      return 'auto-switching';
  }
}

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const ROMAN_URDU_HINT_REGEX =
  /\b(mujhe|mujhko|mera|meri|mere|banao|bana|bna|banado|karo|kr|kardo|hai|hain|ho|hun|hoon|kya|kaise|kese|kahan|ye|yeh|wo|woh|is|iss|us|ke|ki|ka|ko|se|mein|me|aur|bhi|nahi|nhi|bhai|yar|yaar|tum|aap|hamara|hamari|apna|apni|accha|acha|bohat|boht|sath|saath|wala|wali|wale|chahiye|chahye|dikhao|dekh|batao|btao|samjhao|likho|ready|link|de|do|pls|plz|ek|aik|pe|par)\b/i;

export function detectUserReplyLanguage(
  text: string
): 'urdu' | 'roman-urdu' | 'english' {
  if (!text.trim()) return 'roman-urdu';
  if (isRtlText(text)) return 'urdu';
  if (ROMAN_URDU_HINT_REGEX.test(text)) return 'roman-urdu';
  return 'english';
}
