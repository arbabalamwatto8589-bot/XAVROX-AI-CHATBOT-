import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Box,
  Compass,
  Download,
  Pause,
  Play,
  X,
} from 'lucide-react';
import type { Scene3DData } from '../types/chat';
import { build3DSceneViewerHtml } from '../lib/scene3d';

interface Model3DPreviewModalProps {
  open: boolean;
  scene: Scene3DData | null;
  title: string;
  isSaved?: boolean;
  onClose: () => void;
  onSaveToLibrary?: () => void;
}

export function Model3DPreviewModal({
  open,
  scene,
  title,
  isSaved = false,
  onClose,
  onSaveToLibrary,
}: Model3DPreviewModalProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [snapshotBusy, setSnapshotBusy] = useState(false);

  const displayTitle = scene?.title || title || '3D Model Preview';

  const viewerHtml = useMemo(() => {
    if (!open || !scene) return '';
    return build3DSceneViewerHtml(scene);
  }, [open, scene]);

  useEffect(() => {
    if (open) {
      setAutoRotate(true);
      setSnapshotBusy(false);
    }
  }, [open, scene]);

  useEffect(() => {
    if (!open) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const handleMessage = (event: MessageEvent) => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'xavrox-3d-rotate' && typeof msg.autoRotate === 'boolean') {
        setAutoRotate(msg.autoRotate);
      } else if (msg.type === 'xavrox-3d-ready' && typeof msg.autoRotate === 'boolean') {
        setAutoRotate(msg.autoRotate);
      } else if (msg.type === 'xavrox-3d-snapshot' && typeof msg.dataUrl === 'string') {
        setSnapshotBusy(false);
        const slug =
          (displayTitle || 'xavrox-3d-model')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 40) || 'xavrox-3d-model';
        const link = document.createElement('a');
        link.href = msg.dataUrl;
        link.download = `${slug}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [open, displayTitle]);

  if (!open || !scene || !viewerHtml) return null;

  const postCommand = (cmd: 'toggle-rotate' | 'reset-view' | 'snapshot') => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    if (cmd === 'toggle-rotate') {
      const next = !autoRotate;
      setAutoRotate(next);
      win.postMessage({ type: 'xavrox-3d-cmd', cmd, value: next }, '*');
      return;
    }
    if (cmd === 'snapshot') {
      setSnapshotBusy(true);
      window.setTimeout(() => setSnapshotBusy(false), 3000);
    }
    win.postMessage({ type: 'xavrox-3d-cmd', cmd }, '*');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`3D Model Preview: ${displayTitle}`}
      className="fixed inset-0 z-50 flex flex-col bg-neutral-950 text-white"
    >
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-neutral-900 px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#008982]/25 text-[#2DD4BF]">
            <Box className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{displayTitle}</p>
            <p className="text-[11px] text-neutral-400">
              {scene.objects.length} shapes · Drag or pinch to explore
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => postCommand('toggle-rotate')}
            className={`flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors ${
              autoRotate
                ? 'border-[#008982]/50 bg-[#008982]/25 text-[#2DD4BF] hover:bg-[#008982]/35'
                : 'border-white/15 bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            {autoRotate ? (
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Auto Rotate: {autoRotate ? 'On' : 'Off'}</span>
          </button>

          <button
            type="button"
            onClick={() => postCommand('reset-view')}
            className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20"
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset View</span>
          </button>

          <button
            type="button"
            onClick={() => postCommand('snapshot')}
            disabled={snapshotBusy}
            className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20 disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{snapshotBusy ? 'Saving PNG...' : 'Download'}</span>
          </button>

          {onSaveToLibrary && (
            <button
              type="button"
              onClick={onSaveToLibrary}
              className={`flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                isSaved
                  ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-300'
                  : 'border-[#008982]/50 bg-[#008982]/25 text-[#2DD4BF] hover:bg-[#008982]/35'
              }`}
            >
              {isSaved ? (
                <>
                  <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Saved</span>
                </>
              ) : (
                <>
                  <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save to Library</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[36px] items-center gap-1.5 rounded-xl bg-rose-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-rose-500"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            <span>Close</span>
          </button>
        </div>
      </div>

      <div className="relative min-h-0 flex-1 bg-neutral-950">
        <iframe
          ref={iframeRef}
          title={displayTitle}
          srcDoc={viewerHtml}
          sandbox="allow-scripts"
          className="h-full w-full border-0 bg-neutral-950"
        />
      </div>

      <div className="shrink-0 border-t border-white/10 bg-neutral-900 px-4 py-2 text-center text-xs font-medium text-amber-300">
        This is a 3D preview, not an actual 3D model file.
      </div>
    </div>
  );
}
