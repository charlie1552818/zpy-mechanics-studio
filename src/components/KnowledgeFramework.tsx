import { RichInline } from './RichExamContent';
import { SITE_CONFIG } from '../data/siteConfig';
import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BookMarked,
  BookOpen,
  Box,
  ChevronDown,
  ClipboardCheck,
  Clock,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileArchive,
  FileText,
  FlaskConical,
  Image as ImageIcon,
  Layers,
  Lock,
  Network,
  Play,
  Presentation,
  Printer,
  Search,
  Target,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type {
  Chapter,
  ContextDrawerTarget,
  MaterialsManifest,
  MockPracticeState,
  UserAnnotationState,
} from '../types';
import type { StudyCardSummary, StudyProblemSummary } from '../data/studyIndex.generated';
import { RENDERED_CHAPTER_BLUEPRINTS } from '../data/blueprintHtml.generated';
import { formatRelativeTime } from '../utils/resumeStore';
import type { ResumeState } from '../utils/resumeStore';
import { stripMarkdownPlain } from '../utils/markdownPlain';
import { InteractiveMindMapStage } from './InteractiveMindMapStage';
import { EmptyState, ScrollStrip, SkeletonCards, UsageTipPopover } from './UiPrimitives';
import { LAB_CATALOG } from './labs/labCatalog';
import { THREE_LAB_IDS } from './labs/threeSceneRegistry';
import { DiagramRenderer } from './InteractiveDiagrams';
import { BilingualGlossaryModal } from './BilingualGlossaryModal';
import { YauTrackHeroBar } from './YauTrackSwitcher';
import { STUDIO_DIRECTORY, buildCrossSiteHref, buildCurrentOriginUrl } from '../utils/crossSiteBridge';
import { getHomeCrossSiteOverview } from '../data/crossSiteLinks';

/**
 * Splits a markdown/LaTeX cell at the first top-level `=` (depth 0 outside `{...}`)
 * inside its first `$...$` span, or returns null to mask the full cell in hide-RHS self-test mode.
 */
