import { SITE_CONFIG } from '../data/siteConfig';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  Download,
  FileText,
  Presentation,
  Printer,
  Search,
  X,
} from 'lucide-react';
import type {
  ContextDrawerTarget,
  CorpusRecord,
  KnowledgeCard,
  NotesCorpusRecord,
  PptCorpusRecord,
  Problem,
  UserAnnotationState,
} from '../types';
import { HighlightedText } from './VerbatimLocatorBar';
import { RichInline } from './RichExamContent';
import { PPT_PDF_MAP } from './ContextDrawer';
import { EmptyState, ScrollStrip, SkeletonCards } from './UiPrimitives';
import { expandSearchQuery, pickHighlightTerm, scoreSmartText } from '../utils/smartSearch';

type PdfOpenTarget = Extract<ContextDrawerTarget, { kind: 'pdf' }>;

interface Props {
  corpus: CorpusRecord[] | null;
  loading: boolean;
  error: string | null;
  pptCorpus: PptCorpusRecord[] | null;
  pptLoading: boolean;
  pptError: string | null;
  notesCorpus: NotesCorpusRecord[] | null;
  notesLoading: boolean;
  notesError: string | null;
  cards: KnowledgeCard[];
  problems: Problem[];
  userState: UserAnnotationState;
  initialQuery?: string;
  initialSubTab?: 'search' | 'ppt' | 'notesPdf' | 'notes';
  initialDocFilter?: string;
  focusSearchNonce?: number;
  onRetryLoad: () => void;
  onRetryPptLoad: () => void;
  onRetryNotesLoad: () => void;
  onToggleChecked: (key: string) => void;
  onUpdateCustomNote: (key: string, note: string) => void;
  onJumpToCard: (cardId: string) => void;
  onOpenContext: (corpusId: string, highlight?: string) => void;
  onOpenPptRef: (docFile: string, slideNum: number, highlight?: string) => void;
  onOpenPdf: (target: PdfOpenTarget) => void;
  onExportNotesMd: () => void;
  onPrintNotes: () => void;
}

const HOT_KEYWORDS = SITE_CONFIG.hotKeywords;

