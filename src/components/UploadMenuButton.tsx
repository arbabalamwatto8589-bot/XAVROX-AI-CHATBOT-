import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  FileText,
  Image as ImageIcon,
  Paperclip,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import { ACCEPTED_FILE_EXTENSIONS, ACCEPTED_IMAGE_TYPES } from '../lib/uploads';

interface UploadMenuButtonProps {
  onSelectImages: (files: File[]) => void;
  onSelectFiles: (files: File[]) => void;
  onCapturePhoto: (file: File) => void;
  openUpward?: boolean;
  iconVariant?: 'plus' | 'paperclip';
  disabled?: boolean;
  hideFileUpload?: boolean;
  className?: string;
}

export function UploadMenuButton({
  onSelectImages,
  onSelectFiles,
  onCapturePhoto,
  openUpward = true,
  iconVariant = 'plus',
  disabled = false,
  hideFileUpload = false,
  className = '',
}: UploadMenuButtonProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');

  const containerRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraFallbackInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  };

  const startCamera = async (mode: 'environment' | 'user') => {
    stopCamera();
    setCameraError(null);
    setCameraReady(false);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live camera is unavailable here. Use the button below to take or choose a photo.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: mode } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraReady(true);
    } catch {
      setCameraError('Camera access was blocked or unavailable. Allow camera access or choose a photo below.');
    }
  };

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!cameraOpen) {
      stopCamera();
      return;
    }
    void startCamera(facingMode);
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraOpen, facingMode]);

  const handleSnapPhoto = () => {
    const video = videoRef.current;
    if (!video || !cameraReady) return;
    const width = video.videoWidth || 720;
    const height = video.videoHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (facingMode === 'user') {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, width, height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const photoFile = new File([blob], `photo-${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });
        onCapturePhoto(photoFile);
        setCameraOpen(false);
      },
      'image/jpeg',
      0.88
    );
  };

  const TriggerIcon = iconVariant === 'paperclip' ? Paperclip : Plus;

  return (
    <div ref={containerRef} className={`relative shrink-0 ${className}`}>
      {/* Hidden native inputs */}
      <input
        ref={imageInputRef}
        type="file"
        accept={ACCEPTED_IMAGE_TYPES}
        multiple
        className="hidden"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          if (files.length > 0) onSelectImages(files);
          e.target.value = '';
        }}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_FILE_EXTENSIONS}
        multiple
        className="hidden"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          if (files.length > 0) onSelectFiles(files);
          e.target.value = '';
        }}
      />
      <input
        ref={cameraFallbackInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            onCapturePhoto(file);
            setCameraOpen(false);
          }
          e.target.value = '';
        }}
      />

      {/* ChatGPT-style + / Paperclip Button */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-label="Upload image, file, or take photo"
        title="Upload"
        className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-all duration-200 focus-visible:outline-2 focus-visible:outline-[#0d9488] disabled:cursor-not-allowed disabled:opacity-50 ${
          menuOpen
            ? 'z-50 border-[#0d9488] bg-[#0d9488] text-white shadow-sm'
            : 'border-neutral-200 bg-white text-neutral-700 hover:border-[#0d9488]/50 hover:bg-neutral-50 hover:text-neutral-950 dark:border-white/10 dark:bg-[#182338] dark:text-slate-200'
        }`}
      >
        <TriggerIcon
          className={`h-4 w-4 transition-transform duration-200 ${
            menuOpen && iconVariant === 'plus' ? 'rotate-45' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {/* Popover Options Menu */}
      {menuOpen && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setMenuOpen(false)}
            className="animate-backdrop-fade fixed inset-0 z-40 bg-black/15 backdrop-blur-[3px] dark:bg-black/45"
          />
          <div
            role="menu"
            aria-label="Upload options"
            className={`animate-menu-enter absolute left-0 z-50 ${
              hideFileUpload ? 'w-44' : 'w-52'
            } overflow-hidden rounded-2xl border border-neutral-200 bg-white p-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.12)] dark:border-white/10 dark:bg-[#131c2e] ${
              openUpward ? 'bottom-full mb-2' : 'top-full mt-2'
            }`}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                imageInputRef.current?.click();
              }}
              className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-neutral-800 transition-colors hover:bg-neutral-100 hover:text-neutral-950 dark:text-slate-200"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0d9488]/10 text-[#0d9488]">
                <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span>Upload Image</span>
            </button>

            {!hideFileUpload && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  fileInputRef.current?.click();
                }}
                className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-neutral-800 transition-colors hover:bg-neutral-100 hover:text-neutral-950 dark:text-slate-200"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0d9488]/10 text-[#0d9488]">
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="truncate">Upload File</p>
                  <p className="text-[10px] font-normal text-neutral-400">
                    html, css, js, pdf, txt, docx
                  </p>
                </div>
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                setCameraOpen(true);
              }}
              className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-xs font-semibold text-neutral-800 transition-colors hover:bg-neutral-100 hover:text-neutral-950 dark:text-slate-200"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0d9488]/10 text-[#0d9488]">
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span>Take Photo</span>
            </button>
          </div>
        </>
      )}

      {/* In-App Live Camera Modal */}
      {cameraOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Take a photo"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setCameraOpen(false)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-3">
              <h2 className="font-display text-sm font-semibold text-neutral-950">Take Photo</h2>
              <button
                type="button"
                onClick={() => setCameraOpen(false)}
                aria-label="Close camera"
                className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative aspect-[4/3] w-full overflow-hidden bg-neutral-950">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className={`h-full w-full object-cover ${
                  facingMode === 'user' ? 'scale-x-[-1]' : ''
                }`}
              />
              {!cameraReady && !cameraError && (
                <div className="absolute inset-0 flex items-center justify-center text-xs text-white/80">
                  Starting camera…
                </div>
              )}
              {cameraError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-neutral-900/95 p-5 text-center">
                  <Camera className="h-8 w-8 text-white/60" />
                  <p className="text-xs leading-relaxed text-white/90">{cameraError}</p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => void startCamera(facingMode)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-white px-4 text-xs font-semibold text-neutral-950"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Retry Camera</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => cameraFallbackInputRef.current?.click()}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#008982] px-4 text-xs font-semibold text-white"
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      <span>Use Device Camera / Gallery</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 px-4 py-3">
              <button
                type="button"
                onClick={() =>
                  setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Flip</span>
              </button>

              <button
                type="button"
                disabled={!cameraReady}
                onClick={handleSnapPhoto}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-neutral-950 px-6 text-xs font-semibold text-white transition-colors hover:bg-[#008982] disabled:cursor-not-allowed disabled:bg-neutral-300"
              >
                <Camera className="h-4 w-4" />
                <span>Capture Photo</span>
              </button>

              <button
                type="button"
                onClick={() => cameraFallbackInputRef.current?.click()}
                className="inline-flex min-h-[38px] items-center rounded-full border border-neutral-200 bg-white px-3 text-xs font-medium text-neutral-600 hover:bg-neutral-50"
              >
                Gallery
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
