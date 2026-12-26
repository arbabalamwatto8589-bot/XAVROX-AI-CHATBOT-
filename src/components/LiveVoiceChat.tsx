import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, Mic, MicOff, PhoneOff, Subtitles } from 'lucide-react';
import { isRtlText } from '../lib/text';
import { REAL_MODELS } from '../lib/models';

export interface LiveTranscriptTurn {
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
}

interface LiveVoiceChatProps {
  open: boolean;
  preferredModel?: string;
  onActiveModelChange?: (model: string, isFallback: boolean) => void;
  onEnd: (transcript: LiveTranscriptTurn[]) => void;
}

type LiveStatus = 'connecting' | 'listening' | 'speaking';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

function logLive(msg: string, ...extra: unknown[]) {
  console.log(`LIVE: ${msg}`, ...extra);
}

function logLiveError(msg: string, ...extra: unknown[]) {
  console.error(`LIVE: ${msg}`, ...extra);
}

const LIVE_PRIMARY_MODEL = REAL_MODELS.voice.primary;
const SAVED_MIC_STORAGE_KEY = 'xavrox_live_mic_device_id';
const PCM_TARGET_RATE = 16000;
const PCM_CHUNK_SAMPLES = 800; // 16000 Hz * 0.050 s = 50ms frames
const SPEECH_RMS_THRESHOLD = 0.022;
const LOCAL_SILENCE_MARK_MS = 120;
const KEEPALIVE_INTERVAL_MS = 25000;
const MIC_BG_RETRY_INTERVAL_MS = 5000;

const MIC_CONSTRAINTS_RAW_OFF: MediaTrackConstraints = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
};

let sharedUnlockedInputCtx: AudioContext | null = null;
let sharedUnlockedOutputCtx: AudioContext | null = null;

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

/**
 * Must be called directly inside the Voice button click handler so the browser
 * unlocks both microphone and speaker AudioContexts on user gesture.
 */
export function unlockLiveAudioOnUserClick(): void {
  const Ctor = getAudioContextCtor();
  if (!Ctor) return;
  try {
    if (!sharedUnlockedInputCtx || sharedUnlockedInputCtx.state === 'closed') {
      sharedUnlockedInputCtx = new Ctor();
    }
    if (sharedUnlockedInputCtx.state === 'suspended') {
      void sharedUnlockedInputCtx.resume().catch(() => {});
    }
  } catch {
    // ignore unlock errors
  }
  try {
    if (!sharedUnlockedOutputCtx || sharedUnlockedOutputCtx.state === 'closed') {
      try {
        sharedUnlockedOutputCtx = new Ctor({ sampleRate: 24000 });
      } catch {
        sharedUnlockedOutputCtx = new Ctor();
      }
    }
    if (sharedUnlockedOutputCtx.state === 'suspended') {
      void sharedUnlockedOutputCtx.resume().catch(() => {});
    }
  } catch {
    // ignore unlock errors
  }
  logLive('AudioContexts unlocked & resumed on Voice button click');
}

function readSavedMicDeviceId(): string {
  try {
    return window.localStorage.getItem(SAVED_MIC_STORAGE_KEY)?.trim() || '';
  } catch {
    return '';
  }
}

function saveWorkingMicDeviceId(deviceId: string): void {
  if (!deviceId || deviceId === 'default') return;
  try {
    window.localStorage.setItem(SAVED_MIC_STORAGE_KEY, deviceId);
    logLive(`Saved working microphone deviceId to localStorage: ${deviceId}`);
  } catch {
    // ignore storage errors
  }
}

function resampleToPcm16(
  input: Float32Array,
  inputRate: number,
  targetRate = PCM_TARGET_RATE
): Int16Array {
  let samples: Float32Array;
  if (Math.abs(inputRate - targetRate) < 100) {
    samples = input;
  } else {
    const ratio = inputRate / targetRate;
    const newLen = Math.max(1, Math.round(input.length / ratio));
    samples = new Float32Array(newLen);
    for (let i = 0; i < newLen; i++) {
      const start = Math.floor(i * ratio);
      const end = Math.min(input.length, Math.floor((i + 1) * ratio));
      let sum = 0;
      let count = 0;
      for (let j = start; j < end; j++) {
        sum += input[j];
        count++;
      }
      samples[i] = count > 0 ? sum / count : input[Math.min(start, input.length - 1)] || 0;
    }
  }

  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return pcm;
}

function pcm16ToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const byteLen = binary.length;
  const bytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(byteLen / 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    const val = view.getInt16(i * 2, true);
    float32[i] = val / 0x8000;
  }
  return float32;
}

function appendChunkText(existing: string, chunk: string): string {
  if (!chunk) return existing;
  if (!existing) return chunk.trimStart();
  return existing + chunk;
}

function formatMicErrorDetail(err: unknown): { name: string; detail: string } {
  const name =
    err && typeof err === 'object' && 'name' in err
      ? String((err as { name?: unknown }).name || 'Error')
      : 'Error';
  const message =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message || 'Unknown microphone error')
      : String(err || 'Unknown microphone error');
  return { name, detail: `${name}: ${message}` };
}