function splitFormulaRhs(raw: string): { lhs: string; rhs: string } | null {
  const m = raw.match(/^(.*?\$([^$]+)\$)(.*)$/s);
  if (!m) return null;
  const fullFirst = m[1];
  const mathBody = m[2];
  const tail = m[3];
  const prefixBeforeDollar = fullFirst.slice(0, fullFirst.indexOf('$'));
  let depth = 0;
  let splitIdx = -1;
  for (let i = 0; i < mathBody.length; i += 1) {
    const ch = mathBody[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') depth = Math.max(0, depth - 1);
    else if (ch === '=' && depth === 0) {
      splitIdx = i;
      break;
    }
  }
  if (splitIdx <= 0 || splitIdx >= mathBody.length - 1) return null;
  const lhsMath = mathBody.slice(0, splitIdx + 1).trim();
  const rhsMath = mathBody.slice(splitIdx + 1).trim();
  if (!lhsMath || !rhsMath) return null;
  return {
    lhs: `${prefixBeforeDollar}$${lhsMath}$`,
    rhs: `$${rhsMath}$${tail}`,
  };
}

type PdfOpenTarget = Extract<ContextDrawerTarget, { kind: 'pdf' }>;

interface MindMapItem {
  id: string;
  label: string;
  file: string;
  chapterId: string;
  caption: string;
}

const MIND_MAPS: MindMapItem[] = SITE_CONFIG.mindMaps;

interface KnowledgeFrameworkProps {
  chapters: Chapter[];
  cardIndex: StudyCardSummary[];
  problemIndex: StudyProblemSummary[];
  userState: UserAnnotationState;
  mockPractice: MockPracticeState;
  resumeState: ResumeState;
  dueSrsCount: number;
  inWeChat: boolean;
  manifest: MaterialsManifest | null;
  manifestLoading: boolean;
  manifestError: string | null;
  onRetryManifest: () => void;
  onClearResume: () => void;
  onExportNotesMd: () => void;
  onSwitchView: (view: 'framework' | 'knowledge' | 'topics' | 'cram' | 'problems' | 'mockbank' | 'reader') => void;
  onJumpToCard: (cardId: string) => void;
  onJumpToProblem: (problemId: string) => void;
  onJumpToChapterCards: (chapterId: string) => void;
  onJumpToChapterProblems: (chapterId: string) => void;
  onJumpToChapterQuiz: (chapterId: string) => void;
  onJumpToPaper: (paperId: number, questionIdx?: number) => void;
  onJumpToSrsReview: () => void;
  onJumpToReaderDoc: (docFile: string, isPpt: boolean) => void;
  onOpenPptRef: (docFile: string, slideNum: number) => void;
  onOpenPdf: (target: PdfOpenTarget) => void;
}

export function KnowledgeFramework({
  chapters,
  cardIndex,
  problemIndex,
  userState,
  mockPractice,
  resumeState,
  dueSrsCount,
  inWeChat,
  manifest,
  manifestLoading,
  manifestError,
  onRetryManifest,
  onClearResume,
  onExportNotesMd,
  onSwitchView,
  onJumpToCard,
  onJumpToProblem,
  onJumpToChapterCards,
  onJumpToChapterProblems,
  onJumpToChapterQuiz,
  onJumpToPaper,
  onJumpToSrsReview,
  onJumpToReaderDoc,
  onOpenPptRef,
  onOpenPdf,
}: KnowledgeFrameworkProps) {
  const [activeMapId, setActiveMapId] = useState<string>('overview');
  const [matCategory, setMatCategory] = useState<string>('all');
  const [matQuery, setMatQuery] = useState<string>('');
  const [showCollectionDetails, setShowCollectionDetails] = useState(false);
  const [previewImgUrl, setPreviewImgUrl] = useState<{ url: string; title: string } | null>(null);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [hideRhsMode, setHideRhsMode] = useState(false);
  const [peekedKeys, setPeekedKeys] = useState<Record<string, boolean>>({});
  const [labModuleFilter, setLabModuleFilter] = useState<string>('all');
  const [activeLabId, setActiveLabId] = useState<string>(LAB_CATALOG[0]?.id ?? '');
  const baseUrl = import.meta.env.BASE_URL;

  const filteredLabs = useMemo(
    () =>
      labModuleFilter === 'all'
        ? LAB_CATALOG
        : LAB_CATALOG.filter((l) => l.moduleId === labModuleFilter),
    [labModuleFilter],
  );

  const togglePeek = (key: string) => {
    setPeekedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const activeMap = MIND_MAPS.find((m) => m.id === activeMapId) ?? MIND_MAPS[0];

  const categories = useMemo(() => {
    if (!manifest) return [];
    const counts: Record<string, number> = {};
    manifest.files.forEach((f) => {
      counts[f.category] = (counts[f.category] ?? 0) + 1;
    });
    return Object.entries(counts);
  }, [manifest]);

  const filteredFiles = useMemo(() => {
    if (!manifest) return [];
    const q = matQuery.trim().toLowerCase();
    return manifest.files.filter((f) => {
      if (matCategory !== 'all' && f.category !== matCategory) return false;
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.fileName.toLowerCase().includes(q) ||
        f.note.toLowerCase().includes(q)
      );
    });
  }, [manifest, matCategory, matQuery]);

  const chapterStats = useMemo(() => {
    const map: Record<string, { cards: number; problems: number }> = {};
    chapters.forEach((ch) => {
      map[ch.id] = {
        cards: cardIndex.filter((c) => c.chapterId === ch.id).length,
        problems: problemIndex.filter((p) => p.chapterId === ch.id).length,
      };
    });
    return map;
  }, [chapters, cardIndex, problemIndex]);

  const chapterMasteryRows = useMemo(() => {
    const subs = mockPractice.paperSubmissions;
    const latestQuizAcc = subs.length > 0 ? subs[0].accuracyPct : null;
    const rows = chapters.map((ch) => {
      const chCards = cardIndex.filter((c) => c.chapterId === ch.id);
      let anchorsTotal = 0;
      let anchorsDone = 0;
      for (const c of chCards) {
        anchorsTotal += c.anchorCount;
        for (let idx = 0; idx < c.anchorCount; idx += 1) {
          if (userState.checkedIds[`${c.id}-a-${idx}`]) anchorsDone += 1;
        }
      }
      const cardPct = anchorsTotal > 0 ? Math.round((anchorsDone / anchorsTotal) * 100) : 0;

      const chProbs = problemIndex.filter((p) => p.chapterId === ch.id);
      const probsDone = chProbs.filter((p) => Boolean(userState.solvedProblems[p.id])).length;
      const probPct = chProbs.length > 0 ? Math.round((probsDone / chProbs.length) * 100) : null;

      const chTitleShort = ch.title.slice(0, 2);
      const chSubs = subs.filter(
        (s) =>
          s.paperTitle?.includes(`第${ch.num}章`) ||
          s.paperTitle?.includes(chTitleShort) ||
          s.paperTitle?.toLowerCase().includes(ch.id),
      );
      const quizPct =
        chSubs.length > 0
          ? Math.round(chSubs.reduce((sum, s) => sum + s.accuracyPct, 0) / chSubs.length)
          : null;

      const parts = [cardPct];
      if (probPct !== null) parts.push(probPct);
      if (quizPct !== null) parts.push(quizPct);
      const overallPct = Math.round(parts.reduce((a, b) => a + b, 0) / parts.length);
      const started = anchorsDone > 0 || probsDone > 0 || quizPct !== null;

      let weakestKind: 'cards' | 'problems' | 'quiz' = 'cards';
      let weakestLabel = '补强考点卡';
      if (probPct !== null && probPct <= cardPct) {
        weakestKind = 'problems';
        weakestLabel = '练本章真题';
      } else if (quizPct !== null && quizPct < 80) {
        weakestKind = 'quiz';
        weakestLabel = '刷本章客观题';
      } else if (cardPct === 100 && (probPct === null || probPct === 100)) {
        weakestKind = 'quiz';
        weakestLabel = '冲刺章节刷题';
      }

      return {
        ch,
        anchorsDone,
        anchorsTotal,
        cardPct,
        probsDone,
        probsTotal: chProbs.length,
        probPct,
        quizPct: quizPct ?? latestQuizAcc,
        hasDirectQuiz: quizPct !== null,
        started,
        overallPct,
        weakestKind,
        weakestLabel,
      };
    });

    const anyStarted = rows.some((r) => r.started);
    if (anyStarted) {
      return [...rows].sort((a, b) => a.overallPct - b.overallPct || a.ch.num - b.ch.num);
    }
    return rows;
  }, [chapters, cardIndex, problemIndex, userState, mockPractice.paperSubmissions]);

  const hasAnyMasteryData = useMemo(
    () => chapterMasteryRows.some((r) => r.started),
    [chapterMasteryRows],
  );

  const hasResume = Boolean(
    resumeState.knowledgeCardId || resumeState.problemId || resumeState.paperId || dueSrsCount > 0,
  );
  const resumeRelTime = formatRelativeTime(resumeState.updatedAt);

  return (
    <div className="framework-page">
      {/* Print-only A4 Header */}
      <header className="print-only-header">
        <h1>{SITE_CONFIG.printHeaderTitle}</h1>
        <p>{SITE_CONFIG.printHeaderSub}</p>
      </header>

      {/* Hero Panel */}
      <section className="hero-panel no-print" aria-label={`${SITE_CONFIG.courseName}备赛总览`}>
        <YauTrackHeroBar />
        <div className="hero-panel__top hero-panel__note">
          <span className="hero-panel__tape" aria-hidden="true" />
          <div className="hero-panel__copy">
            <div className="hero-panel__eyebrow">
              <span className="badge badge--accent">{SITE_CONFIG.eyebrowBadge}</span>
              <div className="btn-group">
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => window.print()}
                  title="将全套模块高频公式、真题避坑与核心速查表排成 A4 双栏打印版"
                >
                  <Printer size={14} aria-hidden="true" />
                  <span>打印 A4 速查纸</span>
                </button>
                <button
                  type="button"
                  className={hideRhsMode ? 'btn btn--primary btn--sm' : 'btn btn--secondary btn--sm'}
                  aria-pressed={hideRhsMode}
                  onClick={() => setHideRhsMode((v) => !v)}
                  title="隐藏公式等号右侧用于主动回忆自测（打印 A4 时自动转为留白横线）"
                >
                  {hideRhsMode ? <Eye size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}
                  <span>{hideRhsMode ? '退出自测留白' : '隐藏右侧自测'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => setGlossaryOpen(true)}
                  title="查阅中英文物理术语、符号规范与正负号/度规惯例对照"
                >
                  <BookMarked size={14} aria-hidden="true" />
                  <span>双语符号词典</span>
                </button>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={onExportNotesMd}
                  title="汇总导出所有考点个人笔记、已掌握打卡与错题本（Markdown）"
                >
                  <FileText size={14} aria-hidden="true" />
                  <span>导出我的笔记</span>
                </button>
                <UsageTipPopover
                  label="使用说明"
                  summary={SITE_CONFIG.heroUsageTip}
                />
              </div>
            </div>
            <h1 className="hero-panel__title">导图与资料<span className="hero-panel__hl">总览</span></h1>
            <p className="hero-panel__lead">
              {SITE_CONFIG.heroLead}
            </p>
            <button
              type="button"
              className="btn btn--ghost btn--xs hero-expander-btn"
              aria-expanded={showCollectionDetails}
              onClick={() => setShowCollectionDetails((v) => !v)}
            >
              <span>{showCollectionDetails ? '收起收录详情' : '查看收录详情'}</span>
              <ChevronDown
                size={14}
                aria-hidden="true"
                style={{
                  transform: showCollectionDetails ? 'rotate(180deg)' : 'none',
                  transition: 'transform 160ms var(--ease-out)',
                }}
              />
            </button>
            {showCollectionDetails && (
              <p className="hero-panel__details">
                {SITE_CONFIG.heroDetails}
              </p>
            )}
          </div>
        </div>

        <div className="kpi-grid" aria-label="资料统计">
          <div className="kpi-tile">
            <span className="kpi-tile__icon kpi-tile__icon--accent" aria-hidden="true">
              <Network size={18} />
            </span>
            <div className="kpi-tile__body">
              <span className="kpi-tile__val num">{MIND_MAPS.length}</span>
              <span className="kpi-tile__label">矢量思维导图</span>
            </div>
          </div>
          <div className="kpi-tile">
            <span className="kpi-tile__icon kpi-tile__icon--success" aria-hidden="true">
              <Layers size={18} />
            </span>
            <div className="kpi-tile__body">
              <span className="kpi-tile__val num">{SITE_CONFIG.kpiQuizVal}</span>
              <span className="kpi-tile__label">{SITE_CONFIG.kpiQuizLabel}</span>
            </div>
          </div>
          <div className="kpi-tile">
            <span className="kpi-tile__icon kpi-tile__icon--info" aria-hidden="true">
              <Presentation size={18} />
            </span>
            <div className="kpi-tile__body">
              <span className="kpi-tile__val num">{(manifest?.pptSlidesIndexed ?? 0) + (manifest?.notesPagesIndexed ?? 0)}</span>
              <span className="kpi-tile__label">页已抽取原文</span>
            </div>
          </div>
          <div className="kpi-tile">
            <span className="kpi-tile__icon kpi-tile__icon--warn" aria-hidden="true">
              <FileArchive size={18} />
            </span>
            <div className="kpi-tile__body">
              <span className="kpi-tile__val num">{manifest?.totalFiles ?? 0}</span>
              <span className="kpi-tile__label">份可查可下资料</span>
            </div>
          </div>
        </div>
      </section>

      {/* Continue Learning (继续学习) Strip */}
      {hasResume && (
        <section className="resume-strip no-print" aria-label="继续上次学习">
          <div className="resume-strip__head">
            <Clock size={15} aria-hidden="true" />
            <strong>继续学习</strong>
            {resumeRelTime && <span className="resume-strip__time">{resumeRelTime}</span>}
          </div>
          <div className="resume-strip__actions">
            {dueSrsCount > 0 && (
              <button type="button" className="btn btn--primary btn--sm" onClick={onJumpToSrsReview}>
                <Play size={13} aria-hidden="true" />
                <span>今日错题待复习（{dueSrsCount} 题）</span>
              </button>
            )}
            {resumeState.paperId && (
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => onJumpToPaper(resumeState.paperId!, resumeState.questionIdx)}
              >
                <Layers size={13} aria-hidden="true" />
                <span>
                  续刷：{resumeState.paperTitle?.slice(0, 14) ?? `套卷 ${resumeState.paperId}`} 第{' '}
                  {(resumeState.questionIdx ?? 0) + 1} 题
                  {resumeState.paperUpdatedAt
                    ? ` · ${formatRelativeTime(resumeState.paperUpdatedAt)}`
                    : ''}
                </span>
              </button>
            )}
            {resumeState.problemId && (
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => onJumpToProblem(resumeState.problemId!)}
              >
                <ClipboardCheck size={13} aria-hidden="true" />
                <span>
                  续看真题：{stripMarkdownPlain(resumeState.problemTitle ?? '').slice(0, 14)}
                  {resumeState.problemUpdatedAt
                    ? ` · ${formatRelativeTime(resumeState.problemUpdatedAt)}`
                    : ''}
                </span>
              </button>
            )}
            {resumeState.knowledgeCardId && (
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => onJumpToCard(resumeState.knowledgeCardId!)}
              >
                <BookOpen size={13} aria-hidden="true" />
                <span>
                  续读考点：{stripMarkdownPlain(resumeState.knowledgeCardTitle ?? '').slice(0, 14)}
                  {resumeState.knowledgeCardUpdatedAt
                    ? ` · ${formatRelativeTime(resumeState.knowledgeCardUpdatedAt)}`
                    : ''}
                </span>
              </button>
            )}
            {(resumeState.paperId || resumeState.problemId || resumeState.knowledgeCardId) && (
              <button
                type="button"
                className="btn btn--ghost btn--xs"
                onClick={onClearResume}
                title="清除最近学习记录"
              >
                <Trash2 size={13} aria-hidden="true" />
                <span>清除</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* 4 Balanced Module Entry Cards (h3 titles, no redundant self-link card) */}
      <section className="module-grid no-print" aria-label="四大工作区模块入口">
        <a
          href="?view=knowledge"
          className="module-card"
          onClick={(e) => {
            e.preventDefault();
            onSwitchView('knowledge');
          }}
        >
          <div className="module-card__top">
            <span className="module-card__icon">
              <BookOpen size={18} aria-hidden="true" />
            </span>
            <span className="badge num">{SITE_CONFIG.moduleBadges.knowledge}</span>
          </div>
          <h3 className="module-card__title">考点精读</h3>
          <p className="module-card__desc">{SITE_CONFIG.moduleDescs.knowledge}</p>
          <span className="module-card__go">
            进入精读 <ArrowRight size={14} aria-hidden="true" />
          </span>
        </a>

        <a
          href="?view=problems"
          className="module-card"
          onClick={(e) => {
            e.preventDefault();
            onSwitchView('problems');
          }}
        >
          <div className="module-card__top">
            <span className="module-card__icon">
              <ClipboardCheck size={18} aria-hidden="true" />
            </span>
            <span className="badge num">{SITE_CONFIG.moduleBadges.problems}</span>
          </div>
          <h3 className="module-card__title">真题精讲</h3>
          <p className="module-card__desc">{SITE_CONFIG.moduleDescs.problems}</p>
          <span className="module-card__go">
            看真题精讲 <ArrowRight size={14} aria-hidden="true" />
          </span>
        </a>

        <a
          href="?view=mockbank"
          className="module-card"
          onClick={(e) => {
            e.preventDefault();
            onSwitchView('mockbank');
          }}
        >
          <div className="module-card__top">
            <span className="module-card__icon">
              <Layers size={18} aria-hidden="true" />
            </span>
            <span className="badge num">{SITE_CONFIG.moduleBadges.mockbank}</span>
          </div>
          <h3 className="module-card__title">在线刷题</h3>
          <p className="module-card__desc">{SITE_CONFIG.moduleDescs.mockbank}</p>
          <span className="module-card__go">
            开始刷题 <ArrowRight size={14} aria-hidden="true" />
          </span>
        </a>

        <a
          href="?view=reader"
          className="module-card"
          onClick={(e) => {
            e.preventDefault();
            onSwitchView('reader');
          }}
        >
          <div className="module-card__top">
            <span className="module-card__icon">
              <Search size={18} aria-hidden="true" />
            </span>
            <span className="badge num">{SITE_CONFIG.moduleBadges.reader}</span>
          </div>
          <h3 className="module-card__title">全文检索</h3>
          <p className="module-card__desc">{SITE_CONFIG.moduleDescs.reader}</p>
          <span className="module-card__go">
            打开检索 <ArrowRight size={14} aria-hidden="true" />
          </span>
        </a>
      </section>


      {/* Pre-Exam Blind-Recall Cram Banner (盲背速查) */}
      <section className="cram-home-banner no-print" aria-label="考前盲背速查总库入口">
        <div className="cram-home-banner__copy">
          <div className="badge-row">
            <span className="eyebrow">主动回忆 · 盲背自测</span>
            <span className="badge badge--accent num">44 张核心公式与易错结论卡</span>
          </div>
          <h2 className="cram-home-banner__title">
            盲背速查抽认卡：高频定理 · 符号规范 · 二级结论 · 考场避坑
          </h2>
          <p className="cram-home-banner__desc">
            支持一键开启全部遮挡盲背、逐卡翻面校验、已掌握打卡与标星筛选，点击卡片底部还可直达对应考点精读卡与权威教材 PDF 原页。
          </p>
        </div>
        <div className="cram-home-banner__actions">
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => onSwitchView('cram')}
          >
            <Zap size={14} aria-hidden="true" />
            <span>进入盲背速查</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => onSwitchView('topics')}
          >
            <Target size={14} aria-hidden="true" />
            <span>8 大交互挖空专题</span>
          </button>
        </div>
      </section>

      {/* Weighted Derivation & Proof Cloze Banner (挖空专题) */}
      <section className="ft-home-banner no-print" aria-label="交互推导挖空专题入口">
        <div className="ft-home-banner__copy">
          <span className="eyebrow">权重分级 · 核心推导挖空</span>
          <h2 className="ft-home-banner__title">
            8 大高权重推导与证明挖空专题 · 点击空格即时揭晓与掌握打卡
          </h2>
          <p className="ft-home-banner__desc">
            按竞赛真题分值权重拆解核心证明链路与关键公式跃迁，把被动看解析改成主动填空自测，并直接串联到对应真题精讲与教材原页。
          </p>
        </div>
        <div className="ft-home-banner__actions">
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => onSwitchView('topics')}
          >
            <Target size={14} aria-hidden="true" />
            <span>开始挖空演练</span>
          </button>
        </div>
      </section>

      {/* Quick Start Shortcuts + Resource Links */}
      <section className="quick-start-panel no-print" aria-label="快速开始">
        <div className="quick-start-panel__head">
          <h2 className="section-label">快速开始</h2>
          <span className="section-hint">一键进入高频真题与官方标答测验</span>
        </div>

        <div className="shortcut-grid">
          {SITE_CONFIG.quickStartPapers.map((sp) => (
            <button key={sp.paperId} type="button" className="shortcut-card" onClick={() => onJumpToPaper(sp.paperId)}>
              <div className="shortcut-card__top">
                <span className={`badge badge--${sp.tone}`}>{sp.badge}</span>
                <ArrowUpRight size={15} className="shortcut-card__arrow" aria-hidden="true" />
              </div>
              <strong className="shortcut-card__title">{sp.title}</strong>
              <span className="shortcut-card__meta num">{sp.meta}</span>
            </button>
          ))}
        </div>

        <div className="quick-resources-row" aria-label="常用官方原件直达">
          {SITE_CONFIG.quickResources.map((qr) => (
            <button
              key={qr.pdfUrl}
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() =>
                onOpenPdf({
                  kind: 'pdf',
                  pdfUrl: qr.pdfUrl,
                  title: qr.title,
                  subtitle: qr.subtitle,
                  pageNum: 1,
                  totalPages: qr.pages,
                  downloadUrl: qr.pdfUrl,
                  downloadName: qr.fileName,
                  docKey: qr.docKey,
                })
              }
            >
              <FileText size={14} aria-hidden="true" />
              <span>{qr.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Section 1: 9 R Vector SVG Mind Maps with Native ViewBox Zoom */}
      <section id="mindmap-section" className="fw-section no-print" aria-label="全书与分章矢量思维导图">
        <div className="fw-section__head">
          <div>
            <h2 className="fw-section__title">全书与分章矢量思维导图</h2>
            <p className="fw-section__sub">
              {MIND_MAPS.length} 张纯矢量 SVG，滚轮缩放至 800% 依然锐利，支持拖拽平移、双击定点放大与全屏查看。
            </p>
          </div>
          <span className="badge badge--accent num">{MIND_MAPS.length} 张纯矢量 SVG</span>
        </div>

        <ScrollStrip role="tablist" ariaLabel="切换思维导图" className="fw-strip">
          {MIND_MAPS.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              className={activeMapId === m.id ? 'chip chip--active' : 'chip'}
              aria-selected={activeMapId === m.id}
              onClick={() => setActiveMapId(m.id)}
            >
              {m.label}
            </button>
          ))}
        </ScrollStrip>

        <InteractiveMindMapStage
          src={`${baseUrl}mindmaps/${activeMap.file}`}
          alt={activeMap.caption}
          downloadName={activeMap.file}
          title={activeMap.label}
          subtitle={activeMap.caption}
          onSelectNode={(target) => {
            if (target.cardId) {
              onJumpToCard(target.cardId);
            } else if (target.chapterId) {
              onJumpToChapterCards(target.chapterId);
            }
          }}
        />

        <div className="mindmap-caption">
          <span>{activeMap.caption}</span>
          {activeMap.chapterId !== 'all' && (
            <div className="btn-group">
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => onJumpToChapterCards(activeMap.chapterId)}
              >
                <BookOpen size={14} aria-hidden="true" />
                <span>本章精读</span>
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => onJumpToChapterProblems(activeMap.chapterId)}
              >
                <ClipboardCheck size={14} aria-hidden="true" />
                <span>本章真题</span>
              </button>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => onJumpToChapterQuiz(activeMap.chapterId)}
              >
                <Layers size={14} aria-hidden="true" />
                <span>本章刷题</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Chapter Mastery Map (各章掌握热力图) */}
      <section className="fw-section no-print" aria-label="各章掌握度分布">
        <div className="fw-section__head">
          <div>
            <h2 className="fw-section__title">各章掌握热力图</h2>
            <p className="fw-section__sub">
              {hasAnyMasteryData
                ? '已按薄弱程度从低到高排序，优先攻克排在最前的章节。'
                : '尚未记录备赛进度，推荐先从模块 1 考点卡起步，或直接刷一套真题卷摸底。'}
            </p>
          </div>
          {!hasAnyMasteryData && (
            <div className="btn-group">
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => onJumpToChapterCards('ch1')}
              >
                <span>从第 1 章考点卡开始</span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => onJumpToPaper(1)}
              >
                <span>先刷最新真题摸底</span>
              </button>
            </div>
          )}
        </div>

        <div className="mastery-map">
          {chapterMasteryRows.map((row, idx) => {
            const tone = !row.started
              ? 'mastery-row__pct--idle'
              : row.overallPct >= 80
                ? 'mastery-row__pct--ok'
                : row.overallPct >= 40
                  ? 'mastery-row__pct--mid'
                  : 'mastery-row__pct--low';
            const isPriorityWeak = hasAnyMasteryData && idx === 0 && row.overallPct < 80;
            return (
              <div key={row.ch.id} className="mastery-row">
                <div className="mastery-row__name">
                  <div className="mastery-row__title-line">
                    <strong>
                      {`模块 ${row.ch.num}`} {row.ch.title}
                    </strong>
                    {isPriorityWeak && <span className="badge badge--warning">优先补强</span>}
                  </div>
                  <span className="mastery-row__stats num">
                    考点 {row.anchorsDone}/{row.anchorsTotal}
                    {row.probsTotal > 0 ? ` · 真题 ${row.probsDone}/${row.probsTotal}` : ''}
                    {row.hasDirectQuiz && row.quizPct !== null ? ` · 刷题 ${row.quizPct}%` : ''}
                  </span>
                </div>
                <div className="mastery-row__bar-wrap">
                  <div className="mini-progress mini-progress--md">
                    <span
                      className={`mini-progress__fill ${tone}`}
                      style={{ width: row.started ? `${Math.max(4, row.overallPct)}%` : '0%' }}
                    />
                  </div>
                  <span className={`mastery-row__pct num ${tone}`}>
                    {row.started ? `${row.overallPct}%` : '未开始'}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn--secondary btn--xs"
                  onClick={() => {
                    if (!row.started) onJumpToChapterCards(row.ch.id);
                    else if (row.weakestKind === 'cards') onJumpToChapterCards(row.ch.id);
                    else if (row.weakestKind === 'problems') onJumpToChapterProblems(row.ch.id);
                    else onJumpToChapterQuiz(row.ch.id);
                  }}
                >
                  <span>{row.started ? row.weakestLabel : '开始本章'}</span>
                  <ArrowRight size={13} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 1.5: Interactive Physics & Mechanics Labs Launcher */}
      <section id="interactive-labs-section" className="fw-section no-print" aria-label="交互力学实验台">
        <div className="fw-section__head">
          <div>
            <h2 className="fw-section__title">
              <FlaskConical size={18} style={{ display: 'inline', verticalAlign: '-3px', marginRight: '6px' }} aria-hidden="true" />
              交互力学实验台 · 3D WebGL 与 2D 定量剖面
            </h2>
            <p className="fw-section__sub">
              全部 {LAB_CATALOG.length} 个本地自研交互实验台，其中 {THREE_LAB_IDS.size} 个内置 Three.js 实时 3D WebGL 实景与二维剖面双视切换，覆盖六大模块高频误区并可一键跳转对应真题。
            </p>
          </div>
          <div className="badge-row">
            <span className="badge badge--3d num">
              <Box size={11} aria-hidden="true" />
              <span>{THREE_LAB_IDS.size} 个 3D WebGL</span>
            </span>
            <span className="badge badge--accent num">{LAB_CATALOG.length} 个交互实验</span>
          </div>
        </div>

        <ScrollStrip role="tablist" ariaLabel="按模块筛选交互实验" className="fw-strip">
          <button
            type="button"
            role="tab"
            className={labModuleFilter === 'all' ? 'chip chip--active' : 'chip'}
            aria-selected={labModuleFilter === 'all'}
            onClick={() => setLabModuleFilter('all')}
          >
            全部模块 <span className="chip__count num">{LAB_CATALOG.length}</span>
          </button>
          {chapters.map((ch) => {
            const cnt = LAB_CATALOG.filter((l) => l.moduleId === ch.id).length;
            return (
              <button
                key={ch.id}
                type="button"
                role="tab"
                className={labModuleFilter === ch.id ? 'chip chip--active' : 'chip'}
                aria-selected={labModuleFilter === ch.id}
                onClick={() => {
                  setLabModuleFilter(ch.id);
                  const first = LAB_CATALOG.find((l) => l.moduleId === ch.id);
                  if (first) setActiveLabId(first.id);
                }}
              >
                模块 {ch.num} · {ch.title.split('（')[0]} <span className="chip__count num">{cnt}</span>
              </button>
            );
          })}
        </ScrollStrip>

        <div className="lab-launcher-grid">
          {filteredLabs.map((lab) => {
            const isSel = activeLabId === lab.id;
            return (
              <button
                key={lab.id}
                type="button"
                className={isSel ? 'lab-launcher-btn lab-launcher-btn--active' : 'lab-launcher-btn'}
                aria-pressed={isSel}
                onClick={() => setActiveLabId(lab.id)}
              >
                <span className="lab-launcher-btn__title">
                  <RichInline text={lab.title} />
                  {THREE_LAB_IDS.has(lab.id) && (
                    <span className="badge badge--3d badge--xs" style={{ marginLeft: '6px', verticalAlign: '1px' }}>
                      3D
                    </span>
                  )}
                </span>
                <span className="lab-launcher-btn__meta">
                  {lab.moduleLabel} · 针对误区：<RichInline text={lab.misconception} />
                </span>
              </button>
            );
          })}
        </div>

        {activeLabId && (
          <div style={{ marginTop: 'var(--space-3)' }}>
            <DiagramRenderer key={activeLabId} type={activeLabId} onJumpToExam={onJumpToProblem} />
          </div>
        )}
      </section>

      {/* Section 2: Chapter Blueprint Cards (2-column grid, build-time pre-rendered KaTeX, printable A4) */}
      <section className="fw-section print-section" aria-label="分章知识框架蓝图">
        <div className="fw-section__head">
          <div>
            <h2 className="fw-section__title">分章考点蓝图与高频公式</h2>
            <p className="fw-section__sub">
              每章汇总核心考点、必背公式与真题避坑，一键联动精读、真题、刷题、课件与教材。
            </p>
          </div>
        </div>

        <div className="blueprint-grid">
          {RENDERED_CHAPTER_BLUEPRINTS.map((bp) => {
            const ch = chapters.find((c) => c.id === bp.chapterId);
            const st = chapterStats[bp.chapterId] ?? { cards: 0, problems: 0 };
            return (
              <article key={bp.chapterId} className="blueprint-card">
                <header className="blueprint-card__head">
                  <div className="blueprint-card__title-group">
                    <span className="blueprint-card__eyebrow">{bp.layerTag}</span>
                    <h3 className="blueprint-card__title">
                      {`模块 ${ch?.num} · `}
                      {ch?.title}
                    </h3>
                  </div>
                  <span className="badge num">
                    {st.cards} 卡 · {st.problems} 精讲
                  </span>
                </header>

                <ul className="blueprint-list">
                  {bp.sectionsHtml.map((html, idx) => (
                    <li key={idx} dangerouslySetInnerHTML={{ __html: html }} />
                  ))}
                </ul>

                <div className="blueprint-formulas">
                  <div className="blueprint-formulas__label">
                    高频公式与速算结论{hideRhsMode ? '（自测留白模式 · 点击或悬停核对）' : ''}
                  </div>
                  {bp.formulasHtml.map((html, idx) => {
                    if (!hideRhsMode) {
                      return (
                        <div
                          key={idx}
                          className="blueprint-formula-line"
                          dangerouslySetInnerHTML={{ __html: html }}
                        />
                      );
                    }
                    const fKey = `bp-${bp.chapterId}-${idx}`;
                    const peeked = Boolean(peekedKeys[fKey]);
                    const colonIdx = html.indexOf('：');
                    const firstTagIdx = html.indexOf('<');
                    if (colonIdx > 0 && (firstTagIdx === -1 || colonIdx < firstTagIdx)) {
                      const labelPart = html.slice(0, colonIdx + 1);
                      const rhsPart = html.slice(colonIdx + 1);
                      return (
                        <div key={idx} className="blueprint-formula-line">
                          <span>{labelPart}</span>
                          <span
                            role="button"
                            tabIndex={0}
                            className={peeked ? 'cheat-selftest-rhs cheat-selftest-rhs--peek' : 'cheat-selftest-rhs'}
                            onClick={() => togglePeek(fKey)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                togglePeek(fKey);
                              }
                            }}
                            title="点击或悬停查看公式；打印 A4 时自动留白"
                            dangerouslySetInnerHTML={{ __html: rhsPart }}
                          />
                        </div>
                      );
                    }
                    return (
                      <div key={idx} className="blueprint-formula-line">
                        <span
                          role="button"
                          tabIndex={0}
                          className={peeked ? 'cheat-selftest-rhs cheat-selftest-rhs--peek' : 'cheat-selftest-rhs'}
                          onClick={() => togglePeek(fKey)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              togglePeek(fKey);
                            }
                          }}
                          title="点击或悬停查看公式；打印 A4 时自动留白"
                          dangerouslySetInnerHTML={{ __html: html }}
                        />
                      </div>
                    );
                  })}
                </div>

                <div className="callout callout--warning">
                  <AlertTriangle size={15} className="callout__icon" aria-hidden="true" />
                  <div className="callout__body">
                    <strong>真题避坑：</strong>
                    <span dangerouslySetInnerHTML={{ __html: bp.examTrapsHtml }} />
                  </div>
                </div>

                <footer className="blueprint-actions">
                  <button
                    type="button"
                    className="btn btn--ghost btn--xs"
                    onClick={() => onJumpToChapterCards(bp.chapterId)}
                  >
                    <BookOpen size={13} aria-hidden="true" />
                    <span>考纲精读</span>
                  </button>
                  {st.problems > 0 && (
                    <button
                      type="button"
                      className="btn btn--ghost btn--xs"
                      onClick={() => onJumpToChapterProblems(bp.chapterId)}
                    >
                      <ClipboardCheck size={13} aria-hidden="true" />
                      <span>真题精讲</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn--ghost btn--xs btn--ghost-accent"
                    onClick={() => onJumpToChapterQuiz(bp.chapterId)}
                  >
                    <Layers size={13} aria-hidden="true" />
                    <span>章节刷题</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--xs"
                    onClick={() => onOpenPptRef(bp.pptFile, 1)}
                  >
                    <Presentation size={13} aria-hidden="true" />
                    <span>看课件</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--xs"
                    onClick={() => onJumpToReaderDoc(bp.textbookDoc, false)}
                  >
                    <Search size={13} aria-hidden="true" />
                    <span>查教材</span>
                  </button>
                </footer>
              </article>
            );
          })}
        </div>
      </section>

      {/* Section 3: Reference Cheat-Sheet Tables (printable A4) */}
      <section className="fw-section print-section" aria-label="核心公式与大纲速查表">
        <div className="fw-section__head">
          <div>
            <h2 className="fw-section__title">{SITE_CONFIG.cheatSheetTitle}</h2>
            <p className="fw-section__sub">{SITE_CONFIG.cheatSheetSub}</p>
          </div>
          <div className="btn-group no-print">
            <button
              type="button"
              className={hideRhsMode ? 'btn btn--primary btn--sm' : 'btn btn--secondary btn--sm'}
              aria-pressed={hideRhsMode}
              onClick={() => setHideRhsMode((v) => !v)}
              title="隐藏等号右侧用于主动回忆自测（打印 A4 时输出填空卷）"
            >
              {hideRhsMode ? <Eye size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}
              <span>{hideRhsMode ? '显示全部公式' : '隐藏右侧自测模式'}</span>
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => setGlossaryOpen(true)}
            >
              <BookMarked size={14} aria-hidden="true" />
              <span>符号与正负号惯例</span>
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => window.print()}
            >
              <Printer size={14} aria-hidden="true" />
              <span>{hideRhsMode ? '打印 A4 留白自测卷' : '打印 A4 速查纸'}</span>
            </button>
          </div>
        </div>

        {SITE_CONFIG.compareTables.map((tbl, tIdx) => (
          <div
            key={tbl.title}
            className="table-card"
            style={tIdx > 0 ? { marginTop: 'var(--space-5)' } : undefined}
          >
            <div className="table-card__head">
              <h3>
                <RichInline text={tbl.title} />
              </h3>
            </div>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    {tbl.headers.map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tbl.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => {
                        if (cIdx === 0 || !hideRhsMode) {
                          return (
                            <td key={cIdx}>
                              {cIdx === 0 ? <strong><RichInline text={cell} /></strong> : <RichInline text={cell} />}
                            </td>
                          );
                        }
                        const cKey = `tbl-${tIdx}-${rIdx}-${cIdx}`;
                        const peeked = Boolean(peekedKeys[cKey]);
                        const split = splitFormulaRhs(cell);
                        return (
                          <td key={cIdx}>
                            {split ? (
                              <>
                                <RichInline text={split.lhs} />{' '}
                                <span
                                  role="button"
                                  tabIndex={0}
                                  className={peeked ? 'cheat-selftest-rhs cheat-selftest-rhs--peek' : 'cheat-selftest-rhs'}
                                  onClick={() => togglePeek(cKey)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      togglePeek(cKey);
                                    }
                                  }}
                                  title="点击或悬停核对等号右侧；打印 A4 时自动留白"
                                >
                                  <RichInline text={split.rhs} />
                                </span>
                              </>
                            ) : (
                              <span
                                role="button"
                                tabIndex={0}
                                className={peeked ? 'cheat-selftest-rhs cheat-selftest-rhs--peek' : 'cheat-selftest-rhs'}
                                onClick={() => togglePeek(cKey)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    togglePeek(cKey);
                                  }
                                }}
                                title="点击或悬停核对内容；打印 A4 时自动留白"
                              >
                                <RichInline text={cell} />
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </section>

      {/* Cross-Site Support Overview Map (shown on MathPhys & ZPY) */}
      {(() => {
        const crossGroups = getHomeCrossSiteOverview();
        if (crossGroups.length === 0) return null;
        const homeOrigin = buildCurrentOriginUrl({ view: 'framework' });
        return (
          <section className="fw-section no-print" aria-label="跨方向丘赛知识与真题直接支撑">
            <div className="fw-section__head">
              <div>
                <h2 className="fw-section__title">跨方向丘赛知识与真题支撑</h2>
                <p className="fw-section__sub">
                  汇总对当前备赛方向有直接定理或同型真题支撑的其他丘赛站点入口，跳过去看完可点顶部按钮一键返回。
                </p>
              </div>
              <span className="badge badge--accent num">{crossGroups.length} 组跨站联动</span>
            </div>
            <div className="cross-overview-grid">
              {crossGroups.map((grp) => {
                const siteMeta = STUDIO_DIRECTORY[grp.targetSite];
                return (
                  <article key={grp.trackTitle} className="cross-overview-card">
                    <div className="cross-overview-card__head">
                      <h3 className="cross-overview-card__title">{grp.trackTitle}</h3>
                      <span className={`badge badge--${siteMeta.tone} badge--xs`}>{siteMeta.shortName}</span>
                    </div>
                    <p className="cross-overview-card__summary">{grp.summary}</p>
                    <div className="cross-overview-card__links">
                      {grp.items.map((item, idx) => (
                        <a
                          key={`${item.targetId}-${idx}`}
                          href={buildCrossSiteHref(item, `${SITE_CONFIG.brandTitle} · 导图总览`, homeOrigin)}
                          className="cross-overview-link"
                        >
                          <div>
                            <strong>
                              <RichInline text={item.targetTitle} />
                            </strong>
                            <span className="cross-overview-link__meta">
                              <RichInline text={item.whyHelpful} />
                            </span>
                          </div>
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </a>
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        );
      })()}

      {/* Section 4: Full Course Materials Center */}
      <section className="fw-section no-print" aria-label="全套课程资料档案库">
        <div className="fw-section__head">
          <div>
            <h2 className="fw-section__title">资料中心</h2>
            <p className="fw-section__sub">
              {SITE_CONFIG.materialsSub}
            </p>
          </div>
          {manifest && (
            <span className="badge badge--accent num">
              {manifest.totalFiles} 份 · {manifest.totalSizeMB} MB
            </span>
          )}
        </div>

        {manifestLoading && <SkeletonCards count={6} label="正在读取资料清单…" />}
        {manifestError && (
          <div className="callout callout--error">
            <AlertTriangle size={16} className="callout__icon" aria-hidden="true" />
            <div className="callout__body">
              <p>资料清单加载失败：{manifestError}</p>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                style={{ marginTop: '8px' }}
                onClick={onRetryManifest}
              >
                重试加载
              </button>
            </div>
          </div>
        )}

        {manifest && (
          <>
            <div className="materials-toolbar">
              <ScrollStrip role="group" ariaLabel="按资料类型筛选" className="materials-toolbar__chips">
                <button
                  type="button"
                  className={matCategory === 'all' ? 'chip chip--active' : 'chip'}
                  aria-pressed={matCategory === 'all'}
                  onClick={() => setMatCategory('all')}
                >
                  全部 <span className="chip__count num">{manifest.totalFiles}</span>
                </button>
                {categories.map(([cat, cnt]) => (
                  <button
                    key={cat}
                    type="button"
                    className={matCategory === cat ? 'chip chip--active' : 'chip'}
                    aria-pressed={matCategory === cat}
                    onClick={() => setMatCategory(cat)}
                  >
                    {cat} <span className="chip__count num">{cnt}</span>
                  </button>
                ))}
              </ScrollStrip>

              <div className="search-field materials-toolbar__search">
                <Search size={15} className="search-field__icon" aria-hidden="true" />
                <input
                  type="search"
                  className="search-field__input"
                  placeholder="筛选文件名或关键词…"
                  value={matQuery}
                  onChange={(e) => setMatQuery(e.target.value)}
                />
                {matQuery && (
                  <button
                    type="button"
                    className="icon-btn icon-btn--xs"
                    aria-label="清空资料筛选词"
                    onClick={() => setMatQuery('')}
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {filteredFiles.length === 0 ? (
              <EmptyState
                icon={<FileText size={24} />}
                title="没有找到匹配的资料"
                description="试试切换资料分类或更换文件名关键词。"
                action={
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => {
                      setMatCategory('all');
                      setMatQuery('');
                    }}
                  >
                    重置筛选
                  </button>
                }
              />
            ) : (
              <div className="materials-grid">
                {filteredFiles.map((f) => {
                  const isImg = f.ext === 'png' || f.ext === 'jpg';
                  const isPpt = f.ext === 'ppt' || f.ext === 'pptx';
                  const isDocx = f.ext === 'docx';
                  const isPdf = f.ext === 'pdf';
                  const isEncrypted = /密码|加密/.test(`${f.title} ${f.note}`);
                  const ftClass = isPdf
                    ? 'ft-badge--pdf'
                    : isPpt
                      ? 'ft-badge--ppt'
                      : isDocx
                        ? 'ft-badge--docx'
                        : 'ft-badge--img';
                  return (
                    <article key={f.id} className="material-card">
                      <div className="material-card__top">
                        <div className="material-card__badges">
                          <span className={`ft-badge ${ftClass}`}>{f.ext.toUpperCase()}</span>
                          <span className="badge">{f.category}</span>
                          {isEncrypted && (
                            <span className="badge badge--warning">
                              <Lock size={11} aria-hidden="true" />
                              需课程密码
                            </span>
                          )}
                        </div>
                        <span className="material-card__size num">{f.sizeLabel}</span>
                      </div>

                      <h3 className="material-card__title" title={f.title}>
                        {f.title}
                      </h3>
                      <p className="material-card__file" title={f.fileName}>
                        {f.fileName}
                      </p>
                      <p className="material-card__note" title={f.note}>
                        {f.note}
                      </p>

                      <div className="material-card__actions">
                        {isPpt && f.previewPdfUrl && (
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            onClick={() => {
                              const cleanName = f.urlPath.split('/').pop() ?? '';
                              onOpenPptRef(cleanName, 1);
                            }}
                          >
                            <Presentation size={14} aria-hidden="true" />
                            <span>在线预览（{f.pages}页）</span>
                          </button>
                        )}
                        {isPdf && f.previewPdfUrl && (
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            onClick={() =>
                              onOpenPdf({
                                kind: 'pdf',
                                pdfUrl: f.previewPdfUrl!,
                                title: f.title,
                                subtitle: f.fileName,
                                pageNum: 1,
                                totalPages: f.pages,
                                downloadUrl: f.urlPath,
                                downloadName: f.fileName,
                                docKey: f.docKey ?? f.id,
                              })
                            }
                          >
                            <FileText size={14} aria-hidden="true" />
                            <span>站内翻页（{f.pages}页）</span>
                          </button>
                        )}
                        {isDocx && f.indexed && (
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            onClick={() => onJumpToReaderDoc(f.fileName, false)}
                          >
                            <Search size={14} aria-hidden="true" />
                            <span>全文检索</span>
                          </button>
                        )}
                        {isImg && (
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            onClick={() =>
                              setPreviewImgUrl({ url: `${baseUrl}${f.urlPath}`, title: f.title })
                            }
                          >
                            <ImageIcon size={14} aria-hidden="true" />
                            <span>查看大图</span>
                          </button>
                        )}

                        <a
                          className="btn btn--secondary btn--sm"
                          href={`${baseUrl}${f.urlPath}`}
                          download={f.fileName}
                        >
                          <Download size={14} aria-hidden="true" />
                          <span>下载原件</span>
                        </a>
                        {inWeChat && (
                          <span className="wechat-dl-tip">微信内无法下载，请点右上角 ··· 在浏览器打开</span>
                        )}

                        {(isPdf || isImg) && (
                          <a
                            className="icon-btn icon-btn--sm"
                            href={`${baseUrl}${f.urlPath}`}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`在新窗口打开 ${f.title}`}
                            title="新窗口打开"
                          >
                            <ExternalLink size={14} aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>

      {/* Lightbox Modal for Official Screenshots */}
      {previewImgUrl && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={previewImgUrl.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewImgUrl(null);
          }}
        >
          <div className="viewer-modal viewer-modal--img">
            <header className="viewer-modal__head">
              <strong className="viewer-modal__title">{previewImgUrl.title}</strong>
              <div className="btn-group">
                <a className="btn btn--secondary btn--sm" href={previewImgUrl.url} download>
                  <Download size={14} aria-hidden="true" />
                  <span>下载原图</span>
                </a>

                <button
                  type="button"
                  className="icon-btn"
                  aria-label="关闭大图预览"
                  onClick={() => setPreviewImgUrl(null)}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
            </header>
            <div className="viewer-modal__canvas">
              <img src={previewImgUrl.url} alt={previewImgUrl.title} className="viewer-modal__img" />
            </div>
          </div>
        </div>
      )}
      <BilingualGlossaryModal open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />
    </div>
  );
}
