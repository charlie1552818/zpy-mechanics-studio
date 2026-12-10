import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  FileText,
  Layers,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ContextDrawerTarget, CoreMethodsDataset } from '../types';
import { RichExamContent, RichInline } from './RichExamContent';
import { PdfRegionClip } from './PdfRegionClip';
import {
  formatPageRange,
  loadReadRefKeys,
  makeRefReadKey,
  subscribeReadRefChanges,
} from '../utils/refReadStore';

type PdfOpenTarget = Extract<ContextDrawerTarget, { kind: 'pdf' }>;

interface CoreMethodsPanelProps {
  dataset: CoreMethodsDataset;
  activeMethodId: string;
  onSelectMethod: (id: string) => void;
  onReturnToQuestion: () => void;
  currentQuestionLabel: string;
  onJumpAnchorQuestion?: () => void;
  isOnAnchorQuestion?: boolean;
  onOpenPdf: (target: PdfOpenTarget) => void;
  onOpenExerciseBank?: () => void;
}

export function CoreMethodsPanel({
  dataset,
  activeMethodId,
  onSelectMethod,
  onReturnToQuestion,
  currentQuestionLabel,
  onJumpAnchorQuestion,
  isOnAnchorQuestion,
  onOpenPdf,
  onOpenExerciseBank,
}: CoreMethodsPanelProps) {
  const baseUrl = import.meta.env.BASE_URL;
  const [openRefPreviews, setOpenRefPreviews] = useState<Record<string, boolean>>({});
  const [openExPreviews, setOpenExPreviews] = useState<Record<string, boolean>>({});
  const [openExSolutions, setOpenExSolutions] = useState<Record<string, boolean>>({});
  const [showMatrix, setShowMatrix] = useState<boolean>(true);
  const [zoom, setZoom] = useState<number>(1.0);
  const [readRefKeys, setReadRefKeys] = useState<Record<string, number>>(() => loadReadRefKeys());

  useEffect(() => subscribeReadRefChanges(() => setReadRefKeys(loadReadRefKeys())), []);

  const methodIndex = useMemo(() => {
    const idx = dataset.methods.findIndex((m) => m.id === activeMethodId);
    return idx >= 0 ? idx : 0;
  }, [dataset.methods, activeMethodId]);

  const method = dataset.methods[methodIndex];
  const prevMethod = methodIndex > 0 ? dataset.methods[methodIndex - 1] : null;
  const nextMethod =
    methodIndex < dataset.methods.length - 1 ? dataset.methods[methodIndex + 1] : null;

  const toggleRefPreview = (id: string) =>
    setOpenRefPreviews((prev) => ({ ...prev, [id]: !prev[id] }));
  const toggleExPreview = (id: string) =>
    setOpenExPreviews((prev) => ({ ...prev, [id]: !prev[id] }));
  const toggleExSolution = (id: string) =>
    setOpenExSolutions((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <div className="core-methods-panel">
      {/* Top Return & Method Switcher Header */}
      <header className="cm-panel__head">
        <div className="cm-panel__return-row">
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={onReturnToQuestion}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            <span>返回题目页面（{currentQuestionLabel}）</span>
          </button>

          <div className="btn-group">
            {onJumpAnchorQuestion && !isOnAnchorQuestion && dataset.anchorQuestionLabel && (
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={onJumpAnchorQuestion}
              >
                <Compass size={14} aria-hidden="true" />
                <span>直达 {dataset.anchorQuestionLabel}</span>
              </button>
            )}
            <div className="cm-zoom-group" role="group" aria-label="内嵌原书页缩放">
              <button
                type="button"
                className="btn btn--ghost btn--xs"
                onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.15).toFixed(2)))}
                title="缩小内嵌原书页"
              >
                <ZoomOut size={13} aria-hidden="true" />
              </button>
              <span className="cm-zoom-val num">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                className="btn btn--ghost btn--xs"
                onClick={() => setZoom((z) => Math.min(1.5, +(z + 0.15).toFixed(2)))}
                title="放大内嵌原书页"
              >
                <ZoomIn size={13} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <div className="cm-panel__title-wrap">
          <div className="badge-row">
            <span className="badge badge--accent">核心方法专题 · {method.code} / 04</span>
            <span className={`badge badge--${method.tone === 'warn' ? 'warning' : method.tone === 'success' ? 'success' : 'ink'}`}>
              {method.badge}
            </span>
            <span className="badge num">
              {method.textbookRefs.length} 处原书精确页 · {method.exercises.length} 道配套习题
            </span>
          </div>
          <h2 className="cm-panel__title">
            <RichInline text={method.title} />
          </h2>
          <p className="cm-panel__sub key-highlight-text">
            <RichInline text={method.summary} />
          </p>
        </div>

        {/* 4-Method Quick Switcher */}
        <nav className="cm-method-tabs" aria-label="切换四大核心基本方法">
          {dataset.methods.map((m) => {
            const active = m.id === method.id;
            return (
              <button
                key={m.id}
                type="button"
                className={active ? 'cm-method-tab cm-method-tab--active' : 'cm-method-tab'}
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectMethod(m.id)}
              >
                <span className="cm-method-tab__code num">{m.code}</span>
                <span className="cm-method-tab__label">{m.shortTitle}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Section 1: Rigorous KaTeX Derivation & Sliding Pendulum Walkthrough */}
      <section className="cm-section role-card role-card--question" aria-label="核心推导与滑移摆示范">
        <div className="role-card__meta">
          <div className="badge-row">
            <span className="badge badge--ink">
              <Sparkles size={12} aria-hidden="true" />
              原理解析 · 以滑移摆为例逐行示范
            </span>
          </div>
          <span className="kbd-tip">按 Esc 可一键返回题目页面</span>
        </div>
        <RichExamContent markdown={method.derivationMarkdown} />
      </section>

      {/* Section 2: Exam Tool Selection Matrix */}
      <section className="cm-section cm-matrix-card" aria-label="考场工具选型矩阵">
        <div className="cm-section__head">
          <div>
            <h3 className="cm-section__title">
              <Layers size={16} aria-hidden="true" />
              <span>
                <RichInline text={dataset.selectionMatrix.title} />
              </span>
            </h3>
            <p className="cm-section__hint">
              根据自由度与待求量（频率 / 轨线 / 杆张力 / 零频模态）快速锁定最优求解路径
            </p>
          </div>
          <button
            type="button"
            className="btn btn--ghost btn--xs"
            onClick={() => setShowMatrix((v) => !v)}
          >
            {showMatrix ? '收起对照表' : '展开对照表'}
          </button>
        </div>
        {showMatrix && (
          <div className="table-scroll">
            <table className="compare-table cm-compare-table">
              <thead>
                <tr>
                  {dataset.selectionMatrix.headers.map((h) => (
                    <th key={h}>
                      <RichInline text={h} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {dataset.selectionMatrix.rows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className={rIdx === methodIndex ? 'cm-matrix-row--highlight' : undefined}
                  >
                    {row.map((cell, cIdx) => (
                      <td key={cIdx}>
                        <RichInline text={cell} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Section 3: Exact Local Textbook References with Inline PDF Rendering */}
      <section className="cm-section" aria-label="本地权威教材精确定位">
        <div className="cm-section__head">
          <div>
            <h3 className="cm-section__title">
              <BookOpen size={16} aria-hidden="true" />
              <span>本地权威教材精确到页（{method.textbookRefs.length} 处）</span>
            </h3>
            <p className="cm-section__hint">
              全部基于站内已上传原版教材 PDF 逐页核对；支持直接在本页高清渲染原书页，或打开 PDF 阅读器全本精读
            </p>
          </div>
        </div>

        <div className="cm-ref-list">
          {method.textbookRefs.map((ref) => {
            const isOpen = Boolean(openRefPreviews[ref.id]);
            const endPg = ref.endPageNum && ref.endPageNum >= ref.pageNum ? ref.endPageNum : ref.pageNum;
            const span = endPg - ref.pageNum + 1;
            const isRead = Boolean(readRefKeys[makeRefReadKey(ref.pdfUrl, ref.pageNum, endPg)]);
            return (
              <article key={ref.id} className="cm-ref-card">
                <div className="cm-ref-card__top">
                  <div className="cm-ref-card__info">
                    <div className="badge-row">
                      <span className="badge badge--accent">{ref.bookTitle}</span>
                      <span className="badge num">
                        {formatPageRange(ref.pageNum, endPg)} / {ref.totalPages} 页（共 {span} 页）
                      </span>
                      {isRead && <span className="badge badge--success">✓ 已读完</span>}
                    </div>
                    <h4 className="cm-ref-card__sec">
                      <RichInline text={ref.section} />
                    </h4>
                    <p className="cm-ref-card__note key-highlight-text">
                      <RichInline text={ref.highlightNote} />
                    </p>
                  </div>

                  <div className="cm-ref-card__actions">
                    <button
                      type="button"
                      className={isOpen ? 'btn btn--primary btn--sm' : 'btn btn--secondary btn--sm'}
                      onClick={() => toggleRefPreview(ref.id)}
                    >
                      {isOpen ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                      <span>{isOpen ? '收起原书页' : '展开原书高清页'}</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() =>
                        onOpenPdf({
                          kind: 'pdf',
                          pdfUrl: ref.pdfUrl,
                          title: ref.bookTitle,
                          subtitle: `${ref.section} · 推荐 ${formatPageRange(ref.pageNum, endPg)}`,
                          pageNum: ref.pageNum,
                          sectionStartPage: ref.pageNum,
                          endPageNum: endPg,
                          totalPages: ref.totalPages,
                          downloadUrl: ref.pdfUrl,
                          downloadName: ref.docFile,
                        })
                      }
                    >
                      <FileText size={14} aria-hidden="true" />
                      <span>阅读器 {formatPageRange(ref.pageNum, endPg)}</span>
                    </button>
                  </div>
                </div>

                {isOpen && ref.previewClips && ref.previewClips.length > 0 && (
                  <div className="cm-inline-pdf">
                    <PdfRegionClip
                      pdfUrl={`${baseUrl}${ref.pdfUrl}`}
                      clips={ref.previewClips}
                      zoom={zoom}
                    />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Section 4: Curated Local Textbook Exercises with Inline Problem & Solution Clips */}
      <section className="cm-section" aria-label="本地配套习题精练">
        <div className="cm-section__head">
          <div>
            <h3 className="cm-section__title">
              <CheckCircle2 size={16} aria-hidden="true" />
              <span>本地原书配套习题精练（{method.exercises.length} 题）</span>
            </h3>
            <p className="cm-section__hint">
              直连本地教材原版题面与官方解答裁切，无需跳转外部网页即可边看推导边刷原书母题
            </p>
          </div>
          {onOpenExerciseBank && (
            <button
              type="button"
              className="btn btn--ghost btn--xs"
              onClick={onOpenExerciseBank}
            >
              前往完整教材课后习题库 →
            </button>
          )}
        </div>

        <div className="cm-ex-list">
          {method.exercises.map((ex) => {
            const isExOpen = Boolean(openExPreviews[ex.id]);
            const isSolOpen = Boolean(openExSolutions[ex.id]);
            const hasCollapsibleSol = Boolean(
              ex.hasSolution && ex.solutionPdfPath && ex.solutionClips && ex.solutionClips.length > 0,
            );
            return (
              <article key={ex.id} className="cm-ex-card">
                <div className="cm-ex-card__head">
                  <div className="cm-ex-card__info">
                    <div className="badge-row">
                      <span className="badge badge--ink">{ex.bookTitle}</span>
                      <span className="badge num">原书第 {ex.page} 页</span>
                      {ex.hasSolution && (
                        <span className="badge badge--success">含原书解答</span>
                      )}
                    </div>
                    <h4 className="cm-ex-card__title">
                      <RichInline text={`${ex.number} · ${ex.title}`} />
                    </h4>
                    <p className="cm-ex-card__reason key-highlight-text">
                      <RichInline text={ex.reason} />
                    </p>
                  </div>

                  <div className="cm-ex-card__actions">
                    <button
                      type="button"
                      className={isExOpen ? 'btn btn--primary btn--sm' : 'btn btn--secondary btn--sm'}
                      onClick={() => toggleExPreview(ex.id)}
                    >
                      {isExOpen ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                      <span>{isExOpen ? '收起原题' : '展开原书题面'}</span>
                    </button>

                    {hasCollapsibleSol && (
                      <button
                        type="button"
                        className={isSolOpen ? 'btn btn--primary btn--sm' : 'btn btn--ghost btn--sm'}
                        onClick={() => toggleExSolution(ex.id)}
                      >
                        <CheckCircle2 size={14} aria-hidden="true" />
                        <span>{isSolOpen ? '收起解答' : '揭晓原书解答'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() =>
                        onOpenPdf({
                          kind: 'pdf',
                          pdfUrl: ex.pdfPath,
                          title: ex.bookTitle,
                          subtitle: `${ex.chapterTitle} · ${ex.number}`,
                          pageNum: ex.page,
                          totalPages: ex.totalPages,
                          downloadUrl: ex.pdfPath,
                          downloadName: ex.pdfPath.split('/').pop(),
                        })
                      }
                    >
                      <FileText size={14} aria-hidden="true" />
                      <span>原书 P.{ex.page}</span>
                    </button>
                  </div>
                </div>

                {isExOpen && ex.clips && ex.clips.length > 0 && (
                  <div className="cm-inline-pdf">
                    <div className="cm-inline-pdf__label">
                      <span>原书题面裁切（{ex.bookTitle} · 第 {ex.page} 页）</span>
                    </div>
                    <PdfRegionClip
                      pdfUrl={`${baseUrl}${ex.pdfPath}`}
                      clips={ex.clips}
                      zoom={zoom}
                    />
                  </div>
                )}

                {isSolOpen && hasCollapsibleSol && ex.solutionPdfPath && ex.solutionClips && (
                  <div className="cm-inline-pdf cm-inline-pdf--solution">
                    <div className="cm-inline-pdf__label cm-inline-pdf__label--sol">
                      <CheckCircle2 size={13} aria-hidden="true" />
                      <span>{ex.solutionLabel || `原书解答（第 ${ex.solutionPage ?? ex.page} 页）`}</span>
                    </div>
                    <PdfRegionClip
                      pdfUrl={`${baseUrl}${ex.solutionPdfPath}`}
                      clips={ex.solutionClips}
                      zoom={zoom}
                    />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Bottom Prev / Return / Next Footer */}
      <footer className="quiz-nav-footer cm-panel__footer">
        <button
          type="button"
          className="btn btn--secondary"
          disabled={!prevMethod}
          onClick={() => prevMethod && onSelectMethod(prevMethod.id)}
        >
          <ArrowLeft size={15} aria-hidden="true" />
          <span>{prevMethod ? `方法 ${prevMethod.code}` : '已是第 1 个方法'}</span>
        </button>

        <button
          type="button"
          className="btn btn--primary"
          onClick={onReturnToQuestion}
        >
          <ArrowLeft size={15} aria-hidden="true" />
          <span>返回题目页面</span>
        </button>

        <button
          type="button"
          className="btn btn--secondary"
          disabled={!nextMethod}
          onClick={() => nextMethod && onSelectMethod(nextMethod.id)}
        >
          <span>{nextMethod ? `方法 ${nextMethod.code}` : '已是第 4 个方法'}</span>
          <ArrowRight size={15} aria-hidden="true" />
        </button>
      </footer>
    </div>
  );
}
