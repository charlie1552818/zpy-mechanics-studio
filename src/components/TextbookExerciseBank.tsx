import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Calculator,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FileText,
  Filter,
  HelpCircle,
  Link2,
  Search,
  Shuffle,
  Star,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { SITE_CONFIG } from '../data/siteConfig';
import type {
  Chapter,
  ContextDrawerTarget,
  CrossRefKind,
  ExerciseCrossRef,
  TextbookExercise,
  TextbookExerciseDataset,
} from '../types';
import { fetchJsonCached } from '../utils/corpusCache';
import { PdfRegionClip, prefetchPdfPage } from './PdfRegionClip';
import { EmptyState, SkeletonCards, ToastNotice } from './UiPrimitives';
import { captureQuestionToClipboard } from '../utils/questionScreenshot';
import type { ScreenshotMetaBadge } from '../utils/questionScreenshot';

const SymbolicMathInput = lazy(() =>
  import('./SymbolicMathInput').then((m) => ({ default: m.SymbolicMathInput })),
);

type PdfOpenTarget = Extract<ContextDrawerTarget, { kind: 'pdf' }>;
type ExRating = 'mastered' | 'fuzzy' | 'missed';

interface ExProgressStore {
  ratings: Record<string, ExRating>;
  bookmarks: Record<string, boolean>;
  drafts: Record<string, string>;
  lastBookId?: string;
}

const STORAGE_KEY = `${SITE_CONFIG.appId}-textbook-ex-progress-v1`;
const PAGE_SIZE = 60;

function loadProgress(): ExProgressStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ratings: {}, bookmarks: {}, drafts: {} };
    const parsed = JSON.parse(raw) as Partial<ExProgressStore>;
    return {
      ratings: parsed.ratings ?? {},
      bookmarks: parsed.bookmarks ?? {},
      drafts: parsed.drafts ?? {},
      lastBookId: parsed.lastBookId,
    };
  } catch {
    return { ratings: {}, bookmarks: {}, drafts: {} };
  }
}

function saveProgress(state: ExProgressStore): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

const CROSSREF_KIND_TAG: Record<CrossRefKind, string> = {
  eq: '引用公式',
  problem: '关联前题',
  example: '引用例题',
  section: '引用章节',
  theorem: '引用定理',
  table: '原书附表',
  figure: '跨页原图',
  question: '关联原题',
};

function shortCellLabel(num: string, idx: number): string {
  const cleaned = num
    .replace(/^(?:Problem|Exercise|Derivation|习题|思考题)\s*/i, '')
    .replace(/^Ch\.\d+\s*(?:Exercise|Problem)\s*/i, '')
    .replace(/^第\d+章\s*(?:思考题|习题)\s*/, '')
    .trim();
  if (cleaned && cleaned.length <= 7) return cleaned;
  return String(idx + 1);
}

interface Props {
  chapters: Chapter[];
  onOpenPdf: (target: PdfOpenTarget) => void;
  onLoadedCount?: (count: number) => void;
}

