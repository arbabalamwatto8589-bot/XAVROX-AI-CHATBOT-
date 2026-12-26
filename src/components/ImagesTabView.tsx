import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  Loader2,
  RectangleHorizontal,
  RectangleVertical,
  RefreshCw,
  Share2,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BackgroundTask,
  ChatAttachment,
  ImageAspectRatio,
  SavedImage,
} from '../types/chat';
import { getTodayImageCount } from '../lib/imageLimit';
import { formatShortTime, isRtlText } from '../lib/text';
import { AttachmentStrip } from './AttachmentStrip';
import { UploadMenuButton } from './UploadMenuButton';

type ImageStyleId =
  | 'realistic'
  | 'anime'
  | '3d'
  | 'luxury'
  | 'logo'
  | 'cartoon'
  | 'cinematic';

interface ImageStyleOption {
  id: ImageStyleId;
  label: string;
}

const IMAGE_STYLES: ImageStyleOption[] = [
  { id: 'realistic', label: 'Realistic' },
  { id: 'anime', label: 'Anime' },
  { id: '3d', label: '3D' },
  { id: 'luxury', label: 'Luxury' },
  { id: 'logo', label: 'Logo' },
  { id: 'cartoon', label: 'Cartoon' },
  { id: 'cinematic', label: 'Cinematic' },
];

interface ImageSizeOption {
  id: ImageAspectRatio;
  label: string;
}

const IMAGE_SIZES: ImageSizeOption[] = [
  { id: '16:9', label: '16:9' },
  { id: '9:16', label: '9:16' },
  { id: '1:1', label: '1:1' },
];

interface StartImageTaskOptions {
  prompt: string;
  style: string;
  seed?: number;
  aspectRatio?: ImageAspectRatio;
  count?: 1 | 4;
  referenceImage?: string;
  referenceImages?: string[];
}

interface ImagesTabViewProps {
  savedImages: SavedImage[];
  activeImageTasks: BackgroundTask[];
  latestImageError?: string | null;
  latestImageDebugCode?: string | null;
  referenceAttachments: ChatAttachment[];
  onStartImageTask: (opts: StartImageTaskOptions) => void;
  onPauseTask: (taskId: string) => void;
  onResumeTask: (taskId: string) => void;
  onCancelTask: (taskId: string) => void;
  onSelectRefImages: (files: File[]) => void;
  onSelectRefFiles: (files: File[]) => void;
  onCaptureRefPhoto: (file: File) => void;
  onRemoveRefAttachment: (attachmentId: string) => void;
  onDeleteImage: (id: string) => void;
  onUpdateImage: (updated: SavedImage) => void;
  onSaveToLibrary?: (img: SavedImage) => void;
  savedLibraryUrls?: Set<string>;
  initialPrompt?: string;
  onConsumeInitialPrompt?: () => void;
  onClearImageError?: () => void;
}

function getPreviewAspectClass(ratio?: ImageAspectRatio): string {
  if (ratio === '9:16') return 'aspect-[9/16]';
  if (ratio === '16:9') return 'aspect-video';
  return 'aspect-square';
}

function getFileExtension(dataUrl: string): string {
  if (dataUrl.startsWith('data:image/png')) return 'png';
  if (dataUrl.startsWith('data:image/webp')) return 'webp';
  return 'jpg';
}

function buildImageFilename(img: SavedImage): string {
  const base = (img.prompt || img.title || 'xavrox-image')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const ext = getFileExtension(img.dataUrl);
  const varSuffix = img.variationIndex ? `-${img.variationIndex}` : '';
  return `${base || 'xavrox-image'}${varSuffix}.${ext}`;
}

