import { Fragment, useMemo, useState } from 'react';
import katex from 'katex';
import { BookOpen, Check, Copy } from 'lucide-react';
import type { TextbookLocator, VerbatimCitation } from '../types';

function safeRenderKatex(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr.trim(), {
      throwOnError: false,
      displayMode,
      strict: 'ignore',
      minRuleThickness: 0.075,
    });
  } catch {
    return expr;
  }
}

function renderPlainWithHighlight(segment: string, highlight?: string) {
  if (!highlight || !highlight.trim()) return segment;
  const q = highlight.trim();
  const lowerSeg = segment.toLowerCase();
  const lowerQ = q.toLowerCase();
  const parts: Array<string | { mark: string }> = [];
  let cursor = 0;
  let pos = lowerSeg.indexOf(lowerQ, cursor);
  while (pos !== -1) {
    if (pos > cursor) parts.push(segment.slice(cursor, pos));
    parts.push({ mark: segment.slice(pos, pos + q.length) });
    cursor = pos + q.length;
    pos = lowerSeg.indexOf(lowerQ, cursor);
  }
  if (cursor < segment.length) parts.push(segment.slice(cursor));
  if (parts.length === 1 && typeof parts[0] === 'string') return segment;
  return (
    <>
      {parts.map((p, idx) =>
        typeof p === 'string' ? (
          <Fragment key={idx}>{p}</Fragment>
        ) : (
          <mark key={idx} className="verbatim-mark">
            {p.mark}
          </mark>
        ),
      )}
    </>
  );
}

function cleanSnippetRaw(text: string, stripBoxDrawing: boolean): string {
  let out = text;
  if (stripBoxDrawing) {
    // Clean Word table box-drawing borders (│ ─ ┌ ┐ └ ┘ ├ ┤ ┬ ┴ ┼ ┃ ━ ═) into tidy separators
    out = out
      .replace(/[┌┐└┘├┤┬┴┼─━═]{2,}/g, ' ')
      .replace(/\s*[│┃║]\s*/g, ' · ')
      .replace(/^\s*·\s*|\s*·\s*$/g, '')
      .replace(/(\s*·\s*){2,}/g, ' · ')
      .replace(/\s{2,}/g, ' ');
  }
  return out;
}

/**
 * Renders verbatim textbook quotes and search snippets cleanly:
 * - Parses $$...$$, $...$, `code`, **bold**, and bare LaTeX expressions (\times, \le, \text{...}, \frac{...}{...}) via KaTeX
 * - Cleans Word box-drawing border artifacts when requested
 * - Highlights search or key phrases with a marker-style <mark className="verbatim-mark">
 */
export function HighlightedText({
  text,
  highlight,
  cleanBoxDrawing = false,
}: {
  text: string;
  highlight?: string;
  cleanBoxDrawing?: boolean;
}) {
  const tokens = useMemo(() => {
    const cleaned = cleanSnippetRaw(text, cleanBoxDrawing);
    const out: Array<
      | { kind: 'text'; val: string }
      | { kind: 'math'; val: string; display: boolean }
      | { kind: 'code'; val: string }
      | { kind: 'bold'; val: string }
    > = [];

    const re =
      /\$\$([^$]+)\$\$|\$([^$\n]+)\$|`([^`\n]+)`|\*\*([^*\n]+)\*\*|(\\(?:frac\{[^{}]+\}\{[^{}]+\}|(?:text|mathrm|operatorname|mathbf)\{[^{}]+\}|(?:times|cdot|le|leq|ge|geq|neq|ne|approx|pm|infty|dots|cdots|ldots|to|rightarrow|leftarrow|Rightarrow|in|notin|subset|cup|cap|lfloor|rfloor|lceil|rceil|log_2|log|sum|prod)\b))/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(cleaned)) !== null) {
      if (m.index > last) {
        out.push({ kind: 'text', val: cleaned.slice(last, m.index) });
      }
      if (m[1] !== undefined) {
        out.push({ kind: 'math', val: m[1], display: true });
      } else if (m[2] !== undefined) {
        out.push({ kind: 'math', val: m[2], display: false });
      } else if (m[3] !== undefined) {
        out.push({ kind: 'code', val: m[3] });
      } else if (m[4] !== undefined) {
        out.push({ kind: 'bold', val: m[4] });
      } else if (m[5] !== undefined) {
        out.push({ kind: 'math', val: m[5], display: false });
      }
      last = re.lastIndex;
    }
    if (last < cleaned.length) {
      out.push({ kind: 'text', val: cleaned.slice(last) });
    }
    return out;
  }, [text, cleanBoxDrawing]);

  return (
    <>
      {tokens.map((tok, i) => {
        if (tok.kind === 'math') {
          return (
            <span
              key={i}
              className={tok.display ? 'katex-display-wrap' : 'katex-inline-wrap'}
              dangerouslySetInnerHTML={{ __html: safeRenderKatex(tok.val, tok.display) }}
            />
          );
        }
        if (tok.kind === 'code') {
          return (
            <code key={i} className="inline-code">
              {tok.val}
            </code>
          );
        }
        if (tok.kind === 'bold') {
          return <strong key={i}>{renderPlainWithHighlight(tok.val, highlight)}</strong>;
        }
        return <Fragment key={i}>{renderPlainWithHighlight(tok.val, highlight)}</Fragment>;
      })}
    </>
  );
}

export function LocatorBar({
  locator,
  onOpenContext,
}: {
  locator: TextbookLocator;
  onOpenContext: (corpusId: string, highlight?: string) => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(locator.searchPrefix);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = locator.searchPrefix;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const shortDoc = locator.docFile.replace(/\.pdf$|\.md$|\.tex$|\.docx$/i, '').slice(0, 34);

  return (
    <div className="locator-bar">
      <div className="locator-bar__breadcrumb">
        <span>{locator.chapter}</span>
        {locator.section && (
          <>
            <span className="locator-sep" aria-hidden="true">›</span>
            <span>{locator.section}</span>
          </>
        )}
        {locator.page && (
          <>
            <span className="locator-sep" aria-hidden="true">›</span>
            <span className="num">{locator.page}</span>
          </>
        )}
        <span className="locator-dot" aria-hidden="true">·</span>
        <span className="locator-file">{shortDoc}</span>
        <span className="locator-dot" aria-hidden="true">·</span>
        <span className="num">第 {locator.paraIndex} 段</span>
      </div>

      <div className="locator-actions">
        <button
          type="button"
          className="btn btn--ghost btn--xs"
          onClick={handleCopy}
          title={`复制段首「${locator.searchPrefix}」用于 Ctrl+F 检索`}
        >
          {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
          <span>{copied ? '已复制段首' : '复制搜索段首'}</span>
        </button>
        <button
          type="button"
          className="btn btn--ghost btn--xs"
          onClick={() => onOpenContext(locator.corpusId)}
        >
          <BookOpen size={13} aria-hidden="true" />
          <span>原书上下文</span>
        </button>
      </div>
    </div>
  );
}

export function VerbatimCitationBlock({
  citation,
  onOpenContext,
}: {
  citation: VerbatimCitation;
  onOpenContext: (corpusId: string, highlight?: string) => void;
}) {
  return (
    <div className="verbatim-cite-block">
      <div className="verbatim-cite-quote">
        「<HighlightedText text={citation.quote} />」
      </div>
      <LocatorBar
        locator={citation}
        onOpenContext={(id) => onOpenContext(id, citation.quote)}
      />
    </div>
  );
}
