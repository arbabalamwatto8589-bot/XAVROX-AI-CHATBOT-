import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  BookOpen,
  MessageSquare,
  Pause,
  Play,
  Sparkles,
  Square,
  User,
  UserRound,
  Volume2,
} from 'lucide-react';
import type {
  ChatAttachment,
  ChatMessage,
  PreferredSpeechLang,
  VoicePersona,
} from '../types/chat';
import {
  detectSpeechLanguage,
  getSpeechProsody,
  pickBestSpeechVoice,
  splitIntoSentences,
  stripMarkdownForSpeech,
  type VoiceSpeedChoice,
  type VoiceStyleChoice,
} from '../lib/speech';

interface VoiceModeViewProps {
  messages: ChatMessage[];
  isThinking: boolean;
  voicePersona: VoicePersona;
  speechLang: PreferredSpeechLang;
  attachments: ChatAttachment[];
  lastAiReply?: string;
  onSelectImages: (files: File[]) => void;
  onSelectFiles: (files: File[]) => void;
  onCapturePhoto: (file: File) => void;
  onRemovePendingAttachment: (attachmentId: string) => void;
  onRemoveMessageAttachment: (messageId: string, attachmentId: string) => void;
  onChangeVoicePersona: (persona: VoicePersona) => void;
  onChangeSpeechLang: (lang: PreferredSpeechLang) => void;
  onSendVoiceMessage: (text: string) => void;
  onStopGeneration: () => void;
  onSwitchToTextChat: () => void;
}

const MAX_CHARS = 2000;

const VOICE_STYLE_OPTIONS: Array<{
  id: VoiceStyleChoice;
  label: string;
  desc: string;
  icon: typeof User;
}> = [
  { id: 'male', label: 'Male', desc: 'Deep clear tone', icon: User },
  { id: 'female', label: 'Female', desc: 'Warm bright tone', icon: UserRound },
  { id: 'narrator', label: 'Narrator', desc: 'Calm storytelling', icon: BookOpen },
  { id: 'robot', label: 'Robot', desc: 'Synthetic cadence', icon: Bot },
];

const SPEED_OPTIONS: Array<{ id: VoiceSpeedChoice; label: string }> = [
  { id: 'slow', label: 'Slow' },
  { id: 'normal', label: 'Normal' },
  { id: 'fast', label: 'Fast' },
];

const CREATOR_VOICE_ANSWER = 'I was built by Mr. Arbab, the creator of XAVROX AI.';

function isCreatorQuestion(input: string): boolean {
  const s = input.trim();
  if (!s || s.length > 140) return false;
  return (
    /\bwho\s+(made|created|built|developed|owns|designed)\s+(you|this|xavrox)\b/i.test(s) ||
    /\bwho\s+is\s+your\s+(creator|owner|developer|maker|founder|author)\b/i.test(s) ||
    /\b(kis\s*ne\s*banaya|malik\s*kaun|kisne\s*banaya|banane\s*wala)\b/i.test(s) ||
    /کس\s*نے\s*بنایا|مالک\s*کون/.test(s)
  );
}

const EXAMPLE_CHIPS: Array<{ label: string; sample: string }> = [
  {
    label: 'Welcome to XAVROX AI',
    sample:
      'Welcome to XAVROX AI, built by Mr. Arbab! Ask questions, build apps, explore 3D models, and listen to any text out loud.',
  },
  {
    label: 'Tell a short story voice',
    sample:
      'Once upon a time, a curious traveler built a glowing lantern in a quiet valley. Every night, its warm beam guided lost ships safely home across the dark sea.',
  },
  {
    label: 'Urdu greeting',
    sample:
      'السلام علیکم! آپ کیسے ہیں؟ امید ہے آپ کا دن بہت اچھا گزر رہا ہے۔',
  },
];

