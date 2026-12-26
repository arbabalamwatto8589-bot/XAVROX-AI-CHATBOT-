import { useMemo, useState } from 'react';
import {
  AppWindow,
  BookOpen,
  Box,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Gamepad2,
  Globe,
  Image as ImageIcon,
  MessageSquare,
  Monitor,
  Play,
  Presentation,
  Search,
  Share2,
  Smartphone,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import type { LibraryItem, LibraryItemType } from '../types/chat';
import { downloadHtmlFile } from '../lib/htmlExtractor';
import { getLibraryTypeLabel } from '../lib/libraryDb';
import { build3DSceneViewerHtml } from '../lib/scene3d';
import { formatShortTime } from '../lib/text';
import { MarkdownRenderer } from './MarkdownRenderer';
import { buildPresentationHtml } from './PresentationPreviewModal';
import { ShareLinkModal } from './ShareLinkModal';

interface LibraryViewProps {
  items: LibraryItem[];
  onDeleteItem: (id: string) => void;
  onOpenGame: (item: LibraryItem) => void;
  onOpenPresentation: (item: LibraryItem) => void;
  onOpen3DModel: (item: LibraryItem) => void;
}

const FILTER_CHIPS: Array<{ id: 'all' | LibraryItemType; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'image', label: 'Images' },
  { id: 'video', label: 'Videos' },
  { id: 'website', label: 'Websites' },
  { id: 'app', label: 'Apps' },
  { id: 'game', label: 'Games' },
  { id: 'presentation', label: 'Presentations' },
  { id: 'model3d', label: '3D' },
  { id: 'report', label: 'Reports' },
  { id: 'chat', label: 'Chats' },
];

function slugifyTitle(title: string, fallback: string): string {
  return (
    (title || fallback)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 42) || fallback
  );
}

function getTypeIcon(type: LibraryItemType) {
  switch (type) {
    case 'image':
      return ImageIcon;
    case 'video':
      return Video;
    case 'website':
      return Globe;
    case 'app':
      return AppWindow;
    case 'game':
      return Gamepad2;
    case 'presentation':
      return Presentation;
    case 'model3d':
      return Box;
    case 'report':
      return FileText;
    case 'chat':
      return MessageSquare;
  }
}

function getItemHtmlContent(item: LibraryItem): string | null {
  if (item.type === 'website' || item.type === 'app' || item.type === 'game') {
    return item.content || null;
  }
  if (item.type === 'presentation') {
    if (item.slides && item.slides.length > 0) {
      return buildPresentationHtml(
        item.title,
        item.slides,
        item.presentationTheme || 'dark',
        Boolean(item.hidePresentationCredit)
      );
    }
    return item.content || null;
  }
  if (item.type === 'model3d' && item.scene3d) {
    return build3DSceneViewerHtml(item.scene3d);
  }
  return null;
}

function getItemPlainText(item: LibraryItem): string {
  if (item.type === 'chat' && item.messages && item.messages.length > 0) {
    return item.messages
      .map((m) => `${m.role === 'user' ? 'You' : 'XAVROX AI'}:\n${m.content}`)
      .join('\n\n---\n\n');
  }
  return item.content || item.preview || item.title;
}

