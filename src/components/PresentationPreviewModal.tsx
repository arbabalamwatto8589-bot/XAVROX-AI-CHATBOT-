import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookmarkCheck,
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Minimize2,
  Presentation,
  RefreshCw,
  X,
} from 'lucide-react';
import type { PresentationTheme, SlideItem } from '../types/chat';

interface PresentationPreviewModalProps {
  open: boolean;
  slides: SlideItem[];
  title: string;
  theme?: PresentationTheme;
  hideCredit?: boolean;
  isSaved?: boolean;
  isRegenerating?: boolean;
  onSaveToLibrary?: () => void;
  onRegenerate?: () => void;
  onClose: () => void;
}

interface ThemePalette {
  stageBg: string;
  cardClass: string;
  eyebrowClass: string;
  titleClass: string;
  bulletClass: string;
  dotClass: string;
  hintClass: string;
  progressFill: string;
  printBg: string;
  printCardBg: string;
  printText: string;
  printAccent: string;
  printBullet: string;
  printBorder: string;
}

const THEME_PALETTES: Record<PresentationTheme, ThemePalette> = {
  dark: {
    stageBg: 'bg-neutral-950',
    cardClass:
      'bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 border border-slate-700/80 text-white',
    eyebrowClass: 'text-teal-300',
    titleClass: 'text-white',
    bulletClass: 'text-slate-100',
    dotClass: 'bg-teal-400',
    hintClass: 'text-slate-400 border-slate-700/80 bg-slate-800/70',
    progressFill: 'bg-teal-400',
    printBg: '#0f172a',
    printCardBg: 'linear-gradient(145deg, #0f172a 0%, #1e293b 100%)',
    printText: '#f8fafc',
    printAccent: '#2dd4bf',
    printBullet: '#e2e8f0',
    printBorder: '1px solid #334155',
  },
  light: {
    stageBg: 'bg-neutral-200/90',
    cardClass: 'bg-white border border-neutral-200 text-neutral-950',
    eyebrowClass: 'text-[#008982]',
    titleClass: 'text-neutral-950',
    bulletClass: 'text-neutral-800',
    dotClass: 'bg-[#008982]',
    hintClass: 'text-neutral-500 border-neutral-200 bg-neutral-50',
    progressFill: 'bg-[#008982]',
    printBg: '#f8fafc',
    printCardBg: 'linear-gradient(145deg, #ffffff 0%, #f8fafc 100%)',
    printText: '#0f172a',
    printAccent: '#008982',
    printBullet: '#1e293b',
    printBorder: '1px solid #cbd5e1',
  },
  blue: {
    stageBg: 'bg-[#07152b]',
    cardClass:
      'bg-gradient-to-br from-[#0e2752] via-[#133369] to-[#1a4387] border border-sky-400/25 text-white',
    eyebrowClass: 'text-sky-300',
    titleClass: 'text-white',
    bulletClass: 'text-sky-50',
    dotClass: 'bg-sky-400',
    hintClass: 'text-sky-200 border-sky-400/25 bg-sky-950/50',
    progressFill: 'bg-sky-400',
    printBg: '#0c2348',
    printCardBg: 'linear-gradient(145deg, #0e2752 0%, #1a4387 100%)',
    printText: '#f8fafc',
    printAccent: '#38bdf8',
    printBullet: '#e0f2fe',
    printBorder: '1px solid rgba(56, 189, 248, 0.35)',
  },
  green: {
    stageBg: 'bg-[#041f18]',
    cardClass:
      'bg-gradient-to-br from-[#073025] via-[#0b4233] to-[#115743] border border-emerald-400/25 text-white',
    eyebrowClass: 'text-emerald-300',
    titleClass: 'text-white',
    bulletClass: 'text-emerald-50',
    dotClass: 'bg-emerald-400',
    hintClass: 'text-emerald-200 border-emerald-400/25 bg-emerald-950/50',
    progressFill: 'bg-emerald-400',
    printBg: '#062c22',
    printCardBg: 'linear-gradient(145deg, #073025 0%, #115743 100%)',
    printText: '#f8fafc',
    printAccent: '#34d399',
    printBullet: '#ecfdf5',
    printBorder: '1px solid rgba(52, 211, 153, 0.35)',
  },
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildPresentationHtml(
  title: string,
  slides: SlideItem[],
  theme: PresentationTheme = 'dark',
  hideCredit = false
): string {
  const palette = THEME_PALETTES[theme] || THEME_PALETTES.dark;
  const safeTitle = escapeHtml(title || 'XAVROX Presentation');
  const slidesJson = JSON.stringify(slides).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${safeTitle}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: system-ui, -apple-system, sans-serif; background: ${palette.printBg}; color: ${palette.printText}; min-height: 100vh; display: flex; flex-direction: column; }
  header { padding: 14px 20px; background: rgba(15,23,42,0.85); color: #f8fafc; border-bottom: 1px solid rgba(255,255,255,0.12); display: flex; justify-content: space-between; align-items: center; }
  header h1 { font-size: 16px; font-weight: 600; }
  .counter { font-size: 13px; color: #cbd5e1; font-variant-numeric: tabular-nums; }
  main { flex: 1; display: flex; align-items: center; justify-content: center; padding: 24px; }
  .slide { width: 100%; max-width: 860px; min-height: 420px; background: ${palette.printCardBg}; color: ${palette.printText}; border: ${palette.printBorder}; border-radius: 20px; padding: 48px 40px 28px; box-shadow: 0 25px 60px rgba(0,0,0,0.35); display: flex; flex-direction: column; justify-content: center; }
  .emoji { font-size: 46px; line-height: 1; margin-bottom: 14px; }
  .slide h2 { font-size: clamp(24px, 4vw, 38px); color: ${palette.printText}; margin-bottom: 24px; line-height: 1.2; }
  .slide ul { list-style: none; display: flex; flex-direction: column; gap: 14px; }
  .slide li { font-size: clamp(16px, 2.2vw, 22px); line-height: 1.5; padding-left: 26px; position: relative; color: ${palette.printBullet}; }
  .slide li::before { content: ""; position: absolute; left: 0; top: 0.55em; width: 10px; height: 10px; border-radius: 999px; background: ${palette.printAccent}; }
  .credit { margin-top: auto; padding-top: 22px; font-size: 11px; opacity: 0.65; text-align: right; color: ${palette.printText}; }
  footer { padding: 16px 20px; background: rgba(15,23,42,0.85); border-top: 1px solid rgba(255,255,255,0.12); display: flex; justify-content: center; gap: 12px; }
  button { padding: 10px 22px; border-radius: 999px; border: 1px solid #475569; background: #0f172a; color: #f8fafc; font-size: 14px; font-weight: 600; cursor: pointer; }
  button:hover:not(:disabled) { background: #0d9488; border-color: #0d9488; }
  button:disabled { opacity: 0.4; cursor: not-allowed; }
  @media (max-width: 600px) { .slide { padding: 28px 22px 20px; min-height: 320px; } }
</style>
</head>
<body>
  <header>
    <h1>${safeTitle}</h1>
    <span class="counter" id="counter"></span>
  </header>
  <main>
    <div class="slide">
      <div class="emoji" id="emoji"></div>
      <h2 id="title"></h2>
      <ul id="bullets"></ul>
      ${hideCredit ? '' : '<div class="credit">Made with XAVROX AI by Mr. Arbab</div>'}
    </div>
  </main>
  <footer>
    <button id="prev">Previous</button>
    <button id="next">Next</button>
  </footer>
<script>
  const slides = ${slidesJson};
  let idx = 0;
  const emojiEl = document.getElementById('emoji');
  const titleEl = document.getElementById('title');
  const bulletsEl = document.getElementById('bullets');
  const counterEl = document.getElementById('counter');
  const prevBtn = document.getElementById('prev');
  const nextBtn = document.getElementById('next');
  function render() {
    const s = slides[idx] || { title: '', bullets: [], emoji: '' };
    emojiEl.textContent = s.emoji || '';
    emojiEl.style.display = s.emoji ? 'block' : 'none';
    titleEl.textContent = s.title || '';
    bulletsEl.innerHTML = '';
    (s.bullets || []).forEach(b => {
      const li = document.createElement('li');
      li.textContent = b;
      bulletsEl.appendChild(li);
    });
    counterEl.textContent = (idx + 1) + '/' + slides.length;
    prevBtn.disabled = idx === 0;
    nextBtn.disabled = idx >= slides.length - 1;
  }
  prevBtn.onclick = () => { if (idx > 0) { idx--; render(); } };
  nextBtn.onclick = () => { if (idx < slides.length - 1) { idx++; render(); } };
  document.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') prevBtn.click();
    if (e.key === 'ArrowRight') nextBtn.click();
  });
  render();
</script>
</body>
</html>`;
}

export function PresentationPreviewModal({
  open,
  slides,
  title,
  theme = 'dark',
  hideCredit = false,
  isSaved = false,
  isRegenerating = false,
  onSaveToLibrary,
  onRegenerate,
  onClose,
}: PresentationPreviewModalProps) {
  const [index, setIndex] = useState(0);
  const [revealedBullets, setRevealedBullets] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const justSwipedRef = useRef(false);

  useEffect(() => {
    if (open) {
      setIndex(0);
      setRevealedBullets(0);
    }
  }, [open, slides]);

  useEffect(() => {
    setRevealedBullets(0);
  }, [index]);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        onClose();
      }
      if (e.key === 'ArrowLeft') {
        setIndex((i) => Math.max(0, i - 1));
      }
      if (e.key === 'ArrowRight') {
        setIndex((i) => Math.min(slides.length - 1, i + 1));
      }
      if (e.key === 'ArrowDown' || e.key === ' ') {
        const currentSlide = slides[Math.min(index, slides.length - 1)];
        const total = currentSlide?.bullets?.length ?? 0;
        setRevealedBullets((c) => (c < total ? c + 1 : c));
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, slides, index, onClose]);

  if (!open || slides.length === 0) return null;

  const safeIndex = Math.min(index, slides.length - 1);
  const current = slides[safeIndex];
  const palette = THEME_PALETTES[theme] || THEME_PALETTES.dark;
  const totalBullets = current.bullets.length;
  const shownCount = Math.min(revealedBullets, totalBullets);
  const progressPct = Math.round(((safeIndex + 1) / slides.length) * 100);

  const goPrevious = () => {
    setIndex((i) => Math.max(0, i - 1));
  };

  const goNext = () => {
    setIndex((i) => Math.min(slides.length - 1, i + 1));
  };

  const handleSlideTap = () => {
    if (justSwipedRef.current) return;
    if (shownCount < totalBullets) {
      setRevealedBullets((c) => Math.min(totalBullets, c + 1));
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.changedTouches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      justSwipedRef.current = true;
      window.setTimeout(() => {
        justSwipedRef.current = false;
      }, 260);
      if (dx < 0) {
        goNext();
      } else {
        goPrevious();
      }
    }
  };

  const handleToggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Keep full-viewport modal active if fullscreen API is blocked
    }
  };

  const handleDownloadPdf = () => {
    window.print();
  };

  const printPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <div className="xavrox-print-deck" aria-hidden="true">
            {slides.map((slide, idx) => (
              <section
                key={idx}
                className="xavrox-print-slide"
                style={{
                  background: palette.printCardBg,
                  color: palette.printText,
                  border: palette.printBorder,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '18px',
                    fontSize: '13px',
                    fontWeight: 600,
                    color: palette.printAccent,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                  }}
                >
                  <span>{title || 'Presentation'}</span>
                  <span>
                    {idx + 1}/{slides.length}
                  </span>
                </div>
                {slide.emoji && (
                  <div style={{ fontSize: '48px', lineHeight: 1, marginBottom: '14px' }}>
                    {slide.emoji}
                  </div>
                )}
                <h2
                  style={{
                    fontSize: '32px',
                    fontWeight: 700,
                    lineHeight: 1.2,
                    color: palette.printText,
                    marginBottom: '24px',
                  }}
                >
                  {slide.title}
                </h2>
                <ul
                  style={{
                    listStyle: 'none',
                    margin: 0,
                    padding: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '14px',
                  }}
                >
                  {slide.bullets.map((bullet, bIdx) => (
                    <li
                      key={bIdx}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '12px',
                        fontSize: '19px',
                        lineHeight: 1.5,
                        color: palette.printBullet,
                      }}
                    >
                      <span
                        style={{
                          width: '10px',
                          height: '10px',
                          borderRadius: '999px',
                          background: palette.printAccent,
                          marginTop: '10px',
                          flexShrink: 0,
                        }}
                      />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
                {!hideCredit && (
                  <div
                    style={{
                      marginTop: 'auto',
                      paddingTop: '24px',
                      fontSize: '11px',
                      opacity: 0.65,
                      color: palette.printText,
                      textAlign: 'right',
                    }}
                  >
                    Made with XAVROX AI by Mr. Arbab
                  </div>
                )}
              </section>
            ))}
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <div
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Presentation Preview: ${title}`}
        className={`fixed inset-0 z-50 flex flex-col ${palette.stageBg} text-white`}
      >
        {/* Top Toolbar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-neutral-900 px-3 py-2.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#008982]/25 text-[#2DD4BF]">
              <Presentation className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                {title || 'Presentation'}
              </p>
              <p className="text-[11px] text-neutral-400 tabular-nums">
                {safeIndex + 1}/{slides.length}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {onSaveToLibrary && (
              <button
                type="button"
                onClick={onSaveToLibrary}
                className={`flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors ${
                  isSaved
                    ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/15 bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                {isSaved ? (
                  <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{isSaved ? 'Saved' : 'Save to Library'}</span>
              </button>
            )}

            {onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                disabled={isRegenerating}
                className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isRegenerating ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Regenerate</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleDownloadPdf}
              className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download PDF</span>
            </button>

            <button
              type="button"
              onClick={() => void handleToggleFullscreen()}
              className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20"
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {isFullscreen ? 'Exit' : 'Fullscreen'}
              </span>
            </button>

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

        {/* Slide Progress Bar */}
        <div className="h-1 w-full shrink-0 bg-white/10">
          <div
            className={`h-full transition-all duration-300 ${palette.progressFill}`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Interactive Slide Stage (supports tap to reveal bullets & mobile swipe left/right) */}
        <div
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-4 sm:p-8"
        >
          <button
            type="button"
            onClick={handleSlideTap}
            aria-label={
              shownCount < totalBullets
                ? `Tap slide to reveal point ${shownCount + 1} of ${totalBullets}`
                : 'All bullet points shown'
            }
            className={`flex w-full max-w-3xl cursor-pointer flex-col justify-between rounded-3xl p-7 text-left shadow-2xl transition-all focus-visible:outline-2 focus-visible:outline-[#008982] sm:min-h-[420px] sm:p-12 ${palette.cardClass}`}
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <span
                  className={`font-mono text-xs font-semibold tracking-wider uppercase tabular-nums ${palette.eyebrowClass}`}
                >
                  Slide {safeIndex + 1}/{slides.length}
                </span>
                {totalBullets > 0 && (
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium tabular-nums ${palette.hintClass}`}
                  >
                    {shownCount}/{totalBullets} points
                  </span>
                )}
              </div>

              {current.emoji && (
                <div className="mt-4 text-4xl leading-none sm:text-5xl" aria-hidden="true">
                  {current.emoji}
                </div>
              )}

              <h2
                className={`font-display mt-3 text-2xl font-bold leading-tight sm:text-4xl ${palette.titleClass}`}
              >
                {current.title}
              </h2>

              {totalBullets > 0 && (
                <ul className="mt-6 space-y-3.5">
                  {current.bullets.slice(0, shownCount).map((b, i) => (
                    <li
                      key={`${safeIndex}-${i}`}
                      className={`animate-fade-up flex items-start gap-3 text-base leading-relaxed sm:text-lg ${palette.bulletClass}`}
                    >
                      <span
                        className={`mt-2 h-2.5 w-2.5 shrink-0 rounded-full ${palette.dotClass}`}
                      />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {(totalBullets > 0 || !hideCredit) && (
              <div className="mt-8 flex flex-wrap items-center justify-between gap-2 text-xs">
                {totalBullets > 0 && (
                  <p className="font-medium opacity-75">
                    {shownCount < totalBullets
                      ? `Tap slide to reveal next point (${shownCount + 1}/${totalBullets})`
                      : safeIndex < slides.length - 1
                        ? 'All points shown. Swipe left or press Next.'
                        : 'End of presentation.'}
                  </p>
                )}
                {!hideCredit && (
                  <span className="ml-auto text-[11px] opacity-60">
                    Made with XAVROX AI by Mr. Arbab
                  </span>
                )}
              </div>
            )}
          </button>
        </div>

        {/* Bottom Previous / Next Controls */}
        <div className="flex shrink-0 items-center justify-center gap-3 border-t border-white/10 bg-neutral-900 px-4 py-3">
          <button
            type="button"
            onClick={goPrevious}
            disabled={safeIndex === 0}
            className="flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-5 text-sm font-medium text-white transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            <span>Previous</span>
          </button>

          <span className="min-w-[80px] text-center text-xs font-medium text-neutral-300 tabular-nums">
            {safeIndex + 1}/{slides.length}
          </span>

          <button
            type="button"
            onClick={goNext}
            disabled={safeIndex >= slides.length - 1}
            className="flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#008982] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0ea098] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span>Next</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      {printPortal}
    </>
  );
}
