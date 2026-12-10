import { useState } from 'react';
import { ArrowRight, BookOpen, Check, ChevronDown, Copy, FileText } from 'lucide-react';
import { RichExamContent, RichInline, stripMarkdownPlain } from './RichExamContent';

export interface TextbookFolioCardProps {
  /** Unique key for aria/labels */
  folioId: string;
  /** Left header page badge, e.g. "P.14–25" or "P76 · ¶12" */
  pageBadge: string;
  /** Optional gold highlight pill, defaults to "★ 必背核心" */
  starBadge?: string;
  /** Whether the user already finished reading this PDF page range */
  isRangeRead?: boolean;
  /** Textbook verbatim excerpt (Markdown + KaTeX $...$) */
  excerpt: string;
  /** Exact core sentence/phrase inside excerpt highlighted in amber + JiangxiZhuokai */
  highlight?: string;
  /** Bottom source locator label, e.g. "Landau《力学》 · 第1章 运动方程 · P.14–25" */
  locatorLabel: string;
  /** Text copied when clicking "复制段首" */
  copyPrefix?: string;
  /** Right column "建议写在该段书旁" margin note (JiangxiZhuokai + KaTeX) */
  marginNote: string;
  /** Checked state for "标记已勾" */
  isChecked: boolean;
  /** Saved personal annotation text */
  customNote: string;
  /** Optional "已自动保存" indicator */
  isSaved?: boolean;
  onToggleChecked: () => void;
  onUpdateNote: (val: string) => void;
  /** Clicking "勾完跳下一处 →" */
  onCheckAndNext?: () => void;
  nextLabel?: string;
  /** Clicking the bottom locator pill to open the exact PDF page range */
  onOpenPdf?: () => void;
  /** Optional "原书上下文" text-corpus button */
  onOpenContext?: () => void;
}

export function TextbookFolioCard({
  folioId,
  pageBadge,
  starBadge = '★ 必背核心',
  isRangeRead = false,
  excerpt,
  highlight,
  locatorLabel,
  copyPrefix,
  marginNote,
  isChecked,
  customNote,
  isSaved = false,
  onToggleChecked,
  onUpdateNote,
  onCheckAndNext,
  nextLabel = '勾完跳下一处',
  onOpenPdf,
  onOpenContext,
}: TextbookFolioCardProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyPrefix = async () => {
    const snippet = (copyPrefix || stripMarkdownPlain(highlight || excerpt)).slice(0, 32);
    try {
      await navigator.clipboard.writeText(snippet);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = snippet;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <article className="folio-pair" id={`folio-${folioId}`}>
      {/* Left: Textbook Verbatim Passage with Warm Amber Highlight (JiangxiZhuokai) */}
      <div className="folio-quote-card">
        <div className="folio-quote-card__head">
          <div className="folio-quote-card__badges">
            <span className="folio-page-tag num">{pageBadge}</span>
            {starBadge && <span className="folio-star-tag">{starBadge}</span>}
            {isRangeRead && <span className="folio-read-tag">✓ 已精读</span>}
          </div>
          <button
            type="button"
            className="folio-copy-btn"
            onClick={handleCopyPrefix}
            title="复制段首关键字，便于在 PDF 或纸质书中快速检索定位"
          >
            {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
            <span>{copied ? '已复制' : '复制段首'}</span>
          </button>
        </div>

        <div className="textbook-quote-body folio-quote-card__body">
          <RichExamContent markdown={excerpt} highlight={highlight} />
        </div>

        <div className="folio-quote-card__foot">
          {onOpenPdf ? (
            <button
              type="button"
              className="folio-locator-pill"
              onClick={onOpenPdf}
              title={`打开原书 PDF 并跳转至 ${pageBadge}`}
            >
              <BookOpen size={13} aria-hidden="true" />
              <span className="folio-locator-pill__text">
                <RichInline text={locatorLabel} autoMath={false} />
              </span>
              <ChevronDown size={13} aria-hidden="true" className="folio-locator-pill__chev" />
            </button>
          ) : (
            <span className="folio-locator-pill folio-locator-pill--static">
              <BookOpen size={13} aria-hidden="true" />
              <span className="folio-locator-pill__text">
                <RichInline text={locatorLabel} autoMath={false} />
              </span>
            </span>
          )}

          {onOpenContext && (
            <button
              type="button"
              className="btn btn--ghost btn--xs"
              onClick={onOpenContext}
              title="查看文本语料前后段上下文"
            >
              <FileText size={12} aria-hidden="true" />
              <span>原文上下文</span>
            </button>
          )}
        </div>
      </div>

      {/* Right: Margin Annotation ("批 建议写在该段书旁") + Auto-Saved Local Note */}
      <aside className="folio-note-card" aria-label="书旁批注与个人笔记">
        <div className="folio-note-card__head">
          <div className="folio-note-card__title">
            <span className="folio-note-stamp" aria-hidden="true">
              批
            </span>
            <span>建议写在该段书旁</span>
          </div>
          <label className={isChecked ? 'folio-check-label folio-check-label--checked' : 'folio-check-label'}>
            <input
              type="checkbox"
              checked={isChecked}
              onChange={onToggleChecked}
            />
            <span>{isChecked ? '已勾掌握' : '标记已勾'}</span>
          </label>
        </div>

        <div className="margin-note-body">
          <RichInline text={marginNote} />
        </div>

        <div className="folio-note-card__editor">
          <textarea
            className="textarea folio-textarea"
            rows={2}
            placeholder="补充我自己的易错提醒或纸质书页码记号…"
            value={customNote}
            onChange={(e) => onUpdateNote(e.target.value)}
            aria-label="补充个人书旁笔记"
          />
          <div className="folio-note-card__foot">
            <span className={isSaved ? 'autosave-badge' : 'autosave-hint'}>
              {isSaved ? (
                <>
                  <Check size={12} aria-hidden="true" />
                  <span>已自动保存到本地</span>
                </>
              ) : (
                '输入即自动保存到本地'
              )}
            </span>

            {onCheckAndNext && (
              <button
                type="button"
                className="folio-next-btn"
                onClick={onCheckAndNext}
              >
                <span>{nextLabel}</span>
                <ArrowRight size={13} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </aside>
    </article>
  );
}
