import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Flame,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type { ContextDrawerTarget, TopicClozeDataset } from '../types';
import { SITE_CONFIG } from '../data/siteConfig';
import { fetchJsonCached } from '../utils/corpusCache';
import { RichInline } from './RichExamContent';
import { SkeletonCards } from './UiPrimitives';

type PdfOpenTarget = Extract<ContextDrawerTarget, { kind: 'pdf' }>;

interface ClozeProgressState {
  mastered: Record<string, boolean>;
}

const CLOZE_STORAGE_KEY = `${SITE_CONFIG.appId}-cloze-v1`;

function loadClozeProgress(): ClozeProgressState {
  try {
    const raw = window.localStorage.getItem(CLOZE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ClozeProgressState>;
      return { mastered: parsed.mastered ?? {} };
    }
  } catch {
    // ignore storage errors
  }
  return { mastered: {} };
}

function saveClozeProgress(state: ClozeProgressState) {
  try {
    window.localStorage.setItem(CLOZE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

interface ParsedSegment {
  kind: 'text' | 'blank';
  text: string;
  hint?: string;
  blankKey?: string;
  blankIdx?: number;
}

function parseClozeLine(line: string, prefix: string, startCounter: { n: number }): ParsedSegment[] {
  const re = /\{\{([\s\S]+?)\}\}/g;
  const out: ParsedSegment[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) !== null) {
    if (m.index > last) {
      out.push({ kind: 'text', text: line.slice(last, m.index) });
    }
    const rawInner = m[1];
    const parts = rawInner.split('||');
    const answer = parts[0].trim();
    const hint = (parts[1] ?? '点击揭晓关键步骤').trim();
    startCounter.n += 1;
    out.push({
      kind: 'blank',
      text: answer,
      hint,
      blankKey: `${prefix}-b-${startCounter.n}`,
      blankIdx: startCounter.n,
    });
    last = m.index + m[0].length;
  }
  if (last < line.length) {
    out.push({ kind: 'text', text: line.slice(last) });
  }
  return out;
}

function countBlanksInTopic(blocks: Array<{ lines: string[] }>): number {
  let n = 0;
  for (const b of blocks) {
    for (const ln of b.lines) {
      const matches = ln.match(/\{\{[\s\S]+?\}\}/g);
      if (matches) n += matches.length;
    }
  }
  return n;
}

function collectBlankKeys(topicId: string, blocks: Array<{ id: string; lines: string[] }>): string[] {
  const keys: string[] = [];
  blocks.forEach((blk) => {
    const counter = { n: 0 };
    blk.lines.forEach((ln) => {
      const segs = parseClozeLine(ln, `${topicId}-${blk.id}`, counter);
      segs.forEach((s) => {
        if (s.kind === 'blank' && s.blankKey) keys.push(s.blankKey);
      });
    });
  });
  return keys;
}

interface Props {
  onJumpToProblem: (problemId: string) => void;
  onJumpToCard: (cardId: string) => void;
  onOpenPdf: (target: PdfOpenTarget) => void;
}

export function TopicClozeStudio({ onJumpToProblem, onJumpToCard, onOpenPdf }: Props) {
  const [dataset, setDataset] = useState<TopicClozeDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTopicId, setSelectedTopicId] = useState<string>('');
  const [coreOnly, setCoreOnly] = useState<boolean>(false);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [progress, setProgress] = useState<ClozeProgressState>(() => loadClozeProgress());

  const loadData = () => {
    setLoading(true);
    setError(null);
    fetchJsonCached<TopicClozeDataset>('topic-clozes', `${import.meta.env.BASE_URL}topic-clozes.json`)
      .then((d) => {
        setDataset(d);
        if (d.topics.length > 0) {
          setSelectedTopicId((cur) => cur || d.topics[0].id);
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : '加载挖空专题失败');
        setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
  }, []);

  const toggleMastered = (key: string) => {
    setProgress((prev) => {
      const next: ClozeProgressState = {
        mastered: { ...prev.mastered, [key]: !prev.mastered[key] },
      };
      saveClozeProgress(next);
      return next;
    });
  };

  const visibleTopics = useMemo(() => {
    if (!dataset) return [];
    return coreOnly ? dataset.topics.filter((t) => t.isCore) : dataset.topics;
  }, [dataset, coreOnly]);

  const activeTopic = useMemo(() => {
    if (!dataset) return null;
    return (
      visibleTopics.find((t) => t.id === selectedTopicId) ??
      visibleTopics[0] ??
      dataset.topics[0] ??
      null
    );
  }, [dataset, visibleTopics, selectedTopicId]);

  const activeBlankKeys = useMemo(() => {
    if (!activeTopic) return [];
    return collectBlankKeys(activeTopic.id, activeTopic.blocks);
  }, [activeTopic]);

  const allRevealed =
    activeBlankKeys.length > 0 && activeBlankKeys.every((k) => Boolean(revealed[k]));

  const activeMasteredCount = activeBlankKeys.filter((k) => Boolean(progress.mastered[k])).length;

  const totalStats = useMemo(() => {
    if (!dataset) return { totalBlanks: 0, masteredBlanks: 0 };
    let totalBlanks = 0;
    let masteredBlanks = 0;
    for (const t of dataset.topics) {
      const ks = collectBlankKeys(t.id, t.blocks);
      totalBlanks += ks.length;
      masteredBlanks += ks.filter((k) => Boolean(progress.mastered[k])).length;
    }
    return { totalBlanks, masteredBlanks };
  }, [dataset, progress]);

  if (loading) {
    return <SkeletonCards count={4} label="正在加载考纲权重交互挖空专题…" />;
  }

  if (error || !dataset || !activeTopic) {
    return (
      <div className="state-panel state-panel--error">
        <p>专题数据加载失败：{error ?? '暂无专题条目'}</p>
        <button type="button" className="btn btn--primary btn--sm" onClick={loadData}>
          重新加载
        </button>
      </div>
    );
  }

  const handleToggleRevealAll = () => {
    setRevealed((prev) => {
      const next = { ...prev };
      const targetVal = !allRevealed;
      for (const k of activeBlankKeys) {
        next[k] = targetVal;
      }
      return next;
    });
  };

  const handleResetTopic = () => {
    setRevealed((prev) => {
      const next = { ...prev };
      for (const k of activeBlankKeys) delete next[k];
      return next;
    });
    setProgress((prev) => {
      const nextMastered = { ...prev.mastered };
      for (const k of activeBlankKeys) delete nextMastered[k];
      const next = { mastered: nextMastered };
      saveClozeProgress(next);
      return next;
    });
  };

  return (
    <div className="cloze-page">
      <header className="page-header no-print" aria-label="交互挖空专题页眉">
        <div className="page-header__main">
          <h1>{dataset.title}</h1>
          <p className="page-header__sub">{dataset.subtitle}</p>
        </div>
        <div className="page-header__meta">
          <span className="badge badge--accent num">
            全站挖空已掌握 {totalStats.masteredBlanks} / {totalStats.totalBlanks} 空
          </span>
        </div>
      </header>

      <div className="cloze-layout">
        {/* Left Weight-Grouped Rail */}
        <aside className="cloze-rail no-print" aria-label="按考纲权重分组的专题目录">
          <button
            type="button"
            className={coreOnly ? 'btn btn--primary btn--sm cloze-core-cta' : 'btn btn--secondary btn--sm cloze-core-cta'}
            aria-pressed={coreOnly}
            onClick={() => setCoreOnly((v) => !v)}
          >
            <Flame size={14} aria-hidden="true" />
            <span>{coreOnly ? '正在聚焦高频核心重心' : dataset.coreFocusLabel}</span>
          </button>

          {dataset.weightGroups.map((grp) => {
            const grpTopics = visibleTopics.filter((t) => t.weightGroupId === grp.id);
            if (grpTopics.length === 0) return null;
            return (
              <div key={grp.id} className="cloze-rail__group">
                <div className="cloze-rail__group-head">
                  <strong>{grp.label}</strong>
                  <span className="badge badge--xs num">{grp.weightLabel}</span>
                </div>
                <div className="cloze-rail__list">
                  {grpTopics.map((t) => {
                    const ks = collectBlankKeys(t.id, t.blocks);
                    const done = ks.filter((k) => Boolean(progress.mastered[k])).length;
                    const active = t.id === activeTopic.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        className={active ? 'cloze-rail__item cloze-rail__item--active' : 'cloze-rail__item'}
                        aria-current={active ? 'page' : undefined}
                        onClick={() => setSelectedTopicId(t.id)}
                      >
                        <div className="cloze-rail__item-top">
                          <span className="cloze-rail__title">{t.title}</span>
                          {t.isCore && <span className="badge badge--accent badge--xs">核心</span>}
                        </div>
                        <div className="cloze-rail__meta num">
                          <span>{t.weightBadge}</span>
                          <span>
                            {done}/{countBlanksInTopic(t.blocks)} 空
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </aside>

        {/* Right Main Interactive Cloze Workbench */}
        <section className="cloze-stage" aria-label={`专题挖空演练：${activeTopic.title}`}>
          <div className="cloze-stage__head">
            <div className="cloze-stage__titles">
              <div className="badge-row">
                <span className="badge badge--accent">{activeTopic.weightBadge}</span>
                {activeTopic.isCore && <span className="badge badge--warning">高权重重心专题</span>}
                <span className="badge num">
                  本专题进度 {activeMasteredCount} / {activeBlankKeys.length} 空
                </span>
              </div>
              <h2 className="cloze-stage__title">
                <RichInline text={activeTopic.title} />
              </h2>
              <p className="cloze-stage__sub">
                <RichInline text={activeTopic.summary} />
              </p>
            </div>

            <div className="cloze-stage__actions no-print">
              <button
                type="button"
                className={allRevealed ? 'btn btn--secondary btn--sm' : 'btn btn--primary btn--sm'}
                onClick={handleToggleRevealAll}
              >
                {allRevealed ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                <span>{allRevealed ? '全部重新遮挡' : '全部揭晓答案'}</span>
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={handleResetTopic}
                title="清空本专题已揭晓与已掌握标记"
              >
                <RotateCcw size={13} aria-hidden="true" />
                <span>重置</span>
              </button>
            </div>
          </div>

          <div className="cloze-stage__links no-print">
            {activeTopic.relatedProblemId && (
              <button
                type="button"
                className="btn btn--secondary btn--xs"
                onClick={() => onJumpToProblem(activeTopic.relatedProblemId!)}
              >
                <span>直达对应真题精讲</span>
                <ArrowUpRight size={12} aria-hidden="true" />
              </button>
            )}
            {activeTopic.relatedCardId && (
              <button
                type="button"
                className="btn btn--ghost btn--xs"
                onClick={() => onJumpToCard(activeTopic.relatedCardId!)}
              >
                <span>查看关联考点卡</span>
                <ArrowUpRight size={12} aria-hidden="true" />
              </button>
            )}
            {activeTopic.textbookRef && (
              <button
                type="button"
                className="btn btn--ghost btn--xs"
                onClick={() =>
                  onOpenPdf({
                    kind: 'pdf',
                    pdfUrl: activeTopic.textbookRef!.pdfUrl,
                    title: activeTopic.textbookRef!.bookTitle,
                    subtitle: `${activeTopic.textbookRef!.topic} · P.${activeTopic.textbookRef!.pageNum}${
                      activeTopic.textbookRef!.endPageNum && activeTopic.textbookRef!.endPageNum > activeTopic.textbookRef!.pageNum
                        ? `–${activeTopic.textbookRef!.endPageNum}`
                        : ''
                    }`,
                    pageNum: activeTopic.textbookRef!.pageNum,
                    sectionStartPage: activeTopic.textbookRef!.pageNum,
                    endPageNum: activeTopic.textbookRef!.endPageNum ?? activeTopic.textbookRef!.pageNum,
                    totalPages: activeTopic.textbookRef!.totalPages,
                    downloadUrl: activeTopic.textbookRef!.pdfUrl,
                    downloadName: activeTopic.textbookRef!.docFile,
                  })
                }
              >
                <FileText size={12} aria-hidden="true" />
                <span>
                  打开原书 {activeTopic.textbookRef.bookTitle.slice(0, 14)} · P.{activeTopic.textbookRef.pageNum}
                  {activeTopic.textbookRef.endPageNum && activeTopic.textbookRef.endPageNum > activeTopic.textbookRef.pageNum
                    ? `–${activeTopic.textbookRef.endPageNum}`
                    : ''}
                </span>
              </button>
            )}
          </div>

          <div className="cloze-blocks">
            {activeTopic.blocks.map((blk) => {
              const counter = { n: 0 };
              return (
                <article key={blk.id} className="cloze-block">
                  <header className="cloze-block__head">
                    <div className="badge-row">
                      <span className="badge badge--ink badge--xs">
                        <Sparkles size={11} aria-hidden="true" />
                        {blk.badge}
                      </span>
                      <h3 className="cloze-block__title">
                        <RichInline text={blk.title} />
                      </h3>
                    </div>
                  </header>

                  <ol className="cloze-steps">
                    {blk.lines.map((line, lIdx) => {
                      const segs = parseClozeLine(line, `${activeTopic.id}-${blk.id}`, counter);
                      return (
                        <li key={lIdx} className="cloze-step">
                          <div className="cloze-step__content">
                            {segs.map((seg, sIdx) => {
                              if (seg.kind === 'text') {
                                return <RichInline key={sIdx} text={seg.text} />;
                              }
                              const bKey = seg.blankKey!;
                              const isOpen = Boolean(revealed[bKey]);
                              const isOk = Boolean(progress.mastered[bKey]);
                              if (!isOpen) {
                                return (
                                  <button
                                    key={sIdx}
                                    type="button"
                                    className={isOk ? 'cloze-slot cloze-slot--done' : 'cloze-slot'}
                                    onClick={() => setRevealed((prev) => ({ ...prev, [bKey]: true }))}
                                    title={`点击揭晓第 ${seg.blankIdx} 空答案`}
                                  >
                                    <span className="cloze-slot__idx num">#{seg.blankIdx}</span>
                                    <span className="cloze-slot__hint">{seg.hint}</span>
                                    {isOk && <Check size={12} aria-hidden="true" />}
                                  </button>
                                );
                              }
                              return (
                                <span
                                  key={sIdx}
                                  className={isOk ? 'cloze-revealed cloze-revealed--ok' : 'cloze-revealed'}
                                >
                                  <span className="cloze-revealed__ans">
                                    <RichInline text={seg.text} />
                                  </span>
                                  <button
                                    type="button"
                                    className={isOk ? 'cloze-mini-btn cloze-mini-btn--ok' : 'cloze-mini-btn'}
                                    title={isOk ? '已标记掌握（点击取消）' : '标记此空已掌握'}
                                    onClick={() => toggleMastered(bKey)}
                                  >
                                    <CheckCircle2 size={12} aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    className="cloze-mini-btn"
                                    title="重新遮挡此空"
                                    onClick={() => setRevealed((prev) => ({ ...prev, [bKey]: false }))}
                                  >
                                    <EyeOff size={12} aria-hidden="true" />
                                  </button>
                                </span>
                              );
                            })}
                          </div>
                        </li>
                      );
                    })}
                  </ol>

                  {blk.takeaway && (
                    <div className="cloze-block__takeaway key-highlight-text">
                      <strong>核心防错：</strong>
                      <RichInline text={blk.takeaway} />
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
