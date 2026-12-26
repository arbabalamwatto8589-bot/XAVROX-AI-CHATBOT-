import type { ChatAttachment } from '../types/chat';
import { createId } from './text';

export const ACCEPTED_FILE_EXTENSIONS =
  '.html,.htm,.css,.js,.mjs,.cjs,.ts,.tsx,.jsx,.txt,.md,.json,.csv,.xml,.svg,.pdf,.docx,.py,.sql,.yml,.yaml';

export const ACCEPTED_IMAGE_TYPES = 'image/*';

const MAX_IMAGE_FILE_BYTES = 10 * 1024 * 1024;
const MAX_DOC_FILE_BYTES = 10 * 1024 * 1024;
const MAX_IMAGE_DIM = 1600;
const MAX_TEXT_CLIENT_CHARS = 20000;

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  if (idx === -1 || idx === name.length - 1) return '';
  return name.slice(idx + 1).toLowerCase();
}

function readAsDataUrl(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read file.'));
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

function compressImageDataUrl(rawDataUrl: string, mimeType: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width <= MAX_IMAGE_DIM && height <= MAX_IMAGE_DIM && rawDataUrl.length < 700_000) {
        resolve(rawDataUrl);
        return;
      }
      if (width > height && width > MAX_IMAGE_DIM) {
        height = Math.round((height * MAX_IMAGE_DIM) / width);
        width = MAX_IMAGE_DIM;
      } else if (height >= width && height > MAX_IMAGE_DIM) {
        width = Math.round((width * MAX_IMAGE_DIM) / height);
        height = MAX_IMAGE_DIM;
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, width);
      canvas.height = Math.max(1, height);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const targetMime = mimeType === 'image/png' && rawDataUrl.length < 1_400_000 ? 'image/png' : 'image/jpeg';
      try {
        resolve(canvas.toDataURL(targetMime, 0.86));
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

/**
 * Scale an image proportionally (never crop, never upscale, never shrink if <= 511px)
 * so its longest edge is 511px and re-encode as high-quality JPEG (0.95) for FLUX.2 Klein.
 */
export function prepareReferenceImageForFlux(rawDataUrl: string): Promise<string> {
  const MAX_FLUX_REF_DIM = 511;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const origW = img.naturalWidth || img.width;
      const origH = img.naturalHeight || img.height;
      if (!origW || !origH) {
        resolve(rawDataUrl);
        return;
      }
      const maxEdge = Math.max(origW, origH);
      const scale = maxEdge > MAX_FLUX_REF_DIM ? MAX_FLUX_REF_DIM / maxEdge : 1;
      const targetW = Math.max(1, Math.round(origW * scale));
      const targetH = Math.max(1, Math.round(origH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, targetW, targetH);
      try {
        resolve(canvas.toDataURL('image/jpeg', 0.95));
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export async function processImageFile(file: File): Promise<ChatAttachment> {
  const id = createId();
  const ext = getFileExtension(file.name) || 'jpg';
  if (!file.type.startsWith('image/')) {
    return {
      id,
      kind: 'image',
      name: file.name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      extension: ext,
      status: 'error',
      error: 'Please select a valid image file.',
    };
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    return {
      id,
      kind: 'image',
      name: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
      extension: ext,
      status: 'error',
      error: 'Image is too large (max 10 MB).',
    };
  }

  try {
    const raw = await readAsDataUrl(file);
    const dataUrl = await compressImageDataUrl(raw, file.type);
    return {
      id,
      kind: 'image',
      name: file.name || `photo-${Date.now()}.${ext}`,
      mimeType: dataUrl.startsWith('data:image/png') ? 'image/png' : 'image/jpeg',
      sizeBytes: file.size,
      extension: ext,
      dataUrl,
      status: 'ready',
    };
  } catch {
    return {
      id,
      kind: 'image',
      name: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
      extension: ext,
      status: 'error',
      error: 'Could not load image preview.',
    };
  }
}

export async function processDocumentFile(file: File): Promise<ChatAttachment> {
  const id = createId();
  const ext = getFileExtension(file.name);

  if (file.type.startsWith('image/')) {
    return processImageFile(file);
  }

  if (file.size > MAX_DOC_FILE_BYTES) {
    return {
      id,
      kind: 'file',
      name: file.name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      extension: ext,
      status: 'error',
      error: 'File is too large (max 10 MB).',
    };
  }

  try {
    const dataUrl = await readAsDataUrl(file);
    const resp = await fetch('/api/uploads/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        dataBase64: dataUrl,
      }),
    });

    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      name?: string;
      extension?: string;
      text?: string;
      preview?: string;
      truncated?: boolean;
      sizeBytes?: number;
      error?: string;
    };

    if (!resp.ok || !data.ok) {
      // For plain text/code files, gracefully fall back to client-side reading if server fails
      if (['html', 'htm', 'css', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'txt', 'md', 'json', 'csv', 'xml', 'svg'].includes(ext)) {
        const localText = (await file.text()).replace(/\r\n/g, '\n').trim();
        const truncated = localText.length > MAX_TEXT_CLIENT_CHARS;
        const textContent = truncated ? localText.slice(0, MAX_TEXT_CLIENT_CHARS) : localText;
        return {
          id,
          kind: 'file',
          name: file.name,
          mimeType: file.type || 'text/plain',
          sizeBytes: file.size,
          extension: ext,
          dataUrl,
          textContent,
          previewText: localText.slice(0, 220).replace(/\s+/g, ' '),
          truncated,
          status: 'ready',
        };
      }
      return {
        id,
        kind: 'file',
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        extension: ext,
        status: 'error',
        error: data.error || `Could not read ${file.name}.`,
      };
    }

    return {
      id,
      kind: 'file',
      name: data.name || file.name,
      mimeType: file.type || (ext === 'pdf' ? 'application/pdf' : 'text/plain'),
      sizeBytes: data.sizeBytes ?? file.size,
      extension: data.extension || ext,
      dataUrl,
      textContent: data.text ?? '',
      previewText: data.preview ?? '',
      truncated: Boolean(data.truncated),
      status: 'ready',
    };
  } catch {
    return {
      id,
      kind: 'file',
      name: file.name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      extension: ext,
      status: 'error',
      error: `Upload failed for ${file.name}. Please try again.`,
    };
  }
}

export function buildApiMessageContent(text: string, attachments?: ChatAttachment[]): string {
  const files = (attachments ?? []).filter(
    (a) => a.kind === 'file' && a.status !== 'error' && typeof a.textContent === 'string'
  );
  if (files.length === 0) return text;

  const blocks = files.map((file) => {
    const ext = file.extension || 'txt';
    const note = file.truncated ? '\n[Note: file truncated to fit model context]' : '';
    return `[Uploaded File: ${file.name}]\n\`\`\`${ext}\n${file.textContent ?? ''}\n\`\`\`${note}`;
  });

  const userPrompt = text.trim() || 'I uploaded the file(s) above. Please read them and ask what changes I want.';
  return `${userPrompt}\n\n${blocks.join('\n\n')}`;
}

export function detectImageStyleFromPrompt(prompt: string): string {
  const lower = prompt.toLowerCase();
  if (/\b(anime|manga|ghibli|otaku)\b/.test(lower)) return 'anime';
  if (/\b(3d|pixar|render|octane|blender)\b/.test(lower)) return '3d';
  if (/\b(luxury|royal|gold|vip|rich|ceo|premium|expensive)\b/.test(lower)) return 'luxury';
  if (/\b(logo|icon|brand|emblem|badge)\b/.test(lower)) return 'logo';
  if (/\b(cartoon|comic|sketch|doodle|toons)\b/.test(lower)) return 'cartoon';
  if (/\b(cinematic|movie|film|dramatic|hollywood)\b/.test(lower)) return 'cinematic';
  return 'realistic';
}

export function wantsImageTransform(prompt: string): boolean {
  const text = prompt.trim().toLowerCase();
  if (!text) return false;
  // Never hijack reading, translation, explanation, Q&A, or notes requests!
  if (
    /\b(translat\w*|tarjum\w*|urdu|english|parh\w*|read|text|likha|samjha\w*|explain|notes?|sawal|question|jawab|answer|solve|hal|meaning|matlab|summary|summarize|ocr)\b|ترجمہ|لکھا|پڑھ|سمجھا|سوال|جواب|نوٹس/i.test(
      text
    )
  ) {
    return false;
  }
  return /\b(cartoon|anime|luxury|3d|cinematic|restyle|transform|background\s*(badal|change|lagao|laga\s*do|pahad|shehar)|kapr(a|ay|e)\s*ka\s*rang|outfit|dress\s*color|turn\s+this\s+into|make\s+it\s+(cartoon|anime|3d|luxury|cinematic|realistic|black|white|gold|red|blue)|logo\s*(bana|create|design))\b/i.test(
    text
  );
}

export function wantsChatImageGeneration(
  prompt: string,
  hasImageAttachment: boolean,
  imageCount = 1
): boolean {
  const text = prompt.trim().toLowerCase();
  if (!text) return false;

  if (hasImageAttachment) {
    if (
      /\b(translat\w*|tarjum\w*|urdu|parh\w*|read|text|likha|samjha\w*|explain|notes?|sawal|question|jawab|answer|solve|hal|meaning|matlab|summary|summarize|ocr|what\s+is\s+written|kia\s+likha|kya\s+likha)\b|ترجمہ|لکھا|پڑھ|سمجھا|سوال|جواب|نوٹس/i.test(
        text
      )
    ) {
      return false;
    }

    if (wantsImageTransform(text)) return true;

    if (
      /\b(tasveer|tasvir|image|photo|picture|pic)\s*(bana\w*|bna\w*|bnado|create|generate|make|jor\w*|mila\w*)\b|تصویر\s*بنا|فوٹو\s*بنا/i.test(
        text
      )
    ) {
      return true;
    }

    // Photo combining / placing / editing prompts (e.g. "Mujhe is Lamborghini ke samne khara kr do")
    if (
      /\b(khara|khada|stand|standing|bitha|sit|sitting|samne|saamne|front\s+of|next\s+to|beside|peeche|piche|behind|with\s+this|in\s+this|combine|merge|joro|jor\s*do|mila\s*do|milao|place\s+(me|him|her|the\s+man|the\s+woman|person)|put\s+(me|him|her|the\s+man|person)|kar\s*do|kr\s*do|bana\s*do|bnado|laga\s*do)\b/i.test(
        text
      )
    ) {
      return true;
    }

    return imageCount >= 2;
  }

  // Never hijack coding, HTML/website building, explanations, or Q&A questions
  if (
    /\b(explain|what\s+is|how\s+does|how\s+to|why|website|web\s*app|html|css|code|script|poem|story|essay|email|news|weather|rate|price)\b/i.test(
      text
    )
  ) {
    return false;
  }

  return (
    /\b(tasveer|tasvir|image|photo|picture|pic|logo)\s*(bana\w*|bna\w*|bnado|dikhao)\b/i.test(
      text
    ) ||
    /\b(bana\w*|bna\w*|bnado)\s+.*\b(tasveer|tasvir|image|photo|picture|pic|logo)\b/i.test(
      text
    ) ||
    /\b(create|generate|make|draw|paint|design)\s+(an?\s+)?(realistic|anime|3d|luxury|cartoon|cinematic|cute|beautiful|new)?\s*(image|photo|picture|pic|illustration|artwork|wallpaper|logo|portrait)\b/i.test(
      text
    ) ||
    /^(draw|paint|sketch)\s+/i.test(text) ||
    /تصویر|فوٹو/.test(text)
  );
}

export function wantsImageFollowUpEdit(
  prompt: string,
  hasPreviousImage: boolean
): boolean {
  if (!hasPreviousImage) return false;
  const text = prompt.trim().toLowerCase();
  if (!text || text.length > 160) return false;

  // Never hijack clear general questions or acknowledgments
  if (
    /\b(what|why|how|who|when|where|explain|tell\s+me|write|story|email|news|weather|thanks|thank\s+you|shukriya|acha|ok|nice|good)\b/i.test(
      text
    ) &&
    !/\b(change|make|turn|color|rang|night|raat|background|style|add|remove)\b/i.test(text)
  ) {
    return false;
  }

  return /\b(ab\s+(raat|din|subah|shaam|sunset|barish|rain|3d|anime|cartoon|luxury|cinematic|realistic)|raat\s+kar|rang\s+(badal|change)|color\s*(change|badal)|change\s+(the\s+)?(color|background|sky|lighting|style|outfit|dress)|background\s*(badal|change|laga)|make\s+it\s+(night|dark|bright|day|sunset|rainy|blue|red|black|white|green|gold|yellow|pink|purple|3d|anime|cartoon|luxury|cinematic|realistic)|turn\s+(it|this)\s+into|isay|isko|isk[ao]\s+rang|add\s+(some\s+|a\s+)?(rain|snow|trees|flowers|clouds|moon|stars|lights|mountains|car)|remove\s+(the\s+)?)\b/i.test(
    text
  );
}

export function findHtmlInAttachments(attachments?: ChatAttachment[]): string | null {
  if (!attachments) return null;
  for (const att of attachments) {
    if (
      att.kind === 'file' &&
      att.status !== 'error' &&
      (att.extension === 'html' || att.extension === 'htm') &&
      att.textContent &&
      att.textContent.trim().length > 20
    ) {
      return att.textContent;
    }
  }
  return null;
}
