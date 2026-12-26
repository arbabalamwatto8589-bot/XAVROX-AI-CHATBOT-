import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Music, Play, Square } from 'lucide-react';
import type { BeatStyle, MusicPromptCardData } from '../types/chat';

interface MusicPromptCardProps {
  data: MusicPromptCardData;
}

const BEAT_STYLES: { id: BeatStyle; label: string; bpm: number }[] = [
  { id: 'pop', label: 'Pop', bpm: 118 },
  { id: 'hip hop', label: 'Hip Hop', bpm: 92 },
  { id: 'sufi', label: 'Sufi', bpm: 84 },
  { id: 'electronic', label: 'Electronic', bpm: 128 },
];

type DrumPattern = {
  kick: number[];
  snare: number[];
  hihat: number[];
  bass: number[]; // Hz (0 = rest)
};

const PATTERNS: Record<BeatStyle, DrumPattern> = {
  pop: {
    kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    hihat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1],
    bass: [130.8, 0, 0, 130.8, 164.8, 0, 0, 0, 196.0, 0, 0, 196.0, 146.8, 0, 0, 0],
  },
  'hip hop': {
    kick: [1, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1, 0, 0, 0, 0, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
    hihat: [1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1],
    bass: [82.4, 0, 0, 82.4, 0, 0, 98.0, 0, 73.4, 0, 0, 0, 98.0, 0, 82.4, 0],
  },
  sufi: {
    // Dholak / qawwali-inspired rhythmic pulse
    kick: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0],
    snare: [0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0],
    hihat: [1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1],
    bass: [146.8, 0, 0, 0, 164.8, 0, 146.8, 0, 110.0, 0, 0, 0, 130.8, 0, 146.8, 0],
  },
  electronic: {
    kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    hihat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 1],
    bass: [65.4, 0, 65.4, 98.0, 65.4, 0, 110.0, 0, 82.4, 0, 82.4, 98.0, 73.4, 0, 110.0, 98.0],
  },
};

function triggerKick(ctx: AudioContext, time: number, gainBoost = 1) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(145, time);
  osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);
  gain.gain.setValueAtTime(0.65 * gainBoost, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(time);
  osc.stop(time + 0.19);
}

function triggerSnare(ctx: AudioContext, time: number, sufiTone = false) {
  const bufferSize = Math.floor(ctx.sampleRate * 0.1);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = sufiTone ? 'bandpass' : 'highpass';
  filter.frequency.setValueAtTime(sufiTone ? 950 : 1200, time);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(sufiTone ? 0.28 : 0.24, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + (sufiTone ? 0.08 : 0.11));

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.start(time);
  noise.stop(time + 0.12);

  if (sufiTone) {
    const body = ctx.createOscillator();
    const bGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(280, time);
    body.frequency.exponentialRampToValueAtTime(160, time + 0.07);
    bGain.gain.setValueAtTime(0.22, time);
    bGain.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
    body.connect(bGain);
    bGain.connect(ctx.destination);
    body.start(time);
    body.stop(time + 0.09);
  }
}

function triggerHiHat(ctx: AudioContext, time: number) {
  const bufferSize = Math.floor(ctx.sampleRate * 0.045);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.setValueAtTime(6500, time);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.11, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.start(time);
  noise.stop(time + 0.05);
}

function triggerBass(ctx: AudioContext, time: number, freq: number, style: BeatStyle) {
  if (!freq) return;
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = style === 'electronic' ? 'sawtooth' : style === 'sufi' ? 'triangle' : 'sine';
  osc.frequency.setValueAtTime(freq, time);
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(style === 'electronic' ? 520 : 380, time);

  gain.gain.setValueAtTime(style === 'sufi' ? 0.14 : 0.18, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.2);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  osc.start(time);
  osc.stop(time + 0.21);
}

