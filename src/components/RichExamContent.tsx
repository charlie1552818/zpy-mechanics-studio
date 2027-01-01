import { Fragment, useEffect, useId, useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import katex from 'katex';
import { tokenizeAutoMath } from '../utils/autoMath';

let mermaidInitialized = false;

function CodeBlockWithTools({ code, lang }: { code: string; lang?: string }) {
  const [copied, setCopied] = useState(false);
  const lines = useMemo(() => code.replace(/\n$/, '').split('\n'), [code]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = code;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="code-card">
      <div className="code-card__head">
        <span className="code-card__lang">{lang ? lang.toUpperCase() : 'CODE'}</span>
        <button type="button" className="btn btn--ghost btn--xs" onClick={handleCopy}>
          {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
          <span>{copied ? '已复制' : '复制代码'}</span>
        </button>
      </div>
      <pre className="exam-code-block">
        <code>
          {lines.map((line, i) => (
            <span key={i} className="code-line">
              <span className="code-line__num num" aria-hidden="true">
                {i + 1}
              </span>
              <span className="code-line__text">{line || ' '}</span>
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
}

async function getMermaid() {
  const mod = await import('mermaid');
  const mermaid = mod.default;
  if (!mermaidInitialized) {
    mermaid.initialize({
      startOnLoad: false,
      theme: 'base',
      securityLevel: 'loose',
      themeVariables: {
        background: '#F8F6F1',
        primaryColor: '#EFEAE0',
        primaryTextColor: '#1B1A17',
        primaryBorderColor: '#1B1A17',
        lineColor: '#4A4740',
        secondaryColor: '#EAE4D6',
        tertiaryColor: '#F8F6F1',
        edgeLabelBackground: '#F8F6F1',
        fontFamily: '"PingFang SC", "苹方", "苹方 常规", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
        fontSize: '13px',
      },
    });
    mermaidInitialized = true;
  }
  return mermaid;
}

function MermaidDiagram({ code }: { code: string }) {
  const rawId = useId();
  const safeId = useMemo(() => `mmd_${rawId.replace(/[^a-zA-Z0-9]/g, '')}`, [rawId]);
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [showSource, setShowSource] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setSvg(null);
    setFailed(false);

    (async () => {
      try {
        const mermaid = await getMermaid();
        const result = await mermaid.render(`${safeId}_${Date.now()}`, code);
        if (!cancelled) {
          setSvg(result.svg);
        }
      } catch {
        if (!cancelled) {
          setFailed(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [code, safeId]);

  return (
    <div className="mermaid-box">
      <div className="mermaid-box__head">
        <span className="mermaid-box__label">结构化拓扑 / 时序图示</span>
        <button
          type="button"
          className="btn btn--quiet btn--sm"
          onClick={() => setShowSource((v) => !v)}
        >
          {showSource ? '返回图示' : '查看源码'}
        </button>
      </div>
      {showSource || failed ? (
        <pre className="exam-code-block">
          <code>{code}</code>
        </pre>
      ) : svg ? (
        <div
          className="mermaid-box__svg"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : (
        <div className="mermaid-box__loading">正在绘制图示…</div>
      )}
    </div>
  );
}

export function renderLatexHtml(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr.trim(), {
      throwOnError: false,
      displayMode,
      strict: 'ignore',
      minRuleThickness: 0.085,
    });
  } catch {
    return expr;
  }
}

export function stripMarkdownPlain(text: string): string {
  return text
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
    .replace(/==([^=\n]+)==/g, '$1')
    .replace(/\$\$([^$]+)\$\$/g, '$1')
    .replace(/\$([^$\n]+)\$/g, '$1')
    .replace(/\\\[([\s\S]+?)\\\]/g, '$1')
    .replace(/\\\(([^)\n]+)\\\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\\text\{([^}]+)\}/g, '$1')
    .replace(/\\times/g, '×')
    .replace(/\s+/g, ' ')
    .trim();
}

function renderAutoMathRuns(segment: string, autoMath: boolean) {
  if (!autoMath) return segment;
  const parts = tokenizeAutoMath(segment);
  if (parts.length === 0) return segment;
  if (parts.length === 1 && parts[0].kind === 'text') return segment;
  return (
    <>
      {parts.map((p, i) =>
        p.kind === 'text' ? (
          <Fragment key={i}>{p.val}</Fragment>
        ) : (
          <span
            key={i}
            className="katex-inline-wrap katex-inline-wrap--auto"
            dangerouslySetInnerHTML={{ __html: renderLatexHtml(p.val, false) }}
          />
        ),
      )}
    </>
  );
}

/**
 * Inject ==...== around exact occurrences of `highlight` outside math/code blocks
 * so passages containing both KaTeX math and highlight phrases render amber <mark> cleanly.
 */
function applyHighlightDirective(source: string, highlight?: string): string {
  if (!highlight || !highlight.trim()) return source;
  const target = highlight.trim();
  if (target.length < 2) return source;
  // Direct exact match (even if the highlight itself includes $...$ math!)
  const lowerSrc = source.toLowerCase();
  const lowerTgt = target.toLowerCase();
  const idx = lowerSrc.indexOf(lowerTgt);
  if (idx !== -1) {
    const before = source.slice(0, idx);
    const matched = source.slice(idx, idx + target.length);
    const after = source.slice(idx + target.length);
    if (!before.endsWith('==') && !after.startsWith('==')) {
      return `${before}==${matched}==${after}`;
    }
  }
  // Fallback: tolerate markdown **bold** delimiters around words inside source
  const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const flexPattern = escaped.replace(/\s+/g, '(?:\\*{1,2})?\\s+(?:\\*{1,2})?');
  try {
    const flexRe = new RegExp(`(?:\\*{2})?${flexPattern}(?:\\*{2})?`, 'i');
    const fm = flexRe.exec(source);
    if (fm && fm.index !== undefined) {
      const before = source.slice(0, fm.index);
      const matched = fm[0];
      const after = source.slice(fm.index + matched.length);
      if (!before.endsWith('==') && !after.startsWith('==')) {
        return `${before}==${matched}==${after}`;
      }
    }
  } catch {
    // ignore regex errors
  }
  return source;
}

export function RichInline({
  text,
  highlight,
  autoMath = true,
}: {
  text: string;
  highlight?: string;
  autoMath?: boolean;
}) {
  const prepared = useMemo(
    () => (highlight ? applyHighlightDirective(text, highlight) : text),
    [text, highlight],
  );

  const nodes = useMemo(() => {
    const out: Array<
      | { kind: 'text'; val: string }
      | { kind: 'mark'; val: string }
      | { kind: 'bold'; val: string }
      | { kind: 'italic'; val: string }
      | { kind: 'code'; val: string }
      | { kind: 'math'; val: string; display: boolean }
    > = [];
    const re =
      /\\\$|==([^\n]+?)==|\$\$([^$]+)\$\$|\\\[([\s\S]+?)\\\]|\$((?:\\.|[^$\\\n])+?)\$|\\\(([^\n]+?)\\\)|\*\*((?:\$(?:\\.|[^$\\\n])+\$|[^*]|(?:\*(?!\*)))+?)\*\*|`([^`\n]+)`|\*((?:\$(?:\\.|[^$\\\n])+\$|[^*\n])+?)\*/g;
    let last = 0;
    let m: RegExpExecArray | null;

    while ((m = re.exec(prepared)) !== null) {
      if (m.index > last) {
        out.push({ kind: 'text', val: prepared.slice(last, m.index) });
      }
      if (m[0] === '\\$') {
        out.push({ kind: 'text', val: '$' });
      } else if (m[1] !== undefined) {
        out.push({ kind: 'mark', val: m[1] });
      } else if (m[2] !== undefined) {
        out.push({ kind: 'math', val: m[2], display: true });
      } else if (m[3] !== undefined) {
        out.push({ kind: 'math', val: m[3], display: true });
      } else if (m[4] !== undefined) {
        out.push({ kind: 'math', val: m[4], display: false });
      } else if (m[5] !== undefined) {
        out.push({ kind: 'math', val: m[5], display: false });
      } else if (m[6] !== undefined) {
        out.push({ kind: 'bold', val: m[6] });
      } else if (m[7] !== undefined) {
        out.push({ kind: 'code', val: m[7] });
      } else if (m[8] !== undefined) {
        out.push({ kind: 'italic', val: m[8] });
      }
      last = m.index + m[0].length;
    }
    if (last < prepared.length) {
      out.push({ kind: 'text', val: prepared.slice(last) });
    }
    return out;
  }, [prepared]);

  return (
    <>
      {nodes.map((node, idx) => {
        if (node.kind === 'text') {
          return <Fragment key={idx}>{renderAutoMathRuns(node.val, autoMath)}</Fragment>;
        }
        if (node.kind === 'mark') {
          return (
            <mark key={idx} className="verbatim-mark">
              <RichInline text={node.val} autoMath={autoMath} />
            </mark>
          );
        }
        if (node.kind === 'bold') {
          return (
            <strong key={idx}>
              <RichInline text={node.val} autoMath={autoMath} />
            </strong>
          );
        }
        if (node.kind === 'italic') {
          return (
            <em key={idx}>
              <RichInline text={node.val} autoMath={autoMath} />
            </em>
          );
        }
        if (node.kind === 'code') {
          return (
            <code key={idx} className="inline-code">
              {node.val}
            </code>
          );
        }
        return (
          <span
            key={idx}
            className={node.display ? 'katex-display-wrap' : 'katex-inline-wrap'}
            dangerouslySetInnerHTML={{ __html: renderLatexHtml(node.val, node.display) }}
          />
        );
      })}
    </>
  );
}

type Block =
  | { kind: 'heading'; text: string }
  | { kind: 'mermaid'; code: string }
  | { kind: 'mathblock'; expr: string; trailing?: string }
  | { kind: 'image'; alt: string; src: string }
  | { kind: 'code'; lang: string; code: string }
  | { kind: 'table'; headers: string[]; rows: string[][] }
  | { kind: 'list'; items: Array<{ indent: number; text: string }> }
  | { kind: 'quote'; lines: string[] }
  | { kind: 'para'; text: string };

/** Math/code-aware Markdown table splitter: never splits on | inside $...$, \(...\), or `...` */
function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|') && !trimmed.endsWith('\\|')) trimmed = trimmed.slice(0, -1);

  const cells: string[] = [];
  let buf = '';
  let inCode = false;
  let inMathDollar = false;
  let inMathParen = false;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    const next = trimmed[i + 1];
    if (ch === '\\' && next) {
      if (!inCode && next === '(') inMathParen = true;
      else if (!inCode && next === ')') inMathParen = false;
      if (next === '|' && !inMathDollar && !inMathParen && !inCode) {
        buf += '|';
        i += 1;
        continue;
      }
      buf += ch + next;
      i += 1;
      continue;
    }
    if (ch === '`' && !inMathDollar && !inMathParen) {
      inCode = !inCode;
      buf += ch;
      continue;
    }
    if (ch === '$' && !inCode) {
      inMathDollar = !inMathDollar;
      buf += ch;
      continue;
    }
    if (ch === '|' && !inCode && !inMathDollar && !inMathParen) {
      cells.push(buf.trim());
      buf = '';
      continue;
    }
    buf += ch;
  }
  cells.push(buf.trim());
  return cells;
}

function isTableSeparator(line: string): boolean {
  const cells = splitTableRow(line);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code / mermaid block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim().toLowerCase();
      const buf: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        buf.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      const code = buf.join('\n').trimEnd();
      if (lang === 'mermaid') {
        blocks.push({ kind: 'mermaid', code });
      } else {
        blocks.push({ kind: 'code', lang, code });
      }
      continue;
    }

    // Standalone display LaTeX block ($$...$$ with optional trailing punctuation, or multi-line $$\n...\n$$)
    if (trimmed.startsWith('$$')) {
      const singleMatch = trimmed.match(/^\$\$(.+?)\$\$([。，；：,.!?！？]*)$/);
      if (singleMatch) {
        blocks.push({
          kind: 'mathblock',
          expr: singleMatch[1].trim(),
          trailing: singleMatch[2] || undefined,
        });
        i += 1;
        continue;
      }
      const mBuf: string[] = [];
      const firstRest = trimmed.slice(2).trim();
      if (firstRest) mBuf.push(firstRest);
      i += 1;
      while (i < lines.length && !/\$\$[。，；：,.!?！？]*$/.test(lines[i].trim())) {
        mBuf.push(lines[i]);
        i += 1;
      }
      let trailing: string | undefined;
      if (i < lines.length) {
        const endLine = lines[i].trim();
        const endMatch = endLine.match(/^(.*?)\$\$([。，；：,.!?！？]*)$/);
        if (endMatch) {
          if (endMatch[1].trim()) mBuf.push(endMatch[1].trim());
          if (endMatch[2]) trailing = endMatch[2];
        }
        i += 1;
      }
      blocks.push({ kind: 'mathblock', expr: mBuf.join('\n').trim(), trailing });
      continue;
    }

    // Standalone \[ ... \] display math block
    if (trimmed.startsWith('\\[')) {
      const singleBracket = trimmed.match(/^\\\[(.+?)\\\]([。，；：,.!?！？]*)$/);
      if (singleBracket) {
        blocks.push({
          kind: 'mathblock',
          expr: singleBracket[1].trim(),
          trailing: singleBracket[2] || undefined,
        });
        i += 1;
        continue;
      }
      const mBuf: string[] = [];
      const firstRest = trimmed.slice(2).trim();
      if (firstRest) mBuf.push(firstRest);
      i += 1;
      while (i < lines.length && !/\\\][。，；：,.!?！？]*$/.test(lines[i].trim())) {
        mBuf.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) {
        const endMatch = lines[i].trim().match(/^(.*?)\\\]([。，；：,.!?！？]*)$/);
        if (endMatch && endMatch[1].trim()) mBuf.push(endMatch[1].trim());
        i += 1;
      }
      blocks.push({ kind: 'mathblock', expr: mBuf.join('\n').trim() });
      continue;
    }

    // Standalone markdown image ![alt](src)
    const imgMatch = trimmed.match(/^!\[(.*)\]\(([^()\s]+)\)$/);
    if (imgMatch) {
      blocks.push({ kind: 'image', alt: imgMatch[1].trim(), src: imgMatch[2].trim() });
      i += 1;
      continue;
    }

    // Subheading (### or ####)
    if (/^#{2,5}\s+/.test(trimmed)) {
      blocks.push({ kind: 'heading', text: trimmed.replace(/^#{2,5}\s+/, '') });
      i += 1;
      continue;
    }

    // Markdown table
    if (
      trimmed.startsWith('|') &&
      i + 1 < lines.length &&
      lines[i + 1].trim().startsWith('|') &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      blocks.push({ kind: 'table', headers, rows });
      continue;
    }

    // Bullet list
    if (/^\s*[-*]\s+/.test(line)) {
      const items: Array<{ indent: number; text: string }> = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        const m = lines[i].match(/^(\s*)[-*]\s+(.*)$/);
        if (m) {
          items.push({ indent: m[1].length >= 2 ? 1 : 0, text: m[2].trim() });
        }
        i += 1;
      }
      blocks.push({ kind: 'list', items });
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ kind: 'quote', lines: qLines });
      continue;
    }

    // Normal paragraph
    const pLines: string[] = [line];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('$$') &&
      !lines[i].trim().startsWith('\\[') &&
      !/^!\[(.*)\]\(([^()\s]+)\)$/.test(lines[i].trim()) &&
      !/^#{2,5}\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith('|') &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !lines[i].trim().startsWith('>')
    ) {
      pLines.push(lines[i]);
      i += 1;
    }
    blocks.push({ kind: 'para', text: pLines.join('\n') });
  }

  return blocks;
}

export function RichExamContent({
  markdown,
  highlight,
}: {
  markdown: string;
  highlight?: string;
}) {
  const blocks = useMemo(() => parseBlocks(markdown), [markdown]);

  return (
    <div className="rich-exam">
      {blocks.map((block, idx) => {
        if (block.kind === 'heading') {
          return (
            <h4 key={idx} className="rich-exam__subhead">
              <RichInline text={block.text} highlight={highlight} />
            </h4>
          );
        }
        if (block.kind === 'mermaid') {
          return <MermaidDiagram key={idx} code={block.code} />;
        }
        if (block.kind === 'mathblock') {
          return (
            <div
              key={idx}
              className="katex-block-wrap"
              dangerouslySetInnerHTML={{ __html: renderLatexHtml(block.expr, true) }}
            />
          );
        }
        if (block.kind === 'image') {
          const resolvedSrc = /^https?:\/\//i.test(block.src)
            ? block.src
            : `${import.meta.env.BASE_URL}${block.src.replace(/^\//, '')}`;
          const isOrigMono = /figures\/orig-/.test(block.src);
          const showCaption = Boolean(block.alt && block.alt.trim() && !/^原卷图/.test(block.alt.trim()));
          return (
            <figure
              key={idx}
              className={isOrigMono ? 'rich-exam__figure rich-exam__figure--orig' : 'rich-exam__figure'}
            >
              <img
                src={resolvedSrc}
                alt={block.alt || '原卷配图'}
                className="rich-exam__img"
                loading="lazy"
              />
              {showCaption && (
                <figcaption className="rich-exam__figcaption">
                  <RichInline text={block.alt} />
                </figcaption>
              )}
            </figure>
          );
        }
        if (block.kind === 'code') {
          return <CodeBlockWithTools key={idx} code={block.code} lang={block.lang} />;
        }
        if (block.kind === 'table') {
          return (
            <div key={idx} className="exam-table-scroll">
              <table className="bundle-table exam-md-table">
                <thead>
                  <tr>
                    {block.headers.map((h, hi) => (
                      <th key={hi}>
                        <RichInline text={h} highlight={highlight} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, ri) => (
                    <tr key={ri}>
                      {block.headers.map((_, ci) => (
                        <td key={ci}>
                          <RichInline text={row[ci] ?? ''} highlight={highlight} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (block.kind === 'list') {
          return (
            <ul key={idx} className="rich-exam__list">
              {block.items.map((item, ii) => (
                <li
                  key={ii}
                  className={item.indent > 0 ? 'rich-exam__li rich-exam__li--nested' : 'rich-exam__li'}
                >
                  <RichInline text={item.text} highlight={highlight} />
                </li>
              ))}
            </ul>
          );
        }
        if (block.kind === 'quote') {
          return (
            <blockquote key={idx} className="rich-exam__quote">
              {block.lines.map((line, li) => (
                <div key={li}>
                  <RichInline text={line} highlight={highlight} />
                </div>
              ))}
            </blockquote>
          );
        }
        return (
          <p key={idx} className="rich-exam__para">
            {block.text.split('\n').map((seg, si, arr) => (
              <span key={si}>
                <RichInline text={seg} highlight={highlight} />
                {si < arr.length - 1 && <br />}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}
