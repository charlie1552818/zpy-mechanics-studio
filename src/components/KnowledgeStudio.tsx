import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Box,
  Check,
  CheckCheck,
  CheckCircle2,
  FastForward,
  Layers,
  ListFilter,
  Presentation,
  Search,
  X,
} from 'lucide-react';
import type { Chapter, ContextDrawerTarget, KnowledgeCard, Problem, UserAnnotationState } from '../types';
import { RichInline } from './RichExamContent';
import { TextbookFolioCard } from './TextbookFolioCard';
import { PPT_PDF_MAP } from './ContextDrawer';
import { parsePptRefChips } from '../utils/pptRefParser';
import { EmptyState, MobileSheet, ScrollStrip } from './UiPrimitives';
import { DiagramRenderer } from './InteractiveDiagrams';
import { LAB_META_BY_ID } from './labs/labCatalog';
import { THREE_LAB_IDS } from './labs/threeSceneRegistry';
import { buildCurrentOriginUrl } from '../utils/crossSiteBridge';
import { CrossSiteSupportPanel } from './CrossSiteBridgeUi';
import { getCrossSiteLinksForCard } from '../data/crossSiteLinks';

interface Props {
  chapters: Chapter[];
  cards: KnowledgeCard[];
  problems: Problem[];
  selectedChapter: string;
  selectedCardId: string;
  userState: UserAnnotationState;
  onSelectChapter: (chId: string) => void;
  onSelectCard: (cardId: string) => void;
  onToggleChecked: (key: string) => void;
  onUpdateCustomNote: (key: string, note: string) => void;
  onOpenContext: (corpusId: string, highlight?: string) => void;
  onOpenPptRef: (docFile: string, slideNum: number, highlight?: string) => void;
  onOpenPdf?: (target: Extract<ContextDrawerTarget, { kind: 'pdf' }>) => void;
  onJumpToProblem: (problemId: string) => void;
}

