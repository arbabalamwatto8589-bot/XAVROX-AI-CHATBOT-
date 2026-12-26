import type { AppMode, ChatMessage } from '../types/chat';

const HTML_FENCE_REGEX = /```(?:html|htm)\s*\n([\s\S]*?)```/gi;
const ANY_FENCE_HTML_REGEX = /```[a-zA-Z]*\s*\n([\s\S]*?<!doctype\s+html[\s\S]*?)```/gi;
const RAW_HTML_DOC_REGEX = /(<!doctype\s+html[\s\S]*?<\/html>)/i;
const RAW_HTML_TAG_REGEX = /(<html[\s\S]*?<\/html>)/i;

/**
 * Extracts a single-file HTML document from an assistant message.
 * Supports ```html fences as well as raw <!DOCTYPE html>...</html> fallbacks.
 */
export function extractHtmlFromMessage(content: string): string | null {
  if (!content) return null;

  const fenceMatches: string[] = [];
  let match: RegExpExecArray | null;

  HTML_FENCE_REGEX.lastIndex = 0;
  while ((match = HTML_FENCE_REGEX.exec(content)) !== null) {
    const candidate = match[1]?.trim();
    if (candidate) fenceMatches.push(candidate);
  }

  if (fenceMatches.length > 0) {
    const fullDoc = fenceMatches.find((c) => /<html|<!doctype\s+html|<body/i.test(c));
    return fullDoc ?? fenceMatches[fenceMatches.length - 1];
  }

  ANY_FENCE_HTML_REGEX.lastIndex = 0;
  const anyMatch = ANY_FENCE_HTML_REGEX.exec(content);
  if (anyMatch?.[1]?.trim()) {
    return anyMatch[1].trim();
  }

  const rawDoc = RAW_HTML_DOC_REGEX.exec(content);
  if (rawDoc?.[1]?.trim()) {
    return rawDoc[1].trim();
  }

  const rawTag = RAW_HTML_TAG_REGEX.exec(content);
  if (rawTag?.[1]?.trim()) {
    return rawTag[1].trim();
  }

  return null;
}

/**
 * Checks whether an AI reply contains a complete HTML document ending with </html>
 * and balanced <script> / <style> tags (not cut off mid-generation).
 */
export function isCompleteHtmlReply(content: string): { complete: boolean; html: string | null } {
  if (!content || !/<\/html>/i.test(content)) {
    return { complete: false, html: null };
  }
  const html = extractHtmlFromMessage(content);
  if (!html || !/<\/html>/i.test(html)) {
    return { complete: false, html: null };
  }
  const openScripts = html.match(/<script\b/gi)?.length || 0;
  const closeScripts = html.match(/<\/script>/gi)?.length || 0;
  if (openScripts > closeScripts) {
    return { complete: false, html: null };
  }
  const openStyles = html.match(/<style\b/gi)?.length || 0;
  const closeStyles = html.match(/<\/style>/gi)?.length || 0;
  if (openStyles > closeStyles) {
    return { complete: false, html: null };
  }
  return { complete: true, html };
}

/**
 * Finds the most recent generated HTML artifact in a conversation.
 */
export function findLatestHtmlArtifact(
  messages: ChatMessage[]
): { messageId: string; html: string } | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.role !== 'assistant' || msg.isError) continue;
    const html = extractHtmlFromMessage(msg.content);
    if (html) {
      return { messageId: msg.id, html };
    }
  }
  return null;
}

/**
 * Removes large fenced or raw HTML blocks from the chat bubble prose inside Build modes
 * so the conversation stays clean while code is available on demand.
 */
export function stripHtmlBlocksForBuildChat(content: string): string {
  const cleaned = content
    .replace(/```(?:html|htm)\s*\n[\s\S]*?```/gi, '')
    .replace(/```[a-zA-Z]*\s*\n[\s\S]*?<!doctype\s+html[\s\S]*?```/gi, '')
    .replace(/```(?:html|htm)\s*\n[\s\S]*$/gi, '')
    .replace(/<!doctype\s+html[\s\S]*?<\/html>/gi, '')
    .replace(/<!doctype\s+html[\s\S]*$/gi, '')
    .replace(/<html\b[\s\S]*?<\/html>/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return cleaned;
}

/**
 * Keeps only up to `maxLines` concise plain lines of prose for Build / Website / Game chat cards.
 */
export function limitBuildProseLines(prose: string, maxLines = 3): string {
  if (!prose) return '';
  const lines = prose
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('```'));
  if (lines.length === 0) return '';
  return lines.slice(0, maxLines).join('\n');
}

/**
 * Extracts a clean display title from the HTML `<title>` element if present.
 */
export function extractHtmlTitle(html: string, fallback: string): string {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match?.[1]) return fallback;
  const decoded = match[1]
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
  return decoded && decoded.length <= 80 ? decoded : fallback;
}

const ERROR_BRIDGE_SCRIPT = `<script>
(function () {
  var reported = false;
  function sendErr(msg, line, col) {
    if (reported) return;
    reported = true;
    try {
      window.parent.postMessage({
        source: 'xavrox-preview-error',
        message: String(msg || 'Unknown runtime error').slice(0, 400),
        line: typeof line === 'number' ? line : undefined,
        col: typeof col === 'number' ? col : undefined
      }, '*');
    } catch (_) {}
  }
  window.addEventListener('error', function (event) {
    var msg = (event && event.message) || (event && event.error && event.error.message) || 'JavaScript error';
    sendErr(msg, event && event.lineno, event && event.colno);
  }, true);
  window.addEventListener('unhandledrejection', function (event) {
    var reason = event && event.reason;
    var msg = (reason && reason.message) ? reason.message : String(reason || 'Unhandled promise rejection');
    sendErr(msg);
  });
})();
</script>`;

/**
 * Injects a tiny error-capture listener at the top of an HTML document strictly for
 * live preview iframe diagnostics (never persisted or downloaded).
 */
export function injectIframeErrorBridge(html: string): string {
  if (!html) return html;
  if (/<head\b[^>]*>/i.test(html)) {
    return html.replace(/<head\b[^>]*>/i, (tag) => `${tag}\n${ERROR_BRIDGE_SCRIPT}`);
  }
  if (/<html\b[^>]*>/i.test(html)) {
    return html.replace(/<html\b[^>]*>/i, (tag) => `${tag}\n<head>${ERROR_BRIDGE_SCRIPT}</head>`);
  }
  if (/<!doctype\s+html[^>]*>/i.test(html)) {
    return html.replace(/<!doctype\s+html[^>]*>/i, (tag) => `${tag}\n${ERROR_BRIDGE_SCRIPT}`);
  }
  return `${ERROR_BRIDGE_SCRIPT}\n${html}`;
}

/**
 * Creates a safe, readable .html download filename from the chat title and mode.
 */
export function buildHtmlFilename(title: string, mode: AppMode): string {
  const fallback =
    mode === 'website'
      ? 'xavrox-website'
      : mode === 'game'
        ? 'xavrox-game'
        : 'xavrox-app';
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const base = slug.length >= 3 ? slug : fallback;
  return base.endsWith('.html') ? base : `${base}.html`;
}

/**
 * Triggers a client-side download of the generated single-file HTML artifact.
 */
export function downloadHtmlFile(html: string, filename: string): void {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