export function MusicPromptCard({ data }: MusicPromptCardProps) {
  const initialStyle: BeatStyle = BEAT_STYLES.some((b) => b.id === data.beatStyle)
    ? data.beatStyle
    : 'pop';
  const [selectedStyle, setSelectedStyle] = useState<BeatStyle>(initialStyle);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentStep, setCurrentStep] = useState(-1);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedLyrics, setCopiedLyrics] = useState(false);

  const ctxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<number | null>(null);
  const stepRef = useRef(0);
  const styleRef = useRef<BeatStyle>(initialStyle);

  useEffect(() => {
    styleRef.current = selectedStyle;
  }, [selectedStyle]);

  const stopBeat = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsPlaying(false);
    setCurrentStep(-1);
  };

  const startBeat = (overrideStyle?: BeatStyle) => {
    const activeStyle = overrideStyle ?? styleRef.current;
    styleRef.current = activeStyle;
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!ctxRef.current) {
      ctxRef.current = new AudioCtx();
    }
    const ctx = ctxRef.current;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const bpm = BEAT_STYLES.find((b) => b.id === activeStyle)?.bpm ?? 118;
    const stepMs = (60_000 / bpm) / 4; // 16th notes
    stepRef.current = 0;
    setIsPlaying(true);

    const playStep = () => {
      const style = styleRef.current;
      const pattern = PATTERNS[style];
      const step = stepRef.current % 16;
      const now = ctx.currentTime + 0.01;

      if (pattern.kick[step]) triggerKick(ctx, now, style === 'sufi' ? 0.85 : 1);
      if (pattern.snare[step]) triggerSnare(ctx, now, style === 'sufi');
      if (pattern.hihat[step]) triggerHiHat(ctx, now);
      if (pattern.bass[step]) triggerBass(ctx, now, pattern.bass[step], style);

      setCurrentStep(step);
      stepRef.current = (step + 1) % 16;
    };

    playStep();
    timerRef.current = window.setInterval(playStep, stepMs);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      if (ctxRef.current && ctxRef.current.state !== 'closed') {
        void ctxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const handleStyleClick = (style: BeatStyle) => {
    setSelectedStyle(style);
    if (isPlaying) {
      startBeat(style);
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(data.musicPrompt);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyLyrics = async () => {
    if (!data.lyrics) return;
    try {
      await navigator.clipboard.writeText(data.lyrics);
      setCopiedLyrics(true);
      window.setTimeout(() => setCopiedLyrics(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const activeBpm = BEAT_STYLES.find((b) => b.id === selectedStyle)?.bpm ?? 118;

  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-[#008982]/25 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 bg-[#008982]/5 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#008982] text-white">
            <Music className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-neutral-900">
              {data.title || 'Free Music Prompt & Beat Player'}
            </p>
            <p className="text-[10px] text-neutral-500">
              100% Free • Web Audio Beat ({activeBpm} BPM)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleCopyPrompt()}
          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#008982]/30 bg-white px-2.5 py-1 text-xs font-semibold text-[#006B65] transition-colors hover:bg-[#008982]/10"
        >
          {copiedPrompt ? (
            <>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copy Prompt
            </>
          )}
        </button>
      </div>

      {/* English Music Prompt */}
      <div className="space-y-3 p-3.5">
        <div>
          <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
            Music Prompt (English)
          </p>
          <p className="rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs leading-relaxed text-neutral-800">
            {data.musicPrompt}
          </p>
        </div>

        {data.lyrics && data.lyrics.trim() && (
          <div>
            <div className="mb-1 flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                Song Lyrics
              </p>
              <button
                type="button"
                onClick={() => void handleCopyLyrics()}
                className="text-[11px] font-medium text-[#008982] hover:underline"
              >
                {copiedLyrics ? 'Copied!' : 'Copy Lyrics'}
              </button>
            </div>
            <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 font-sans text-xs leading-relaxed text-neutral-800">
              {data.lyrics}
            </pre>
          </div>
        )}

        {/* Free Web Audio API Beat Player */}
        <div className="rounded-xl border border-neutral-200 bg-neutral-50/80 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {BEAT_STYLES.map((b) => {
                const active = selectedStyle === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => handleStyleClick(b.id)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#008982] bg-[#008982]/15 text-[#006B65]'
                        : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100'
                    }`}
                  >
                    {b.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              {!isPlaying ? (
                <button
                  type="button"
                  onClick={() => startBeat()}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#008982] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#00736D]"
                >
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  Play
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopBeat}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700"
                >
                  <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  Stop
                </button>
              )}
            </div>
          </div>

          {/* Step Visualizer */}
          <div className="mt-2.5 grid grid-cols-[repeat(16,minmax(0,1fr))] gap-0.5" aria-hidden="true">
            {Array.from({ length: 16 }).map((_, idx) => {
              const isKick = PATTERNS[selectedStyle].kick[idx] === 1;
              const isNow = isPlaying && currentStep === idx;
              return (
                <div
                  key={idx}
                  className={`h-2.5 rounded-sm transition-colors ${
                    isNow
                      ? 'bg-[#008982]'
                      : isKick
                        ? 'bg-[#008982]/35'
                        : 'bg-neutral-200'
                  }`}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