export function VoiceModeView({
  lastAiReply = '',
  onSwitchToTextChat,
}: VoiceModeViewProps) {
  const [text, setText] = useState('');
  const [voiceStyle, setVoiceStyle] = useState<VoiceStyleChoice>('female');
  const [speed, setSpeed] = useState<VoiceSpeedChoice>('normal');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [playbackState, setPlaybackState] = useState<'idle' | 'speaking' | 'paused'>('idle');
  const [sentences, setSentences] = useState<string[]>([]);
  const [activeSentenceIdx, setActiveSentenceIdx] = useState<number | null>(null);
  const [notice, setNotice] = useState<string>('');

  const playbackRunIdRef = useRef(0);
  const currentIdxRef = useRef(0);
  const sentencesRef = useRef<string[]>([]);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const activeSentenceElRef = useRef<HTMLSpanElement | null>(null);
  const isMountedRef = useRef(true);

  const detectedLang = useMemo(() => detectSpeechLanguage(text), [text]);

  useEffect(() => {
    isMountedRef.current = true;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return () => {
        isMountedRef.current = false;
      };
    }

    const loadVoices = () => {
      try {
        const list = window.speechSynthesis.getVoices();
        if (isMountedRef.current && Array.isArray(list)) {
          setVoices(list);
        }
      } catch {
        // ignore browser errors
      }
    };

    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);

    return () => {
      isMountedRef.current = false;
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
      playbackRunIdRef.current += 1;
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    };
  }, []);

  useEffect(() => {
    if (activeSentenceElRef.current) {
      activeSentenceElRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [activeSentenceIdx]);

  const stopSpeech = useCallback(() => {
    playbackRunIdRef.current += 1;
    activeUtteranceRef.current = null;
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
    if (isMountedRef.current) {
      setPlaybackState('idle');
      setActiveSentenceIdx(null);
    }
  }, []);

  const voiceMatch = useMemo(
    () => pickBestSpeechVoice(voices, detectedLang.code, voiceStyle),
    [voices, detectedLang.code, voiceStyle]
  );

  const speakSentenceAt = useCallback(
    (
      index: number,
      runId: number,
      queue: string[],
      selectedVoice: SpeechSynthesisVoice | null,
      langBcp47: string,
      styleChoice: VoiceStyleChoice,
      speedChoice: VoiceSpeedChoice
    ) => {
      if (!isMountedRef.current || playbackRunIdRef.current !== runId) return;
      if (index >= queue.length) {
        activeUtteranceRef.current = null;
        setPlaybackState('idle');
        setActiveSentenceIdx(null);
        return;
      }

      currentIdxRef.current = index;
      setActiveSentenceIdx(index);
      setPlaybackState('speaking');

      const utter = new SpeechSynthesisUtterance(queue[index]);
      const prosody = getSpeechProsody(styleChoice, speedChoice);
      utter.rate = prosody.rate;
      utter.pitch = prosody.pitch;
      utter.lang = selectedVoice?.lang || langBcp47;
      if (selectedVoice) {
        utter.voice = selectedVoice;
      }

      utter.onend = () => {
        if (!isMountedRef.current || playbackRunIdRef.current !== runId) return;
        speakSentenceAt(
          index + 1,
          runId,
          queue,
          selectedVoice,
          langBcp47,
          styleChoice,
          speedChoice
        );
      };

      utter.onerror = (ev) => {
        if (!isMountedRef.current || playbackRunIdRef.current !== runId) return;
        const reason = (ev as SpeechSynthesisErrorEvent | undefined)?.error;
        if (reason === 'interrupted' || reason === 'canceled') return;
        // Try moving to next sentence cleanly rather than freezing silently
        if (index + 1 < queue.length) {
          speakSentenceAt(
            index + 1,
            runId,
            queue,
            selectedVoice,
            langBcp47,
            styleChoice,
            speedChoice
          );
        } else {
          setPlaybackState('idle');
          setActiveSentenceIdx(null);
        }
      };

      activeUtteranceRef.current = utter;
      window.speechSynthesis.speak(utter);
    },
    []
  );

  const handleSpeak = () => {
    const trimmed = text.trim();
    if (!trimmed) {
      setNotice('Please type or paste some text first.');
      return;
    }
    if (text.length > MAX_CHARS) {
      setNotice('Text is over the 2000 character limit. Please shorten your text.');
      return;
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setNotice('Speech playback is not supported in this browser.');
      return;
    }

    const latestVoices = window.speechSynthesis.getVoices();
    const activeVoices = latestVoices.length > 0 ? latestVoices : voices;
    if (latestVoices.length > 0 && latestVoices.length !== voices.length) {
      setVoices(latestVoices);
    }

    const creatorAsked = isCreatorQuestion(trimmed);
    const spokenText = creatorAsked ? CREATOR_VOICE_ANSWER : trimmed;
    const spokenLang = creatorAsked
      ? { code: 'en' as const, label: 'English' as const, bcp47: 'en-US' }
      : detectedLang;

    const match = pickBestSpeechVoice(activeVoices, spokenLang.code, voiceStyle);
    if (activeVoices.length > 0 && !match.hasLanguageVoice) {
      setNotice('Voice for this language is not available on this device. Try English.');
      return;
    }

    const queue = splitIntoSentences(spokenText);
    if (queue.length === 0) {
      setNotice('Please enter readable text to speak.');
      return;
    }

    setNotice('');
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }

    const runId = playbackRunIdRef.current + 1;
    playbackRunIdRef.current = runId;
    sentencesRef.current = queue;
    setSentences(queue);
    currentIdxRef.current = 0;

    speakSentenceAt(
      0,
      runId,
      queue,
      match.voice,
      spokenLang.bcp47,
      voiceStyle,
      speed
    );
  };

  const handlePause = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (playbackState !== 'speaking') return;
    try {
      window.speechSynthesis.pause();
      setPlaybackState('paused');
    } catch {
      // ignore
    }
  };

  const handleResume = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (playbackState !== 'paused') return;
    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
        setPlaybackState('speaking');
        return;
      }
      // Fallback for mobile browsers where pause cancels utterance instead of suspending
      const runId = playbackRunIdRef.current + 1;
      playbackRunIdRef.current = runId;
      const match = pickBestSpeechVoice(voices, detectedLang.code, voiceStyle);
      speakSentenceAt(
        currentIdxRef.current,
        runId,
        sentencesRef.current,
        match.voice,
        detectedLang.bcp47,
        voiceStyle,
        speed
      );
    } catch {
      setPlaybackState('idle');
    }
  };

  const handleUseLastAiReply = () => {
    const cleaned = stripMarkdownForSpeech(lastAiReply || '');
    if (!cleaned) {
      setNotice('No AI reply found yet. Send a message in Chat first.');
      return;
    }
    stopSpeech();
    setNotice('');
    setText(cleaned.slice(0, MAX_CHARS));
  };

  const charCount = text.length;
  const overLimit = charCount > MAX_CHARS;
  const languageUnavailable =
    text.trim().length > 0 && voices.length > 0 && !voiceMatch.hasLanguageVoice;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white text-neutral-950">
      {/* Top Bar */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-neutral-200 bg-white px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#008982]/10 text-[#008982]">
            <Volume2 className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold text-neutral-950">
              Voice Gen
            </h1>
            <p className="truncate text-[11px] text-neutral-500">
              Turn any text into spoken voice · Auto-detects English, Urdu, Hindi & Arabic
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            stopSpeech();
            onSwitchToTextChat();
          }}
          className="flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3.5 text-xs font-medium text-neutral-700 transition-colors hover:border-[#008982]/45 hover:bg-neutral-50 hover:text-neutral-950"
        >
          <MessageSquare className="h-3.5 w-3.5 text-[#008982]" />
          <span>Back to Chat</span>
        </button>
      </div>

      {/* Main Content */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        <div className="mx-auto max-w-2xl space-y-5 pb-6">
          {/* Quick Actions + Example Chips */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {EXAMPLE_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => {
                    stopSpeech();
                    setNotice('');
                    setText(chip.sample);
                  }}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-neutral-200 bg-neutral-50 px-3 text-xs font-medium text-neutral-700 transition-colors hover:border-[#008982]/50 hover:bg-[#008982]/8 hover:text-[#006B65]"
                >
                  <Sparkles className="h-3 w-3 text-[#008982]" />
                  <span>{chip.label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleUseLastAiReply}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-[#008982]/40 bg-[#008982]/10 px-3.5 text-xs font-semibold text-[#006B65] transition-colors hover:bg-[#008982] hover:text-white"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Use last AI reply</span>
            </button>
          </div>

          {/* Text Input Box */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-neutral-700">
                Text to Speak
              </span>
              <span className="rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-0.5 text-[11px] font-medium text-neutral-600">
                Language: <strong className="text-[#008982]">{detectedLang.label}</strong>
              </span>
            </div>

            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (notice) setNotice('');
              }}
              rows={5}
              dir="auto"
              placeholder="Type the text you want to hear..."
              className={`w-full resize-y rounded-2xl border bg-[#F9F9FA] px-4 py-3 text-sm leading-relaxed text-neutral-950 placeholder:text-neutral-400 focus:bg-white focus:outline-none ${
                overLimit
                  ? 'border-rose-400 focus:border-rose-500'
                  : 'border-neutral-200 focus:border-[#008982]'
              }`}
            />

            <div className="mt-1.5 flex items-center justify-between gap-2 px-1 text-xs">
              <span className={overLimit ? 'font-medium text-rose-600' : 'text-neutral-500'}>
                {overLimit
                  ? 'Text is over the 2000 character limit. Please shorten your text.'
                  : voiceMatch.voice
                    ? `Matched voice: ${voiceMatch.voice.name}`
                    : 'Ready to speak sentence by sentence'}
              </span>
              <span
                className={`tabular-nums font-semibold ${
                  overLimit ? 'text-rose-600' : 'text-neutral-500'
                }`}
              >
                {charCount} / {MAX_CHARS}
              </span>
            </div>
          </div>

          {/* Voice Choices */}
          <div>
            <p className="mb-2 text-xs font-semibold text-neutral-700">Voice</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {VOICE_STYLE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = voiceStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setVoiceStyle(opt.id)}
                    className={`flex flex-col items-start rounded-2xl border px-3.5 py-2.5 text-left transition-all ${
                      active
                        ? 'border-[#008982] bg-[#008982]/10 text-[#006B65] shadow-2xs'
                        : 'border-neutral-200 bg-white text-neutral-800 hover:border-neutral-300 hover:bg-neutral-50'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <Icon
                        className={`h-4 w-4 ${active ? 'text-[#008982]' : 'text-neutral-500'}`}
                      />
                      <span className="text-xs font-semibold">{opt.label}</span>
                    </div>
                    <span className="mt-0.5 text-[11px] text-neutral-500">{opt.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Speed Choices */}
          <div>
            <p className="mb-2 text-xs font-semibold text-neutral-700">Speed</p>
            <div className="grid grid-cols-3 gap-2">
              {SPEED_OPTIONS.map((opt) => {
                const active = speed === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSpeed(opt.id)}
                    className={`min-h-[40px] rounded-xl border px-3 text-xs font-semibold transition-all ${
                      active
                        ? 'border-[#008982] bg-[#008982] text-white'
                        : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Friendly Language / Validation Notice */}
          {(notice || languageUnavailable) && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                {notice ||
                  'Voice for this language is not available on this device. Try English.'}
              </span>
            </div>
          )}

          {/* Playback Controls: Speak / Pause / Resume / Stop */}
          <div className="flex flex-wrap items-center gap-2.5">
            {playbackState === 'idle' ? (
              <button
                type="button"
                onClick={handleSpeak}
                disabled={text.trim().length === 0 || overLimit}
                className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl bg-neutral-950 px-5 text-sm font-semibold text-white transition-colors hover:bg-[#008982] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Speak Text</span>
              </button>
            ) : (
              <>
                {playbackState === 'speaking' ? (
                  <button
                    type="button"
                    onClick={handlePause}
                    className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#008982] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#006B65]"
                  >
                    <Pause className="h-4 w-4 fill-current" />
                    <span>Pause</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleResume}
                    className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#008982] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#006B65]"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Resume</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={stopSpeech}
                  className="flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-5 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-600 hover:text-white"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Stop</span>
                </button>
              </>
            )}
          </div>

          {/* Highlighted Live Sentence Reader */}
          {playbackState !== 'idle' && sentences.length > 0 && (
            <div className="rounded-2xl border border-[#008982]/30 bg-[#F4FBF9] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[#006B65]">
                <span>
                  {playbackState === 'paused' ? 'Paused' : 'Speaking now...'}
                </span>
                <span className="tabular-nums text-[11px]">
                  Sentence {Math.min((activeSentenceIdx ?? 0) + 1, sentences.length)} of{' '}
                  {sentences.length}
                </span>
              </div>
              <div
                dir="auto"
                className="max-h-52 overflow-y-auto text-sm leading-relaxed text-neutral-800 space-y-1.5"
              >
                {sentences.map((sentence, idx) => {
                  const isCurrent = idx === activeSentenceIdx;
                  return (
                    <span
                      key={idx}
                      ref={isCurrent ? activeSentenceElRef : undefined}
                      className={`mr-1.5 inline-block rounded-lg px-1.5 py-0.5 transition-colors ${
                        isCurrent
                          ? 'bg-[#008982] font-medium text-white shadow-2xs'
                          : idx < (activeSentenceIdx ?? 0)
                            ? 'text-neutral-400'
                            : 'text-neutral-700'
                      }`}
                    >
                      {sentence}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