export function LiveVoiceChat({
  open,
  preferredModel = LIVE_PRIMARY_MODEL,
  onActiveModelChange,
  onEnd,
}: LiveVoiceChatProps) {
  const targetModel =
    preferredModel === REAL_MODELS.voice.fallback ? REAL_MODELS.voice.fallback : LIVE_PRIMARY_MODEL;
  const targetModelRef = useRef(targetModel);
  const onActiveModelChangeRef = useRef(onActiveModelChange);

  useEffect(() => {
    targetModelRef.current = targetModel;
  }, [targetModel]);

  useEffect(() => {
    onActiveModelChangeRef.current = onActiveModelChange;
  }, [onActiveModelChange]);

  const [status, setStatus] = useState<LiveStatus>('connecting');
  const [muted, setMuted] = useState(false);
  const [showCaptions, setShowCaptions] = useState(true);
  const [turns, setTurns] = useState<LiveTranscriptTurn[]>([]);
  const [audioLevel, setAudioLevel] = useState(0);
  const [typedText, setTypedText] = useState('');

  const [isConnected, setIsConnected] = useState(false);
  const [micVolume, setMicVolume] = useState(0);
  const [chunksSentCount, setChunksSentCount] = useState(0);
  const [modelRepliesCount, setModelRepliesCount] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [audioFailedMessage, setAudioFailedMessage] = useState<string | null>(null);
  const [activeLiveModel, setActiveLiveModel] = useState<string>(preferredModel || LIVE_PRIMARY_MODEL);

  const chunksSentRef = useRef(0);
  const modelRepliesRef = useRef(0);
  const audioReceivedCountRef = useRef(0);
  const greetingCheckTimerRef = useRef<number | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const wsReadyRef = useRef(false);
  const openRef = useRef(open);
  const greetedThisOpenRef = useRef(false);
  const pendingTypedRef = useRef<string[]>([]);
  const keepAliveTimerRef = useRef<number | null>(null);
  const prewarmTimerRef = useRef<number | null>(null);
  const micRetryTimerRef = useRef<number | null>(null);
  const micAcquiringRef = useRef(false);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef(0);
  const pcmQueueRef = useRef<number[]>([]);
  const userSpeakingRef = useRef(false);
  const lastSpeechAtRef = useRef(0);
  const speechEndedAtRef = useRef(0);
  const awaitingReplyRef = useRef(false);
  const mutedRef = useRef(false);
  const turnsRef = useRef<LiveTranscriptTurn[]>([]);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const closedByUserRef = useRef(false);
  const speakingTimerRef = useRef<number | null>(null);
  const levelRafRef = useRef<number | null>(null);
  const captionsEndRef = useRef<HTMLDivElement | null>(null);
  const currentSpeakerRef = useRef<'user' | 'assistant' | null>(null);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    mutedRef.current = muted;
    if (muted) {
      pcmQueueRef.current = [];
      userSpeakingRef.current = false;
    }
  }, [muted]);

  useEffect(() => {
    turnsRef.current = turns;
    if (showCaptions) {
      captionsEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [turns, showCaptions]);

  const stopMicRetryLoop = useCallback(() => {
    if (micRetryTimerRef.current !== null) {
      window.clearInterval(micRetryTimerRef.current);
      micRetryTimerRef.current = null;
    }
  }, []);

  const stopAllPlayback = useCallback(() => {
    if (speakingTimerRef.current !== null) {
      window.clearTimeout(speakingTimerRef.current);
      speakingTimerRef.current = null;
    }
    for (const node of activeSourcesRef.current) {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // ignore already stopped
      }
    }
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
  }, []);

  const stopMicTracks = useCallback((stream: MediaStream | null) => {
    if (!stream) return;
    for (const track of stream.getTracks()) {
      try {
        track.stop();
        logLive(`Stopped audio track: ${track.label || track.id}`);
      } catch {
        // ignore
      }
    }
  }, []);

  const stopInputPipeline = useCallback(() => {
    pcmQueueRef.current = [];
    userSpeakingRef.current = false;
    awaitingReplyRef.current = false;
    if (processorRef.current) {
      try {
        processorRef.current.onaudioprocess = null;
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      sourceNodeRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (micStreamRef.current) {
      stopMicTracks(micStreamRef.current);
      micStreamRef.current = null;
    }
  }, [stopMicTracks]);

  const releaseWakeLock = useCallback(() => {
    const wl = wakeLockRef.current;
    wakeLockRef.current = null;
    if (wl) {
      void wl.release().catch(() => {});
    }
  }, []);

  const requestWakeLock = useCallback(async () => {
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
      };
      if (nav.wakeLock?.request && !wakeLockRef.current) {
        wakeLockRef.current = await nav.wakeLock.request('screen');
        logLive('Screen Wake Lock acquired');
      }
    } catch {
      logLive('Screen Wake Lock unavailable or skipped');
    }
  }, []);

  const stopKeepAlive = useCallback(() => {
    if (keepAliveTimerRef.current !== null) {
      window.clearInterval(keepAliveTimerRef.current);
      keepAliveTimerRef.current = null;
    }
  }, []);

  const teardownModelOnly = useCallback(
    (sendStop = true) => {
      stopKeepAlive();
      wsReadyRef.current = false;
      setIsConnected(false);
      if (greetingCheckTimerRef.current !== null) {
        window.clearTimeout(greetingCheckTimerRef.current);
        greetingCheckTimerRef.current = null;
      }
      stopAllPlayback();
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws) {
        if (sendStop && ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: 'stop' }));
          } catch {
            // ignore
          }
        }
        try {
          ws.onclose = null;
          ws.onerror = null;
          ws.onmessage = null;
          ws.close(1000, 'ended');
        } catch {
          // ignore
        }
      }
      currentSpeakerRef.current = null;
    },
    [stopAllPlayback, stopKeepAlive]
  );

  const teardownAll = useCallback(
    (sendStop = true) => {
      stopMicRetryLoop();
      if (levelRafRef.current !== null) {
        cancelAnimationFrame(levelRafRef.current);
        levelRafRef.current = null;
      }
      teardownModelOnly(sendStop);
      stopInputPipeline();
      setIsConnected(false);
      setMicVolume(0);
      if (outputCtxRef.current) {
        void outputCtxRef.current.close().catch(() => {});
        outputCtxRef.current = null;
      }
      outputAnalyserRef.current = null;
      setAudioLevel(0);
    },
    [stopInputPipeline, stopMicRetryLoop, teardownModelOnly]
  );

  const scheduleAudioChunk = useCallback((base64: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx || closedByUserRef.current || !openRef.current) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const samples = base64Pcm16ToFloat32(base64);
    if (samples.length === 0) return;

    audioReceivedCountRef.current += 1;
    modelRepliesRef.current += 1;
    setModelRepliesCount(modelRepliesRef.current);
    setAudioFailedMessage(null);

    if (awaitingReplyRef.current && speechEndedAtRef.current > 0) {
      const elapsed = Math.max(1, Math.round(performance.now() - speechEndedAtRef.current));
      awaitingReplyRef.current = false;
      userSpeakingRef.current = false;
      logLive(`First AI audio chunk played — Reply time: ${elapsed} ms`);
    }

    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    if (outputAnalyserRef.current) {
      src.connect(outputAnalyserRef.current);
    } else {
      src.connect(ctx.destination);
    }

    // Play FIRST chunk immediately and keep gapless 24000 Hz nextStartTime scheduling
    const now = ctx.currentTime;
    const startAt = Math.max(now, nextStartTimeRef.current);
    nextStartTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.add(src);
    setStatus('speaking');

    src.onended = () => {
      activeSourcesRef.current.delete(src);
      try {
        src.disconnect();
      } catch {
        // ignore
      }
      if (activeSourcesRef.current.size === 0 && !closedByUserRef.current && openRef.current) {
        if (speakingTimerRef.current !== null) {
          window.clearTimeout(speakingTimerRef.current);
        }
        speakingTimerRef.current = window.setTimeout(() => {
          if (activeSourcesRef.current.size === 0 && !closedByUserRef.current && openRef.current) {
            setStatus((prev) => (prev === 'speaking' ? 'listening' : prev));
          }
        }, 120);
      }
    };

    src.start(startAt);
  }, []);

  const appendTurnDelta = useCallback((role: 'user' | 'assistant', deltaText: string) => {
    if (!deltaText) return;
    if (role === 'assistant') {
      modelRepliesRef.current += 1;
      setModelRepliesCount(modelRepliesRef.current);
    }
    setTurns((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role && currentSpeakerRef.current === role) {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...last,
          text: appendChunkText(last.text, deltaText),
        };
        return updated;
      }
      currentSpeakerRef.current = role;
      return [
        ...prev,
        {
          role,
          text: deltaText.trimStart(),
          createdAt: new Date().toISOString(),
        },
      ];
    });
  }, []);

  const triggerGreetingIfNeeded = useCallback((ws: WebSocket | null) => {
    if (!openRef.current || closedByUserRef.current || greetedThisOpenRef.current) return;
    if (!ws || ws.readyState !== WebSocket.OPEN || !wsReadyRef.current) return;
    greetedThisOpenRef.current = true;
    try {
      ws.send(JSON.stringify({ type: 'greet' }));
      logLive('Auto-greeting requested on model connect');
    } catch (err) {
      logLiveError('Failed to send auto-greeting trigger', err);
    }
  }, []);

  const flushPendingTypedTurns = useCallback((ws: WebSocket | null) => {
    if (!ws || ws.readyState !== WebSocket.OPEN || !wsReadyRef.current) return;
    while (pendingTypedRef.current.length > 0) {
      const nextText = pendingTypedRef.current.shift();
      if (!nextText) continue;
      try {
        ws.send(JSON.stringify({ type: 'text', text: nextText }));
        logLive(`Sent typed text turn (${nextText.length} chars)`);
      } catch (err) {
        logLiveError('Failed sending typed text turn', err);
        break;
      }
    }
  }, []);

  // Output AudioContext initializes immediately on session start (independent of mic!)
  const ensureOutputPipeline = useCallback(async () => {
    const AudioCtxCtor = getAudioContextCtor();
    if (!AudioCtxCtor) {
      logLiveError('AudioContext is not supported in this browser.');
      return;
    }

    if (!outputCtxRef.current || outputCtxRef.current.state === 'closed') {
      if (sharedUnlockedOutputCtx && sharedUnlockedOutputCtx.state !== 'closed') {
        outputCtxRef.current = sharedUnlockedOutputCtx;
        sharedUnlockedOutputCtx = null;
      } else {
        try {
          outputCtxRef.current = new AudioCtxCtor({ sampleRate: 24000 });
        } catch {
          outputCtxRef.current = new AudioCtxCtor();
        }
      }
      logLive(`Output AudioContext ready (rate=${outputCtxRef.current.sampleRate}Hz)`);
    }

    const outputCtx = outputCtxRef.current;
    if (outputCtx.state === 'suspended') {
      await outputCtx.resume().catch(() => {});
    }

    if (!outputAnalyserRef.current) {
      const analyser = outputCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.75;
      analyser.connect(outputCtx.destination);
      outputAnalyserRef.current = analyser;
    }

    if (levelRafRef.current === null) {
      const freqData = new Uint8Array(outputAnalyserRef.current.frequencyBinCount);
      const tickLevel = () => {
        if (closedByUserRef.current || !openRef.current) {
          levelRafRef.current = null;
          return;
        }
        if (activeSourcesRef.current.size > 0 && outputAnalyserRef.current) {
          outputAnalyserRef.current.getByteFrequencyData(freqData);
          let sum = 0;
          for (let i = 0; i < freqData.length; i++) sum += freqData[i];
          const avg = sum / freqData.length / 255;
          setAudioLevel((prev) => prev * 0.55 + Math.min(1, avg * 2.2) * 0.45);
        }
        levelRafRef.current = requestAnimationFrame(tickLevel);
      };
      levelRafRef.current = requestAnimationFrame(tickLevel);
    }
  }, []);

  const ensureInputPipeline = useCallback(async (stream: MediaStream) => {
    const AudioCtxCtor = getAudioContextCtor();
    if (!AudioCtxCtor) return;

    if (!inputCtxRef.current || inputCtxRef.current.state === 'closed') {
      if (sharedUnlockedInputCtx && sharedUnlockedInputCtx.state !== 'closed') {
        inputCtxRef.current = sharedUnlockedInputCtx;
        sharedUnlockedInputCtx = null;
      } else {
        inputCtxRef.current = new AudioCtxCtor();
      }
      logLive(`Input AudioContext ready (native rate=${inputCtxRef.current.sampleRate}Hz)`);
    }

    const inputCtx = inputCtxRef.current;
    if (inputCtx.state === 'suspended') {
      await inputCtx.resume().catch(() => {});
    }

    if (!processorRef.current || !sourceNodeRef.current) {
      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(1024, 1, 1);
      const muteGain = inputCtx.createGain();
      muteGain.gain.value = 0;

      source.connect(processor);
      processor.connect(muteGain);
      muteGain.connect(inputCtx.destination);

      sourceNodeRef.current = source;
      processorRef.current = processor;
      pcmQueueRef.current = [];

      processor.onaudioprocess = (e) => {
        if (closedByUserRef.current || !openRef.current) return;
        const channel = e.inputBuffer.getChannelData(0);

        let sumSq = 0;
        for (let i = 0; i < channel.length; i++) {
          sumSq += channel[i] * channel[i];
        }
        const rms = Math.sqrt(sumSq / channel.length);
        const curVol = mutedRef.current ? 0 : Math.min(100, Math.round(rms * 280));
        setMicVolume(curVol);

        if (!mutedRef.current && activeSourcesRef.current.size === 0) {
          const scaled = Math.min(1, rms * 6.5);
          setAudioLevel((prev) => prev * 0.55 + scaled * 0.45);

          const nowMs = performance.now();
          if (rms >= SPEECH_RMS_THRESHOLD) {
            userSpeakingRef.current = true;
            lastSpeechAtRef.current = nowMs;
            awaitingReplyRef.current = false;
          } else if (
            userSpeakingRef.current &&
            nowMs - lastSpeechAtRef.current >= LOCAL_SILENCE_MARK_MS
          ) {
            userSpeakingRef.current = false;
            speechEndedAtRef.current = lastSpeechAtRef.current;
            awaitingReplyRef.current = true;
            logLive('Speech ended — waiting for first AI voice chunk...');
          }
        }

        if (mutedRef.current) return;
        const ws = wsRef.current;
        if (!ws || ws.readyState !== WebSocket.OPEN) return;

        // Resample to 16000 Hz PCM16 and flush exact 50ms (800-sample) chunks
        const pcmChunk = resampleToPcm16(channel, inputCtx.sampleRate, PCM_TARGET_RATE);
        const queue = pcmQueueRef.current;
        for (let i = 0; i < pcmChunk.length; i++) {
          queue.push(pcmChunk[i]);
        }

        while (queue.length >= PCM_CHUNK_SAMPLES) {
          const frame = Int16Array.from(queue.splice(0, PCM_CHUNK_SAMPLES));
          const base64 = pcm16ToBase64(frame);
          try {
            ws.send(JSON.stringify({ type: 'audio', data: base64 }));
            chunksSentRef.current += 1;
            setChunksSentCount(chunksSentRef.current);
          } catch {
            break;
          }
        }
      };
    }
  }, []);

  // Multi-stage Intel SST-friendly microphone acquisition (console diagnostics ONLY, never on screen)
  const acquireMicrophone = useCallback(
    async (forceFresh = false, quickBackgroundOnly = false): Promise<MediaStream | null> => {
      if (micAcquiringRef.current) return null;
      if (!forceFresh) {
        const existing = micStreamRef.current;
        if (existing && existing.getAudioTracks().some((t) => t.readyState === 'live')) {
          return existing;
        }
      }

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        logLiveError('Step 1 failed — navigator.mediaDevices.getUserMedia is unavailable');
        return null;
      }

      micAcquiringRef.current = true;
      try {
        stopInputPipeline();
        await new Promise((r) => setTimeout(r, 100));
        if (closedByUserRef.current || !openRef.current) return null;

        const handleSuccess = (stream: MediaStream, attemptLabel: string) => {
          micStreamRef.current = stream;
          const track = stream.getAudioTracks()[0];
          const label = track?.label || 'Default Microphone';
          const usedId = track?.getSettings?.().deviceId || '';
          if (usedId) saveWorkingMicDeviceId(usedId);
          logLive(`Step 1 OK via ${attemptLabel}: "${label}" (id=${usedId || 'default'})`);
          return stream;
        };

        const isPermissionDenied = (err: unknown) => {
          const { name } = formatMicErrorDetail(err);
          return name === 'NotAllowedError' || name === 'PermissionDeniedError';
        };

        const tryConstraints = async (
          constraints: MediaStreamConstraints,
          attemptLabel: string
        ): Promise<{ stream: MediaStream | null; error: unknown }> => {
          if (closedByUserRef.current || !openRef.current) {
            return { stream: null, error: null };
          }
          try {
            logLive(`Step 1 trying [${attemptLabel}]: ${JSON.stringify(constraints)}`);
            const stream = await navigator.mediaDevices.getUserMedia(constraints);
            return { stream: handleSuccess(stream, attemptLabel), error: null };
          } catch (err) {
            const { detail } = formatMicErrorDetail(err);
            logLiveError(`Step 1 failed [${attemptLabel}] — ${detail}`);
            return { stream: null, error: err };
          }
        };

        const savedId = readSavedMicDeviceId();
        if (savedId) {
          let res = await tryConstraints(
            { audio: { deviceId: savedId } },
            'saved-localStorage-mic:default'
          );
          if (res.stream) return res.stream;
          if (isPermissionDenied(res.error)) return null;

          res = await tryConstraints(
            { audio: { deviceId: savedId, ...MIC_CONSTRAINTS_RAW_OFF } },
            'saved-localStorage-mic:processing-off'
          );
          if (res.stream) return res.stream;
          if (isPermissionDenied(res.error)) return null;
        }

        // 1) Default mic, no deviceId: { audio: true }
        let attempt = await tryConstraints({ audio: true }, 'try-1:audio-true');
        if (attempt.stream) return attempt.stream;
        if (isPermissionDenied(attempt.error)) return null;

        // 2) Processing OFF (Intel SST compatibility)
        attempt = await tryConstraints(
          { audio: { ...MIC_CONSTRAINTS_RAW_OFF } },
          'try-2:processing-off'
        );
        if (attempt.stream) return attempt.stream;
        if (isPermissionDenied(attempt.error)) return null;

        if (!quickBackgroundOnly) {
          // 3) Stop old tracks, wait 500ms, retry (3 retries)
          for (let retry = 1; retry <= 3; retry++) {
            stopMicTracks(micStreamRef.current);
            micStreamRef.current = null;
            await new Promise((r) => setTimeout(r, 500));
            if (closedByUserRef.current || !openRef.current) return null;

            attempt = await tryConstraints(
              { audio: retry % 2 === 1 ? true : { ...MIC_CONSTRAINTS_RAW_OFF } },
              `retry-${retry}/3:${retry % 2 === 1 ? 'audio-true' : 'processing-off'}`
            );
            if (attempt.stream) return attempt.stream;
            if (isPermissionDenied(attempt.error)) return null;
          }

          // 4) Enumerate all microphones and try each deviceId cleanly
          if (navigator.mediaDevices.enumerateDevices) {
            const all = await navigator.mediaDevices.enumerateDevices().catch(() => []);
            const inputs = all.filter((d) => d.kind === 'audioinput');
            logLive(
              `Step 1 enumerateDevices found ${inputs.length} microphone(s):`,
              inputs.map((d, idx) => d.label || `Microphone ${idx + 1}`)
            );
            for (const dev of inputs) {
              if (!dev.deviceId || dev.deviceId === savedId) continue;
              attempt = await tryConstraints(
                { audio: { deviceId: dev.deviceId } },
                `device:${dev.label || dev.deviceId}:simple`
              );
              if (attempt.stream) return attempt.stream;
              if (isPermissionDenied(attempt.error)) return null;

              attempt = await tryConstraints(
                { audio: { deviceId: dev.deviceId, ...MIC_CONSTRAINTS_RAW_OFF } },
                `device:${dev.label || dev.deviceId}:processing-off`
              );
              if (attempt.stream) return attempt.stream;
              if (isPermissionDenied(attempt.error)) return null;
            }
          }
        }

        return null;
      } finally {
        micAcquiringRef.current = false;
      }
    },
    [stopInputPipeline, stopMicTracks]
  );

  const startSilentMicRetryLoop = useCallback(() => {
    stopMicRetryLoop();
    micRetryTimerRef.current = window.setInterval(() => {
      if (closedByUserRef.current || !openRef.current) {
        stopMicRetryLoop();
        return;
      }
      const existing = micStreamRef.current;
      if (existing && existing.getAudioTracks().some((t) => t.readyState === 'live')) {
        stopMicRetryLoop();
        return;
      }
      logLive('Silent 5s background mic retry...');
      void acquireMicrophone(false, true).then((stream) => {
        if (!stream || closedByUserRef.current || !openRef.current) return;
        stopMicRetryLoop();
        void ensureInputPipeline(stream).then(() => {
          if (wsReadyRef.current && activeSourcesRef.current.size === 0) {
            setStatus('listening');
          }
        });
      });
    }, MIC_BG_RETRY_INTERVAL_MS);
  }, [acquireMicrophone, ensureInputPipeline, stopMicRetryLoop]);

  const connectModelSocket = useCallback(
    (isPrewarm = false) => {
      const desiredModel = targetModelRef.current;
      teardownModelOnly(false);
      onActiveModelChangeRef.current?.(desiredModel, false);
      if (!isPrewarm) {
        setStatus('connecting');
      }

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/api/live-voice?model=${encodeURIComponent(desiredModel)}`;
      logLive(
        isPrewarm
          ? `Pre-connecting WebSocket in background (target: ${desiredModel}, no mic prompt)...`
          : `Step 2: Connecting WebSocket to ${wsUrl} (target model: ${desiredModel})...`
      );

      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl);
      } catch (err) {
        if (isPrewarm && !openRef.current) return;
        logLiveError('Step 2 WebSocket construct failed', err);
        return;
      }

      wsRef.current = ws;

      ws.onopen = () => {
        logLive(
          isPrewarm && !openRef.current
            ? 'Pre-connect WebSocket open, warming Live session...'
            : 'Step 2: Server WebSocket open, awaiting Live model handshake...'
        );
        stopKeepAlive();
        keepAliveTimerRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            try {
              ws.send(JSON.stringify({ type: 'ping' }));
            } catch {
              // ignore
            }
          }
        }, KEEPALIVE_INTERVAL_MS);
      };

      ws.onmessage = (event) => {
        if (closedByUserRef.current && openRef.current) return;
        let msg: {
          type?: string;
          model?: string;
          thinking?: 'off' | 'minimal';
          from?: string;
          to?: string;
          code?: string;
          reason?: string;
          data?: string;
          text?: string;
          message?: string;
          query?: string;
        } | null = null;
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'pong') return;

        if (msg.type === 'trying' && msg.model) {
          logLive(`Step 2: Trying Live model ${msg.model} (thinking=${msg.thinking || 'off'})...`);
          setActiveLiveModel(msg.model);
          onActiveModelChangeRef.current?.(msg.model, msg.model !== targetModelRef.current);
        } else if (msg.type === 'modelFallback' && msg.to) {
          logLive(
            `Step 2: Model ${msg.from} failed (${msg.code || ''} ${msg.reason || ''}). Falling back to ${msg.to} (thinking=minimal)...`
          );
          setActiveLiveModel(msg.to);
          onActiveModelChangeRef.current?.(msg.to, true);
        } else if (msg.type === 'ready') {
          const modelUsed = msg.model || targetModelRef.current;
          const thinkUsed = msg.thinking === 'minimal' ? 'minimal' : 'off';
          wsReadyRef.current = true;
          setIsConnected(true);
          setActiveLiveModel(modelUsed);
          setErrorMessage(null);
          logLive(`Step 2 OK: Connected to Live model ${modelUsed} (thinking=${thinkUsed})`);
          onActiveModelChangeRef.current?.(modelUsed, modelUsed !== targetModelRef.current);
          if (openRef.current) {
            setStatus((prev) => (prev === 'speaking' ? prev : 'listening'));
            triggerGreetingIfNeeded(ws);
            flushPendingTypedTurns(ws);

            if (greetingCheckTimerRef.current !== null) {
              window.clearTimeout(greetingCheckTimerRef.current);
            }
            greetingCheckTimerRef.current = window.setTimeout(() => {
              if (openRef.current && !closedByUserRef.current && audioReceivedCountRef.current === 0) {
                setAudioFailedMessage('Audio is not playing: no audio chunk received from the model.');
              }
            }, 7000);
          }
        } else if (msg.type === 'audio' && typeof msg.data === 'string') {
          scheduleAudioChunk(msg.data);
        } else if (msg.type === 'inputTranscript' && typeof msg.text === 'string') {
          if (openRef.current) appendTurnDelta('user', msg.text);
        } else if (msg.type === 'outputTranscript' && typeof msg.text === 'string') {
          if (openRef.current) appendTurnDelta('assistant', msg.text);
        } else if (msg.type === 'interrupted') {
          logLive('User interrupted AI — stopping playback immediately');
          stopAllPlayback();
          awaitingReplyRef.current = false;
          currentSpeakerRef.current = null;
          if (openRef.current) setStatus('listening');
        } else if (msg.type === 'turnComplete') {
          currentSpeakerRef.current = null;
        } else if (msg.type === 'searching') {
          logLive(`Live web search tool called: "${msg.query || ''}"`);
        } else if (msg.type === 'error') {
          wsReadyRef.current = false;
          setIsConnected(false);
          stopKeepAlive();
          const detail = `${msg.model ? `[${msg.model}] ` : ''}${msg.code ? `${msg.code}: ` : ''}${msg.message || 'Connection lost.'}`;
          setErrorMessage(detail);
          if (!openRef.current) {
            logLive(`Pre-connect idle failed (will connect on Voice press): ${detail}`);
            return;
          }
          logLiveError(`Step 2 failed — ${detail}`);
          stopAllPlayback();
        }
      };

      ws.onerror = () => {
        wsReadyRef.current = false;
        setIsConnected(false);
        stopKeepAlive();
        if (!openRef.current) {
          logLive('Pre-connect WebSocket unavailable (will retry when Voice is pressed)');
          return;
        }
        if (closedByUserRef.current) return;
        setErrorMessage('WebSocket connection error');
        logLiveError('Step 2 WebSocket error event');
        stopAllPlayback();
      };

      ws.onclose = (ev) => {
        wsReadyRef.current = false;
        setIsConnected(false);
        stopKeepAlive();
        if (wsRef.current === ws) wsRef.current = null;
        if (!openRef.current) {
          logLive(`Pre-connect socket closed (code=${ev.code})`);
          return;
        }
        if (closedByUserRef.current) return;
        if (ev.code !== 1000) {
          setErrorMessage(`Live session closed (${ev.code})`);
        }
        logLive(`Step 2 WebSocket closed (code=${ev.code}, reason=${ev.reason || 'none'})`);
      };
    },
    [
      appendTurnDelta,
      flushPendingTypedTurns,
      scheduleAudioChunk,
      stopAllPlayback,
      stopKeepAlive,
      teardownModelOnly,
      triggerGreetingIfNeeded,
    ]
  );

  const startFullSession = useCallback(async () => {
    closedByUserRef.current = false;
    greetedThisOpenRef.current = false;
    chunksSentRef.current = 0;
    modelRepliesRef.current = 0;
    audioReceivedCountRef.current = 0;
    setChunksSentCount(0);
    setModelRepliesCount(0);
    setMicVolume(0);
    setErrorMessage(null);
    setAudioFailedMessage(null);

    const existingWs = wsRef.current;
    const wsIsReady = Boolean(
      existingWs && existingWs.readyState === WebSocket.OPEN && wsReadyRef.current
    );
    const wsIsConnecting = Boolean(
      existingWs &&
        (existingWs.readyState === WebSocket.OPEN ||
          existingWs.readyState === WebSocket.CONNECTING) &&
        !wsReadyRef.current
    );

    setIsConnected(wsIsReady);
    setStatus(wsIsReady ? 'listening' : 'connecting');
    logLive(
      wsIsReady
        ? 'Starting Live Voice session (using pre-connected warm session!)'
        : 'Starting Live Voice session'
    );
    void requestWakeLock();

    // Always prepare 24kHz audio output BEFORE/INDEPENDENT OF microphone!
    await ensureOutputPipeline();
    if (closedByUserRef.current || !openRef.current) return;

    if (wsIsReady) {
      triggerGreetingIfNeeded(existingWs);
      flushPendingTypedTurns(existingWs);
    } else if (!wsIsConnecting) {
      connectModelSocket(false);
    }

    // Try acquiring microphone in parallel; never block UI or show error if it fails
    const stream = await acquireMicrophone(true, false);
    if (closedByUserRef.current || !openRef.current) return;

    if (stream) {
      try {
        await ensureInputPipeline(stream);
        if (wsReadyRef.current && activeSourcesRef.current.size === 0) {
          setStatus('listening');
        }
      } catch (err) {
        logLiveError('Input audio pipeline setup failed', err);
        startSilentMicRetryLoop();
      }
    } else {
      logLive('Microphone unavailable — continuing with text/speaker mode and retrying silently every 5s');
      startSilentMicRetryLoop();
    }
  }, [
    acquireMicrophone,
    connectModelSocket,
    ensureInputPipeline,
    ensureOutputPipeline,
    flushPendingTypedTurns,
    requestWakeLock,
    startSilentMicRetryLoop,
    triggerGreetingIfNeeded,
  ]);

  // Background pre-connect on app open (NO microphone prompt ever!)
  useEffect(() => {
    if (prewarmTimerRef.current !== null) {
      window.clearTimeout(prewarmTimerRef.current);
      prewarmTimerRef.current = null;
    }

    if (!open) {
      closedByUserRef.current = false;
      greetedThisOpenRef.current = false;
      pendingTypedRef.current = [];
      stopMicRetryLoop();
      if (levelRafRef.current !== null) {
        cancelAnimationFrame(levelRafRef.current);
        levelRafRef.current = null;
      }
      stopInputPipeline();
      stopAllPlayback();
      if (outputCtxRef.current) {
        void outputCtxRef.current.close().catch(() => {});
        outputCtxRef.current = null;
      }
      outputAnalyserRef.current = null;
      releaseWakeLock();
      setAudioLevel(0);

      const delayMs = wsRef.current ? 1500 : 400;
      prewarmTimerRef.current = window.setTimeout(() => {
        if (!openRef.current && (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED)) {
          connectModelSocket(true);
        }
      }, delayMs);
      return;
    }

    void startFullSession();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && !closedByUserRef.current && openRef.current) {
        void requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (prewarmTimerRef.current !== null) {
        window.clearTimeout(prewarmTimerRef.current);
        prewarmTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Final cleanup on unmount
  useEffect(() => {
    return () => {
      closedByUserRef.current = true;
      if (prewarmTimerRef.current !== null) {
        window.clearTimeout(prewarmTimerRef.current);
        prewarmTimerRef.current = null;
      }
      teardownAll(true);
      releaseWakeLock();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!open) return null;

  const handleEndCall = () => {
    logLive('User pressed End — stopping all tracks and closing session');
    closedByUserRef.current = true;
    const saved = turnsRef.current
      .map((t) => ({ ...t, text: t.text.trim() }))
      .filter((t) => t.text.length > 0);
    teardownAll(true);
    releaseWakeLock();
    setTurns([]);
    setTypedText('');
    onEnd(saved);
  };

  const handleSendTypedText = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = typedText.trim();
    if (!clean) return;
    setTypedText('');

    // Unlock/resume output speaker AudioContext on user gesture
    void ensureOutputPipeline();
    stopAllPlayback();
    currentSpeakerRef.current = null;
    appendTurnDelta('user', clean);
    currentSpeakerRef.current = null;
    speechEndedAtRef.current = performance.now();
    awaitingReplyRef.current = true;

    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && wsReadyRef.current) {
      try {
        ws.send(JSON.stringify({ type: 'text', text: clean }));
        logLive(`Sent typed text turn (${clean.length} chars)`);
        return;
      } catch (err) {
        logLiveError('Error sending typed text turn', err);
      }
    }

    pendingTypedRef.current.push(clean);
    if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
      connectModelSocket(false);
    }
  };

  const orbScale =
    status === 'speaking'
      ? 1.05 + audioLevel * 0.45
      : isConnected && !muted && micVolume > 0
        ? 1 + (micVolume / 100) * 0.45
        : 1;

  const statusLine = errorMessage
    ? errorMessage
    : !isConnected || status === 'connecting'
      ? 'Connecting...'
      : status === 'speaking'
        ? 'Speaking...'
        : muted
          ? 'Mic muted'
          : 'Listening...';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="XAVROX AI Live Voice"
      className="fixed inset-0 z-50 flex flex-col justify-between bg-gradient-to-b from-[#070a0f] via-[#0c121b] to-[#05070a] text-white"
    >
      {/* Top Header & Real-time Diagnostic Counters */}
      <div className="flex flex-col gap-2 px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-1">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#008982]/20 ring-1 ring-[#2DD4BF]/40">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  isConnected && status === 'listening' && !muted
                    ? 'bg-[#2DD4BF] animate-pulse'
                    : isConnected && status === 'speaking'
                      ? 'bg-emerald-400 animate-ping'
                      : 'bg-neutral-400'
                }`}
              />
            </span>
            <div>
              <p className="font-display text-sm font-semibold tracking-tight text-white">
                XAVROX AI
              </p>
              <p className="text-[11px] text-neutral-400">Live Voice</p>
            </div>
          </div>

          {/* Model name in small text */}
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 font-mono text-[11px] text-neutral-300">
              Model: {activeLiveModel}
            </span>
          </div>
        </div>

        {/* Top live session diagnostics */}
        <div className="mx-auto w-full max-w-xl">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-black/60 px-4 py-2 font-mono text-[11px] backdrop-blur-md shadow-lg sm:text-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-neutral-400">Connected:</span>
              <span className={isConnected ? 'font-bold text-emerald-400' : 'font-bold text-rose-400'}>
                {isConnected ? 'Yes' : 'No'}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-neutral-400">Mic level:</span>
              <span className={`font-bold tabular-nums ${micVolume > 5 ? 'text-[#2DD4BF]' : 'text-neutral-300'}`}>
                {micVolume}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-neutral-400">Chunks sent:</span>
              <span className="font-bold tabular-nums text-amber-300">
                {chunksSentCount}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-neutral-400">Replies received:</span>
              <span className="font-bold tabular-nums text-purple-300">
                {modelRepliesCount}
              </span>
            </div>
          </div>
        </div>

        {/* Red error line or audio failure alert */}
        {errorMessage && (
          <div
            role="alert"
            className="mx-auto w-full max-w-xl rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-1.5 text-center text-xs font-semibold text-rose-300"
          >
            Error: {errorMessage}
          </div>
        )}
        {audioFailedMessage && !errorMessage && (
          <div
            role="alert"
            className="mx-auto w-full max-w-xl rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-1.5 text-center text-xs font-semibold text-rose-300"
          >
            {audioFailedMessage}
          </div>
        )}
      </div>

      {/* Center Breathing Orb + One Small Status Line */}
      <div className="flex flex-1 min-h-0 flex-col items-center justify-center overflow-y-auto px-5 py-2">
        <div className="relative flex items-center justify-center">
          <div
            style={{
              transform: `scale(${orbScale * 1.18})`,
              opacity: status === 'speaking' ? 0.45 : isConnected && !muted && micVolume > 0 ? 0.38 : 0.14,
            }}
            className={`absolute h-40 w-40 rounded-full blur-3xl transition-transform duration-100 ease-out sm:h-52 sm:w-52 ${
              status === 'speaking' ? 'bg-[#2DD4BF]' : 'bg-[#008982]'
            }`}
          />
          <div
            style={{ transform: `scale(${orbScale * 1.06})` }}
            className={`absolute h-36 w-36 rounded-full border transition-transform duration-100 ease-out sm:h-44 sm:w-44 ${
              status === 'speaking'
                ? 'border-[#2DD4BF]/50'
                : isConnected && !muted && micVolume > 0
                  ? 'border-[#2DD4BF]/45'
                  : 'border-white/10'
            }`}
          />
          <div
            style={{ transform: `scale(${orbScale})` }}
            className={`relative flex h-28 w-28 items-center justify-center rounded-full shadow-2xl transition-transform duration-100 ease-out sm:h-36 sm:w-36 ${
              status === 'speaking'
                ? 'bg-gradient-to-br from-[#2DD4BF] via-[#008982] to-[#0a3f3c] shadow-[#2DD4BF]/35'
                : 'bg-gradient-to-br from-[#19a8a0] via-[#006f69] to-[#081c20] shadow-[#008982]/30'
            } ${status === 'connecting' || !isConnected ? 'animate-pulse' : ''}`}
          >
            <div className="h-20 w-20 rounded-full bg-white/10 backdrop-blur-sm sm:h-24 sm:w-24" />
          </div>
        </div>

        {/* Single clean status line under orb */}
        <p
          role="status"
          aria-live="polite"
          className={`mt-6 text-center text-sm font-medium tracking-wide ${
            errorMessage ? 'text-rose-400 font-semibold' : status === 'speaking' ? 'text-[#2DD4BF]' : 'text-neutral-200'
          }`}
        >
          {statusLine}
        </p>

        {/* Live Transcript / Captions */}
        {showCaptions && turns.length > 0 && (
          <div className="mt-5 w-full max-w-lg max-h-32 overflow-y-auto rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 backdrop-blur-md">
            <div className="space-y-2">
              {turns.slice(-6).map((turn, idx) => {
                const rtl = isRtlText(turn.text);
                return (
                  <div
                    key={`${turn.createdAt}-${idx}`}
                    className={`flex flex-col ${
                      turn.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <span className="mb-0.5 text-[10px] font-medium uppercase tracking-wider text-neutral-400">
                      {turn.role === 'user' ? 'You' : 'XAVROX AI'}
                    </span>
                    <p
                      dir={rtl ? 'rtl' : 'ltr'}
                      className={`max-w-[92%] text-sm leading-relaxed ${
                        turn.role === 'user' ? 'text-neutral-200' : 'text-[#7ef2e2]'
                      } ${rtl ? 'font-urdu text-right' : 'text-left'}`}
                    >
                      {turn.text}
                    </p>
                  </div>
                );
              })}
              <div ref={captionsEndRef} />
            </div>
          </div>
        )}
      </div>

      {/* Bottom Controls + Small Text Input ("Type a message") */}
      <div className="mx-auto flex w-full max-w-lg flex-col items-center gap-4 px-5 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {/* Mute, Captions, End */}
        <div className="flex items-center justify-center gap-6">
          <button
            type="button"
            onClick={() => setMuted((prev) => !prev)}
            aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
            className="flex flex-col items-center gap-1.5 transition-transform active:scale-95"
          >
            <span
              className={`flex h-15 w-15 items-center justify-center rounded-full border transition-colors ${
                muted
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
                  : 'border-white/15 bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              {muted ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
            </span>
            <span className="text-xs font-medium text-neutral-300">
              {muted ? 'Unmute' : 'Mute'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowCaptions((prev) => !prev)}
            aria-label={showCaptions ? 'Hide captions' : 'Show captions'}
            className="flex flex-col items-center gap-1.5 transition-transform active:scale-95"
          >
            <span
              className={`flex h-15 w-15 items-center justify-center rounded-full border transition-colors ${
                showCaptions
                  ? 'border-[#2DD4BF]/60 bg-[#008982]/25 text-[#2DD4BF]'
                  : 'border-white/15 bg-white/10 text-neutral-300 hover:bg-white/20'
              }`}
            >
              <Subtitles className="h-6 w-6" />
            </span>
            <span className="text-xs font-medium text-neutral-300">Captions</span>
          </button>

          <button
            type="button"
            onClick={handleEndCall}
            aria-label="End voice chat"
            className="flex flex-col items-center gap-1.5 transition-transform active:scale-95"
          >
            <span className="flex h-15 w-15 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg shadow-rose-600/30 transition-colors hover:bg-rose-500">
              <PhoneOff className="h-6 w-6" />
            </span>
            <span className="text-xs font-medium text-neutral-300">End</span>
          </button>
        </div>

        {/* Small text input at bottom: works even without mic */}
        <form
          onSubmit={handleSendTypedText}
          className="flex w-full items-center gap-2 rounded-full border border-white/15 bg-white/8 px-3 py-1.5 backdrop-blur-md focus-within:border-[#2DD4BF]/60"
        >
          <input
            type="text"
            value={typedText}
            onChange={(e) => setTypedText(e.target.value)}
            placeholder="Type a message..."
            aria-label="Type a message"
            dir="auto"
            className="min-w-0 flex-1 bg-transparent px-1.5 py-1 text-sm text-white placeholder:text-neutral-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!typedText.trim()}
            aria-label="Send message"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
              typedText.trim()
                ? 'bg-[#008982] text-white hover:bg-[#0ea098] active:scale-95'
                : 'cursor-not-allowed bg-white/10 text-neutral-500'
            }`}
          >
            <ArrowUp className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
