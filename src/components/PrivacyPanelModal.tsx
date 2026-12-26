import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  Loader2,
  Lock,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { XavroxLogo } from './XavroxLogo';

interface ModeHealthResult {
  id: string;
  label: string;
  ok: boolean;
  reason: string;
  debugCode?: string;
}

interface PrivacyPanelModalProps {
  open: boolean;
  onClose: () => void;
  onDeleteAllData: () => void;
}

export function PrivacyPanelModal({
  open,
  onClose,
  onDeleteAllData,
}: PrivacyPanelModalProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [checkingModes, setCheckingModes] = useState(false);
  const [modeResults, setModeResults] = useState<ModeHealthResult[] | null>(null);

  if (!open) return null;

  const handleCheckAllModes = async () => {
    setCheckingModes(true);
    setModeResults([]);
    const browserChecks: ModeHealthResult[] = [];

    try {
      const testKey = '__xavrox_check__';
      window.localStorage.setItem(testKey, '1');
      window.localStorage.removeItem(testKey);
      browserChecks.push({
        id: 'local_storage',
        label: 'Projects / Canvas / Memory / Library (localStorage)',
        ok: true,
        reason: 'Browser storage is working properly.',
      });
    } catch {
      browserChecks.push({
        id: 'local_storage',
        label: 'Projects / Canvas / Memory / Library (localStorage)',
        ok: false,
        reason: 'Browser storage is blocked or full.',
        debugCode: 'Code: storage_error',
      });
    }

    const hasWebAudio = Boolean(
      typeof window !== 'undefined' &&
        (window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext)
    );
    browserChecks.push({
      id: 'music_beat',
      label: 'Music Gen (Free Web Audio Beat Player)',
      ok: hasWebAudio,
      reason: hasWebAudio
        ? 'Free drum beat player is ready.'
        : 'Web Audio is not supported in this browser.',
    });

    const hasSpeech =
      typeof window !== 'undefined' && 'speechSynthesis' in window;
    browserChecks.push({
      id: 'browser_tts',
      label: 'Voice Gen Browser Fallback (speechSynthesis)',
      ok: hasSpeech,
      reason: hasSpeech
        ? 'Free browser voice fallback is ready.'
        : 'speechSynthesis is not available in this browser.',
    });

    try {
      const resp = await fetch('/api/health/modes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        checks?: ModeHealthResult[];
        error?: string;
      };
      if (resp.ok && Array.isArray(data.checks)) {
        setModeResults([...data.checks, ...browserChecks]);
      } else {
        setModeResults([
          {
            id: 'server',
            label: 'Server Mode Check',
            ok: false,
            reason: data.error || 'No response from server health check.',
            debugCode: `Code: ${resp.status} health_error`,
          },
          ...browserChecks,
        ]);
      }
    } catch {
      setModeResults([
        {
          id: 'server',
          label: 'Server Mode Check',
          ok: false,
          reason: 'Internet or server connection issue.',
          debugCode: 'Code: network_error',
        },
        ...browserChecks,
      ]);
    } finally {
      setCheckingModes(false);
    }
  };

  const handleDownloadData = () => {
    const exported: Record<string, unknown> = {};
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (!key) continue;
        const raw = window.localStorage.getItem(key);
        if (raw === null) continue;
        try {
          exported[key] = JSON.parse(raw);
        } catch {
          exported[key] = raw;
        }
      }
    } catch {
      // ignore storage errors
    }

    const blob = new Blob([JSON.stringify(exported, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `xavrox-my-data-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Data Security & Privacy"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setConfirmDelete(false);
          onClose();
        }
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-neutral-200 bg-white text-neutral-950 shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-neutral-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#008982]/10 text-[#008982]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-base font-semibold text-neutral-950">
                Data Security & Privacy
              </h2>
              <p className="text-xs text-neutral-500">
                Your data stays only on your phone or computer
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmDelete(false);
              onClose();
            }}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950"
            aria-label="Close privacy panel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body in simple English */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm">
          {/* About */}
          <div className="flex items-center gap-3 rounded-2xl border border-[#0d9488]/25 bg-neutral-50 px-4 py-3 dark:border-white/10 dark:bg-[#131c2e]">
            <XavroxLogo size={48} className="shrink-0" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-wider text-[#0d9488] uppercase">
                About
              </p>
              <p className="text-xs font-semibold text-neutral-950 dark:text-slate-100">
                XAVROX AI, Built by Mr. Arbab, Version 1.0
              </p>
            </div>
          </div>

          {/* Check All Modes */}
          <div className="rounded-2xl border border-[#008982]/30 bg-[#008982]/5 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-neutral-900">
                <Activity className="h-4 w-4 text-[#008982]" />
                <span>Free Modes Connection Check</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleCheckAllModes()}
              disabled={checkingModes}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#008982] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#006B65] disabled:opacity-60"
            >
              {checkingModes ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Checking...</span>
                </>
              ) : (
                <>
                  <Activity className="h-4 w-4" />
                  <span>Check All Modes</span>
                </>
              )}
            </button>

            {modeResults && modeResults.length > 0 && (
              <ul className="space-y-1.5 pt-1">
                {modeResults.map((res) => (
                  <li
                    key={res.id}
                    className="flex items-start gap-2 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs"
                  >
                    {res.ok ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-neutral-900">{res.label}</p>
                      <p className="text-[11px] text-neutral-600">{res.reason}</p>
                      {res.debugCode && (
                        <p className="mt-0.5 font-mono text-[10px] text-neutral-400">
                          {res.debugCode}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-neutral-900">
              <Database className="h-4 w-4 text-[#008982]" />
              <span>What data is saved?</span>
            </div>
            <p className="text-xs leading-relaxed text-neutral-600">
              All of this data is saved only inside this browser (localStorage and IndexedDB), not in any external database:
            </p>
            <ul className="list-disc pl-5 text-xs leading-relaxed text-neutral-700 space-y-1">
              <li>Chats (your previous conversations)</li>
              <li>Memory (facts you asked to remember)</li>
              <li>Canvas (saved notes & drafts)</li>
              <li>Projects (saved apps and websites)</li>
              <li>Library (images, videos, websites, apps, games, presentations, 3D models, reports, and saved chats)</li>
              <li>Reminders, to-do list, and automations</li>
            </ul>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-emerald-950">
              <Lock className="h-4 w-4 text-emerald-700" />
              <span>API Key Protection</span>
            </div>
            <p className="text-xs leading-relaxed text-emerald-900">
              API keys are stored securely on the server only and are never shown in your browser. Your passwords and private keys are never saved here.
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={handleDownloadData}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-neutral-200 bg-white px-4 text-sm font-semibold text-neutral-900 transition-colors hover:border-[#008982] hover:bg-neutral-50"
            >
              <Download className="h-4 w-4 text-[#008982]" />
              <span>Download My Data</span>
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-100"
              >
                <Trash2 className="h-4 w-4" />
                <span>Delete All Data</span>
              </button>
            ) : (
              <div className="rounded-2xl border border-rose-300 bg-rose-50 p-3.5 space-y-2.5">
                <div className="flex items-start gap-2 text-xs text-rose-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>
                    Are you sure you want to permanently delete all saved data (chats, memory, canvas, projects, library, reminders, and automations)?
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="flex-1 rounded-xl border border-neutral-200 bg-white py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-100"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDelete(false);
                      onDeleteAllData();
                      onClose();
                    }}
                    className="flex-1 rounded-xl bg-rose-600 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    Yes, delete all
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
