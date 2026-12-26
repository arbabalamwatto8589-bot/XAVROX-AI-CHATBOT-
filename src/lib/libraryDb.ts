import type {
  LibraryItem,
  LibraryItemType,
  Saved3DModel,
  SavedGame,
  SavedImage,
  SavedVideo,
} from '../types/chat';

const DB_NAME = 'xavrox_library_db';
const DB_VERSION = 1;
const STORE_NAME = 'items';
const MIGRATION_FLAG_KEY = 'xavrox_library_idb_migrated_v1';

function openLibraryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('type', 'type', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open library database.'));
  });
}

export async function getAllLibraryItems(): Promise<LibraryItem[]> {
  try {
    const db = await openLibraryDb();
    return await new Promise<LibraryItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as LibraryItem[]) : [];
        rows.sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        resolve(rows);
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to read library items.'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return [];
  }
}

export async function putLibraryItem(item: LibraryItem): Promise<void> {
  const db = await openLibraryDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(item);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to save item to library.'));
    tx.oncomplete = () => db.close();
  });
}

export async function deleteLibraryItemFromDb(id: string): Promise<void> {
  const db = await openLibraryDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to delete library item.'));
    tx.oncomplete = () => db.close();
  });
}

export async function clearLibraryDb(): Promise<void> {
  try {
    const db = await openLibraryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error('Failed to clear library.'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    // ignore cleanup errors
  }
}

export async function createImageThumbnail(dataUrl: string, maxDim = 320): Promise<string> {
  if (!dataUrl || typeof document === 'undefined') return dataUrl;
  if (dataUrl.length < 35_000) return dataUrl;
  return new Promise<string>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth || maxDim;
        const h = img.naturalHeight || maxDim;
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const cw = Math.max(1, Math.round(w * scale));
        const ch = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, cw, ch);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export function buildTextPreview(text: string, maxChars = 180): string {
  const clean = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#*_`>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, maxChars).trim()}...`;
}

export function buildHtmlPreviewSnippet(html: string): string {
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const h1Match = html.match(/<h1[^>]*>([^<]+)<\/h1>/i);
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const bodySnippet = buildTextPreview(bodyMatch?.[1] || html, 140);
  const heading = (h1Match?.[1] || titleMatch?.[1] || '').trim();
  if (heading && bodySnippet && !bodySnippet.startsWith(heading)) {
    return `${heading} — ${bodySnippet}`.slice(0, 160);
  }
  return bodySnippet || heading || 'Interactive HTML preview';
}

export function getLibraryTypeLabel(type: LibraryItemType): string {
  switch (type) {
    case 'image':
      return 'Image';
    case 'video':
      return 'Video';
    case 'website':
      return 'Website';
    case 'app':
      return 'App';
    case 'game':
      return 'Game';
    case 'presentation':
      return 'Presentation';
    case 'model3d':
      return '3D';
    case 'report':
      return 'Report';
    case 'chat':
      return 'Chat';
  }
}

export async function migrateLegacyLocalStorageToIndexedDb(
  existingItems: LibraryItem[]
): Promise<LibraryItem[]> {
  if (typeof window === 'undefined') return existingItems;
  try {
    if (window.localStorage.getItem(MIGRATION_FLAG_KEY) === '1') {
      return existingItems;
    }

    const seenSourceKeys = new Set(
      existingItems.map((i) => i.sourceKey || i.id)
    );
    const additions: LibraryItem[] = [];

    const readArr = <T,>(key: string): T[] => {
      try {
        const raw = window.localStorage.getItem(key);
        if (!raw) return [];
        const parsed = JSON.parse(raw) as unknown;
        return Array.isArray(parsed) ? (parsed as T[]) : [];
      } catch {
        return [];
      }
    };

    for (const img of readArr<SavedImage>('xavrox_saved_images_v1')) {
      if (!img?.dataUrl) continue;
      const sourceKey = `image:${img.dataUrl.slice(0, 120)}:${img.dataUrl.length}`;
      if (seenSourceKeys.has(sourceKey)) continue;
      seenSourceKeys.add(sourceKey);
      additions.push({
        id: img.id || `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: img.prompt || img.title || 'Generated Image',
        type: 'image',
        createdAt: img.createdAt || new Date().toISOString(),
        url: img.dataUrl,
        preview: img.dataUrl,
        aspectRatio: img.aspectRatio,
        sourceKey,
      });
    }

    for (const vid of readArr<SavedVideo>('xavrox_saved_videos_v1')) {
      if (!vid?.videoUrl) continue;
      const sourceKey = `video:${vid.videoUrl}`;
      if (seenSourceKeys.has(sourceKey)) continue;
      seenSourceKeys.add(sourceKey);
      additions.push({
        id: vid.id || `vid-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: vid.title || vid.prompt || 'Generated Video',
        type: 'video',
        createdAt: vid.createdAt || new Date().toISOString(),
        url: vid.videoUrl,
        preview: `${vid.aspectRatio || '16:9'} · ${vid.durationSec || 8}s`,
        mimeType: vid.mimeType || 'video/mp4',
        aspectRatio: vid.aspectRatio,
        durationSec: vid.durationSec,
        sourceKey,
      });
    }

    for (const game of readArr<SavedGame>('xavrox_saved_games_v1')) {
      if (!game?.html) continue;
      const sourceKey = `game:${game.html.slice(0, 120)}:${game.html.length}`;
      if (seenSourceKeys.has(sourceKey)) continue;
      seenSourceKeys.add(sourceKey);
      additions.push({
        id: game.id || `game-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: game.title || 'Saved Game',
        type: 'game',
        createdAt: game.createdAt || new Date().toISOString(),
        content: game.html,
        preview: buildHtmlPreviewSnippet(game.html),
        sourceKey,
      });
    }

    for (const m3d of readArr<Saved3DModel>('xavrox_saved_3d_models_v1')) {
      if (!m3d?.scene) continue;
      const serialized = JSON.stringify(m3d.scene.objects);
      const sourceKey = `model3d:${serialized.slice(0, 120)}:${serialized.length}`;
      if (seenSourceKeys.has(sourceKey)) continue;
      seenSourceKeys.add(sourceKey);
      additions.push({
        id: m3d.id || `3d-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: m3d.title || m3d.scene.title || '3D Model',
        type: 'model3d',
        createdAt: m3d.createdAt || new Date().toISOString(),
        content: JSON.stringify(m3d.scene, null, 2),
        scene3d: m3d.scene,
        preview: `${m3d.scene.objects.length} 3D shapes`,
        sourceKey,
      });
    }

    for (const item of additions) {
      await putLibraryItem(item);
    }
    window.localStorage.setItem(MIGRATION_FLAG_KEY, '1');
    const merged = [...additions, ...existingItems];
    merged.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    return merged;
  } catch {
    return existingItems;
  }
}