export function LibraryView({
  items,
  onDeleteItem,
  onOpenGame,
  onOpenPresentation,
  onOpen3DModel,
}: LibraryViewProps) {
  const [filter, setFilter] = useState<'all' | LibraryItemType>('all');
  const [query, setQuery] = useState('');
  const [itemToDelete, setItemToDelete] = useState<LibraryItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Built-in viewers for image (fullscreen), video (player), website/app (preview panel), report/chat (text)
  const [imageModalItem, setImageModalItem] = useState<LibraryItem | null>(null);
  const [videoModalItem, setVideoModalItem] = useState<LibraryItem | null>(null);
  const [htmlModalItem, setHtmlModalItem] = useState<LibraryItem | null>(null);
  const [htmlViewport, setHtmlViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [htmlViewMode, setHtmlViewMode] = useState<'preview' | 'code'>('preview');
  const [textModalItem, setTextModalItem] = useState<LibraryItem | null>(null);

  // Share link modal state
  const [shareModalItem, setShareModalItem] = useState<LibraryItem | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareIsLocal, setShareIsLocal] = useState(false);
  const [shareLoading, setShareLoading] = useState(false);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter !== 'all' && item.type !== filter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        getLibraryTypeLabel(item.type).toLowerCase().includes(q) ||
        (item.preview || '').toLowerCase().includes(q)
      );
    });
  }, [items, filter, query]);

  const showToast = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev));
    }, 2500);
  };

  const handleOpen = (item: LibraryItem) => {
    if (item.type === 'image') {
      setImageModalItem(item);
      return;
    }
    if (item.type === 'video') {
      setVideoModalItem(item);
      return;
    }
    if (item.type === 'website' || item.type === 'app') {
      setHtmlViewport('desktop');
      setHtmlViewMode('preview');
      setHtmlModalItem(item);
      return;
    }
    if (item.type === 'game') {
      onOpenGame(item);
      return;
    }
    if (item.type === 'presentation') {
      onOpenPresentation(item);
      return;
    }
    if (item.type === 'model3d') {
      onOpen3DModel(item);
      return;
    }
    setTextModalItem(item);
  };

  const handleDownload = async (item: LibraryItem) => {
    const slug = slugifyTitle(item.title, `xavrox-${item.type}`);
    if (item.type === 'image' && item.url) {
      const ext = item.url.startsWith('data:image/png')
        ? 'png'
        : item.url.startsWith('data:image/webp')
          ? 'webp'
          : 'jpg';
      try {
        const resp = await fetch(item.url);
        const blob = await resp.blob();
        const objUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objUrl;
        a.download = `${slug}.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
      } catch {
        const a = document.createElement('a');
        a.href = item.url;
        a.download = `${slug}.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      return;
    }

    if (item.type === 'video' && item.url) {
      const href = item.url.startsWith('/api/media/')
        ? `${item.url}?download=1`
        : item.url;
      const a = document.createElement('a');
      a.href = href;
      a.download = `${slug}.mp4`;
      if (!item.url.startsWith('/api/media/')) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }

    const html = getItemHtmlContent(item);
    if (html) {
      downloadHtmlFile(html, `${slug}.html`);
      return;
    }

    const plain = getItemPlainText(item);
    const blob = new Blob([plain], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleShare = async (item: LibraryItem) => {
    const html = getItemHtmlContent(item);
    if (html) {
      setShareModalItem(item);
      setShareUrl(null);
      setShareIsLocal(false);
      setShareLoading(true);
      try {
        const resp = await fetch('/api/shares', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            html,
            title: item.title,
            mode: item.type === 'website' ? 'website' : 'app',
          }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as { path?: string };
          if (data.path) {
            setShareUrl(`${window.location.origin}${data.path}`);
            setShareIsLocal(false);
            return;
          }
        }
        throw new Error('Share link unavailable');
      } catch {
        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        setShareUrl(URL.createObjectURL(blob));
        setShareIsLocal(true);
      } finally {
        setShareLoading(false);
      }
      return;
    }

    const shareText =
      item.type === 'image' || item.type === 'video'
        ? `${item.title}${item.url && item.url.startsWith('http') ? `\n${item.url}` : ''}`
        : `${item.title}\n\n${getItemPlainText(item)}`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: item.title,
          text: shareText.slice(0, 1500),
          ...(item.url && item.url.startsWith('http') ? { url: item.url } : {}),
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedId(item.id);
      showToast('Copied to clipboard to share.');
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === item.id ? null : prev));
      }, 1800);
    } catch {
      showToast('Use Download to save and share this item.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header with total count */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-5">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-neutral-100 text-[#008982]">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-neutral-950">
              Library
            </h1>
            <p className="mt-0.5 text-sm text-neutral-500">
              Everything you created and saved in one place.
            </p>
          </div>
        </div>
        <span className="rounded-full border border-[#008982]/30 bg-[#008982]/10 px-3.5 py-1.5 text-xs font-semibold text-[#006B65] tabular-nums">
          {items.length} {items.length === 1 ? 'item' : 'items'} saved
        </span>
      </div>

      {/* Filter Chips & Search Box */}
      <div className="space-y-3">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search library..."
            aria-label="Search library..."
            className="min-h-[40px] w-full rounded-full border border-neutral-200 bg-neutral-50 pr-4 pl-10 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-[#008982] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {FILTER_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setFilter(chip.id)}
              className={`min-h-[34px] rounded-full border px-3.5 text-xs font-medium transition-colors ${
                filter === chip.id
                  ? 'border-neutral-950 bg-neutral-950 text-white'
                  : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50 hover:text-neutral-950'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {statusMessage && (
        <div className="rounded-xl border border-[#008982]/30 bg-[#008982]/8 px-3.5 py-2 text-xs font-medium text-[#006B65]">
          {statusMessage}
        </div>
      )}

      {/* Empty State or Cards Grid */}
      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-neutral-200 bg-neutral-50/60 px-6 py-16 text-center">
          <BookOpen className="mb-3 h-8 w-8 text-neutral-400" />
          <p className="max-w-sm text-sm font-medium text-neutral-700">
            Nothing saved yet. Create something and tap Save to Library.
          </p>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-neutral-200 bg-neutral-50/60 px-6 py-14 text-center">
          <Search className="mb-3 h-7 w-7 text-neutral-400" />
          <p className="text-sm font-medium text-neutral-700">
            No matching items found.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setQuery('');
            }}
            className="mt-4 rounded-full border border-neutral-200 bg-white px-4 py-1.5 text-xs font-semibold text-neutral-800 hover:border-[#008982] hover:text-[#008982]"
          >
            Show All
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => {
            const Icon = getTypeIcon(item.type);
            const typeLabel = getLibraryTypeLabel(item.type);

            return (
              <article
                key={item.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white transition-all hover:border-[#008982]/45 hover:shadow-sm"
              >
                {/* Visual Preview Area */}
                <button
                  type="button"
                  onClick={() => handleOpen(item)}
                  aria-label={`Open ${item.title}`}
                  className="group relative flex h-40 w-full items-center justify-center overflow-hidden border-b border-neutral-100 bg-neutral-50 text-left"
                >
                  {item.type === 'image' && (item.preview || item.url) ? (
                    <img
                      src={item.preview || item.url}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                  ) : item.type === 'video' && item.url ? (
                    <div className="relative h-full w-full bg-neutral-950">
                      <video
                        src={item.url}
                        muted
                        playsInline
                        preload="metadata"
                        className="h-full w-full object-cover opacity-90"
                      />
                      <span className="absolute inset-0 flex items-center justify-center">
                        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/65 text-white ring-1 ring-white/30">
                          <Play className="ml-0.5 h-5 w-5 fill-current" />
                        </span>
                      </span>
                    </div>
                  ) : item.type === 'model3d' && item.scene3d ? (
                    <div
                      className="relative flex h-full w-full flex-col items-center justify-center p-4"
                      style={{
                        background: `linear-gradient(180deg, ${item.scene3d.background} 0%, ${item.scene3d.background} 64%, ${item.scene3d.ground} 64%, ${item.scene3d.ground} 100%)`,
                      }}
                    >
                      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-neutral-950/80 text-[#2DD4BF] shadow-md">
                        <Box className="h-5 w-5" />
                      </span>
                      <span className="mt-2 rounded-full bg-neutral-950/75 px-2.5 py-0.5 text-[11px] font-medium text-white">
                        {item.scene3d.objects.length} 3D shapes
                      </span>
                    </div>
                  ) : item.type === 'presentation' && item.slides && item.slides.length > 0 ? (
                    <div className="flex h-full w-full flex-col justify-center bg-gradient-to-br from-[#f0fdfa] to-white p-4">
                      <span className="text-[10px] font-semibold tracking-wider text-[#008982] uppercase">
                        Slide 1/{item.slides.length}
                        {item.slides[0].emoji ? ` · ${item.slides[0].emoji}` : ''}
                      </span>
                      <p className="mt-1 line-clamp-1 text-sm font-bold text-neutral-900">
                        {item.slides[0].title}
                      </p>
                      {item.slides[0].bullets[0] && (
                        <p className="mt-1 line-clamp-2 text-xs text-neutral-600">
                          • {item.slides[0].bullets[0]}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="flex h-full w-full flex-col justify-between bg-gradient-to-br from-neutral-50 to-white p-4">
                      <div className="flex items-center gap-2 text-[#008982]">
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#008982]/10">
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="text-[11px] font-semibold uppercase tracking-wide">
                          {typeLabel}
                        </span>
                      </div>
                      <p className="line-clamp-3 text-xs leading-relaxed text-neutral-600">
                        {item.preview || getItemPlainText(item).slice(0, 140)}
                      </p>
                    </div>
                  )}
                </button>

                {/* Metadata & Actions */}
                <div className="flex flex-1 flex-col justify-between p-3.5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-neutral-100 px-2.5 py-0.5 text-[11px] font-semibold text-neutral-700">
                        <Icon className="h-3 w-3 text-[#008982]" />
                        <span>{typeLabel}</span>
                      </span>
                      <span className="text-[11px] text-neutral-400 tabular-nums">
                        {formatShortTime(item.createdAt)}
                      </span>
                    </div>
                    <h2 className="mt-2 line-clamp-1 text-sm font-semibold text-neutral-950">
                      {item.title}
                    </h2>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-1.5 border-t border-neutral-100 pt-3 sm:grid-cols-4">
                    <button
                      type="button"
                      onClick={() => handleOpen(item)}
                      className="flex min-h-[32px] items-center justify-center gap-1 rounded-lg bg-neutral-950 px-2 text-[11px] font-semibold text-white transition-colors hover:bg-[#008982]"
                    >
                      <Eye className="h-3 w-3 shrink-0" />
                      <span>Open</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDownload(item)}
                      className="flex min-h-[32px] items-center justify-center gap-1 rounded-lg border border-neutral-200 bg-white px-2 text-[11px] font-medium text-neutral-700 transition-colors hover:bg-neutral-50 hover:text-neutral-950"
                      title="Download"
                    >
                      <Download className="h-3 w-3 shrink-0" />
                      <span>Download</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleShare(item)}
                      className="flex min-h-[32px] items-center justify-center gap-1 rounded-lg border border-neutral-200 bg-white px-2 text-[11px] font-medium text-neutral-700 transition-colors hover:bg-neutral-50 hover:text-neutral-950"
                      title="Share"
                    >
                      {copiedId === item.id ? (
                        <Check className="h-3 w-3 shrink-0 text-emerald-600" />
                      ) : (
                        <Share2 className="h-3 w-3 shrink-0" />
                      )}
                      <span>{copiedId === item.id ? 'Copied' : 'Share'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setItemToDelete(item)}
                      className="flex min-h-[32px] items-center justify-center gap-1 rounded-lg border border-rose-200 bg-rose-50/70 px-2 text-[11px] font-medium text-rose-600 transition-colors hover:bg-rose-600 hover:text-white"
                      title="Delete"
                    >
                      <Trash2 className="h-3 w-3 shrink-0" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Delete Confirmation Modal ("Delete this item?") */}
      {itemToDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Delete this item?"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setItemToDelete(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-neutral-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                <Trash2 className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-neutral-950">
                  Delete this item?
                </h3>
                <p className="mt-0.5 truncate text-xs text-neutral-500">
                  {itemToDelete.title}
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setItemToDelete(null)}
                className="min-h-[38px] rounded-full border border-neutral-200 bg-white px-4 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = itemToDelete.id;
                  setItemToDelete(null);
                  onDeleteItem(id);
                }}
                className="min-h-[38px] rounded-full bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Image Viewer */}
      {imageModalItem && imageModalItem.url && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={imageModalItem.title}
          className="fixed inset-0 z-50 flex flex-col bg-neutral-950 text-white"
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-neutral-900 px-4 py-3">
            <p className="truncate text-sm font-semibold">{imageModalItem.title}</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleDownload(imageModalItem)}
                className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-medium hover:bg-white/20"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download</span>
              </button>
              <button
                type="button"
                onClick={() => void handleShare(imageModalItem)}
                className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-medium hover:bg-white/20"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Share</span>
              </button>
              <button
                type="button"
                onClick={() => setImageModalItem(null)}
                className="flex min-h-[36px] items-center gap-1.5 rounded-xl bg-rose-600 px-3 text-xs font-semibold hover:bg-rose-500"
              >
                <X className="h-4 w-4" />
                <span>Close</span>
              </button>
            </div>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center p-4">
            <img
              src={imageModalItem.url}
              alt={imageModalItem.title}
              referrerPolicy="no-referrer"
              className="max-h-full max-w-full rounded-2xl object-contain"
            />
          </div>
        </div>
      )}

      {/* Fullscreen Video Player */}
      {videoModalItem && videoModalItem.url && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={videoModalItem.title}
          className="fixed inset-0 z-50 flex flex-col bg-neutral-950 text-white"
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-neutral-900 px-4 py-3">
            <p className="truncate text-sm font-semibold">{videoModalItem.title}</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleDownload(videoModalItem)}
                className="flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-medium hover:bg-white/20"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download</span>
              </button>
              <button
                type="button"
                onClick={() => setVideoModalItem(null)}
                className="flex min-h-[36px] items-center gap-1.5 rounded-xl bg-rose-600 px-3 text-xs font-semibold hover:bg-rose-500"
              >
                <X className="h-4 w-4" />
                <span>Close</span>
              </button>
            </div>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center p-4">
            <video
              src={videoModalItem.url}
              controls
              autoPlay
              playsInline
              className="max-h-full max-w-full rounded-2xl bg-black"
            />
          </div>
        </div>
      )}

      {/* Website / App Preview Panel Modal */}
      {htmlModalItem && htmlModalItem.content && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={htmlModalItem.title}
          className="fixed inset-0 z-50 flex flex-col bg-neutral-950 text-white"
        >
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-neutral-900 px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#008982]/25 text-[#2DD4BF]">
                {htmlModalItem.type === 'website' ? (
                  <Globe className="h-4 w-4" />
                ) : (
                  <AppWindow className="h-4 w-4" />
                )}
              </span>
              <span className="truncate text-sm font-semibold">{htmlModalItem.title}</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex items-center rounded-xl border border-white/15 bg-white/5 p-0.5">
                <button
                  type="button"
                  onClick={() => setHtmlViewMode('preview')}
                  className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
                    htmlViewMode === 'preview' ? 'bg-white text-neutral-950' : 'text-neutral-300'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Preview</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHtmlViewMode('code')}
                  className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
                    htmlViewMode === 'code' ? 'bg-white text-neutral-950' : 'text-neutral-300'
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  <span>Code</span>
                </button>
              </div>

              {htmlViewMode === 'preview' && (
                <div className="flex items-center rounded-xl border border-white/15 bg-white/5 p-0.5">
                  <button
                    type="button"
                    onClick={() => setHtmlViewport('desktop')}
                    aria-label="Desktop view"
                    className={`rounded-lg p-1.5 ${
                      htmlViewport === 'desktop' ? 'bg-[#008982] text-white' : 'text-neutral-300'
                    }`}
                  >
                    <Monitor className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setHtmlViewport('mobile')}
                    aria-label="Mobile view"
                    className={`rounded-lg p-1.5 ${
                      htmlViewport === 'mobile' ? 'bg-[#008982] text-white' : 'text-neutral-300'
                    }`}
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleDownload(htmlModalItem)}
                className="flex min-h-[34px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-medium hover:bg-white/20"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download</span>
              </button>

              <button
                type="button"
                onClick={() => void handleShare(htmlModalItem)}
                className="flex min-h-[34px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-medium hover:bg-white/20"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Share</span>
              </button>

              <button
                type="button"
                onClick={() => setHtmlModalItem(null)}
                className="flex min-h-[34px] items-center gap-1.5 rounded-xl bg-rose-600 px-3 text-xs font-semibold hover:bg-rose-500"
              >
                <X className="h-4 w-4" />
                <span>Close</span>
              </button>
            </div>
          </div>

          <div className="flex min-h-0 flex-1 items-center justify-center bg-neutral-900 p-3">
            {htmlViewMode === 'preview' ? (
              <iframe
                title={htmlModalItem.title}
                srcDoc={htmlModalItem.content}
                sandbox="allow-scripts allow-forms allow-modals"
                className={`h-full rounded-xl border border-white/10 bg-white transition-all ${
                  htmlViewport === 'mobile' ? 'w-[390px] max-w-full' : 'w-full'
                }`}
              />
            ) : (
              <pre className="h-full w-full overflow-auto rounded-xl bg-neutral-950 p-4 text-xs leading-relaxed text-neutral-100">
                <code>{htmlModalItem.content}</code>
              </pre>
            )}
          </div>
        </div>
      )}

      {/* Report / Chat Text Viewer Modal */}
      {textModalItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={textModalItem.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setTextModalItem(null)}
        >
          <div
            className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-neutral-200 bg-white text-neutral-950 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-neutral-100 px-5 py-3.5">
              <div className="min-w-0">
                <span className="text-[11px] font-semibold text-[#008982] uppercase">
                  {getLibraryTypeLabel(textModalItem.type)}
                </span>
                <h3 className="truncate text-base font-semibold text-neutral-950">
                  {textModalItem.title}
                </h3>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(getItemPlainText(textModalItem));
                      setCopiedId(textModalItem.id);
                      window.setTimeout(() => setCopiedId(null), 1800);
                    } catch {
                      // ignore
                    }
                  }}
                  className="flex min-h-[34px] items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                >
                  {copiedId === textModalItem.id ? (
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
                <button
                  type="button"
                  onClick={() => void handleDownload(textModalItem)}
                  className="flex min-h-[34px] items-center gap-1.5 rounded-xl bg-neutral-950 px-3 text-xs font-semibold text-white hover:bg-[#008982]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTextModalItem(null)}
                  aria-label="Close reader"
                  className="flex h-8 w-8 items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              {textModalItem.type === 'chat' &&
              textModalItem.messages &&
              textModalItem.messages.length > 0 ? (
                <div className="space-y-4">
                  {textModalItem.messages.map((m, i) => (
                    <div
                      key={i}
                      className={`rounded-2xl p-3.5 ${
                        m.role === 'user'
                          ? 'bg-neutral-100 text-neutral-900'
                          : 'border border-neutral-200 bg-white'
                      }`}
                    >
                      <p className="mb-1 text-[11px] font-semibold text-[#008982] uppercase">
                        {m.role === 'user' ? 'You' : 'XAVROX AI'}
                      </p>
                      <MarkdownRenderer content={m.content} />
                    </div>
                  ))}
                </div>
              ) : (
                <MarkdownRenderer content={getItemPlainText(textModalItem)} />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Share Link Modal for HTML items */}
      <ShareLinkModal
        open={Boolean(shareModalItem)}
        mode={shareModalItem?.type === 'website' ? 'website' : 'app'}
        shareUrl={shareUrl}
        isLocalFallback={shareIsLocal}
        loading={shareLoading}
        lastUserMessage={shareModalItem?.title || ''}
        onDownload={() => {
          if (shareModalItem) void handleDownload(shareModalItem);
        }}
        onClose={() => setShareModalItem(null)}
      />
    </div>
  );
}
