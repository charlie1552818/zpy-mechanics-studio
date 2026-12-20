import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileText,
  Printer,
  RotateCcw,
  Search,
  Star,
  Zap,
} from 'lucide-react';
import type { Chapter, ContextDrawerTarget, CramBankDataset } from '../types';
import { SITE_CONFIG } from '../data/siteConfig';
import { fetchJsonCached } from '../utils/corpusCache';
import { RichExamContent, RichInline } from './RichExamContent';
import { EmptyState, ScrollStrip, SkeletonCards } from './UiPrimitives';

type PdfOpenTarget = Extract<ContextDrawerTarget, { kind: 'pdf' }>;

interface CramProgressState {
  mastered: Record<string, boolean>;
  starred: Record<string, boolean>;
}

const CRAM_STORAGE_KEY = `${SITE_CONFIG.appId}-cram-v1`;

function loadCramProgress(): CramProgressState {
  try {
    const raw = window.localStorage.getItem(CRAM_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CramProgressState>;
      return {
        mastered: parsed.mastered ?? {},
        starred: parsed.starred ?? {},
      };
    }
  } catch {
    // ignore storage errors
  }
  return { mastered: {}, starred: {} };
}

function saveCramProgress(state: CramProgressState) {
  try {
    window.localStorage.setItem(CRAM_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

interface Props {
  chapters: Chapter[];
  onJumpToCard: (cardId: string) => void;
  onOpenPdf: (target: PdfOpenTarget) => void;
}

export function CramBlindStudio({ chapters, onJumpToCard, onOpenPdf }: Props) {
  const [dataset, setDataset] = useState<CramBankDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [chapterFilter, setChapterFilter] = useState<string>('all');
  const [onlyTierS, setOnlyTierS] = useState<boolean>(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'todo' | 'starred' | 'mastered'>('all');
  const [query, setQuery] = useState<string>('');
  const [blindMode, setBlindMode] = useState<boolean>(true);
  const [peekedIds, setPeekedIds] = useState<Record<string, boolean>>({});
  const [progress, setProgress] = useState<CramProgressState>(() => loadCramProgress());

  const loadData = () => {
    setLoading(true);
    setError(null);
    fetchJsonCached<CramBankDataset>('cram-bank', `${import.meta.env.BASE_URL}cram-bank.json`)
      .then((d) => {
        setDataset(d);
        setLoading(false);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : '加载速背抽认卡失败');
        setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
  }, []);

  const updateProgress = (updater: (prev: CramProgressState) => CramProgressState) => {
    setProgress((prev) => {
      const next = updater(prev);
      saveCramProgress(next);
      return next;
    });
  };

  const toggleMastered = (id: string) => {
    updateProgress((prev) => ({
      ...prev,
      mastered: { ...prev.mastered, [id]: !prev.mastered[id] },
    }));
  };

  const toggleStarred = (id: string) => {
    updateProgress((prev) => ({
      ...prev,
      starred: { ...prev.starred, [id]: !prev.starred[id] },
    }));
  };

  const togglePeek = (id: string) => {
    setPeekedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const items = dataset?.items ?? [];
  const categories = dataset?.categories ?? [];

  const stats = useMemo(() => {
    const total = items.length;
    const masteredCnt = items.filter((it) => progress.mastered[it.id]).length;
    const tierSItems = items.filter((it) => it.tier === 'S');
    const tierSMastered = tierSItems.filter((it) => progress.mastered[it.id]).length;
    const starredCnt = items.filter((it) => progress.starred[it.id]).length;
    return { total, masteredCnt, tierSTotal: tierSItems.length, tierSMastered, starredCnt };
  }, [items, progress]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      if (activeCategory !== 'all' && it.categoryId !== activeCategory) return false;
      if (chapterFilter !== 'all' && it.chapterId !== chapterFilter) return false;
      if (onlyTierS && it.tier !== 'S') return false;
      if (statusFilter === 'mastered' && !progress.mastered[it.id]) return false;
      if (statusFilter === 'todo' && progress.mastered[it.id]) return false;
      if (statusFilter === 'starred' && !progress.starred[it.id]) return false;
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
        it.prompt.toLowerCase().includes(q) ||
        it.answerMarkdown.toLowerCase().includes(q) ||
        (it.pitfall ?? '').toLowerCase().includes(q) ||
        (it.tags ?? []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [items, activeCategory, chapterFilter, onlyTierS, statusFilter, query, progress]);

  const handleExportMd = () => {
    if (!dataset) return;
    const lines: string[] = [
      `# ${dataset.title}`,
      '',
      `> ${dataset.subtitle}`,
      '',
      `统计：已背会 ${stats.masteredCnt}/${stats.total}，S 级掌握 ${stats.tierSMastered}/${stats.tierSTotal}，易忘标星 ${stats.starredCnt}`,
      '',
    ];
    for (const it of filteredItems) {
      const mark = progress.mastered[it.id] ? '[已背会]' : progress.starred[it.id] ? '[易忘标星]' : '[待背]';
      lines.push(`## ${mark} [${it.tier} 级] ${it.title}`);
      lines.push('');
      lines.push(`**自测提问**：${it.prompt}`);
      lines.push('');
      lines.push(it.answerMarkdown);
      if (it.pitfall) {
        lines.push('');
        lines.push(`> **考场避坑**：${it.pitfall}`);
      }
      lines.push('');
      lines.push('---');
      lines.push('');
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${SITE_CONFIG.appId}-速背手册.md`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (loading) {
    return <SkeletonCards count={4} label="正在加载速背抽认卡与二级结论库…" />;
  }

  if (error || !dataset) {
    return (
      <div className="state-panel state-panel--error">
        <p>速背数据加载失败：{error ?? '未知错误'}</p>
        <button type="button" className="btn btn--primary btn--sm" onClick={loadData}>
          重新加载
        </button>
      </div>
    );
  }

  return (
    <div className="cram-page">
      <header className="page-header no-print" aria-label="考前速背与盲背自测页眉">
        <div className="page-header__main">
          <h1>{dataset.title}</h1>
          <p className="page-header__sub">{dataset.subtitle}</p>
        </div>
        <div className="page-header__meta">
          <button
            type="button"
            className={blindMode ? 'btn btn--primary btn--sm' : 'btn btn--secondary btn--sm'}
            aria-pressed={blindMode}
            onClick={() => {
              setBlindMode((v) => !v);
              setPeekedIds({});
            }}
          >
            {blindMode ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
            <span>{blindMode ? '盲背遮挡自测：开' : '开启盲背遮挡自测'}</span>
          </button>
          <button type="button" className="btn btn--secondary btn--sm" onClick={handleExportMd}>
            <Download size={14} aria-hidden="true" />
            <span>导出 MD</span>
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => window.print()}>
            <Printer size={14} aria-hidden="true" />
            <span>打印 A4</span>
          </button>
        </div>
      </header>

      {/* Progress KPI Row */}
      <section className="cram-kpi-row no-print" aria-label="速背掌握统计">
        <div className="cram-kpi">
          <span className="cram-kpi__val num">
            {stats.masteredCnt} / {stats.total}
          </span>
          <span className="cram-kpi__label">已背会条目</span>
        </div>
        <div className="cram-kpi">
          <span className="cram-kpi__val num">
            {stats.tierSMastered} / {stats.tierSTotal}
          </span>
          <span className="cram-kpi__label">S 级必背掌握</span>
        </div>
        <div className="cram-kpi">
          <span className="cram-kpi__val num">{stats.starredCnt}</span>
          <span className="cram-kpi__label">易忘标星复刷</span>
        </div>
        <div className="cram-kpi">
          <span className="cram-kpi__val num">
            {stats.total > 0 ? Math.round((stats.masteredCnt / stats.total) * 100) : 0}%
          </span>
          <span className="cram-kpi__label">总速背完成度</span>
        </div>
      </section>

      {/* Category Sub-tabs */}
      <ScrollStrip role="tablist" ariaLabel="速背分类筛选" className="fw-strip no-print">
        <button
          type="button"
          role="tab"
          aria-selected={activeCategory === 'all'}
          className={activeCategory === 'all' ? 'chip chip--active' : 'chip'}
          onClick={() => setActiveCategory('all')}
        >
          全部条目（{items.length}）
        </button>
        {categories.map((cat) => {
          const cnt = items.filter((it) => it.categoryId === cat.id).length;
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={activeCategory === cat.id}
              className={activeCategory === cat.id ? 'chip chip--active' : 'chip'}
              onClick={() => setActiveCategory(cat.id)}
            >
              {cat.label}（{cnt}）
            </button>
          );
        })}
      </ScrollStrip>

      {/* Filter & Search Bar */}
      <div className="cram-toolbar no-print">
        <div className="search-field cram-search">
          <Search size={14} className="search-field__icon" aria-hidden="true" />
          <input
            type="search"
            className="search-field__input"
            placeholder="搜索公式、定理、符号约定或关键词…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="cram-toolbar__filters">
          <button
            type="button"
            className={onlyTierS ? 'chip chip--active chip--sm' : 'chip chip--sm'}
            aria-pressed={onlyTierS}
            onClick={() => setOnlyTierS((v) => !v)}
          >
            <Zap size={12} aria-hidden="true" />
            <span>仅看 S 级必背</span>
          </button>

          <select
            className="select-input select-input--sm"
            aria-label="按模块筛选"
            value={chapterFilter}
            onChange={(e) => setChapterFilter(e.target.value)}
          >
            <option value="all">全部 6 模块</option>
            {chapters.map((ch) => (
              <option key={ch.id} value={ch.id}>
                模块 {ch.num} · {ch.title.slice(0, 14)}
              </option>
            ))}
          </select>

          <select
            className="select-input select-input--sm"
            aria-label="按记忆状态筛选"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'todo' | 'starred' | 'mastered')}
          >
            <option value="all">全部状态</option>
            <option value="todo">尚未背会</option>
            <option value="starred">易忘标星</option>
            <option value="mastered">已背会</option>
          </select>

          {blindMode && Object.keys(peekedIds).length > 0 && (
            <button
              type="button"
              className="btn btn--ghost btn--xs"
              onClick={() => setPeekedIds({})}
              title="重新遮挡当前已翻开的卡片"
            >
              <RotateCcw size={12} aria-hidden="true" />
              <span>重新全遮挡</span>
            </button>
          )}
        </div>
      </div>

      {/* Card Grid */}
      {filteredItems.length === 0 ? (
        <EmptyState
          icon={<Zap size={24} aria-hidden="true" />}
          title="没有匹配的速背卡片"
          description="请放宽筛选条件、切换模块或清空搜索词。"
        />
      ) : (
        <div className="cram-grid">
          {filteredItems.map((it) => {
            const isMastered = Boolean(progress.mastered[it.id]);
            const isStarred = Boolean(progress.starred[it.id]);
            const isHidden = blindMode && !peekedIds[it.id];
            const catMeta = categories.find((c) => c.id === it.categoryId);
            const chMeta = chapters.find((c) => c.id === it.chapterId);

            return (
              <article
                key={it.id}
                className={`cram-card ${isMastered ? 'cram-card--mastered' : ''} ${isStarred ? 'cram-card--starred' : ''}`}
              >
                <div className="cram-card__head">
                  <div className="badge-row">
                    <span className={it.tier === 'S' ? 'badge badge--accent badge--xs' : 'badge badge--xs'}>
                      {it.tier} 级{it.tier === 'S' ? '必背' : '高频'}
                    </span>
                    {catMeta && <span className="badge badge--xs">{catMeta.label}</span>}
                    {chMeta && <span className="badge badge--xs">模块 {chMeta.num}</span>}
                  </div>
                  <div className="cram-card__head-actions no-print">
                    <button
                      type="button"
                      className={isStarred ? 'icon-btn icon-btn--xs cram-star--on' : 'icon-btn icon-btn--xs'}
                      aria-pressed={isStarred}
                      aria-label={isStarred ? '取消易忘标星' : '标记为易忘星标'}
                      title={isStarred ? '取消易忘标星' : '标记易忘'}
                      onClick={() => toggleStarred(it.id)}
                    >
                      <Star size={14} fill={isStarred ? 'currentColor' : 'none'} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={isMastered ? 'btn btn--primary btn--xs' : 'btn btn--ghost btn--xs'}
                      aria-pressed={isMastered}
                      onClick={() => toggleMastered(it.id)}
                    >
                      <CheckCircle2 size={13} aria-hidden="true" />
                      <span>{isMastered ? '已背会' : '标记背会'}</span>
                    </button>
                  </div>
                </div>

                <h3 className="cram-card__title">
                  <RichInline text={it.title} />
                </h3>

                <div className="cram-card__prompt">
                  <span className="cram-card__prompt-tag">回忆提问</span>
                  <RichInline text={it.prompt} />
                </div>

                {isHidden ? (
                  <button
                    type="button"
                    className="cram-blind-veil no-print"
                    onClick={() => togglePeek(it.id)}
                  >
                    <Eye size={16} aria-hidden="true" />
                    <strong>盲背遮挡中 · 点击揭晓结论与推导要点</strong>
                    <span>先在脑中默念公式、系数与成立前提，再核对标准表述</span>
                  </button>
                ) : (
                  <div className="cram-card__answer">
                    <div className="cram-card__answer-bar no-print">
                      <span className="cram-card__answer-label">核心结论与公式</span>
                      {blindMode && (
                        <button
                          type="button"
                          className="btn btn--ghost btn--xs"
                          onClick={() => togglePeek(it.id)}
                        >
                          <EyeOff size={12} aria-hidden="true" />
                          <span>重新遮挡</span>
                        </button>
                      )}
                    </div>
                    <RichExamContent markdown={it.answerMarkdown} />
                    {it.pitfall && (
                      <div className="cram-card__pitfall key-highlight-text">
                        <strong>考场避坑：</strong>
                        <RichInline text={it.pitfall} />
                      </div>
                    )}
                  </div>
                )}

                <footer className="cram-card__foot no-print">
                  <div className="btn-group">
                    {it.cardId && (
                      <button
                        type="button"
                        className="btn btn--ghost btn--xs"
                        onClick={() => onJumpToCard(it.cardId!)}
                      >
                        <span>直达考点卡</span>
                        <ArrowUpRight size={12} aria-hidden="true" />
                      </button>
                    )}
                    {it.textbookRef && (
                      <button
                        type="button"
                        className="btn btn--ghost btn--xs"
                        onClick={() =>
                          onOpenPdf({
                            kind: 'pdf',
                            pdfUrl: it.textbookRef!.pdfUrl,
                            title: it.textbookRef!.bookTitle,
                            subtitle: `${it.textbookRef!.topic} · P.${it.textbookRef!.pageNum}${
                              it.textbookRef!.endPageNum && it.textbookRef!.endPageNum > it.textbookRef!.pageNum
                                ? `–${it.textbookRef!.endPageNum}`
                                : ''
                            }`,
                            pageNum: it.textbookRef!.pageNum,
                            sectionStartPage: it.textbookRef!.pageNum,
                            endPageNum: it.textbookRef!.endPageNum ?? it.textbookRef!.pageNum,
                            totalPages: it.textbookRef!.totalPages,
                            downloadUrl: it.textbookRef!.pdfUrl,
                            downloadName: it.textbookRef!.docFile,
                          })
                        }
                      >
                        <FileText size={12} aria-hidden="true" />
                        <span>
                          {it.textbookRef.bookTitle.slice(0, 12)} · P.{it.textbookRef.pageNum}
                          {it.textbookRef.endPageNum && it.textbookRef.endPageNum > it.textbookRef.pageNum
                            ? `–${it.textbookRef.endPageNum}`
                            : ''}
                        </span>
                      </button>
                    )}
                  </div>
                </footer>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
