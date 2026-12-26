import { useState, type ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';
import { isRtlText, isSafeHttpUrl } from '../lib/text';

interface MarkdownRendererProps {
  content: string;
}

interface CodeBlockProps {
  code: string;
  language: string;
}

function CodeBlock({ code, language }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      dir="ltr"
      className="my-3 overflow-hidden rounded-xl border border-neutral-200 bg-[#F4F4F5] text-left"
    >
      <div className="flex items-center justify-between border-b border-neutral-200/80 bg-[#ECECEE] px-3.5 py-2 text-xs text-neutral-600">
        <span className="font-mono-code truncate">{language || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex min-h-[28px] items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-neutral-700 transition-colors hover:bg-white hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-[#008982]"
          aria-label="Copy code block"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#008982]" />
              <span className="text-[#008982]">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 text-[13px] leading-relaxed text-neutral-900">
        <code className="font-mono-code">{code}</code>
      </pre>
    </div>
  );
}

/**
 * Parses inline markdown safely into React elements without any HTML string injection.
 */
function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern =
    /(`[^`\n]+`|\*\*[^*\n]+\*\*|~~[^~\n]+~~|\*[^*\n]+\*|\[[^\]]+\]\(([^)\s]+)\))/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `${keyPrefix}-${tokenIdx++}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          dir="ltr"
          className="font-mono-code mx-0.5 inline-block rounded bg-neutral-100 px-1.5 py-0.5 text-[0.87em] text-[#0F766E]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-neutral-950">
          {renderInline(token.slice(2, -2), key)}
        </strong>
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(
        <del key={key} className="text-neutral-500 line-through">
          {renderInline(token.slice(2, -2), key)}
        </del>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic text-neutral-800">
          {renderInline(token.slice(1, -1), key)}
        </em>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token);
      if (linkMatch && isSafeHttpUrl(linkMatch[2])) {
        nodes.push(
          <a
            key={key}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#008982] underline decoration-[#008982]/45 underline-offset-2 transition-colors hover:text-[#0F766E] hover:decoration-[#0F766E]"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        nodes.push(token);
      }
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function parseTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cells = parseTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

export function MarkdownRenderer({ content }: MarkdownRendererProps) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  let blockIdx = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    const fenceMatch = /^```([a-zA-Z0-9_+#.-]*)\s*$/.exec(line);
    if (fenceMatch) {
      const language = fenceMatch[1] || '';
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push(
        <CodeBlock key={`b-${blockIdx++}`} language={language} code={codeLines.join('\n')} />
      );
      continue;
    }

    if (!line.trim()) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
      blocks.push(<hr key={`b-${blockIdx++}`} className="my-4 border-neutral-200" />);
      i++;
      continue;
    }

    // Heading
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2].trim();
      const rtl = isRtlText(text);
      const className =
        level === 1
          ? 'mt-4 mb-2 font-display text-xl font-semibold text-neutral-950'
          : level === 2
            ? 'mt-4 mb-2 font-display text-lg font-semibold text-neutral-950'
            : 'mt-3 mb-1.5 text-base font-semibold text-neutral-900';
      blocks.push(
        <div
          key={`b-${blockIdx++}`}
          dir={rtl ? 'rtl' : 'ltr'}
          className={`${className} ${rtl ? 'font-urdu text-right' : 'text-left'}`}
        >
          {renderInline(text, `h-${blockIdx}`)}
        </div>
      );
      i++;
      continue;
    }

    // Markdown table
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = parseTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        rows.push(parseTableRow(lines[i]));
        i++;
      }
      const rtlTable = isRtlText(headers.join(' '));
      blocks.push(
        <div
          key={`b-${blockIdx++}`}
          dir={rtlTable ? 'rtl' : 'ltr'}
          className="my-3 overflow-x-auto rounded-xl border border-neutral-200 bg-white"
        >
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-neutral-200 bg-neutral-50">
                {headers.map((h, ci) => (
                  <th
                    key={ci}
                    className={`px-3.5 py-2.5 font-semibold text-neutral-900 ${
                      rtlTable ? 'text-right' : 'text-left'
                    }`}
                  >
                    {renderInline(h, `th-${blockIdx}-${ci}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, ri) => (
                <tr key={ri} className="border-b border-neutral-100 last:border-b-0">
                  {headers.map((_, ci) => (
                    <td
                      key={ci}
                      className={`px-3.5 py-2 text-neutral-800 ${
                        rtlTable ? 'text-right' : 'text-left'
                      }`}
                    >
                      {renderInline(row[ci] ?? '', `td-${blockIdx}-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Blockquote
    if (/^\s*>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      const quoteText = quoteLines.join('\n').trim();
      const rtl = isRtlText(quoteText);
      blocks.push(
        <blockquote
          key={`b-${blockIdx++}`}
          dir={rtl ? 'rtl' : 'ltr'}
          className={`my-3 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-neutral-700 ${
            rtl ? 'font-urdu text-right' : 'text-left'
          }`}
        >
          {renderInline(quoteText, `q-${blockIdx}`)}
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*•]\s+/, ''));
        i++;
      }
      const rtl = isRtlText(items.join(' '));
      blocks.push(
        <ul
          key={`b-${blockIdx++}`}
          dir={rtl ? 'rtl' : 'ltr'}
          className={`my-2.5 list-disc space-y-1.5 text-neutral-800 ${
            rtl ? 'font-urdu pr-5 text-right' : 'pl-5 text-left'
          }`}
        >
          {items.map((item, li) => (
            <li key={li} className={rtl ? 'leading-[1.9]' : 'leading-relaxed'}>
              {renderInline(item, `ul-${blockIdx}-${li}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ''));
        i++;
      }
      const rtl = isRtlText(items.join(' '));
      blocks.push(
        <ol
          key={`b-${blockIdx++}`}
          dir={rtl ? 'rtl' : 'ltr'}
          className={`my-2.5 list-decimal space-y-1.5 text-neutral-800 ${
            rtl ? 'font-urdu pr-5 text-right' : 'pl-5 text-left'
          }`}
        >
          {items.map((item, li) => (
            <li key={li} className={rtl ? 'leading-[1.9]' : 'leading-relaxed'}>
              {renderInline(item, `ol-${blockIdx}-${li}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Standard paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^```/.test(lines[i]) &&
      !/^(#{1,4})\s+/.test(lines[i]) &&
      !/^\s*[-*•]\s+/.test(lines[i]) &&
      !/^\s*\d+[.)]\s+/.test(lines[i]) &&
      !/^\s*>\s?/.test(lines[i]) &&
      !/^\s*([-*_])\1{2,}\s*$/.test(lines[i]) &&
      !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i]);
      i++;
    }

    const joined = paraLines.join('\n');
    const rtl = isRtlText(joined);
    blocks.push(
      <p
        key={`b-${blockIdx++}`}
        dir={rtl ? 'rtl' : 'ltr'}
        className={`my-2 whitespace-pre-wrap break-words text-[15px] text-neutral-900 ${
          rtl ? 'font-urdu text-right leading-[1.95]' : 'text-left leading-7'
        }`}
      >
        {paraLines.map((pl, pi) => (
          <span key={pi}>
            {pi > 0 ? <br /> : null}
            {renderInline(pl, `p-${blockIdx}-${pi}`)}
          </span>
        ))}
      </p>
    );
  }

  return <div className="space-y-1">{blocks}</div>;
}
