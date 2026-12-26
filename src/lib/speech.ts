export type DetectedSpeechLangCode = 'en' | 'ur' | 'hi' | 'ar';
export type DetectedSpeechLangLabel = 'English' | 'Urdu' | 'Hindi' | 'Arabic';
export type VoiceStyleChoice = 'male' | 'female' | 'narrator' | 'robot';
export type VoiceSpeedChoice = 'slow' | 'normal' | 'fast';

export interface DetectedSpeechLang {
  code: DetectedSpeechLangCode;
  label: DetectedSpeechLangLabel;
  bcp47: string;
}

const URDU_SPECIFIC_REGEX = /[پچژگڈڑٹےںھہ]/;
const ARABIC_SCRIPT_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
const DEVANAGARI_REGEX = /[\u0900-\u097F]/;

export function detectSpeechLanguage(text: string): DetectedSpeechLang {
  const sample = text.trim();
  if (DEVANAGARI_REGEX.test(sample)) {
    return { code: 'hi', label: 'Hindi', bcp47: 'hi-IN' };
  }
  if (ARABIC_SCRIPT_REGEX.test(sample)) {
    if (URDU_SPECIFIC_REGEX.test(sample)) {
      return { code: 'ur', label: 'Urdu', bcp47: 'ur-PK' };
    }
    return { code: 'ar', label: 'Arabic', bcp47: 'ar-SA' };
  }
  return { code: 'en', label: 'English', bcp47: 'en-US' };
}

export function stripMarkdownForSpeech(input: string): string {
  return input
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>-]{1,3}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function splitIntoSentences(text: string): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const rawChunks = normalized
    .split(/(?<=[.!?؟۔।\n])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const sentences: string[] = [];
  const MAX_LEN = 180;

  for (const chunk of rawChunks) {
    if (chunk.length <= MAX_LEN) {
      sentences.push(chunk);
      continue;
    }
    // Split overly long sentences by commas/clauses so browser speechSynthesis never stalls mid-sentence
    const subParts = chunk.split(/(?<=[,;،:])\s+/);
    let buffer = '';
    for (const part of subParts) {
      if (!buffer) {
        buffer = part;
      } else if (`${buffer} ${part}`.length <= MAX_LEN) {
        buffer = `${buffer} ${part}`;
      } else {
        sentences.push(buffer);
        buffer = part;
      }
    }
    if (buffer) {
      if (buffer.length <= MAX_LEN) {
        sentences.push(buffer);
      } else {
        const words = buffer.split(/\s+/);
        let line = '';
        for (const w of words) {
          if (!line) {
            line = w;
          } else if (`${line} ${w}`.length <= MAX_LEN) {
            line = `${line} ${w}`;
          } else {
            sentences.push(line);
            line = w;
          }
        }
        if (line) sentences.push(line);
      }
    }
  }

  return sentences;
}

const FEMALE_HINTS =
  /female|woman|zira|samantha|victoria|karen|moira|tessa|veena|lekha|heera|kalpana|aria|jenny|sara|sonia|natasha|susan|hazel|catherine|fiona|serena|eva|ava|nora|salma|fatima|uzma|swara/i;
const MALE_HINTS =
  /\bmale\b|man|david|mark|daniel|alex|fred|rishi|prabhat|madhur|guy|ryan|andrew|christopher|george|james|arthur|oliver|asad|hamed|tariq|naayf/i;
const NARRATOR_HINTS =
  /natural|online|enhanced|premium|daniel|arthur|george|brian|andrew|samantha|narrator/i;

export function pickBestSpeechVoice(
  voices: SpeechSynthesisVoice[],
  langCode: DetectedSpeechLangCode,
  style: VoiceStyleChoice
): { voice: SpeechSynthesisVoice | null; hasLanguageVoice: boolean } {
  if (!voices || voices.length === 0) {
    return { voice: null, hasLanguageVoice: langCode === 'en' };
  }

  const langMatches = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(langCode.toLowerCase())
  );

  if (langMatches.length === 0) {
    return { voice: null, hasLanguageVoice: false };
  }

  let ranked = [...langMatches];
  if (style === 'female') {
    const f = langMatches.filter((v) => FEMALE_HINTS.test(v.name));
    if (f.length > 0) ranked = f;
  } else if (style === 'male') {
    const m = langMatches.filter((v) => MALE_HINTS.test(v.name));
    if (m.length > 0) ranked = m;
  } else if (style === 'narrator') {
    const n = langMatches.filter((v) => NARRATOR_HINTS.test(v.name));
    if (n.length > 0) ranked = n;
  }

  const chosen =
    ranked.find((v) => v.localService) ||
    ranked.find((v) => v.default) ||
    ranked[0] ||
    langMatches[0];

  return { voice: chosen ?? null, hasLanguageVoice: true };
}

export function getSpeechProsody(
  style: VoiceStyleChoice,
  speed: VoiceSpeedChoice
): { rate: number; pitch: number } {
  const baseRate = speed === 'slow' ? 0.78 : speed === 'fast' ? 1.3 : 1.0;
  let rateMult = 1.0;
  let pitch = 1.0;

  if (style === 'female') {
    pitch = 1.1;
  } else if (style === 'male') {
    pitch = 0.88;
  } else if (style === 'narrator') {
    pitch = 0.84;
    rateMult = 0.94;
  } else if (style === 'robot') {
    pitch = 0.6;
    rateMult = 0.95;
  }

  return {
    rate: Math.min(2.0, Math.max(0.5, Number((baseRate * rateMult).toFixed(2)))),
    pitch,
  };
}