export function TextbookExerciseBank({ chapters, onOpenPdf, onLoadedCount }: Props) {
  const baseUrl = import.meta.env.BASE_URL;
  const [dataset, setDataset] = useState<TextbookExerciseDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [progress, setProgress] = useState<ExProgressStore>(() => loadProgress());
  const [selectedBookId, setSelectedBookId] = useState<string>(() => loadProgress().lastBookId ?? 'all');
  const [selectedChapterId, setSelectedChapterId] = useState<string>('all');
  const [selectedModuleId, setSelectedModuleId] = useState<string>('all');
  const [onlyWithSol, setOnlyWithSol] = useState(false);
  const [onlyWithRefs, setOnlyWithRefs] = useState(false);
  const [onlyReview, setOnlyReview] = useState(false);
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);
  const [query, setQuery] = useState('');

  const [curIndex, setCurIndex] = useState(0);
  const [showSolution, setShowSolution] = useState(false);
  const [expandedRefMap, setExpandedRefMap] = useState<Record<string, boolean>>({});
  const [showDraft, setShowDraft] = useState(false);
  const [showSymbolic, setShowSymbolic] = useState(false);
  const [zoom, setZoom] = useState(1);
  const cardTopRef = useRef<HTMLDivElement | null>(null);
  const exCardRef = useRef<HTMLElement | null>(null);
  const symbolicLatexRef = useRef<Record<string, string>>({});
  const [shotBusy, setShotBusy] = useState(false);
  const [shotCopiedId, setShotCopiedId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2600);
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchJsonCached<TextbookExerciseDataset>(
      'textbook_exercises',
      `${baseUrl}textbook-exercises.json`,
    )
      .then((ds) => {
        if (cancelled) return;
        setDataset(ds);
        setLoading(false);
        onLoadedCount?.(ds.totalExercises);
        // Ensure persisted lastBookId still exists
        setSelectedBookId((prev) =>
          prev === 'all' || ds.books.some((b) => b.id === prev) ? prev : ds.books[0]?.id ?? 'all',
        );
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : '加载教材课后习题索引失败');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [baseUrl, reloadNonce, onLoadedCount]);

  useEffect(() => {
    saveProgress({ ...progress, lastBookId: selectedBookId });
  }, [progress, selectedBookId]);

  const activeBookMeta = useMemo(() => {
    if (!dataset || selectedBookId === 'all') return null;
    return dataset.books.find((b) => b.id === selectedBookId) ?? null;
  }, [dataset, selectedBookId]);

  const totalWithRefs = useMemo(
    () => (dataset ? dataset.exercises.filter((e) => (e.crossRefs?.length ?? 0) > 0).length : 0),
    [dataset],
  );

  const filteredExercises = useMemo(() => {
    if (!dataset) return [];
    const q = query.trim().toLowerCase();
    return dataset.exercises.filter((ex) => {
      if (selectedBookId !== 'all' && ex.bookId !== selectedBookId) return false;
      if (selectedChapterId !== 'all' && ex.chapterId !== selectedChapterId) return false;
      if (selectedModuleId !== 'all' && ex.moduleId !== selectedModuleId) return false;
      if (onlyWithSol && !ex.hasSolution) return false;
      if (onlyWithRefs && !(ex.crossRefs && ex.crossRefs.length > 0)) return false;
      if (onlyBookmarked && !progress.bookmarks[ex.id]) return false;
      if (onlyReview) {
        const r = progress.ratings[ex.id];
        if (r !== 'missed' && r !== 'fuzzy') return false;
      }
      if (q) {
        const hay = `${ex.number} ${ex.title} ${ex.bookTitle} ${ex.chapterTitle} ${ex.searchText}`.toLowerCase();
        const terms = q.split(/\s+/).filter(Boolean);
        if (!terms.every((t) => hay.includes(t))) return false;
      }
      return true;
    });
  }, [
    dataset,
    selectedBookId,
    selectedChapterId,
    selectedModuleId,
    onlyWithSol,
    onlyWithRefs,
    onlyBookmarked,
    onlyReview,
    query,
    progress.bookmarks,
    progress.ratings,
  ]);

  const safeIndex = Math.min(curIndex, Math.max(0, filteredExercises.length - 1));
  const activeEx: TextbookExercise | null = filteredExercises[safeIndex] ?? null;

  // Reset solution visibility and auto-expand first 2 inline cross-references when switching exercise
  useEffect(() => {
    setShowSolution(false);
    if (activeEx?.crossRefs && activeEx.crossRefs.length > 0) {
      const init: Record<string, boolean> = {};
      activeEx.crossRefs.forEach((_, idx) => {
        init[`${activeEx.id}-ref-${idx}`] = idx < 2;
      });
      setExpandedRefMap(init);
    } else {
      setExpandedRefMap({});
    }
  }, [activeEx?.id]);

  const handleJumpToExerciseId = (targetId: string) => {
    if (!dataset) return;
    const inFiltered = filteredExercises.findIndex((e) => e.id === targetId);
    if (inFiltered >= 0) {
      setCurIndex(inFiltered);
      cardTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const target = dataset.exercises.find((e) => e.id === targetId);
    if (!target) return;
    setSelectedBookId(target.bookId);
    setSelectedChapterId('all');
    setSelectedModuleId('all');
    setOnlyWithSol(false);
    setOnlyWithRefs(false);
    setOnlyReview(false);
    setOnlyBookmarked(false);
    setQuery('');
    const bookList = dataset.exercises.filter((e) => e.bookId === target.bookId);
    const nextIdx = bookList.findIndex((e) => e.id === targetId);
    setCurIndex(nextIdx >= 0 ? nextIdx : 0);
    cardTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const openCrossRefInPdf = (ex: TextbookExercise, ref: ExerciseCrossRef) => {
    const pdfUrl = ref.pdfPath ?? ex.pdfPath;
    onOpenPdf({
      kind: 'pdf',
      pdfUrl,
      title: ex.bookTitle,
      subtitle: `${ex.number} 题面引用 · ${ref.label}（P.${ref.page}）`,
      pageNum: ref.page,
      totalPages: bookMap.get(ex.bookId)?.totalPages,
      downloadUrl: pdfUrl,
      downloadName: pdfUrl.split('/').pop(),
    });
  };

  // Quietly prefetch next exercise's PDF page so pressing Next feels instant
  useEffect(() => {
    const nxt = filteredExercises[safeIndex + 1];
    if (nxt && nxt.clips.length > 0) {
      prefetchPdfPage(`${baseUrl}${nxt.pdfPath}`, nxt.clips[0].page);
    }
  }, [filteredExercises, safeIndex, baseUrl]);

  // Keyboard shortcuts: Left / Right to switch, Space to toggle solution
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.tagName === 'SELECT' ||
          el.tagName === 'MATH-FIELD' ||
          el.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCurIndex((i) => Math.min(Math.max(0, filteredExercises.length - 1), i + 1));
      } else if (e.key === ' ' && activeEx?.hasSolution) {
        e.preventDefault();
        setShowSolution((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [filteredExercises.length, activeEx?.hasSolution]);

  const stats = useMemo(() => {
    let mastered = 0;
    let fuzzy = 0;
    let missed = 0;
    let bookmarked = 0;
    for (const ex of filteredExercises) {
      const r = progress.ratings[ex.id];
      if (r === 'mastered') mastered += 1;
      else if (r === 'fuzzy') fuzzy += 1;
      else if (r === 'missed') missed += 1;
      if (progress.bookmarks[ex.id]) bookmarked += 1;
    }
    return { mastered, fuzzy, missed, bookmarked };
  }, [filteredExercises, progress.ratings, progress.bookmarks]);

  const totalGridPages = Math.max(1, Math.ceil(filteredExercises.length / PAGE_SIZE));
  const activeGridPage = Math.floor(safeIndex / PAGE_SIZE);
  const [gridPageOverride, setGridPageOverride] = useState<number | null>(null);
  const curGridPage = Math.min(
    totalGridPages - 1,
    gridPageOverride !== null ? gridPageOverride : activeGridPage,
  );
  useEffect(() => {
    setGridPageOverride(null);
  }, [safeIndex, selectedBookId, selectedChapterId, query]);

  const gridSlice = useMemo(() => {
    const start = curGridPage * PAGE_SIZE;
    return filteredExercises.slice(start, start + PAGE_SIZE).map((ex, offset) => ({
      ex,
      globalIdx: start + offset,
    }));
  }, [filteredExercises, curGridPage]);

  const setRating = (id: string, rating: ExRating) => {
    setProgress((prev) => {
      const next = { ...prev.ratings };
      if (next[id] === rating) delete next[id];
      else next[id] = rating;
      return { ...prev, ratings: next };
    });
  };

  const toggleBookmark = (id: string) => {
    setProgress((prev) => {
      const next = { ...prev.bookmarks };
      if (next[id]) delete next[id];
      else next[id] = true;
      return { ...prev, bookmarks: next };
    });
  };

  const setDraft = (id: string, val: string) => {
    setProgress((prev) => ({
      ...prev,
      drafts: { ...prev.drafts, [id]: val },
    }));
  };

  const jumpRandom = () => {
    if (filteredExercises.length <= 1) return;
    const nextIdx = Math.floor(Math.random() * filteredExercises.length);
    setCurIndex(nextIdx);
  };

  const handleScreenshotExercise = async (forceDownload = false) => {
    if (!activeEx || shotBusy) return;
    setShotBusy(true);
    const exId = activeEx.id;
    const draftText = progress.drafts[exId] ?? '';
    const domMf = exCardRef.current?.querySelector('math-field') as
      | (HTMLElement & { value?: string })
      | null;
    const symbolicLatex = (domMf?.value ?? symbolicLatexRef.current[exId] ?? '').trim();
    const r = progress.ratings[exId];
    const selfRatingLabel =
      r === 'mastered' ? '已掌握' : r === 'fuzzy' ? '有点模糊' : r === 'missed' ? '不会' : '';

    const metaBadges: ScreenshotMetaBadge[] = [
      { text: `教材原题 · 第 ${safeIndex + 1}/${filteredExercises.length} 题`, tone: 'ink' },
      { text: activeEx.bookTitle },
      { text: activeEx.chapterTitle },
      { text: `原书第 ${activeEx.page} 页` },
    ];

    const res = await captureQuestionToClipboard({
      stemSourceEl: exCardRef.current,
      metaBadges,
      hasOptions: false,
      draftText,
      symbolicLatex,
      selfRatingLabel,
      footerCaption: `${SITE_CONFIG.brandTitle} · ${activeEx.bookTitle} · ${activeEx.number}`,
      fallbackFilename: `${SITE_CONFIG.appId}-tb-${activeEx.id}.png`,
      forceDownload,
    });

    setShotBusy(false);
    if (res.ok) {
      setShotCopiedId(exId);
      window.setTimeout(() => {
        setShotCopiedId((prev) => (prev === exId ? null : prev));
      }, 2200);
    }
    showToast(res.message);
  };

  if (loading) {
    return (
      <SkeletonCards
        count={3}
        label="正在载入本地全部教材课后习题与原书解答索引…"
      />
    );
  }

  if (error || !dataset) {
    return (
      <EmptyState
        icon={<AlertTriangle size={24} />}
        title="教材课后习题库加载失败"
        description={error ?? '索引为空，请重试。'}
        action={
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => setReloadNonce((n) => n + 1)}
          >
            重新加载
          </button>
        }
      />
    );
  }

  const bookMap = new Map(dataset.books.map((b) => [b.id, b]));

  return (
    <div className="tb-ex-bank">
      {/* Compact Banner */}
      <div className="slim-stats-bar tb-ex-banner" role="region" aria-label="教材课后习题库统计">
        <div className="slim-stats-bar__info num">
          <BookOpen size={15} aria-hidden="true" />
          <span>
            已穷举收录本地 <strong>{dataset.books.length}</strong> 套教材与 MIT 作业共{' '}
            <strong>{dataset.totalExercises}</strong> 道原书课后题（其中{' '}
            <strong>{dataset.totalWithSolutions}</strong> 题直连原书/官方解答）· 原版矢量高清裁切零公式畸变
          </span>
        </div>
        <button
          type="button"
          className="btn btn--secondary btn--xs"
          onClick={jumpRandom}
          disabled={filteredExercises.length <= 1}
        >
          <Shuffle size={13} aria-hidden="true" />
          <span>随机抽一题</span>
        </button>
      </div>

      {/* Book Shelf Selector (wrapped so all books are immediately visible) */}
      <div className="tb-ex-books" role="group" aria-label="按教材筛选课后习题">
        <div className="tb-ex-books-wrap">
          <button
            type="button"
            className={selectedBookId === 'all' ? 'chip chip--active chip--sm' : 'chip chip--sm'}
            onClick={() => {
              setSelectedBookId('all');
              setSelectedChapterId('all');
              setCurIndex(0);
            }}
          >
            <span>全部书目</span>
            <span className="chip__count num">{dataset.totalExercises}</span>
          </button>
          {dataset.books.map((b) => (
            <button
              key={b.id}
              type="button"
              className={selectedBookId === b.id ? 'chip chip--active chip--sm' : 'chip chip--sm'}
              title={`${b.title}（${b.exerciseCount} 题，${b.solutionCount} 题含解答）`}
              onClick={() => {
                setSelectedBookId(b.id);
                setSelectedChapterId('all');
                setCurIndex(0);
              }}
            >
              <span>{b.shortTitle}</span>
              <span className="chip__count num">{b.exerciseCount}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Chapter + Filter + Search Toolbar */}
      <div className="tb-ex-toolbar surface-card">
        <div className="tb-ex-toolbar__row">
          {activeBookMeta && activeBookMeta.chapters.length > 1 && (
            <label className="tb-ex-select-wrap">
              <span className="tb-ex-select-label">章节：</span>
              <select
                className="select select--sm"
                value={selectedChapterId}
                onChange={(e) => {
                  setSelectedChapterId(e.target.value);
                  setCurIndex(0);
                }}
              >
                <option value="all">全书全部章节（{activeBookMeta.exerciseCount} 题）</option>
                {activeBookMeta.chapters.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.title}（{ch.count}）
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="tb-ex-select-wrap">
            <span className="tb-ex-select-label">模块：</span>
            <select
              className="select select--sm"
              value={selectedModuleId}
              onChange={(e) => {
                setSelectedModuleId(e.target.value);
                setCurIndex(0);
              }}
            >
              <option value="all">全部知识模块</option>
              {chapters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  M{ch.num} · {ch.title.split('（')[0]}
                </option>
              ))}
            </select>
          </label>

          <div className="tb-ex-search-wrap">
            <Search size={14} className="tb-ex-search-icon" aria-hidden="true" />
            <input
              type="search"
              className="input input--sm tb-ex-search"
              placeholder="搜题号（如 2.14 / 9-11）或关键词…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setCurIndex(0);
              }}
            />
            {query && (
              <button
                type="button"
                className="tb-ex-search-clear"
                aria-label="清空搜索"
                onClick={() => setQuery('')}
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        <div className="tb-ex-toolbar__toggles">
          <span className="tb-ex-filter-tag">
            <Filter size={13} aria-hidden="true" />
            筛选：
          </span>
          <button
            type="button"
            className={onlyWithSol ? 'chip chip--active chip--sm' : 'chip chip--sm'}
            onClick={() => {
              setOnlyWithSol((v) => !v);
              setCurIndex(0);
            }}
          >
            仅看含原书解答
          </button>
          {totalWithRefs > 0 && (
            <button
              type="button"
              className={onlyWithRefs ? 'chip chip--active chip--sm' : 'chip chip--sm'}
              onClick={() => {
                setOnlyWithRefs((v) => !v);
                setCurIndex(0);
              }}
              title="筛选题面引用了原书其它页公式、前题、例题或跨页配图的题目"
            >
              含书中公式/引用（{totalWithRefs}）
            </button>
          )}
          <button
            type="button"
            className={onlyReview ? 'chip chip--active chip--sm' : 'chip chip--sm'}
            onClick={() => {
              setOnlyReview((v) => !v);
              setCurIndex(0);
            }}
          >
            仅看错题/模糊
          </button>
          <button
            type="button"
            className={onlyBookmarked ? 'chip chip--active chip--sm' : 'chip chip--sm'}
            onClick={() => {
              setOnlyBookmarked((v) => !v);
              setCurIndex(0);
            }}
          >
            仅看收藏
          </button>
          <span className="tb-ex-count-hint num">
            当前命中 <strong>{filteredExercises.length}</strong> 题 · 已掌握{' '}
            <strong>{stats.mastered}</strong> 题
          </span>
        </div>
      </div>

      {/* Main 2-Column Practice Workspace */}
      {!activeEx ? (
        <EmptyState
          icon={<Search size={24} />}
          title="当前筛选条件下暂无习题"
          description="尝试清空搜索关键词，或放宽「仅看含原书解答 / 错题 / 收藏」筛选条件。"
          action={
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => {
                setSelectedChapterId('all');
                setSelectedModuleId('all');
                setOnlyWithSol(false);
                setOnlyWithRefs(false);
                setOnlyReview(false);
                setOnlyBookmarked(false);
                setQuery('');
              }}
            >
              重置全部筛选
            </button>
          }
        />
      ) : (
        <div className="mock-layout" ref={cardTopRef}>
          {/* Left: Problem & Solution Stage */}
          <div className="mock-main">
            <article className="role-card role-card--question tb-ex-card" ref={exCardRef}>
              <div className="role-card__meta tb-ex-card__meta" data-screenshot-exclude="true">
                <div className="badge-row">
                  <span className="badge badge--ink num">
                    教材原题 · 第 {safeIndex + 1}/{filteredExercises.length} 题
                  </span>
                  <span className="badge">{activeEx.bookTitle}</span>
                  <span className="badge badge--quiet">{activeEx.chapterTitle}</span>
                  {activeEx.hasSolution && (
                    <span className="badge badge--success">含原书解答</span>
                  )}
                </div>

                <div className="tb-ex-card__tools">
                  <div className="tb-ex-zoom" role="group" aria-label="原书字号缩放">
                    <button
                      type="button"
                      className="btn btn--ghost btn--xs"
                      aria-label="缩小"
                      onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
                    >
                      <ZoomOut size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--xs num"
                      onClick={() => setZoom(1)}
                      title="重置为 100%"
                    >
                      {Math.round(zoom * 100)}%
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--xs"
                      aria-label="放大"
                      onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
                    >
                      <ZoomIn size={13} />
                    </button>
                  </div>
                  <button
                    type="button"
                    className={
                      shotCopiedId === activeEx.id
                        ? 'btn btn--secondary btn--xs qshot-btn--copied'
                        : 'btn btn--secondary btn--xs'
                    }
                    disabled={shotBusy}
                    title="复制教材习题原图与我的作答草稿截图到剪贴板，不含原书解答；按住 Shift 点击可另存 PNG"
                    onClick={(e) => void handleScreenshotExercise(e.shiftKey)}
                  >
                    {shotCopiedId === activeEx.id ? (
                      <Check size={13} aria-hidden="true" />
                    ) : (
                      <Camera size={13} aria-hidden="true" />
                    )}
                    <span>
                      {shotBusy ? '截图中…' : shotCopiedId === activeEx.id ? '已复制截图' : '截图题目'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className={
                      progress.bookmarks[activeEx.id]
                        ? 'btn btn--secondary btn--xs'
                        : 'btn btn--ghost btn--xs'
                    }
                    onClick={() => toggleBookmark(activeEx.id)}
                  >
                    {progress.bookmarks[activeEx.id] ? (
                      <Star size={13} fill="currentColor" aria-hidden="true" />
                    ) : (
                      <Bookmark size={13} aria-hidden="true" />
                    )}
                    <span>{progress.bookmarks[activeEx.id] ? '已收藏' : '收藏'}</span>
                  </button>
                </div>
              </div>

              <div className="tb-ex-card__heading">
                <h2 className="tb-ex-card__title">{activeEx.number}</h2>
                <span className="tb-ex-card__page num" data-screenshot-exclude="true">
                  原书第 {activeEx.page} 页 · 快捷键 ← / → 切题
                  {activeEx.hasSolution && activeEx.solutionPdfPath && activeEx.solutionClips
                    ? ' · Space 展开解答'
                    : ''}
                </span>
              </div>

              {/* Crisp Native PDF Region Rendering */}
              <PdfRegionClip
                pdfUrl={`${baseUrl}${activeEx.pdfPath}`}
                clips={activeEx.clips}
                zoom={zoom}
              />

              {/* Inline Embedded Cross-Referenced Formulas / Problems / Examples / Figures */}
              {activeEx.crossRefs && activeEx.crossRefs.length > 0 && (
                <div className="crossref-embed-box" role="region" aria-label="题面引用的原书公式与关联内容">
                  <div className="crossref-embed-box__head">
                    <div className="crossref-embed-box__title">
                      <Link2 size={14} aria-hidden="true" />
                      <strong>题面引用原书内容补全（{activeEx.crossRefs.length} 处）</strong>
                      <span className="crossref-embed-box__sub">
                        已自动定位书中对应公式/前题/例题，无需翻页即可审题
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn--ghost btn--xs"
                      onClick={() => {
                        const anyClosed = activeEx.crossRefs!.some(
                          (_, idx) => !expandedRefMap[`${activeEx.id}-ref-${idx}`],
                        );
                        const next: Record<string, boolean> = {};
                        activeEx.crossRefs!.forEach((_, idx) => {
                          next[`${activeEx.id}-ref-${idx}`] = anyClosed;
                        });
                        setExpandedRefMap(next);
                      }}
                    >
                      {activeEx.crossRefs.some(
                        (_, idx) => !expandedRefMap[`${activeEx.id}-ref-${idx}`],
                      )
                        ? '全部展开'
                        : '全部收起'}
                    </button>
                  </div>

                  <div className="crossref-embed-list">
                    {activeEx.crossRefs.map((ref, idx) => {
                      const rk = `${activeEx.id}-ref-${idx}`;
                      const isOpen = Boolean(expandedRefMap[rk]);
                      return (
                        <div key={`${ref.label}-${ref.page}-${idx}`} className="crossref-item">
                          <div className="crossref-item__bar">
                            <button
                              type="button"
                              className="crossref-item__toggle"
                              aria-expanded={isOpen}
                              onClick={() =>
                                setExpandedRefMap((prev) => ({ ...prev, [rk]: !prev[rk] }))
                              }
                            >
                              {isOpen ? (
                                <ChevronUp size={14} aria-hidden="true" />
                              ) : (
                                <ChevronDown size={14} aria-hidden="true" />
                              )}
                              <span className="badge badge--warning badge--xs">
                                {CROSSREF_KIND_TAG[ref.kind]}
                              </span>
                              <strong className="crossref-item__label">{ref.label}</strong>
                              <span className="badge badge--xs num">原书 P.{ref.page}</span>
                            </button>
                            <div className="btn-group">
                              {ref.targetExerciseId && (
                                <button
                                  type="button"
                                  className="btn btn--ghost btn--xs"
                                  onClick={() => handleJumpToExerciseId(ref.targetExerciseId!)}
                                  title="直接跳转到该关联习题作答"
                                >
                                  <span>跳去刷此题</span>
                                  <ArrowUpRight size={12} aria-hidden="true" />
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn btn--secondary btn--xs"
                                onClick={() => openCrossRefInPdf(activeEx, ref)}
                              >
                                <FileText size={12} aria-hidden="true" />
                                <span>翻至 P.{ref.page}</span>
                              </button>
                            </div>
                          </div>

                          {isOpen && ref.clips && ref.clips.length > 0 && (
                            <div className="crossref-item__body">
                              <PdfRegionClip
                                pdfUrl={`${baseUrl}${ref.pdfPath ?? activeEx.pdfPath}`}
                                clips={ref.clips}
                                zoom={Math.min(1.15, zoom)}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Provenance / 溯源 Strip (Original Page + Solution + All Cross-Referenced Equations/Content) */}
              <div className="source-chip-row tb-ex-source-row" aria-label="本题溯源与书中引用定位">
                <span className="source-chip-row__label">溯源：</span>
                <button
                  type="button"
                  className="source-chip source-chip--muted"
                  onClick={() =>
                    onOpenPdf({
                      kind: 'pdf',
                      pdfUrl: activeEx.pdfPath,
                      title: activeEx.bookTitle,
                      subtitle: `${activeEx.chapterTitle} · ${activeEx.number}`,
                      pageNum: activeEx.page,
                      totalPages: bookMap.get(activeEx.bookId)?.totalPages,
                      downloadUrl: activeEx.pdfPath,
                      downloadName: activeEx.pdfPath.split('/').pop(),
                    })
                  }
                >
                  <BookOpen size={13} aria-hidden="true" />
                  <span>
                    原书 {activeEx.bookTitle.slice(0, 14)} · P.{activeEx.page}
                  </span>
                </button>
                {activeEx.hasSolution && activeEx.solutionPdfPath && activeEx.solutionPage && (
                  <button
                    type="button"
                    className="source-chip"
                    onClick={() =>
                      onOpenPdf({
                        kind: 'pdf',
                        pdfUrl: activeEx.solutionPdfPath!,
                        title: `${activeEx.bookTitle} · 解答`,
                        subtitle: activeEx.solutionLabel ?? activeEx.number,
                        pageNum: activeEx.solutionPage!,
                        downloadUrl: activeEx.solutionPdfPath ?? undefined,
                        downloadName: activeEx.solutionPdfPath?.split('/').pop(),
                      })
                    }
                  >
                    <FileText size={13} aria-hidden="true" />
                    <span>原书解答 P.{activeEx.solutionPage}</span>
                  </button>
                )}
                {activeEx.crossRefs?.map((ref, idx) => (
                  <button
                    key={`src-${ref.label}-${ref.page}-${idx}`}
                    type="button"
                    className="source-chip source-chip--crossref"
                    title={`本题题面引用了「${ref.label}」，点击直接打开原书第 ${ref.page} 页核对`}
                    onClick={() => openCrossRefInPdf(activeEx, ref)}
                  >
                    <Link2 size={12} aria-hidden="true" />
                    <span>
                      引用 · {ref.label}（P.{ref.page}）
                    </span>
                  </button>
                ))}
              </div>

              {/* Primary Action Row */}
              <div className="tb-ex-actions">
                <div className="btn-group">
                  {activeEx.hasSolution && activeEx.solutionPdfPath && activeEx.solutionClips ? (
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      onClick={() => setShowSolution((v) => !v)}
                    >
                      {showSolution ? <EyeOff size={14} /> : <Eye size={14} />}
                      <span>{showSolution ? '收起原书解答' : '揭晓原书解答'}</span>
                    </button>
                  ) : activeEx.hasSolution ? (
                    <span className="badge badge--success">
                      <CheckCircle2 size={12} aria-hidden="true" />
                      {activeEx.solutionLabel || '本题原书已直附完整解答'}
                    </span>
                  ) : (
                    <span className="badge badge--quiet">
                      <HelpCircle size={12} aria-hidden="true" />
                      本节原书未附独立题解（可对照原书正文推导）
                    </span>
                  )}

                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() =>
                      onOpenPdf({
                        kind: 'pdf',
                        pdfUrl: activeEx.pdfPath,
                        title: activeEx.bookTitle,
                        subtitle: `${activeEx.chapterTitle} · ${activeEx.number}`,
                        pageNum: activeEx.page,
                        totalPages: bookMap.get(activeEx.bookId)?.totalPages,
                        downloadUrl: activeEx.pdfPath,
                        downloadName: activeEx.pdfPath.split('/').pop(),
                      })
                    }
                  >
                    <FileText size={14} aria-hidden="true" />
                    <span>打开原书第 {activeEx.page} 页</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => setShowDraft((v) => !v)}
                  >
                    <span>{showDraft ? '收起草稿' : '解题草稿'}</span>
                  </button>

                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => setShowSymbolic((v) => !v)}
                  >
                    <Calculator size={14} aria-hidden="true" />
                    <span>{showSymbolic ? '收起公式板' : '公式验算'}</span>
                  </button>
                </div>

                {/* Self-rating */}
                <div className="tb-ex-rating-row">
                  <span className="section-hint">自评：</span>
                  {(
                    [
                      ['mastered', '已掌握'],
                      ['fuzzy', '有点模糊'],
                      ['missed', '不会（重刷）'],
                    ] as Array<[ExRating, string]>
                  ).map(([r, label]) => (
                    <button
                      key={r}
                      type="button"
                      className={
                        progress.ratings[activeEx.id] === r
                          ? 'chip chip--active chip--sm'
                          : 'chip chip--sm'
                      }
                      onClick={() => setRating(activeEx.id, r)}
                    >
                      {progress.ratings[activeEx.id] === r && (
                        <CheckCircle2 size={12} aria-hidden="true" />
                      )}
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Optional Draft Scratchpad */}
              {showDraft && (
                <div className="tb-ex-draft">
                  <textarea
                    className="textarea"
                    rows={4}
                    placeholder="先写下你的解题思路、守恒量、关键方程或最终表达式，再对照原书解答…"
                    value={progress.drafts[activeEx.id] ?? ''}
                    onChange={(e) => setDraft(activeEx.id, e.target.value)}
                  />
                </div>
              )}

              {/* Optional Self-Hosted Symbolic Math Pad */}
              {showSymbolic && (
                <div className="tb-ex-symbolic">
                  <Suspense fallback={<div className="section-hint">正在载入本地公式输入板…</div>}>
                    <SymbolicMathInput
                      expectedHint="自由验算模式：直接输入推导表达式（本地 MathLive + Compute Engine）"
                      onLatexChange={(val) => {
                        symbolicLatexRef.current[activeEx.id] = val;
                      }}
                    />
                  </Suspense>
                </div>
              )}

              {/* Prev / Next Navigation Footer */}
              <div className="tb-ex-nav-footer">
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  disabled={safeIndex <= 0}
                  onClick={() => setCurIndex((i) => Math.max(0, i - 1))}
                >
                  <ArrowLeft size={14} />
                  <span>上一题</span>
                </button>
                <span className="num section-hint">
                  {safeIndex + 1} / {filteredExercises.length}
                </span>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  disabled={safeIndex >= filteredExercises.length - 1}
                  onClick={() =>
                    setCurIndex((i) => Math.min(filteredExercises.length - 1, i + 1))
                  }
                >
                  <span>下一题</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </article>

            {/* Companion Solution Card (Rendered on Reveal) */}
            {showSolution &&
              activeEx.hasSolution &&
              activeEx.solutionPdfPath &&
              activeEx.solutionClips && (
                <section className="role-card role-card--answer tb-ex-sol-card" aria-label="原书官方解答">
                  <div className="role-card__meta">
                    <span className="badge badge--success">
                      {activeEx.solutionLabel ?? '原书官方解答'}
                    </span>
                    <button
                      type="button"
                      className="btn btn--secondary btn--xs"
                      onClick={() =>
                        onOpenPdf({
                          kind: 'pdf',
                          pdfUrl: activeEx.solutionPdfPath!,
                          title: `${activeEx.bookTitle} · 解答`,
                          subtitle: activeEx.solutionLabel ?? activeEx.number,
                          pageNum: activeEx.solutionPage ?? activeEx.solutionClips![0].page,
                          downloadUrl: activeEx.solutionPdfPath ?? undefined,
                          downloadName: activeEx.solutionPdfPath?.split('/').pop(),
                        })
                      }
                    >
                      <FileText size={13} aria-hidden="true" />
                      <span>在全屏阅读器打开解答第 {activeEx.solutionPage} 页</span>
                    </button>
                  </div>
                  <PdfRegionClip
                    pdfUrl={`${baseUrl}${activeEx.solutionPdfPath}`}
                    clips={activeEx.solutionClips}
                    zoom={zoom}
                    initialMaxSlices={3}
                  />
                </section>
              )}
          </div>

          {/* Right: Paginated Problem Number Grid */}
          <aside className="mock-aside" aria-label="教材习题导航卡">
            <div className="answer-sheet">
              <div className="answer-sheet__head">
                <div>
                  <h3>题号导航</h3>
                  <p className="answer-sheet__sub num">
                    共 {filteredExercises.length} 题 · 已掌握 {stats.mastered} · 错/模糊{' '}
                    {stats.missed + stats.fuzzy}
                  </p>
                </div>
              </div>

              <div className="sheet-grid tb-ex-grid">
                {gridSlice.map(({ ex, globalIdx }) => {
                  const r = progress.ratings[ex.id];
                  const isCur = globalIdx === safeIndex;
                  let cls = 'sheet-cell tb-ex-cell num';
                  if (isCur) cls += ' sheet-cell--active';
                  if (r === 'mastered') cls += ' sheet-cell--ok';
                  else if (r === 'missed') cls += ' sheet-cell--wrong';
                  else if (r === 'fuzzy') cls += ' sheet-cell--picked';
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      className={cls}
                      title={`${ex.bookTitle} · ${ex.number}${ex.hasSolution ? '（含解答）' : ''}`}
                      onClick={() => setCurIndex(globalIdx)}
                    >
                      <span className="sheet-cell__num">{shortCellLabel(ex.number, globalIdx)}</span>
                      {r === 'mastered' && (
                        <Check size={9} className="sheet-cell__mark" aria-hidden="true" />
                      )}
                      {r === 'missed' && (
                        <X size={9} className="sheet-cell__mark" aria-hidden="true" />
                      )}
                      {r === 'fuzzy' && <span className="sheet-cell__dot" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>

              {totalGridPages > 1 && (
                <div className="tb-ex-pager num">
                  <button
                    type="button"
                    className="btn btn--ghost btn--xs"
                    disabled={curGridPage <= 0}
                    onClick={() => setGridPageOverride(Math.max(0, curGridPage - 1))}
                  >
                    <ArrowLeft size={12} />
                    <span>上页</span>
                  </button>
                  <span>
                    第 {curGridPage + 1} / {totalGridPages} 页
                  </span>
                  <button
                    type="button"
                    className="btn btn--ghost btn--xs"
                    disabled={curGridPage >= totalGridPages - 1}
                    onClick={() =>
                      setGridPageOverride(Math.min(totalGridPages - 1, curGridPage + 1))
                    }
                  >
                    <span>下页</span>
                    <ArrowRight size={12} />
                  </button>
                </div>
              )}

              <div className="sheet-legend" aria-label="掌握状态图例">
                <span className="sheet-legend__item">
                  <span className="sheet-legend__dot sheet-legend__dot--ok">✓</span>已掌握
                </span>
                <span className="sheet-legend__item">
                  <span className="sheet-legend__dot sheet-legend__dot--wrong">✕</span>不会
                </span>
                <span className="sheet-legend__item">
                  <span className="sheet-legend__dot sheet-legend__dot--picked">•</span>模糊
                </span>
                <span className="sheet-legend__item">
                  <span className="sheet-legend__dot sheet-legend__dot--cur" />当前
                </span>
              </div>
            </div>
          </aside>
        </div>
      )}
      {toastMsg && <ToastNotice message={toastMsg} />}
    </div>
  );
}