export function TextbookReader({
  corpus,
  loading,
  error,
  pptCorpus,
  pptLoading,
  pptError,
  notesCorpus,
  notesLoading,
  notesError,
  cards,
  problems,
  userState,
  initialQuery,
  initialSubTab,
  initialDocFilter,
  focusSearchNonce,
  onRetryLoad,
  onRetryPptLoad,
  onRetryNotesLoad,
  onToggleChecked,
  onUpdateCustomNote,
  onJumpToCard,
  onOpenContext,
  onOpenPptRef,
  onOpenPdf,
  onExportNotesMd,
  onPrintNotes,
}: Props) {
  const [subTab, setSubTab] = useState<'search' | 'ppt' | 'notesPdf' | 'notes'>(
    initialSubTab ?? 'search',
  );
  const [query, setQuery] = useState(initialQuery ?? '');
  const [exactOnly, setExactOnly] = useState(false);
  const [docFilter, setDocFilter] = useState(initialDocFilter ?? 'all');
  const [pptDocFilter, setPptDocFilter] = useState('all');
  const [pdfDocFilter, setPdfDocFilter] = useState('all');
  const [noteFilter, setNoteFilter] = useState<'all' | 'withNote' | 'checked' | 'unchecked'>('all');
  const [noteSearch, setNoteSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const baseUrl = import.meta.env.BASE_URL;

  useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
    if (initialQuery !== undefined && initialQuery !== '') setQuery(initialQuery);
    if (initialDocFilter) {
      if (initialSubTab === 'ppt') setPptDocFilter(initialDocFilter);
      else setDocFilter(initialDocFilter);
    }
  }, [initialQuery, initialSubTab, initialDocFilter]);

  useEffect(() => {
    if (!focusSearchNonce) return;
    if (subTab === 'notes') setSubTab('search');
    window.setTimeout(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    }, 30);
  }, [focusSearchNonce, subTab]);

  const textbookDocs = useMemo(() => {
    if (!corpus) return [];
    const seen = new Set<string>();
    corpus.forEach((r) => seen.add(r.docFile));
    return Array.from(seen);
  }, [corpus]);

  const pptDocs = useMemo(() => {
    if (!pptCorpus) return [];
    const seen = new Set<string>();
    pptCorpus.forEach((r) => seen.add(r.docFile));
    return Array.from(seen);
  }, [pptCorpus]);

  const notesDocs = useMemo(() => {
    if (!notesCorpus) return [];
    const map = new Map<string, { label: string; count: number }>();
    for (const r of notesCorpus) {
      const prev = map.get(r.docKey);
      if (prev) prev.count += 1;
      else map.set(r.docKey, { label: (r.docLabel || r.docFile).slice(0, 22), count: 1 });
    }
    return Array.from(map.entries());
  }, [notesCorpus]);

  const expandedQuery = useMemo(() => expandSearchQuery(query, { exactOnly }), [query, exactOnly]);

  const tbResultsAll = useMemo(() => {
    if (!corpus) return [];
    const tier3: CorpusRecord[] = [];
    const tier2: CorpusRecord[] = [];
    const tier1: CorpusRecord[] = [];
    for (const r of corpus) {
      if (docFilter !== 'all' && r.docFile !== docFilter) continue;
      const sc = scoreSmartText(`${r.text} ${r.chapter} ${r.section}`, expandedQuery);
      if (sc === 3) tier3.push(r);
      else if (sc === 2) tier2.push(r);
      else if (sc === 1) tier1.push(r);
    }
    return [...tier3, ...tier2, ...tier1];
  }, [corpus, docFilter, expandedQuery]);
  const tbResults = useMemo(() => tbResultsAll.slice(0, 80), [tbResultsAll]);

  const pptResultsAll = useMemo(() => {
    if (!pptCorpus) return [];
    const tier3: PptCorpusRecord[] = [];
    const tier2: PptCorpusRecord[] = [];
    const tier1: PptCorpusRecord[] = [];
    for (const r of pptCorpus) {
      if (pptDocFilter !== 'all' && r.docFile !== pptDocFilter) continue;
      const sc = scoreSmartText(`${r.text} ${r.title} ${r.chapter}`, expandedQuery);
      if (sc === 3) tier3.push(r);
      else if (sc === 2) tier2.push(r);
      else if (sc === 1) tier1.push(r);
    }
    return [...tier3, ...tier2, ...tier1];
  }, [pptCorpus, pptDocFilter, expandedQuery]);
  const pptResults = useMemo(() => pptResultsAll.slice(0, 80), [pptResultsAll]);

  const pdfResultsAll = useMemo(() => {
    if (!notesCorpus) return [];
    const tier3: NotesCorpusRecord[] = [];
    const tier2: NotesCorpusRecord[] = [];
    const tier1: NotesCorpusRecord[] = [];
    for (const r of notesCorpus) {
      if (pdfDocFilter === 'mooc_all') {
        if (!r.docKey.startsWith('mooc-')) continue;
      } else if (pdfDocFilter !== 'all' && r.docKey !== pdfDocFilter) {
        continue;
      }
      const sc = scoreSmartText(`${r.text} ${r.title} ${r.chapter}`, expandedQuery);
      if (sc === 3) tier3.push(r);
      else if (sc === 2) tier2.push(r);
      else if (sc === 1) tier1.push(r);
    }
    return [...tier3, ...tier2, ...tier1];
  }, [notesCorpus, pdfDocFilter, expandedQuery]);
  const pdfResults = useMemo(() => pdfResultsAll.slice(0, 80), [pdfResultsAll]);

  const allChecklist = useMemo(() => {
    const items: Array<{
      id: string;
      kind: 'card' | 'problem';
      cardId?: string;
      corpusId?: string;
      source: string;
      excerpt?: string;
      highlight?: string;
      page?: string;
      text: string;
      checked: boolean;
      custom: string;
    }> = [];
    cards.forEach((c) => {
      c.anchors.forEach((a, i) => {
        const id = `${c.id}-a-${i}`;
        items.push({
          id,
          kind: 'card',
          cardId: c.id,
          corpusId: a.corpusId,
          source: `考纲卡 · ${c.title}`,
          excerpt: a.fullText,
          highlight: a.highlight,
          page: a.page,
          text: a.marginNote,
          checked: Boolean(userState.checkedIds[id]),
          custom: userState.customNotes[id] ?? '',
        });
      });
    });
    problems.forEach((p) => {
      p.annotationBundle.forEach((b) => {
        items.push({
          id: b.id,
          kind: 'problem',
          source: `真题精讲 · ${p.title}`,
          text: b.note,
          checked: Boolean(userState.checkedIds[b.id]),
          custom: userState.customNotes[b.id] ?? '',
        });
      });
    });
    return items;
  }, [cards, problems, userState]);

  const filteredChecklist = useMemo(() => {
    const q = noteSearch.trim().toLowerCase();
    return allChecklist.filter((item) => {
      if (noteFilter === 'withNote' && !item.custom.trim()) return false;
      if (noteFilter === 'checked' && !item.checked) return false;
      if (noteFilter === 'unchecked' && item.checked) return false;
      if (!q) return true;
      return (
        item.source.toLowerCase().includes(q) ||
        item.text.toLowerCase().includes(q) ||
        (item.excerpt ?? '').toLowerCase().includes(q) ||
        item.custom.toLowerCase().includes(q)
      );
    });
  }, [allChecklist, noteFilter, noteSearch]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1600);
  };

  const isMac =
    typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);

  const renderSuggestedEmpty = (corpusName: string) => (
    <EmptyState
      icon={<Search size={24} />}
      title={`在${corpusName}中未找到「${query}」`}
      description="试试切换上方其他语料标签，或点击下方高频关键词快速定位。"
      action={
        <div className="btn-group" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
          {HOT_KEYWORDS.slice(0, 6).map((kw) => (
            <button key={kw} type="button" className="chip chip--sm" onClick={() => setQuery(kw)}>
              {kw}
            </button>
          ))}
        </div>
      }
    />
  );

  return (
    <div className="reader-page">
      {/* Large Top Search Bar */}
      {subTab !== 'notes' && (
        <div className="reader-hero-search">
          <div className="search-field search-field--lg">
            <Search size={18} className="search-field__icon" aria-hidden="true" />
            <label htmlFor="global-reader-search" className="visually-hidden">
              全文检索教材、课件与讲义
            </label>
            <input
              ref={searchInputRef}
              id="global-reader-search"
              type="search"
              className="search-field__input"
              placeholder={SITE_CONFIG.readerSearchPlaceholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query ? (
              <button
                type="button"
                className="icon-btn icon-btn--xs"
                aria-label="清空检索词"
                onClick={() => setQuery('')}
              >
                <X size={15} aria-hidden="true" />
              </button>
            ) : (
              <kbd className="kbd-hint">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
            )}
          </div>

          {expandedQuery.availableAliases.length > 0 && (
            <div className="smart-alias-hint">
              {exactOnly ? (
                <span>已开启「仅搜原词」，未展开同义词（可用扩展：{expandedQuery.availableAliases.slice(0, 3).join(' / ')}）</span>
              ) : (
                <>
                  <span>已启用同义词扩展（优先匹配全称）：</span>
                  {expandedQuery.expandedAliases.slice(0, 5).map((al) => (
                    <span key={al} className="badge badge--accent badge--xs">
                      {al}
                    </span>
                  ))}
                </>
              )}
              <button
                type="button"
                className={exactOnly ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                aria-pressed={exactOnly}
                onClick={() => setExactOnly((v) => !v)}
              >
                {exactOnly ? '恢复同义词扩展' : '仅搜原词'}
              </button>
            </div>
          )}

          <ScrollStrip role="group" ariaLabel="高频快搜关键词" className="hot-kw-strip">
            <span className="hot-kw-strip__label">高频词：</span>
            {HOT_KEYWORDS.map((kw) => (
              <button
                key={kw}
                type="button"
                className={query === kw ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                aria-pressed={query === kw}
                onClick={() => setQuery(kw)}
              >
                {kw}
              </button>
            ))}
          </ScrollStrip>
        </div>
      )}

      {/* Corpus Underline Tabs */}
      <div className="subtabs-bar">
        <ScrollStrip role="tablist" ariaLabel="资料定位子视图" className="underline-tabs-strip">
          <button
            type="button"
            role="tab"
            className="underline-tab"
            aria-selected={subTab === 'search'}
            onClick={() => setSubTab('search')}
          >
            <span>{SITE_CONFIG.readerTabLabels.textbook}</span>
            <span className="underline-tab__count num">
              {(corpus?.length ?? 0).toLocaleString()} 段
            </span>
          </button>
          <button
            type="button"
            role="tab"
            className="underline-tab"
            aria-selected={subTab === 'ppt'}
            onClick={() => setSubTab('ppt')}
          >
            <span>{SITE_CONFIG.readerTabLabels.ppt}</span>
            <span className="underline-tab__count num">{pptCorpus?.length ?? 0} 页</span>
          </button>
          <button
            type="button"
            role="tab"
            className="underline-tab"
            aria-selected={subTab === 'notesPdf'}
            onClick={() => setSubTab('notesPdf')}
          >
            <span>{SITE_CONFIG.readerTabLabels.notesPdf}</span>
            <span className="underline-tab__count num">{notesCorpus?.length ?? 0} 页</span>
          </button>
          <button
            type="button"
            role="tab"
            className="underline-tab"
            aria-selected={subTab === 'notes'}
            onClick={() => setSubTab('notes')}
          >
            <span>我的旁批注本</span>
            <span className="underline-tab__count num">
              {allChecklist.filter((x) => x.checked).length}/{allChecklist.length}
            </span>
          </button>
        </ScrollStrip>
      </div>

      {/* SubTab 1: Textbook Word Search */}
      {subTab === 'search' && (
        <div className="reader-pane">
          <ScrollStrip role="group" ariaLabel="按教材分册筛选" className="book-filter-strip">
            <button
              type="button"
              className={docFilter === 'all' ? 'chip chip--active' : 'chip'}
              aria-pressed={docFilter === 'all'}
              onClick={() => setDocFilter('all')}
            >
              全部文档
            </button>
            {textbookDocs.map((d) => (
              <button
                key={d}
                type="button"
                className={docFilter === d ? 'chip chip--active' : 'chip'}
                aria-pressed={docFilter === d}
                onClick={() => setDocFilter(d)}
              >
                {d.replace(/\.pdf$|\.md$|\.tex$|\.docx$/i, '').slice(0, 26)}
              </button>
            ))}
          </ScrollStrip>

          {loading && <SkeletonCards count={5} label={`正在加载${SITE_CONFIG.readerTabLabels.textbook}语料库…`} />}
          {error && (
            <div className="callout callout--error">
              <AlertTriangle size={16} className="callout__icon" aria-hidden="true" />
              <div className="callout__body">
                <p>教材语料加载失败：{error}</p>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  style={{ marginTop: '8px' }}
                  onClick={onRetryLoad}
                >
                  重试
                </button>
              </div>
            </div>
          )}

          {corpus && (
            <>
              <div className="results-summary-bar">
                <span className="badge badge--accent num">
                  {SITE_CONFIG.readerTabLabels.textbook} · 命中 {tbResultsAll.length.toLocaleString()} 段
                  {tbResultsAll.length > 80 ? '（显示前 80 条）' : ''}
                </span>
              </div>

              {tbResults.length === 0 ? (
                renderSuggestedEmpty(SITE_CONFIG.readerTabLabels.textbook)
              ) : (
                <div className="result-stack">
                  {tbResults.map((r) => (
                    <article key={r.id} className="result-card">
                      <div className="badge-row">
                        <span className="ft-badge ft-badge--pdf">文本</span>
                        <span className="badge badge--accent">
                          {r.docFile}
                        </span>
                        <span className="badge">{r.chapter}</span>
                        <span className="badge num">{r.page}</span>
                        <span className="badge num">第 {r.paraIndex} 段</span>
                      </div>
                      <p className="result-card__snippet">
                        <HighlightedText
                          text={r.text.slice(0, 380)}
                          highlight={pickHighlightTerm(r.text, expandedQuery)}
                          cleanBoxDrawing
                        />
                      </p>
                      <div className="result-card__actions">
                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          onClick={() => onOpenContext(r.id, query.trim() || undefined)}
                        >
                          <BookOpen size={14} aria-hidden="true" />
                          <span>打开上下文段落</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => handleCopy(r.id, r.searchPrefix)}
                        >
                          {copiedId === r.id ? <Check size={14} /> : <Copy size={14} />}
                          <span>{copiedId === r.id ? '已复制段首' : '复制段首文本'}</span>
                        </button>
                        {PPT_PDF_MAP[r.docFile] && (
                          <>
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              onClick={() => {
                                const m = String(r.page || '').match(/\d+/);
                                const pg = m ? Math.max(1, parseInt(m[0], 10)) : 1;
                                onOpenPptRef(r.docFile, pg, query.trim() || undefined);
                              }}
                            >
                              <FileText size={14} aria-hidden="true" />
                              <span>站内看原书 PDF</span>
                            </button>
                            <a
                              className="btn btn--ghost btn--sm"
                              href={`${baseUrl}${PPT_PDF_MAP[r.docFile].pdfUrl}`}
                              download={r.docFile}
                            >
                              <Download size={14} aria-hidden="true" />
                              <span>下载原版 PDF</span>
                            </a>
                          </>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* SubTab 2: Original PPT Search */}
      {subTab === 'ppt' && (
        <div className="reader-pane">
          <ScrollStrip role="group" ariaLabel="按课件筛选" className="book-filter-strip">
            <button
              type="button"
              className={pptDocFilter === 'all' ? 'chip chip--active' : 'chip'}
              aria-pressed={pptDocFilter === 'all'}
              onClick={() => setPptDocFilter('all')}
            >
              全部 {pptDocs.length} 套资料（{pptCorpus?.length ?? 0} 页）
            </button>
            {pptDocs.map((d) => (
              <button
                key={d}
                type="button"
                className={pptDocFilter === d ? 'chip chip--active' : 'chip'}
                aria-pressed={pptDocFilter === d}
                onClick={() => setPptDocFilter(d)}
              >
                {PPT_PDF_MAP[d]?.displayName ?? d}
              </button>
            ))}
          </ScrollStrip>

          {pptLoading && <SkeletonCards count={5} label={`正在加载${SITE_CONFIG.readerTabLabels.ppt}索引…`} />}
          {pptError && (
            <div className="callout callout--error">
              <AlertTriangle size={16} className="callout__icon" aria-hidden="true" />
              <div className="callout__body">
                <p>课件索引加载失败：{pptError}</p>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  style={{ marginTop: '8px' }}
                  onClick={onRetryPptLoad}
                >
                  重试
                </button>
              </div>
            </div>
          )}

          {pptCorpus && (
            <>
              <div className="results-summary-bar">
                <span className="badge badge--accent num">
                  {SITE_CONFIG.readerTabLabels.ppt} · 命中 {pptResultsAll.length} 页
                  {pptResultsAll.length > 80 ? '（显示前 80 页）' : ''}
                </span>
              </div>

              {pptResults.length === 0 ? (
                renderSuggestedEmpty(SITE_CONFIG.readerTabLabels.ppt)
              ) : (
                <div className="result-stack">
                  {pptResults.map((r) => (
                    <article key={r.id} className="result-card">
                      <div className="badge-row">
                        <span className="ft-badge ft-badge--pdf">PDF</span>
                        <span className="badge badge--accent">
                          {PPT_PDF_MAP[r.docFile]?.displayName ?? r.docFile}
                        </span>
                        <span className="badge num">第 {r.slideNum} 页</span>
                        <span className="badge">{r.chapter}</span>
                      </div>
                      <h3 className="result-card__title">
                        <RichInline text={r.title} />
                      </h3>
                      <p className="result-card__snippet">
                        <HighlightedText
                          text={r.text.slice(0, 320)}
                          highlight={pickHighlightTerm(r.text, expandedQuery)}
                          cleanBoxDrawing
                        />
                      </p>
                      <div className="result-card__actions">
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() => onOpenPptRef(r.docFile, r.slideNum, query.trim() || undefined)}
                        >
                          <Presentation size={14} aria-hidden="true" />
                          <span>站内查看第 {r.slideNum} 页</span>
                        </button>
                        <a
                          className="btn btn--secondary btn--sm"
                          href={`${baseUrl}${r.materialUrl}`}
                          download={r.docFile}
                        >
                          <Download size={14} aria-hidden="true" />
                          <span>下载 PDF</span>
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* SubTab 3: Exam, Homework & NWU MOOC Handouts PDF Search */}
      {subTab === 'notesPdf' && (
        <div className="reader-pane">
          <ScrollStrip role="group" ariaLabel="按 PDF 文档筛选" className="book-filter-strip">
            <button
              type="button"
              className={pdfDocFilter === 'all' ? 'chip chip--active' : 'chip'}
              aria-pressed={pdfDocFilter === 'all'}
              onClick={() => setPdfDocFilter('all')}
            >
              全部 PDF（{notesCorpus?.length ?? 0} 页）
            </button>
            {notesDocs.map(([k, info]) => (
              <button
                key={k}
                type="button"
                className={pdfDocFilter === k ? 'chip chip--active' : 'chip'}
                aria-pressed={pdfDocFilter === k}
                onClick={() => setPdfDocFilter(k)}
              >
                {info.label}（{info.count}p）
              </button>
            ))}
          </ScrollStrip>

          {notesLoading && <SkeletonCards count={5} label={`正在加载${SITE_CONFIG.readerTabLabels.notesPdf}索引…`} />}
          {notesError && (
            <div className="callout callout--error">
              <AlertTriangle size={16} className="callout__icon" aria-hidden="true" />
              <div className="callout__body">
                <p>PDF 索引加载失败：{notesError}</p>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  style={{ marginTop: '8px' }}
                  onClick={onRetryNotesLoad}
                >
                  重试
                </button>
              </div>
            </div>
          )}

          {notesCorpus && (
            <>
              <div className="results-summary-bar">
                <span className="badge badge--accent num">
                  PDF 语料 · 命中 {pdfResultsAll.length} 页
                  {pdfResultsAll.length > 80 ? '（显示前 80 页）' : ''}
                </span>
              </div>

              {pdfResults.length === 0 ? (
                renderSuggestedEmpty('PDF 资料')
              ) : (
                <div className="result-stack">
                  {pdfResults.map((r) => (
                    <article key={r.id} className="result-card">
                      <div className="badge-row">
                        <span className="ft-badge ft-badge--pdf">PDF</span>
                        <span className="badge badge--accent">{r.docLabel}</span>
                        <span className="badge num">
                          第 {r.pageNum} / {r.totalPages} 页
                        </span>
                        <span className="badge">{r.chapter}</span>
                      </div>
                      <p className="result-card__snippet">
                        <HighlightedText
                          text={r.text.slice(0, 320)}
                          highlight={pickHighlightTerm(r.text, expandedQuery)}
                          cleanBoxDrawing
                        />
                      </p>
                      <div className="result-card__actions">
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() =>
                            onOpenPdf({
                              kind: 'pdf',
                              pdfUrl: r.pdfUrl,
                              title: r.docLabel,
                              subtitle: r.docFile,
                              pageNum: r.pageNum,
                              totalPages: r.totalPages,
                              docKey: r.docKey,
                              highlight: query.trim() || undefined,
                            })
                          }
                        >
                          <FileText size={14} aria-hidden="true" />
                          <span>高清查看第 {r.pageNum} 页</span>
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* SubTab 4: Personal Margin-Annotation Notebook (Synced with 考点精读 & 刷题解析) */}
      {subTab === 'notes' && (
        <div className="result-stack">
          <div className="results-summary-bar" style={{ flexWrap: 'wrap', gap: '10px' }}>
            <div className="badge-row">
              <span className="badge badge--accent num">
                共 {allChecklist.length} 处书旁批注 · 已勾 {allChecklist.filter((i) => i.checked).length} · 已写笔记{' '}
                {allChecklist.filter((i) => i.custom.trim().length > 0).length}
              </span>
              <span className="badge badge--success">与「考点精读 / 刷题解析」实时双向同步</span>
            </div>
            <div className="btn-group">
              <button type="button" className="btn btn--primary btn--sm" onClick={onExportNotesMd}>
                <Download size={14} aria-hidden="true" />
                <span>导出 Markdown 批注笔记</span>
              </button>
              <button type="button" className="btn btn--secondary btn--sm" onClick={onPrintNotes}>
                <Printer size={14} aria-hidden="true" />
                <span>打印笔记汇总</span>
              </button>
            </div>
          </div>

          <div className="notebook-toolbar">
            <div className="btn-group" role="group" aria-label="批注筛选">
              {(
                [
                  ['all', `全部批注（${allChecklist.length}）`],
                  ['withNote', `已写个人笔记（${allChecklist.filter((i) => i.custom.trim()).length}）`],
                  ['checked', `已勾掌握（${allChecklist.filter((i) => i.checked).length}）`],
                  ['unchecked', `未勾待补（${allChecklist.filter((i) => !i.checked).length}）`],
                ] as const
              ).map(([fid, label]) => (
                <button
                  key={fid}
                  type="button"
                  className={noteFilter === fid ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                  aria-pressed={noteFilter === fid}
                  onClick={() => setNoteFilter(fid)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="search-field" style={{ maxWidth: '280px', flex: '1 1 200px' }}>
              <Search size={14} className="search-field__icon" aria-hidden="true" />
              <input
                type="search"
                className="search-field__input"
                placeholder="搜批注关键词或个人笔记…"
                value={noteSearch}
                onChange={(e) => setNoteSearch(e.target.value)}
              />
            </div>
          </div>

          {filteredChecklist.length === 0 ? (
            <EmptyState
              icon={<BookOpen size={22} />}
              title="当前筛选下暂无书旁批注"
              description="切换到「全部批注」或在刷题解析 / 考点精读中写下你的书旁笔记，这里会实时同步汇总。"
              action={
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => {
                    setNoteFilter('all');
                    setNoteSearch('');
                  }}
                >
                  显示全部批注
                </button>
              }
            />
          ) : (
            filteredChecklist.map((item) => (
              <article key={item.id} className="result-card notebook-card">
                <div className="badge-row" style={{ justifyContent: 'space-between' }}>
                  <div className="badge-row">
                    <span className="badge badge--accent">
                      <RichInline text={item.source} />
                    </span>
                    {item.page && <span className="badge num">{item.page}</span>}
                  </div>
                  <label className={item.checked ? 'check-pill check-pill--checked' : 'check-pill'}>
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={() => onToggleChecked(item.id)}
                    />
                    <span className="check-pill__box" aria-hidden="true">
                      {item.checked && <Check size={12} />}
                    </span>
                    <span>{item.checked ? '已勾掌握' : '标记已勾'}</span>
                  </label>
                </div>

                {item.excerpt && (
                  <div className="notebook-card__quote">
                    <HighlightedText text={item.excerpt} highlight={item.highlight} />
                  </div>
                )}

                <p className="margin-note-body">
                  <strong>书旁必记：</strong>
                  <RichInline text={item.text} />
                </p>

                <div className="notebook-card__editor">
                  <textarea
                    className="textarea folio-textarea"
                    rows={2}
                    placeholder="补充个人书旁笔记或易错提醒（自动同步回考点精读与刷题解析）…"
                    value={item.custom}
                    onChange={(e) => onUpdateCustomNote(item.id, e.target.value)}
                  />
                  <div className="result-card__actions">
                    {item.cardId && (
                      <button
                        type="button"
                        className="btn btn--secondary btn--xs"
                        onClick={() => onJumpToCard(item.cardId!)}
                      >
                        <BookOpen size={13} aria-hidden="true" />
                        <span>跳回考点精读</span>
                      </button>
                    )}
                    {item.corpusId && (
                      <button
                        type="button"
                        className="btn btn--ghost btn--xs"
                        onClick={() => onOpenContext(item.corpusId!, item.highlight)}
                      >
                        <FileText size={13} aria-hidden="true" />
                        <span>原书上下文</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      )}
    </div>
  );
}