async function triggerImageDownload(img: SavedImage) {
  const filename = buildImageFilename(img);
  try {
    const resp = await fetch(img.dataUrl);
    const blob = await resp.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  } catch {
    const link = document.createElement('a');
    link.href = img.dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}

function getShareHeading(): string {
  return 'Your image is ready! Here is your share link:';
}

interface ShareResponse {
  path?: string;
  sharePath?: string;
  id?: string;
  error?: string;
}

export function ImagesTabView({
  savedImages,
  activeImageTasks,
  latestImageError = null,
  latestImageDebugCode = null,
  referenceAttachments,
  onStartImageTask,
  onCancelTask,
  onSelectRefImages,
  onSelectRefFiles,
  onCaptureRefPhoto,
  onRemoveRefAttachment,
  onDeleteImage,
  onSaveToLibrary,
  savedLibraryUrls,
  initialPrompt,
  onConsumeInitialPrompt,
  onClearImageError,
}: ImagesTabViewProps) {
  const [prompt, setPrompt] = useState(() => initialPrompt || '');
  const [selectedStyle, setSelectedStyle] = useState<ImageStyleId>('realistic');
  const [aspectRatio, setAspectRatio] = useState<ImageAspectRatio>('16:9');
  const [imageCount] = useState<1 | 4>(1);
  const [featuredImage, setFeaturedImage] = useState<SavedImage | null>(
    () => savedImages[0] ?? null
  );
  const [lightboxImage, setLightboxImage] = useState<SavedImage | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [todayCount, setTodayCount] = useState<number>(() =>
    getTodayImageCount()
  );

  const [shareImage, setShareImage] = useState<SavedImage | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareLoading, setShareLoading] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState(false);

  const [topBoxDismissed, setTopBoxDismissed] = useState(false);
  const [dismissedBatchId, setDismissedBatchId] = useState<string | null>(null);
  const [imageToDelete, setImageToDelete] = useState<SavedImage | null>(null);
  const [isPromptExpanded, setIsPromptExpanded] = useState(false);

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const prevTopImageIdRef = useRef<string | null>(savedImages[0]?.id ?? null);

  useEffect(() => {
    setTodayCount(getTodayImageCount());
    const newest = savedImages[0] ?? null;
    if (newest && newest.id !== prevTopImageIdRef.current) {
      prevTopImageIdRef.current = newest.id;
      setFeaturedImage(newest);
      setTopBoxDismissed(false);
      setDismissedBatchId(null);
      setLocalError(null);
    } else if (!newest) {
      prevTopImageIdRef.current = null;
      setFeaturedImage(null);
    }
    if (featuredImage) {
      const updated = savedImages.find((img) => img.id === featuredImage.id);
      if (!updated) {
        setFeaturedImage(newest);
      } else if (updated !== featuredImage) {
        setFeaturedImage(updated);
      }
    }
    if (lightboxImage) {
      const updated = savedImages.find((img) => img.id === lightboxImage.id);
      if (!updated) {
        setLightboxImage(null);
      } else if (updated !== lightboxImage) {
        setLightboxImage(updated);
      }
    }
  }, [featuredImage, lightboxImage, savedImages]);

  useEffect(() => {
    if (initialPrompt) {
      setPrompt(initialPrompt);
      onConsumeInitialPrompt?.();
      window.requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  }, [initialPrompt, onConsumeInitialPrompt]);

  useEffect(() => {
    if (activeImageTasks.length > 0) {
      setLocalError(null);
      onClearImageError?.();
    }
  }, [activeImageTasks.length, onClearImageError]);

  const activeTask = activeImageTasks[0] ?? null;
  const isGenerating = activeImageTasks.length > 0;
  const displayedError = localError || (isGenerating ? null : latestImageError);

  useEffect(() => {
    if (!displayedError) return;
    const timer = window.setTimeout(() => {
      setLocalError(null);
      onClearImageError?.();
    }, 10000);
    return () => window.clearTimeout(timer);
  }, [displayedError, onClearImageError]);

  // Group active batch OR latest completed 4-image batch together for the 2x2 grid
  const activeBatchId = useMemo(() => {
    const taskWithBatch = activeImageTasks.find(
      (t) => t.resumePayload?.kind === 'image' && t.resumePayload.batchId
    );
    return taskWithBatch?.resumePayload?.kind === 'image'
      ? taskWithBatch.resumePayload.batchId ?? null
      : null;
  }, [activeImageTasks]);

  const currentBatchId = activeBatchId || featuredImage?.batchId || null;

  const batchCompletedImages = useMemo(() => {
    if (!currentBatchId) return [];
    return savedImages
      .filter((img) => img.batchId === currentBatchId)
      .sort((a, b) => (a.variationIndex ?? 0) - (b.variationIndex ?? 0));
  }, [currentBatchId, savedImages]);

  const batchRunningTasks = useMemo(() => {
    if (!activeBatchId) return [];
    return activeImageTasks
      .filter(
        (t) =>
          t.resumePayload?.kind === 'image' &&
          t.resumePayload.batchId === activeBatchId
      )
      .sort((a, b) => {
        const ai = a.resumePayload?.kind === 'image' ? a.resumePayload.variationIndex ?? 0 : 0;
        const bi = b.resumePayload?.kind === 'image' ? b.resumePayload.variationIndex ?? 0 : 0;
        return ai - bi;
      });
  }, [activeBatchId, activeImageTasks]);

  const showBatchGrid =
    !topBoxDismissed &&
    dismissedBatchId !== currentBatchId &&
    (batchRunningTasks.length > 1 ||
      (batchCompletedImages.length > 1 && activeImageTasks.length === 0) ||
      (activeBatchId !== null && batchCompletedImages.length + batchRunningTasks.length > 1));

  const showFeaturedImage = !topBoxDismissed && Boolean(featuredImage) && !showBatchGrid;

  const handleDismissTopBox = () => {
    setTopBoxDismissed(true);
    setFeaturedImage(null);
    if (currentBatchId) {
      setDismissedBatchId(currentBatchId);
    }
  };

  const handleSelectFromGallery = (img: SavedImage) => {
    setTopBoxDismissed(false);
    setDismissedBatchId(null);
    setFeaturedImage(img);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleCopyPrompt = async (img: SavedImage) => {
    const text = img.prompt || img.title;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(img.id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === img.id ? null : current));
      }, 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const dispatchImageTask = (
    rawPrompt: string,
    style: ImageStyleId,
    options?: {
      variationSeed?: number;
      ratio?: ImageAspectRatio;
      count?: 1 | 4;
      referenceImage?: string;
      referenceImages?: string[];
    }
  ) => {
    setTodayCount(getTodayImageCount());

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setLocalError('Please check your internet connection and try again.');
      return;
    }

    const cleaned = rawPrompt.trim();
    const collectedRefs: string[] =
      options?.referenceImages && options.referenceImages.length > 0
        ? options.referenceImages.slice(0, 4)
        : options?.referenceImage
          ? [options.referenceImage]
          : referenceAttachments
              .filter((a) => a.kind === 'image' && a.status === 'ready' && Boolean(a.dataUrl))
              .map((a) => a.dataUrl as string)
              .slice(0, 4);

    const effectivePrompt =
      cleaned ||
      (collectedRefs.length >= 2
        ? 'Combine these uploaded photos realistically into one scene while keeping the exact same face and clothes'
        : collectedRefs.length === 1
          ? `Transform this photo into ${style} style while keeping the exact same face and person unchanged`
          : '');

    if (effectivePrompt.length < 2) return;

    setTopBoxDismissed(false);
    setDismissedBatchId(null);
    setLocalError(null);
    onStartImageTask({
      prompt: effectivePrompt,
      style,
      seed: options?.variationSeed,
      aspectRatio: options?.ratio ?? aspectRatio,
      count: options?.count ?? imageCount,
      referenceImage: collectedRefs[0],
      referenceImages: collectedRefs.length > 0 ? collectedRefs : undefined,
    });
  };

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    dispatchImageTask(prompt, selectedStyle, {
      ratio: aspectRatio,
      count: imageCount,
    });
  };

  const handleRegenerate = (img: SavedImage, countOverride?: 1 | 4) => {
    const varPrompt = (img.prompt || img.title).trim();
    const matchedStyle =
      IMAGE_STYLES.find((s) => s.id === img.style)?.id ?? selectedStyle;
    const matchedRatio: ImageAspectRatio = img.aspectRatio ?? aspectRatio;
    const newSeed = Math.floor(Math.random() * 9_999_999);
    const refs =
      img.originalImages && img.originalImages.length > 0
        ? img.originalImages
        : img.originalImage
          ? [img.originalImage]
          : undefined;
    setTopBoxDismissed(false);
    setDismissedBatchId(null);
    setPrompt(varPrompt);
    setSelectedStyle(matchedStyle);
    setAspectRatio(matchedRatio);
    setLightboxImage(null);
    dispatchImageTask(varPrompt, matchedStyle, {
      variationSeed: newSeed,
      ratio: matchedRatio,
      count: countOverride ?? (img.batchId ? 4 : 1),
      referenceImage: refs?.[0],
      referenceImages: refs,
    });
  };

  const handleOpenShare = async (img: SavedImage) => {
    setShareImage(img);
    setShareCopied(false);
    setShareError(null);

    if (img.sharePath) {
      setShareUrl(`${window.location.origin}${img.sharePath}`);
      setShareLoading(false);
      return;
    }

    setShareUrl(null);
    setShareLoading(true);
    try {
      const resp = await fetch('/api/images/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dataUrl: img.dataUrl,
          prompt: img.prompt || img.title,
          style: img.style || 'realistic',
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as ShareResponse;
      const path = data.sharePath || data.path;
      if (resp.ok && path) {
        setShareUrl(`${window.location.origin}${path}`);
      } else {
        setShareError(data.error || 'Could not create a share link for this image.');
      }
    } catch {
      setShareError('Please check your internet connection and try again.');
    } finally {
      setShareLoading(false);
    }
  };

  const handleCopyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const hasReadyRef = referenceAttachments.some((a) => a.status === 'ready');
  const isReadingRef = referenceAttachments.some((a) => a.status === 'reading');
  const canSubmit =
    (prompt.trim().length >= 2 || hasReadyRef) && !isReadingRef && !isGenerating;
  const whatsappText =
    shareImage && shareUrl
      ? `${getShareHeading()}\n${shareUrl}`
      : '';

  // Combine 4 slots for 2x2 grid (2 on top, 2 on bottom)
  const batchSlots = useMemo(() => {
    if (!showBatchGrid) return [];
    const items: Array<
      | { kind: 'image'; key: string; img: SavedImage }
      | { kind: 'task'; key: string; task: BackgroundTask }
    > = [];
    for (const img of batchCompletedImages) {
      items.push({ kind: 'image', key: `img-${img.id}`, img });
    }
    for (const task of batchRunningTasks) {
      items.push({ kind: 'task', key: `task-${task.id}`, task });
    }
    return items.slice(0, 4);
  }, [batchCompletedImages, batchRunningTasks, showBatchGrid]);

  const batchHeaderImage = batchCompletedImages[0] ?? null;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-2.5 pb-6 pt-1">
      {/* 1. Top: Main image display box (single image) */}
      <section className="relative overflow-hidden rounded-3xl border border-neutral-200 bg-white shadow-[0_8px_30px_rgba(0,0,0,0.05)]">
        {/* Round X Dismiss Button (Closes from top box without deleting from storage or gallery) */}
        {(showBatchGrid || (showFeaturedImage && !isGenerating)) && (
          <button
            type="button"
            onClick={handleDismissTopBox}
            aria-label="Dismiss from top box"
            title="Dismiss from top box"
            className="absolute top-3 right-3 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-neutral-900/80 text-white shadow-md backdrop-blur-xs transition-transform hover:scale-105 hover:bg-neutral-950 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#008982]"
          >
            <X className="h-4 w-4" />
          </button>
        )}

        {showBatchGrid ? (
          <div className="space-y-4 p-3 sm:p-4">
            {(batchHeaderImage?.originalImages?.length || batchHeaderImage?.originalImage) && (
              <div className="flex items-center gap-3 rounded-2xl border border-neutral-200 bg-neutral-50 p-2.5">
                <div className="flex shrink-0 items-center gap-1.5">
                  {(batchHeaderImage.originalImages && batchHeaderImage.originalImages.length > 0
                    ? batchHeaderImage.originalImages
                    : [batchHeaderImage.originalImage!]
                  ).map((src, idx) => (
                    <img
                      key={idx}
                      src={src}
                      alt={`Original Photo ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="h-14 w-14 shrink-0 rounded-xl object-cover border border-neutral-200 bg-white"
                    />
                  ))}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-neutral-900">
                    {batchHeaderImage.originalImages && batchHeaderImage.originalImages.length > 1
                      ? `Original Photos (${batchHeaderImage.originalImages.length})`
                      : 'Original Photo'}
                  </p>
                  <p className="text-[11px] text-neutral-500">
                    4 Generated Images ({batchHeaderImage.style} · {batchHeaderImage.aspectRatio})
                  </p>
                </div>
              </div>
            )}

            {/* 2 Up, 2 Down Grid */}
            <div className="grid grid-cols-2 gap-3">
              {batchSlots.map((slot) => {
                if (slot.kind === 'task') {
                  const taskRatio =
                    slot.task.resumePayload?.kind === 'image'
                      ? slot.task.resumePayload.aspectRatio
                      : aspectRatio;
                  const taskProgress = Math.min(94, Math.max(18, Math.round(slot.task.progress || 35)));
                  return (
                    <div
                      key={slot.key}
                      className={`animate-shimmer flex flex-col items-center justify-center rounded-2xl border border-[#0d9488]/25 p-3 text-center ${getPreviewAspectClass(
                        taskRatio
                      )}`}
                    >
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0d9488]/12 text-[#0d9488]">
                        <ImageIcon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <p className="mt-2 text-xs font-semibold text-neutral-800 dark:text-slate-200">
                        Creating your image...
                      </p>
                      <div className="mt-2 h-1.5 w-24 overflow-hidden rounded-full bg-neutral-200 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-[#0d9488] transition-all duration-700 ease-out"
                          style={{ width: `${taskProgress}%` }}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => onCancelTask(slot.task.id)}
                        className="mt-2.5 inline-flex items-center gap-1 rounded-full border border-neutral-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-neutral-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <X className="h-3 w-3" />
                        <span>Cancel</span>
                      </button>
                    </div>
                  );
                }

                const img = slot.img;
                return (
                  <div
                    key={slot.key}
                    className="animate-image-reveal overflow-hidden rounded-2xl border border-neutral-200 bg-white"
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxImage(img)}
                      className={`block w-full overflow-hidden bg-neutral-100 ${getPreviewAspectClass(
                        img.aspectRatio
                      )}`}
                    >
                      <img
                        src={img.dataUrl}
                        alt={img.prompt || img.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </button>
                    <div className="flex items-center justify-between gap-2 border-t border-neutral-100 p-2">
                      <div className="min-w-0">
                        <span className="block truncate text-[10px] font-medium text-neutral-500 capitalize">
                          {img.style} · {img.aspectRatio}
                        </span>
                        {img.model && (
                          <span className="font-mono-code block truncate text-[10px] text-[#008982]">
                            Model: {img.model}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void triggerImageDownload(img)}
                        className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-full bg-neutral-950 px-3 text-[11px] font-semibold text-white transition-colors hover:bg-[#008982]"
                      >
                        <Download className="h-3 w-3" />
                        <span>Download</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {batchHeaderImage && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-3">
                <p
                  dir={isRtlText(batchHeaderImage.prompt || '') ? 'rtl' : 'ltr'}
                  className="min-w-0 flex-1 truncate text-xs text-neutral-600"
                >
                  “{batchHeaderImage.prompt || batchHeaderImage.title}”
                </p>
                <button
                  type="button"
                  onClick={() => handleRegenerate(batchHeaderImage, 4)}
                  disabled={isGenerating}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-4 text-xs font-semibold text-neutral-900 hover:border-[#008982] disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Create Again</span>
                </button>
              </div>
            )}
          </div>
        ) : isGenerating && activeTask ? (
          <div className="animate-shimmer flex min-h-[300px] flex-col items-center justify-center px-6 py-12 text-center sm:min-h-[360px]">
            <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#0d9488]/12 text-[#0d9488]">
              <ImageIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="text-base font-semibold text-neutral-800 dark:text-slate-100">
              Creating your image...
            </p>
            <p className="mt-1 max-w-md truncate text-xs text-neutral-500 dark:text-slate-400">
              {activeTask.title}
            </p>
            <div className="mt-4 h-2 w-full max-w-[220px] overflow-hidden rounded-full bg-neutral-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-[#0d9488] transition-all duration-700 ease-out"
                style={{ width: `${Math.min(94, Math.max(18, Math.round(activeTask.progress || 35)))}%` }}
              />
            </div>
            <button
              type="button"
              onClick={() => onCancelTask(activeTask.id)}
              className="mt-5 inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-4 text-xs font-semibold text-neutral-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 active:scale-95"
            >
              <X className="h-3.5 w-3.5" />
              <span>Stop</span>
            </button>
          </div>
        ) : showFeaturedImage && featuredImage ? (
          <div>
            {(featuredImage.originalImages?.length || featuredImage.originalImage) ? (
              (() => {
                const origList =
                  featuredImage.originalImages && featuredImage.originalImages.length > 0
                    ? featuredImage.originalImages
                    : [featuredImage.originalImage!];
                return (
                  <div className="grid grid-cols-1 gap-3 bg-neutral-100 p-3 sm:grid-cols-2 sm:p-4">
                    <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
                      <div className="border-b border-neutral-100 px-3 py-1.5 text-center text-xs font-semibold text-neutral-600">
                        {origList.length > 1 ? `Original Photos (${origList.length})` : 'Original Photo'}
                      </div>
                      {origList.length > 1 ? (
                        <div className="grid grid-cols-2 gap-1.5 bg-neutral-50 p-2">
                          {origList.map((src, idx) => (
                            <img
                              key={idx}
                              src={src}
                              alt={`Original Photo ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="aspect-square w-full rounded-xl bg-white object-cover border border-neutral-200"
                            />
                          ))}
                        </div>
                      ) : (
                        <img
                          src={origList[0]}
                          alt="Original Photo"
                          referrerPolicy="no-referrer"
                          className="aspect-square w-full bg-neutral-50 object-contain"
                        />
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setLightboxImage(featuredImage)}
                      aria-label="Open generated photo full size"
                      className="animate-image-reveal overflow-hidden rounded-2xl border border-[#008982]/40 bg-white text-left"
                    >
                      <div className="border-b border-neutral-100 px-3 py-1.5 text-center text-xs font-semibold text-[#008982]">
                        Generated Photo
                      </div>
                      <img
                        src={featuredImage.dataUrl}
                        alt="Generated Photo"
                        referrerPolicy="no-referrer"
                        className={`w-full bg-neutral-50 object-contain ${getPreviewAspectClass(
                          featuredImage.aspectRatio
                        )}`}
                      />
                    </button>
                  </div>
                );
              })()
            ) : (
              <button
                type="button"
                onClick={() => setLightboxImage(featuredImage)}
                aria-label="Open full size preview"
                className="animate-image-reveal flex w-full justify-center bg-neutral-100 p-3"
              >
                <div
                  className={`w-full overflow-hidden rounded-2xl bg-neutral-200/40 ${
                    featuredImage.aspectRatio === '9:16'
                      ? 'max-w-[320px]'
                      : featuredImage.aspectRatio === '16:9'
                        ? 'max-w-full'
                        : 'max-w-[460px]'
                  } ${getPreviewAspectClass(featuredImage.aspectRatio)}`}
                >
                  <img
                    src={featuredImage.dataUrl}
                    alt={featuredImage.prompt || featuredImage.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
              </button>
            )}

            <div className="space-y-4 border-t border-neutral-100 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <p
                    dir={
                      isRtlText(featuredImage.prompt || featuredImage.title)
                        ? 'rtl'
                        : 'ltr'
                    }
                    className="text-xs text-neutral-600"
                  >
                    “{featuredImage.prompt || featuredImage.title}”
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  {featuredImage.model && (
                    <span className="font-mono-code rounded-full border border-[#008982]/30 bg-[#008982]/8 px-2.5 py-1 text-[11px] font-medium text-[#008982]">
                      Model: {featuredImage.model}
                    </span>
                  )}
                  {featuredImage.style && (
                    <span className="rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-[11px] font-semibold text-neutral-700 capitalize">
                      {featuredImage.style}
                    </span>
                  )}
                  {featuredImage.aspectRatio && (
                    <span className="rounded-full border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-500">
                      {featuredImage.aspectRatio}
                    </span>
                  )}
                </div>
              </div>

              <div
                className={`grid grid-cols-2 gap-2 ${
                  onSaveToLibrary ? 'sm:grid-cols-5' : 'sm:grid-cols-4'
                }`}
              >
                <button
                  type="button"
                  onClick={() => void triggerImageDownload(featuredImage)}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full bg-neutral-950 px-4 text-xs font-semibold text-white transition-all duration-150 hover:bg-[#008982] active:scale-95"
                >
                  <Download className="h-4 w-4" />
                  <span>Download</span>
                </button>

                {onSaveToLibrary && (() => {
                  const isLibSaved = Boolean(savedLibraryUrls?.has(featuredImage.dataUrl));
                  return (
                    <button
                      type="button"
                      onClick={() => onSaveToLibrary(featuredImage)}
                      className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-all duration-150 active:scale-95 ${
                        isLibSaved
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-neutral-200 bg-white text-neutral-900 hover:border-[#008982] hover:bg-neutral-50'
                      }`}
                    >
                      {isLibSaved ? (
                        <BookmarkCheck className="h-4 w-4 shrink-0" />
                      ) : (
                        <BookmarkPlus className="h-4 w-4 shrink-0" />
                      )}
                      <span>{isLibSaved ? 'Saved' : 'Save to Library'}</span>
                    </button>
                  );
                })()}

                <button
                  type="button"
                  onClick={() => handleRegenerate(featuredImage, 1)}
                  disabled={isGenerating}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-neutral-200 bg-white px-4 text-xs font-semibold text-neutral-900 transition-all duration-150 hover:border-[#008982] hover:bg-neutral-50 active:scale-95 disabled:opacity-50"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>Create Again</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleOpenShare(featuredImage)}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-[#008982]/40 bg-[#008982]/8 px-3 text-xs font-semibold text-[#008982] transition-all duration-150 hover:bg-[#008982] hover:text-white active:scale-95"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>Share</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyPrompt(featuredImage)}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3 text-xs font-semibold text-neutral-800 transition-all duration-150 hover:bg-neutral-50 active:scale-95"
                >
                  {copiedId === featuredImage.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex min-h-[210px] flex-col items-center justify-center bg-neutral-50/70 px-6 py-8 text-center sm:min-h-[280px]">
            <div className="mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-neutral-200 bg-white text-[#008982] shadow-xs">
              <ImageIcon className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="font-display text-base font-semibold text-neutral-700 sm:text-xl">
              Describe your image...
            </p>
          </div>
        )}
      </section>

      {/* FRIENDLY ERROR + SMALL GREY DEBUG CODE */}
      {displayedError && (
        <div
          role="status"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-center"
        >
          <p className="text-xs font-medium text-rose-800">{displayedError}</p>
          {!localError && latestImageDebugCode && (
            <p className="mt-0.5 font-mono text-[10px] text-neutral-500">
              {latestImageDebugCode}
            </p>
          )}
        </div>
      )}

      {/* COMPOSER BOX (+ left, Send Arrow right, Thumbnail + X above) */}
      <form onSubmit={handleSubmit}>
        <div className="rounded-3xl border border-neutral-200 bg-white p-2.5 shadow-[0_6px_28px_rgba(0,0,0,0.05)] transition-all focus-within:border-[#008982] focus-within:shadow-[0_6px_28px_rgba(0,137,130,0.12)]">
          {referenceAttachments.length > 0 && (
            <AttachmentStrip
              attachments={referenceAttachments}
              onRemove={onRemoveRefAttachment}
              variant="composer"
              className="px-2 pt-1 pb-2"
            />
          )}

          <div className="flex items-end gap-2">
            <UploadMenuButton
              onSelectImages={onSelectRefImages}
              onSelectFiles={onSelectRefFiles}
              onCapturePhoto={onCaptureRefPhoto}
              openUpward={true}
              iconVariant="plus"
              hideFileUpload={true}
              disabled={isGenerating}
              className="mb-0.5 ml-0.5"
            />

            <textarea
              ref={inputRef}
              rows={2}
              dir="auto"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Describe the image..."
              aria-label="Describe the image..."
              className="max-h-36 min-h-[48px] w-full flex-1 resize-none bg-transparent px-1 py-2 text-left text-sm text-neutral-950 placeholder:text-neutral-400 focus:outline-none sm:text-[15px]"
            />

            <button
              type="submit"
              disabled={!canSubmit}
              aria-label="Generate image"
              title="Send"
              className={`mb-0.5 mr-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-all duration-200 ${
                canSubmit
                  ? 'animate-send-pulse bg-[#0d9488] text-white shadow-sm shadow-[#0d9488]/25 hover:bg-[#0f766e]'
                  : 'cursor-not-allowed bg-neutral-200 text-neutral-400 dark:bg-slate-800 dark:text-slate-500'
              }`}
            >
              {isGenerating ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <ArrowUp className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </form>

      {/* 3, 4, 5. CONTROLS BELOW TEXT BOX: Filters -> Size -> Count + Daily Limit */}
      <section aria-label="Image controls" className="space-y-2 pt-0.5">
        {/* 3. Style filters below text box */}
        <div
          role="radiogroup"
          aria-label="Filter style"
          className="flex flex-wrap items-center justify-center gap-1.5"
        >
          {IMAGE_STYLES.map((style) => {
            const active = selectedStyle === style.id;
            return (
              <button
                key={style.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setSelectedStyle(style.id)}
                className={`min-h-[30px] rounded-full border px-3 text-[11px] font-semibold transition-all ${
                  active
                    ? 'border-[#0d9488] bg-[#0d9488] text-white shadow-xs ring-2 ring-[#0d9488]/20'
                    : 'border-neutral-200 bg-white text-neutral-700 hover:border-[#0d9488]/60 hover:bg-neutral-50 hover:text-neutral-950'
                }`}
              >
                {style.label}
              </button>
            );
          })}
        </div>

        {/* 4. Aspect ratio buttons below filters */}
        <div className="flex justify-center">
          <div
            role="radiogroup"
            aria-label="Image size"
            className="inline-flex flex-wrap items-center justify-center gap-1 rounded-full border border-neutral-200 bg-neutral-50 p-0.5"
          >
            {IMAGE_SIZES.map((size) => {
              const active = aspectRatio === size.id;
              return (
                <button
                  key={size.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setAspectRatio(size.id)}
                  className={`inline-flex min-h-[30px] items-center gap-1 rounded-full px-3 text-[11px] font-semibold transition-all ${
                    active
                      ? 'bg-[#0d9488] text-white shadow-xs'
                      : 'text-neutral-600 hover:bg-white hover:text-neutral-950'
                  }`}
                >
                  {size.id === '1:1' ? (
                    <Square className="h-3 w-3" aria-hidden="true" />
                  ) : size.id === '9:16' ? (
                    <RectangleVertical className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <RectangleHorizontal className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>{size.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 5. Active Free Model & Today Count */}
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <span className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-[#0d9488]/30 bg-[#0d9488]/10 px-3 text-[11px] font-semibold text-[#0f766e] dark:text-[#2dd4bf]">
            <LayoutGrid className="h-3 w-3" aria-hidden="true" />
            <span>Agnes Image 2.5 (2K)</span>
          </span>

          <span className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-neutral-200 bg-white px-2.5 text-[11px] font-medium text-neutral-600">
            <Sparkles className="h-3 w-3 text-[#0d9488]" aria-hidden="true" />
            <span>Today: {todayCount}</span>
          </span>
        </div>
      </section>

      {/* YOUR IMAGES GALLERY (Listed below 1 Image / 4 Images buttons) */}
      {savedImages.length > 0 && (
        <section className="space-y-3 pt-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-display text-sm font-semibold tracking-tight text-neutral-900">
              Your Images
            </h2>
            <span className="text-xs text-neutral-400">
              {savedImages.length} {savedImages.length === 1 ? 'image' : 'images'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {savedImages.map((img) => (
              <div
                key={img.id}
                className={`group overflow-hidden rounded-2xl border bg-white transition-all hover:shadow-md ${
                  showFeaturedImage && featuredImage?.id === img.id
                    ? 'border-[#008982] ring-2 ring-[#008982]/30'
                    : 'border-neutral-200 hover:border-[#008982]/50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectFromGallery(img)}
                  title="Click to view in top box"
                  className="relative block aspect-square w-full overflow-hidden bg-neutral-100 text-left cursor-pointer"
                >
                  <img
                    src={img.dataUrl}
                    alt={img.prompt || img.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  {img.originalImage && (
                    <span className="absolute top-2 left-2 rounded-full bg-neutral-950/75 px-2 py-0.5 text-[9px] font-semibold text-white">
                      Edited
                    </span>
                  )}
                </button>
                <div className="flex items-center justify-between gap-2 p-2.5">
                  <button
                    type="button"
                    onClick={() => handleSelectFromGallery(img)}
                    title="Click to view in top box"
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p className="truncate text-xs font-medium text-neutral-900 group-hover:text-[#008982]">
                      {img.prompt || img.title}
                    </p>
                    <p className="truncate text-[11px] text-neutral-400">
                      {img.style ? `${img.style} · ` : ''}
                      {formatShortTime(img.createdAt)}
                    </p>
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void triggerImageDownload(img)}
                      aria-label={`Download ${img.title}`}
                      title="Download"
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950 active:scale-95"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setImageToDelete(img)}
                      aria-label={`Delete ${img.title}`}
                      title="Delete"
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-neutral-400 hover:bg-rose-50 hover:text-rose-600 active:scale-95"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* LIGHTBOX */}
      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxImage.prompt || lightboxImage.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-xs sm:p-6"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-neutral-100 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p
                  dir={
                    isRtlText(lightboxImage.prompt || lightboxImage.title)
                      ? 'rtl'
                      : 'ltr'
                  }
                  className="truncate text-sm font-semibold text-neutral-950"
                >
                  {lightboxImage.prompt || lightboxImage.title}
                </p>
                <p className="text-[11px] text-neutral-400">
                  {lightboxImage.style ? `${lightboxImage.style} · ` : ''}
                  {lightboxImage.aspectRatio ?? '1:1'} ·{' '}
                  {formatShortTime(lightboxImage.createdAt)}
                  {lightboxImage.model ? ` · Model: ${lightboxImage.model}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label="Close preview"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-1 flex-col items-center justify-center overflow-auto bg-neutral-100 p-4">
              {(lightboxImage.originalImages?.length || lightboxImage.originalImage) ? (
                (() => {
                  const origList =
                    lightboxImage.originalImages && lightboxImage.originalImages.length > 0
                      ? lightboxImage.originalImages
                      : [lightboxImage.originalImage!];
                  return (
                    <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
                        <div className="border-b border-neutral-100 px-3 py-1.5 text-center text-xs font-semibold text-neutral-600">
                          {origList.length > 1 ? `Original Photos (${origList.length})` : 'Original Photo'}
                        </div>
                        {origList.length > 1 ? (
                          <div className="grid grid-cols-2 gap-1.5 p-2">
                            {origList.map((src, idx) => (
                              <img
                                key={idx}
                                src={src}
                                alt={`Original Photo ${idx + 1}`}
                                referrerPolicy="no-referrer"
                                className="aspect-square w-full rounded-xl object-cover border border-neutral-200"
                              />
                            ))}
                          </div>
                        ) : (
                          <img
                            src={origList[0]}
                            alt="Original Photo"
                            referrerPolicy="no-referrer"
                            className="max-h-[48vh] w-full object-contain"
                          />
                        )}
                      </div>
                      <div className="overflow-hidden rounded-2xl border border-[#008982]/40 bg-white">
                        <div className="border-b border-neutral-100 px-3 py-1.5 text-center text-xs font-semibold text-[#008982]">
                          Generated Photo
                        </div>
                        <img
                          src={lightboxImage.dataUrl}
                          alt="Generated Photo"
                          referrerPolicy="no-referrer"
                          className="max-h-[48vh] w-full object-contain"
                        />
                      </div>
                    </div>
                  );
                })()
              ) : (
                <img
                  src={lightboxImage.dataUrl}
                  alt={lightboxImage.prompt || lightboxImage.title}
                  referrerPolicy="no-referrer"
                  className="max-h-[60vh] rounded-2xl object-contain shadow-sm"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 px-4 py-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void triggerImageDownload(lightboxImage)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-neutral-950 px-4 text-xs font-semibold text-white hover:bg-[#008982]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </button>
                {onSaveToLibrary && (() => {
                  const isLibSaved = Boolean(savedLibraryUrls?.has(lightboxImage.dataUrl));
                  return (
                    <button
                      type="button"
                      onClick={() => onSaveToLibrary(lightboxImage)}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition-colors ${
                        isLibSaved
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-neutral-200 bg-white text-neutral-800 hover:border-[#008982] hover:bg-neutral-50'
                      }`}
                    >
                      {isLibSaved ? (
                        <BookmarkCheck className="h-3.5 w-3.5" />
                      ) : (
                        <BookmarkPlus className="h-3.5 w-3.5" />
                      )}
                      <span>{isLibSaved ? 'Saved' : 'Save to Library'}</span>
                    </button>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => handleRegenerate(lightboxImage, 1)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-4 text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Create Again</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setImageToDelete(lightboxImage);
                  setLightboxImage(null);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3.5 text-xs font-semibold text-rose-600 hover:bg-rose-600 hover:text-white"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM DELETE MODAL ("Delete this image?") */}
      {imageToDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Delete this image?"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setImageToDelete(null)}
        >
          <div
            className="w-full max-w-sm overflow-hidden rounded-3xl border border-neutral-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                <Trash2 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-neutral-950">
                  Delete this image?
                </h3>
                <p className="mt-0.5 text-xs text-neutral-500">
                  This image will be permanently removed from your gallery.
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setImageToDelete(null)}
                className="min-h-[38px] rounded-full border border-neutral-200 bg-white px-4 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 active:scale-95"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = imageToDelete.id;
                  setImageToDelete(null);
                  if (featuredImage?.id === id) {
                    setFeaturedImage(null);
                  }
                  if (lightboxImage?.id === id) {
                    setLightboxImage(null);
                  }
                  onDeleteImage(id);
                }}
                className="min-h-[38px] rounded-full bg-rose-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-rose-700 active:scale-95"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SHARE MODAL */}
      {shareImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share image link"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setShareImage(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-neutral-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-neutral-950">
                  Share Image
                </h2>
                <p className="mt-1 text-xs text-neutral-600">
                  {getShareHeading()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShareImage(null)}
                aria-label="Close share dialog"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {shareLoading ? (
              <div className="mt-4 rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-5 text-center text-xs text-neutral-500">
                Creating share link…
              </div>
            ) : shareError ? (
              <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                {shareError}
              </div>
            ) : shareUrl ? (
              <div className="mt-4 flex items-center gap-2 rounded-2xl border border-neutral-200 bg-neutral-50 px-3 py-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  aria-label="Share link"
                  onFocus={(e) => e.currentTarget.select()}
                  className="font-mono-code min-w-0 flex-1 bg-transparent text-xs text-neutral-800 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyShareUrl()}
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl bg-neutral-950 px-3 text-xs font-semibold text-white hover:bg-[#008982]"
                >
                  {shareCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
              </div>
            ) : null}

            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {shareUrl && (
                <>
                  <a
                    href={shareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3 text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open Tab</span>
                  </a>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(whatsappText)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-600 hover:text-white"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>WhatsApp</span>
                  </a>
                </>
              )}
              <button
                type="button"
                onClick={() => void triggerImageDownload(shareImage)}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3 text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