export function KnowledgeStudio({
  chapters,
  cards,
  problems,
  selectedChapter,
  selectedCardId,
  userState,
  onSelectChapter,
  onSelectCard,
  onToggleChecked,
  onUpdateCustomNote,
  onOpenContext,
  onOpenPptRef,
  onOpenPdf,
  onJumpToProblem,
}: Props) {
  const [filterText, setFilterText] = useState('');
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [savedNoteKey, setSavedNoteKey] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'card' | 'sweep'>('card');
  const [quickNotice, setQuickNotice] = useState<string | null>(null);

  const showQuickNotice = (msg: string) => {
    setQuickNotice(msg);
    window.setTimeout(() => {
      setQuickNotice((cur) => (cur === msg ? null : cur));
    }, 2400);
  };

  const visibleCards = useMemo(() => {
    return cards.filter((c) => {
      if (selectedChapter !== 'all' && c.chapterId !== selectedChapter) return false;
      if (!filterText.trim()) return true;
      const q = filterText.trim().toLowerCase();
      return (
        c.title.toLowerCase().includes(q) ||
        c.syllabusTag.toLowerCase().includes(q) ||
        c.pptPriority.points.some((p) => p.toLowerCase().includes(q)) ||
        c.anchors.some(
          (a) =>
            a.fullText.toLowerCase().includes(q) || a.marginNote.toLowerCase().includes(q),
        )
      );
    });
  }, [cards, selectedChapter, filterText]);

  const activeIndex = useMemo(() => {
    const idx = visibleCards.findIndex((c) => c.id === selectedCardId);
    return idx >= 0 ? idx : 0;
  }, [visibleCards, selectedCardId]);

  const activeCard = visibleCards[activeIndex] ?? null;

  const activeChapterObj = activeCard
    ? chapters.find((ch) => ch.id === activeCard.chapterId)
    : chapters.find((ch) => ch.id === selectedChapter);

  const groupedByChapter = useMemo(() => {
    const groups: Array<{
      chapter: Chapter;
      cards: KnowledgeCard[];
      doneAnchors: number;
      totalAnchors: number;
    }> = [];
    for (const ch of chapters) {
      const chCards = visibleCards.filter((c) => c.chapterId === ch.id);
      if (chCards.length === 0) continue;
      let doneAnchors = 0;
      let totalAnchors = 0;
      for (const c of chCards) {
        totalAnchors += c.anchors.length;
        doneAnchors += c.anchors.filter((_, idx) => Boolean(userState.checkedIds[`${c.id}-a-${idx}`])).length;
      }
      groups.push({ chapter: ch, cards: chCards, doneAnchors, totalAnchors });
    }
    return groups;
  }, [chapters, visibleCards, userState.checkedIds]);

  const problemMap = useMemo(() => {
    const m = new Map<string, Problem>();
    problems.forEach((p) => m.set(p.id, p));
    return m;
  }, [problems]);

  const { totalVisibleAnchors, doneVisibleAnchors, flatSweepAnchors } = useMemo(() => {
    let total = 0;
    let done = 0;
    const flat: Array<{ card: KnowledgeCard; anchorIdx: number; key: string }> = [];
    for (const c of visibleCards) {
      total += c.anchors.length;
      c.anchors.forEach((_, idx) => {
        const key = `${c.id}-a-${idx}`;
        if (userState.checkedIds[key]) done += 1;
        flat.push({ card: c, anchorIdx: idx, key });
      });
    }
    return { totalVisibleAnchors: total, doneVisibleAnchors: done, flatSweepAnchors: flat };
  }, [visibleCards, userState.checkedIds]);

  const activeCardUncheckedKeys = useMemo(() => {
    if (!activeCard) return [] as string[];
    return activeCard.anchors
      .map((_, idx) => `${activeCard.id}-a-${idx}`)
      .filter((k) => !userState.checkedIds[k]);
  }, [activeCard, userState.checkedIds]);

  const handleCheckAllOnCard = (card: KnowledgeCard) => {
    const keys = card.anchors.map((_, idx) => `${card.id}-a-${idx}`);
    const unchecked = keys.filter((k) => !userState.checkedIds[k]);
    if (unchecked.length > 0) {
      unchecked.forEach((k) => onToggleChecked(k));
      showQuickNotice(`已一键勾选本卡 ${unchecked.length} 处教材原句定位`);
    } else {
      keys.forEach((k) => onToggleChecked(k));
      showQuickNotice(`已取消本卡全部 ${keys.length} 处勾选`);
    }
  };

  const handleJumpNextUnchecked = () => {
    if (flatSweepAnchors.length === 0) return;
    const ordered =
      viewMode === 'card' && activeCard
        ? (() => {
            const startIdx = flatSweepAnchors.findIndex((item) => item.card.id === activeCard.id);
            if (startIdx <= 0) return flatSweepAnchors;
            return [...flatSweepAnchors.slice(startIdx), ...flatSweepAnchors.slice(0, startIdx)];
          })()
        : flatSweepAnchors;
    const target = ordered.find((item) => !userState.checkedIds[item.key]);
    if (!target) {
      showQuickNotice(`当前筛选下全部 ${totalVisibleAnchors} 处原文定位已全部勾完！`);
      return;
    }
    if (viewMode === 'card' && target.card.id !== activeCard?.id) {
      onSelectCard(target.card.id);
    }
    window.setTimeout(() => {
      document
        .getElementById(`folio-${target.key}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 70);
  };

  const handleNoteChange = (noteKey: string, val: string) => {
    onUpdateCustomNote(noteKey, val);
    setSavedNoteKey(noteKey);
  };

  const renderSidebarBody = (onPicked?: () => void) => (
    <>
      <div className="rail-search">
        <div className="search-field">
          <Search size={14} className="search-field__icon" aria-hidden="true" />
          <label htmlFor="kc-search" className="visually-hidden">
            筛选考纲知识点或关键词
          </label>
          <input
            id="kc-search"
            type="search"
            className="search-field__input"
            placeholder="搜考点、公式或原词…"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
          />
          {filterText && (
            <button
              type="button"
              className="icon-btn icon-btn--xs"
              aria-label="清空考点搜索"
              onClick={() => setFilterText('')}
            >
              <X size={13} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {visibleCards.length === 0 ? (
        <EmptyState
          icon={<BookOpen size={20} />}
          title="无匹配考点卡"
          description="试试重置章节或关键词筛选。"
          action={
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => {
                setFilterText('');
                onSelectChapter('all');
              }}
            >
              重置筛选
            </button>
          }
        />
      ) : (
        <div className="rail-groups">
          {groupedByChapter.map(({ chapter, cards: chCards, doneAnchors, totalAnchors }) => {
            const pct = totalAnchors > 0 ? Math.round((doneAnchors / totalAnchors) * 100) : 0;
            return (
              <div key={chapter.id} className="rail-group">
                <div className="rail-group__head">
                  <span className="rail-group__title">
                    {`模块 ${chapter.num}`} · {chapter.title}
                  </span>
                  <span className="rail-group__pct num">
                    {doneAnchors}/{totalAnchors}
                  </span>
                </div>
                <div className="mini-progress" aria-hidden="true">
                  <span className="mini-progress__fill" style={{ width: `${pct}%` }} />
                </div>

                <ul className="rail-list">
                  {chCards.map((card) => {
                    const doneCount = card.anchors.filter(
                      (_, idx) => userState.checkedIds[`${card.id}-a-${idx}`],
                    ).length;
                    const mastered = card.anchors.length > 0 && doneCount === card.anchors.length;
                    const active = activeCard?.id === card.id;
                    return (
                      <li key={card.id} className="rail-item">
                        <button
                          type="button"
                          className={active ? 'rail-item__btn rail-item__btn--active' : 'rail-item__btn'}
                          aria-current={active ? 'true' : undefined}
                          onClick={() => {
                            onSelectCard(card.id);
                            if (viewMode === 'sweep') {
                              window.setTimeout(() => {
                                document
                                  .getElementById(`sweep-card-${card.id}`)
                                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              }, 30);
                            }
                            onPicked?.();
                          }}
                        >
                          <div className="rail-item__top">
                            <span className="rail-item__title">
                              <RichInline text={card.title} />
                            </span>
                            {mastered && (
                              <CheckCircle2
                                size={15}
                                className="rail-item__check"
                                aria-label="本卡已全部掌握"
                              />
                            )}
                          </div>
                          <span className="rail-item__sub num">
                            已掌握 {doneCount}/{card.anchors.length}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </>
  );

  return (
    <div className="studio-page">
      <div className="toolbar-row">
        <button
          type="button"
          className="btn btn--secondary btn--sm mobile-only-btn"
          onClick={() => setMobileRailOpen(true)}
        >
          <ListFilter size={15} aria-hidden="true" />
          <span>目录（{visibleCards.length}）</span>
        </button>

        <ScrollStrip role="group" ariaLabel="按章节筛选考纲精读卡片" className="toolbar-row__strip">
          <button
            type="button"
            className={selectedChapter === 'all' ? 'chip chip--active' : 'chip'}
            aria-pressed={selectedChapter === 'all'}
            onClick={() => onSelectChapter('all')}
          >
            全部章节 <span className="chip__count num">{cards.length}</span>
          </button>
          {chapters.map((ch) => (
            <button
              key={ch.id}
              type="button"
              className={selectedChapter === ch.id ? 'chip chip--active' : 'chip'}
              aria-pressed={selectedChapter === ch.id}
              onClick={() => onSelectChapter(ch.id)}
            >
              {`模块 ${ch.num}`} {ch.title}
            </button>
          ))}
        </ScrollStrip>

        <div className="toolbar-row__right">
          <div className="segmented" role="group" aria-label="考点精读视图模式">
            <button
              type="button"
              className="segmented__btn"
              aria-pressed={viewMode === 'card'}
              onClick={() => setViewMode('card')}
            >
              按卡精读（{visibleCards.length}）
            </button>
            <button
              type="button"
              className="segmented__btn"
              aria-pressed={viewMode === 'sweep'}
              onClick={() => setViewMode('sweep')}
              title="按全书顺序把所有考点原句平铺展开，边勾边过零摩擦扫书"
            >
              全书逐页带过（{doneVisibleAnchors}/{totalVisibleAnchors}）
            </button>
          </div>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={handleJumpNextUnchecked}
            disabled={totalVisibleAnchors === 0}
            title="自动定位到下一处尚未勾选掌握的教材原文"
          >
            <FastForward size={14} aria-hidden="true" />
            <span>跳至下一处未勾</span>
          </button>
        </div>
      </div>

      {quickNotice && (
        <div className="sweep-notice" role="status">
          <CheckCircle2 size={14} aria-hidden="true" />
          <span>{quickNotice}</span>
        </div>
      )}

      <div className="two-pane">
        <aside className="sticky-rail desktop-only-rail" aria-label="考纲精读目录">
          {renderSidebarBody()}
        </aside>

        <section className="pane-main" aria-label="教材精读与旁批注区">
          {viewMode === 'sweep' ? (
            visibleCards.length === 0 ? (
              <EmptyState
                icon={<BookOpen size={24} />}
                title="当前筛选下无教材原句"
                description="试试切换全部章节或清空关键词搜索。"
              />
            ) : (
              <div className="reading-flow">
                <header className="detail-card-head sweep-header-card">
                  <div className="detail-card-head__row">
                    <div className="badge-row">
                      <span className="badge badge--ink">
                        <Layers size={12} aria-hidden="true" />
                        全书逐页带过模式
                      </span>
                      <span className="badge badge--accent num">
                        已勾 {doneVisibleAnchors} / {totalVisibleAnchors} 处（
                        {totalVisibleAnchors > 0
                          ? Math.round((doneVisibleAnchors / totalVisibleAnchors) * 100)
                          : 0}
                        %）
                      </span>
                    </div>
                    <div className="btn-group">
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={handleJumpNextUnchecked}
                      >
                        <FastForward size={14} aria-hidden="true" />
                        <span>跳至下一处未勾</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        onClick={() => setViewMode('card')}
                      >
                        切回按卡精读
                      </button>
                    </div>
                  </div>
                  <div className="mini-progress mini-progress--md" style={{ marginTop: '10px' }} aria-hidden="true">
                    <span
                      className="mini-progress__fill"
                      style={{
                        width: `${
                          totalVisibleAnchors > 0
                            ? Math.round((doneVisibleAnchors / totalVisibleAnchors) * 100)
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </header>

                {visibleCards.map((card) => {
                  const cardDone = card.anchors.filter(
                    (_, i) => Boolean(userState.checkedIds[`${card.id}-a-${i}`]),
                  ).length;
                  const cardAllDone = card.anchors.length > 0 && cardDone === card.anchors.length;
                  return (
                    <section
                      key={card.id}
                      id={`sweep-card-${card.id}`}
                      className="content-section sweep-card-group"
                      aria-label={card.title}
                    >
                      <div className="content-section__head sweep-card-group__head">
                        <div className="badge-row">
                          <span className="badge badge--accent">{card.syllabusTag}</span>
                          <h3>
                            <RichInline text={card.title} />
                          </h3>
                          <span className="badge num">
                            {cardDone}/{card.anchors.length}
                          </span>
                        </div>
                        <div className="btn-group">
                          <button
                            type="button"
                            className={cardAllDone ? 'btn btn--success btn--xs' : 'btn btn--secondary btn--xs'}
                            onClick={() => handleCheckAllOnCard(card)}
                          >
                            <CheckCheck size={13} aria-hidden="true" />
                            <span>{cardAllDone ? '本卡已全勾' : '本卡一键全勾'}</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn--ghost btn--xs"
                            onClick={() => {
                              onSelectCard(card.id);
                              setViewMode('card');
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                          >
                            <span>看考纲精讲与实验</span>
                            <ArrowRight size={13} aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      <div className="folio-stack">
                        {card.anchors.map((anc, idx) => {
                          const noteKey = `${card.id}-a-${idx}`;
                          const isChecked = !!userState.checkedIds[noteKey];
                          const customNote = userState.customNotes[noteKey] ?? '';
                          const isSaved = savedNoteKey === noteKey || customNote.trim().length > 0;
                          const pageTag = anc.page
                            ? `${anc.page} · ¶${anc.paraIndex}`
                            : `¶${anc.paraIndex}`;
                          const locatorTitle = [anc.chapter, anc.section, anc.page]
                            .filter(Boolean)
                            .join(' · ');
                          const hasPdf = Boolean(PPT_PDF_MAP[anc.docFile]);
                          const flatPos = flatSweepAnchors.findIndex((f) => f.key === noteKey);
                          const nextFlat =
                            flatPos >= 0 && flatPos + 1 < flatSweepAnchors.length
                              ? flatSweepAnchors[flatPos + 1]
                              : null;

                          return (
                            <TextbookFolioCard
                              key={noteKey}
                              folioId={noteKey}
                              pageBadge={pageTag}
                              starBadge="★ 必背核心"
                              excerpt={anc.fullText}
                              highlight={anc.highlight}
                              locatorLabel={locatorTitle || anc.docFile}
                              copyPrefix={anc.searchPrefix}
                              marginNote={anc.marginNote}
                              isChecked={isChecked}
                              customNote={customNote}
                              isSaved={isSaved}
                              onToggleChecked={() => onToggleChecked(noteKey)}
                              onUpdateNote={(val) => handleNoteChange(noteKey, val)}
                              onOpenPdf={
                                hasPdf
                                  ? () => {
                                      const info = PPT_PDF_MAP[anc.docFile];
                                      const m = String(anc.page || '').match(/\d+/);
                                      const pg = m ? Math.max(1, parseInt(m[0], 10)) : 1;
                                      if (onOpenPdf && info) {
                                        onOpenPdf({
                                          kind: 'pdf',
                                          pdfUrl: info.pdfUrl,
                                          title: info.displayName || anc.docFile,
                                          subtitle: `${anc.docFile} · 第 ${pg} 页`,
                                          pageNum: pg,
                                          totalPages: info.totalSlides,
                                          downloadName: anc.docFile,
                                        });
                                      } else {
                                        onOpenPptRef(anc.docFile, pg);
                                      }
                                    }
                                  : undefined
                              }
                              onOpenContext={() => onOpenContext(anc.corpusId, anc.highlight)}
                              onCheckAndNext={
                                nextFlat
                                  ? () => {
                                      if (!isChecked) onToggleChecked(noteKey);
                                      document
                                        .getElementById(`folio-${nextFlat.key}`)
                                        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                    }
                                  : undefined
                              }
                              nextLabel="勾完跳下一处"
                            />
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            )
          ) : !activeCard ? (
            <EmptyState
              icon={<BookOpen size={24} />}
              title="选择一组考点卡片开始精读"
              description="从左侧目录挑选任意章节的考纲卡片，核对课件重点与教材原句。"
            />
          ) : (
            <div className="reading-flow">
              <header className="detail-card-head">
                <div className="detail-card-head__row">
                  <div className="badge-row">
                    <span className="badge badge--accent">{activeCard.syllabusTag}</span>
                    <span className="badge num">含 {activeCard.anchors.length} 处教材逐字定位</span>
                  </div>
                  <div className="btn-group">
                    <button
                      type="button"
                      className={
                        activeCardUncheckedKeys.length === 0 && activeCard.anchors.length > 0
                          ? 'btn btn--success btn--sm'
                          : 'btn btn--secondary btn--sm'
                      }
                      onClick={() => handleCheckAllOnCard(activeCard)}
                      title="一次性勾选（或取消）本张考点卡的全部教材原句"
                    >
                      <CheckCheck size={14} aria-hidden="true" />
                      <span>
                        {activeCardUncheckedKeys.length === 0 && activeCard.anchors.length > 0
                          ? '本卡已全勾'
                          : `本卡一键全勾（余 ${activeCardUncheckedKeys.length}）`}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      disabled={activeIndex <= 0}
                      onClick={() => onSelectCard(visibleCards[activeIndex - 1].id)}
                    >
                      <ArrowLeft size={14} aria-hidden="true" />
                      <span>上一卡</span>
                    </button>
                    <span className="pager-count num">
                      {activeIndex + 1} / {visibleCards.length}
                    </span>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      disabled={activeIndex >= visibleCards.length - 1}
                      onClick={() => onSelectCard(visibleCards[activeIndex + 1].id)}
                    >
                      <span>下一卡</span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <h2 className="detail-card-head__title">
                  <RichInline text={activeCard.title} />
                </h2>
                {activeChapterObj?.recommendedExercises && (
                  <p className="detail-card-head__ref">{activeChapterObj.recommendedExercises}</p>
                )}
              </header>

              {/* Section 1: Tutor / Syllabus Key Points */}
              <section className="content-section" aria-label="课件考纲要点">
                <div className="content-section__head">
                  <h3>课件考纲要点</h3>
                  <div className="btn-group">
                    {parsePptRefChips(activeCard.pptPriority.source, activeCard.chapterId).map(
                      (chip) => (
                        <button
                          key={`${chip.docFile}-${chip.slideNum}`}
                          type="button"
                          className="source-chip"
                          onClick={() => onOpenPptRef(chip.docFile, chip.slideNum)}
                        >
                          <Presentation size={13} aria-hidden="true" />
                          <span>{chip.label}</span>
                        </button>
                      ),
                    )}
                  </div>
                </div>

                <div className="role-card role-card--guide">
                  <div className="role-card__meta">
                    <span className="badge badge--accent">辅导精讲 · 考纲提炼</span>
                    <span className="role-card__source">{activeCard.pptPriority.source}</span>
                  </div>
                  <ul className="bullet-list">
                    {activeCard.pptPriority.points.map((pt, i) => (
                      <li key={i}>
                        <RichInline text={pt} />
                      </li>
                    ))}
                  </ul>
                  <div className="callout callout--warning" style={{ marginTop: 'var(--space-4)' }}>
                    <AlertTriangle size={16} className="callout__icon" aria-hidden="true" />
                    <div className="callout__body">
                      <strong>考场避坑：</strong>
                      <RichInline text={activeCard.pptPriority.diffNote} />
                    </div>
                  </div>
                </div>
              </section>

              {/* Section 1.5: Interactive Explorable Physics Lab */}
              {activeCard.diagramType && LAB_META_BY_ID[activeCard.diagramType] && (
                <section className="content-section" aria-label="配套交互力学实验">
                  <div className="content-section__head">
                    <div className="badge-row">
                      <h3>交互实验探索</h3>
                      {THREE_LAB_IDS.has(activeCard.diagramType) && (
                        <span className="badge badge--3d badge--xs">
                          <Box size={11} aria-hidden="true" />
                          <span>3D WebGL</span>
                        </span>
                      )}
                    </div>
                    <span className="section-hint">
                      易错纠正：<RichInline text={LAB_META_BY_ID[activeCard.diagramType].misconception} />
                    </span>
                  </div>
                  <DiagramRenderer
                    type={activeCard.diagramType}
                    onJumpToExam={onJumpToProblem}
                  />
                </section>
              )}

              {/* Cross-Site Direct Mathematical Support */}
              <CrossSiteSupportPanel
                items={getCrossSiteLinksForCard(activeCard.id, activeCard.chapterId)}
                originLabel={activeCard.title}
                originUrlOverride={buildCurrentOriginUrl({
                  view: 'knowledge',
                  card: activeCard.id,
                })}
              />

              {/* Section 2: Textbook Verbatim Side-by-Side */}
              <section className="content-section" aria-label="教材原文对照">
                <div className="content-section__head">
                  <h3>教材原文对照</h3>
                  <span className="section-hint">左栏核对教材逐字原文，右栏打卡与个人笔记</span>
                </div>

                <div className="folio-stack">
                  {activeCard.anchors.map((anc, idx) => {
                    const noteKey = `${activeCard.id}-a-${idx}`;
                    const isChecked = !!userState.checkedIds[noteKey];
                    const customNote = userState.customNotes[noteKey] ?? '';
                    const isSaved = savedNoteKey === noteKey || customNote.trim().length > 0;
                    const pageTag = anc.page
                      ? `${anc.page} · ¶${anc.paraIndex}`
                      : `¶${anc.paraIndex}`;
                    const locatorTitle = [anc.chapter, anc.section, anc.page]
                      .filter(Boolean)
                      .join(' · ');
                    const hasPdf = Boolean(PPT_PDF_MAP[anc.docFile]);
                    const nextAnchorKey =
                      idx + 1 < activeCard.anchors.length
                        ? `${activeCard.id}-a-${idx + 1}`
                        : null;
                    const nextCardObj =
                      !nextAnchorKey && activeIndex + 1 < visibleCards.length
                        ? visibleCards[activeIndex + 1]
                        : null;

                    return (
                      <TextbookFolioCard
                        key={noteKey}
                        folioId={noteKey}
                        pageBadge={pageTag}
                        starBadge="★ 必背核心"
                        excerpt={anc.fullText}
                        highlight={anc.highlight}
                        locatorLabel={locatorTitle || anc.docFile}
                        copyPrefix={anc.searchPrefix}
                        marginNote={anc.marginNote}
                        isChecked={isChecked}
                        customNote={customNote}
                        isSaved={isSaved}
                        onToggleChecked={() => onToggleChecked(noteKey)}
                        onUpdateNote={(val) => handleNoteChange(noteKey, val)}
                        onOpenPdf={
                          hasPdf
                            ? () => {
                                const info = PPT_PDF_MAP[anc.docFile];
                                const m = String(anc.page || '').match(/\d+/);
                                const pg = m ? Math.max(1, parseInt(m[0], 10)) : 1;
                                if (onOpenPdf && info) {
                                  onOpenPdf({
                                    kind: 'pdf',
                                    pdfUrl: info.pdfUrl,
                                    title: info.displayName || anc.docFile,
                                    subtitle: `${anc.docFile} · 第 ${pg} 页`,
                                    pageNum: pg,
                                    totalPages: info.totalSlides,
                                    downloadName: anc.docFile,
                                  });
                                } else {
                                  onOpenPptRef(anc.docFile, pg);
                                }
                              }
                            : undefined
                        }
                        onOpenContext={() => onOpenContext(anc.corpusId, anc.highlight)}
                        onCheckAndNext={
                          nextAnchorKey || nextCardObj
                            ? () => {
                                if (!isChecked) onToggleChecked(noteKey);
                                if (nextAnchorKey) {
                                  document
                                    .getElementById(`folio-${nextAnchorKey}`)
                                    ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                } else if (nextCardObj) {
                                  onSelectCard(nextCardObj.id);
                                  window.scrollTo({ top: 0, behavior: 'smooth' });
                                }
                              }
                            : undefined
                        }
                        nextLabel={nextAnchorKey ? '勾完跳下一处' : '勾完跳下一张卡'}
                      />
                    );
                  })}
                </div>
              </section>

              {/* Section 3: Linked Real Exam Problems */}
              {activeCard.linkedProblems.length > 0 && (
                <section className="content-section" aria-label="关联历年真题精讲">
                  <div className="content-section__head">
                    <h3>关联历年真题</h3>
                  </div>
                  <div className="linked-problem-row">
                    {activeCard.linkedProblems.map((pid) => {
                      const p = problemMap.get(pid);
                      if (!p) return null;
                      const solved = !!userState.solvedProblems[p.id];
                      return (
                        <button
                          key={pid}
                          type="button"
                          className="btn btn--secondary btn--sm"
                          onClick={() => onJumpToProblem(p.id)}
                        >
                          {solved && <Check size={14} className="text-success" aria-hidden="true" />}
                          <span>
                            {p.typeLabel}：<RichInline text={p.title} />
                          </span>
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          )}
        </section>
      </div>

      <MobileSheet
        open={mobileRailOpen}
        title={`考点精读目录（${visibleCards.length}）`}
        onClose={() => setMobileRailOpen(false)}
      >
        {renderSidebarBody(() => setMobileRailOpen(false))}
      </MobileSheet>
    </div>
  );
}
