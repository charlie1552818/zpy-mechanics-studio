import { SITE_CONFIG } from '../data/siteConfig';
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  Bookmark,
  BookOpen,
  Calculator,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Compass,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  FlaskConical,
  Grid2x2,
  HelpCircle,
  History,
  Layers,
  Link2,
  List,
  Pause,
  Play,
  Presentation,
  RotateCcw,
  Search,
  Send,
  Shuffle,
  Sparkles,
  Star,
  Timer,
  TrendingUp,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type {
  Chapter,
  ContextDrawerTarget,
  CoreMethodsDataset,
  MockExamDataset,
  MockPaper,
  MockPaperSubmission,
  MockPracticeState,
  MockQuestion,
  MockQuestionType,
  UserAnnotationState,
} from '../types';
import type { SrsStateMap } from '../utils/srsStore';
import { formatSrsStatus, isSrsDue } from '../utils/srsStore';
import type { ResumeState } from '../utils/resumeStore';
import { expandSearchQuery, scoreSmartText } from '../utils/smartSearch';
import { buildShuffledOptions, getSessionShuffleSalt } from '../utils/optionShuffle';
import { fetchJsonCached } from '../utils/corpusCache';
import {
  formatPageRange,
  loadReadRefKeys,
  makeRefReadKey,
  subscribeReadRefChanges,
} from '../utils/refReadStore';
import {
  loadFolioNotes,
  markFolioChecked,
  subscribeFolioNotes,
  toggleFolioChecked,
  updateFolioNote,
} from '../utils/folioNoteStore';
import type { FolioNoteState } from '../utils/folioNoteStore';
import { RichExamContent, RichInline, stripMarkdownPlain } from './RichExamContent';
import { TextbookFolioCard } from './TextbookFolioCard';
import {
  STRATEGY_META,
  buildAiTutorPrompt,
  buildReinforceBatch,
  buildStandardExamMarkdown,
  buildStandardExamSet,
  buildWrongBookMarkdown,
  downloadMarkdownFile,
  isHighFreqQuestion,
} from '../utils/examExport';
import type { ReinforceEntry, StandardExamStrategy } from '../utils/examExport';
import { DiagramRenderer } from './InteractiveDiagrams';
import { LAB_META_BY_ID } from './labs/labCatalog';
import {
  CONFIDENCE_META,
  appendConfidenceLog,
  computeCalibrationBuckets,
  loadConfidenceLog,
} from '../utils/learningScience';
import type { ConfidenceLevel, ConfidenceLogEntry } from '../utils/learningScience';

const SymbolicMathInput = lazy(() =>
  import('./SymbolicMathInput').then((m) => ({ default: m.SymbolicMathInput })),
);
const TextbookExerciseBank = lazy(() =>
  import('./TextbookExerciseBank').then((m) => ({ default: m.TextbookExerciseBank })),
);
const CoreMethodsPanel = lazy(() =>
  import('./CoreMethodsPanel').then((m) => ({ default: m.CoreMethodsPanel })),
);
import {
  EmptyState,
  MobileSheet,
  PaperCombobox,
  ScrollStrip,
  SkeletonCards,
  ToastNotice,
  ToggleSwitch,
  UsageTipPopover,
} from './UiPrimitives';

type PdfOpenTarget = Extract<ContextDrawerTarget, { kind: 'pdf' }>;
type BankTab = 'paper' | 'custom' | 'standard' | 'exercises' | 'srs' | 'wrong' | 'bookmark' | 'browse';
type QuizRuleMode = 'instant' | 'exam';
type SelfRating = 'mastered' | 'fuzzy' | 'missed';

function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

const RATING_LABELS: Record<SelfRating, string> = {
  mastered: '已掌握',
  fuzzy: '有点模糊',
  missed: '不会（加入错题）',
};

function formatTime(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${mi}`;
}

function isExactMatch(selected: string[], answerKeys?: string[]): boolean {
  if (!answerKeys || answerKeys.length === 0 || selected.length === 0) return false;
  return [...selected].sort().join('') === [...answerKeys].sort().join('');
}

function getGradeResult(
  q: MockQuestion,
  practiceState: MockPracticeState,
): 'ungraded' | 'correct' | 'wrong' {
  if (!q.answerKeys || q.answerKeys.length === 0) return 'ungraded';
  const sel = practiceState.selectedOptions[q.dedupeKey] ?? [];
  const submitted = Boolean(practiceState.submittedKeys[q.dedupeKey]);
  if (sel.length === 0 || !submitted) return 'ungraded';
  return isExactMatch(sel, q.answerKeys) ? 'correct' : 'wrong';
}

function isCurrentlyWrong(q: MockQuestion, practiceState: MockPracticeState): boolean {
  if (getGradeResult(q, practiceState) === 'wrong') return true;
  if (practiceState.selfRatings[q.dedupeKey] === 'missed') return true;
  const hist = practiceState.attemptHistory[q.dedupeKey];
  if (!hist || hist.length === 0) return false;
  const latest = hist[0];
  return latest.isCorrect === false || latest.selfRating === 'missed';
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Round-robin cross-module interleaving (Samani & Pan, npj Science of Learning 2021):
 * Guarantees adjacent questions never come from the same module whenever >= 2 modules are selected.
 */
function buildInterleavedQuestions(
  pool: MockQuestion[],
  chapterIds: string[],
  maxCount: number,
): MockQuestion[] {
  const buckets = new Map<string, MockQuestion[]>();
  for (const ch of chapterIds) {
    const chQs = pool.filter((q) => q.chapterId === ch);
    if (chQs.length === 0) continue;
    const obj = shuffleArray(chQs.filter((q) => Boolean(q.answerKeys?.length)));
    const subj = shuffleArray(chQs.filter((q) => !q.answerKeys?.length));
    // Alternate auto-gradable MCQ and open-ended derivation inside each chapter bucket
    const merged: MockQuestion[] = [];
    const maxLen = Math.max(obj.length, subj.length);
    for (let i = 0; i < maxLen; i += 1) {
      if (i < obj.length) merged.push(obj[i]);
      if (i < subj.length) merged.push(subj[i]);
    }
    buckets.set(ch, merged);
  }
  const order = Array.from(buckets.keys());
  const out: MockQuestion[] = [];
  const limit = maxCount > 0 ? maxCount : pool.length;
  let round = 0;
  while (out.length < limit) {
    let added = false;
    for (const ch of order) {
      const list = buckets.get(ch);
      if (list && round < list.length) {
        out.push(list[round]);
        added = true;
        if (out.length >= limit) break;
      }
    }
    if (!added) break;
    round += 1;
  }
  return out;
}

function extractExpectedFormula(answerMarkdown: string): string | undefined {
  const blocks = [...answerMarkdown.matchAll(/\$\$([^$]+)\$\$/g)].map((m) => m[1].trim());
  const inlines = [...answerMarkdown.matchAll(/\$([^$\n]+)\$/g)].map((m) => m[1].trim());
  const all = [...blocks.reverse(), ...inlines.reverse()];
  for (const expr of all) {
    if (expr.includes('=') && expr.length >= 4 && expr.length <= 140 && !/\\begin\{/.test(expr)) {
      const parts = expr.split('=');
      const rhs = parts[parts.length - 1].trim();
      if (rhs.length >= 2) return rhs;
    }
  }
  return undefined;
}

function AccuracyTrendChart({
  submissions,
  onStartFirstRound,
}: {
  submissions: MockPaperSubmission[];
  onStartFirstRound: () => void;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const ordered = [...submissions].reverse().slice(-15);

  if (ordered.length === 0) {
    return (
      <EmptyState
        icon={<TrendingUp size={22} />}
        title="还没有交卷记录"
        description="完成任意一轮刷题并点击「结算并记入历次正确率」，即可在这里追踪每次提升曲线。"
        action={
          <button type="button" className="btn btn--primary btn--sm" onClick={onStartFirstRound}>
            <Play size={14} aria-hidden="true" />
            <span>开始第一轮</span>
          </button>
        }
      />
    );
  }

  const W = 720;
  const H = 204;
  const padL = 44;
  const padR = 24;
  const padT = 26;
  const padB = 34;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const xOf = (idx: number) =>
    ordered.length === 1 ? padL + innerW / 2 : padL + (idx / (ordered.length - 1)) * innerW;
  const yOf = (pct: number) => padT + innerH * (1 - Math.max(0, Math.min(100, pct)) / 100);

  const pts = ordered.map((s, i) => ({ x: xOf(i), y: yOf(s.accuracyPct), sub: s, idx: i + 1 }));
  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath =
    pts.length > 1
      ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
      : '';
  const hovered = hoverIdx !== null ? pts[hoverIdx] : null;

  return (
    <div className="accuracy-chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} className="accuracy-chart-svg" role="img" aria-label="历次刷题正确率走势图">
        <defs>
          <linearGradient id="accAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-accent)" stopOpacity="0.24" />
            <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[0, 60, 85, 100].map((v) => {
          const y = yOf(v);
          const stroke =
            v === 85
              ? 'var(--color-success)'
              : v === 60
                ? 'var(--color-warning)'
                : 'var(--color-border)';
          return (
            <g key={v}>
              <line
                x1={padL}
                y1={y}
                x2={W - padR}
                y2={y}
                stroke={stroke}
                strokeWidth={v === 60 || v === 85 ? 1.1 : 0.9}
                strokeDasharray={v === 60 || v === 85 ? '4 4' : undefined}
                opacity={v === 60 || v === 85 ? 0.65 : 0.9}
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="10.5"
                fill="var(--color-text-3)"
                fontFamily="var(--font-mono)"
              >
                {v}%
              </text>
            </g>
          );
        })}

        <text x={W - padR} y={yOf(85) - 5} textAnchor="end" fontSize="10" fill="var(--color-success)">
          优秀线 85%
        </text>
        <text x={W - padR} y={yOf(60) - 5} textAnchor="end" fontSize="10" fill="var(--color-warning)">
          及格线 60%
        </text>

        {areaPath && <path d={areaPath} fill="url(#accAreaGrad)" />}
        {pts.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {pts.map((p, i) => {
          const isHover = hoverIdx === i;
          return (
            <g
              key={p.sub.id}
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
            >
              <circle
                cx={p.x}
                cy={p.y}
                r={isHover ? 7 : 5}
                fill="var(--color-accent)"
                stroke="var(--color-surface)"
                strokeWidth="2.2"
              />
              <text
                x={p.x}
                y={Math.max(14, p.y - 11)}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="700"
                fill="var(--color-text)"
                fontFamily="var(--font-mono)"
              >
                {p.sub.accuracyPct}%
              </text>
              <text x={p.x} y={H - 12} textAnchor="middle" fontSize="10" fill="var(--color-text-3)">
                第{p.idx}次
              </text>
            </g>
          );
        })}
      </svg>

      {hovered && (
        <div className="chart-tooltip num">
          <strong>{hovered.sub.paperTitle ?? `套卷 ${hovered.sub.paperId}`}</strong>
          <span>
            第 {hovered.sub.round} 轮 · {hovered.sub.objectiveCorrect}/{hovered.sub.objectiveTotal} 题正确（
            {hovered.sub.accuracyPct}%） · {formatTime(hovered.sub.ts)}
          </span>
        </div>
      )}
    </div>
  );
}

interface MockExamBankProps {
  dataset: MockExamDataset | null;
  loading: boolean;
  error: string | null;
  onRetryLoad: () => void;
  chapters: Chapter[];
  initialChapterFilter?: string;
  initialPaperId?: number;
  initialQuestionIdx?: number;
  initialTab?: BankTab;
  initialJumpNonce?: number;
  practiceState: MockPracticeState;
  userState?: UserAnnotationState;
  onToggleAnchorChecked?: (key: string) => void;
  onUpdateAnchorNote?: (key: string, note: string) => void;
  srsState: SrsStateMap;
  resumeState: ResumeState;
  onTrackQuizProgress: (paperId: number, paperTitle: string, questionIdx: number) => void;
  onQuizFocusChange: (focused: boolean) => void;
  onToggleDone: (dedupeKey: string) => void;
  onToggleBookmark: (dedupeKey: string) => void;
  onRecordOptionSelect: (
    dedupeKey: string,
    optionKey: string,
    isMulti: boolean,
    instantGrade: boolean,
    answerKeys: string[] | undefined,
    round: number,
    confidence?: ConfidenceLevel,
  ) => void;
  onSubmitMultiOption: (
    dedupeKey: string,
    answerKeys: string[] | undefined,
    round: number,
    confidence?: ConfidenceLevel,
  ) => void;
  onRecordSubjective: (
    dedupeKey: string,
    rating: SelfRating,
    mode: 'exam' | 'instant',
    round: number,
    confidence?: ConfidenceLevel,
  ) => void;
  onResetQuestionRound: (dedupeKey: string) => void;
  onSubmitExamRound: (
    paperId: number,
    paperTitle: string,
    round: number,
    questions: MockQuestion[],
  ) => MockPaperSubmission;
  onStartNewRound: (paperId: number, dedupeKeys: string[]) => void;
  onUpdateSelfNote: (dedupeKey: string, note: string) => void;
  onExportUnifiedBackup: () => void;
  onImportUnifiedBackup: (rawText: string) => { ok: boolean; message: string };
  onOpenContext: (corpusId: string, highlight?: string) => void;
  onOpenPptRef: (docFile: string, slideNum: number, highlight?: string) => void;
  onOpenPdf: (target: PdfOpenTarget) => void;
  onJumpToDeepProblem: (problemId: string) => void;
}

export function MockExamBank({
  dataset,
  loading,
  error,
  onRetryLoad,
  chapters,
  initialChapterFilter,
  initialPaperId,
  initialQuestionIdx,
  initialTab,
  initialJumpNonce,
  practiceState,
  userState,
  onToggleAnchorChecked,
  onUpdateAnchorNote,
  srsState,
  resumeState,
  onTrackQuizProgress,
  onQuizFocusChange,
  onToggleBookmark,
  onRecordOptionSelect,
  onSubmitMultiOption,
  onRecordSubjective,
  onResetQuestionRound,
  onSubmitExamRound,
  onStartNewRound,
  onUpdateSelfNote,
  onExportUnifiedBackup,
  onImportUnifiedBackup,
  onOpenContext,
  onOpenPptRef,
  onOpenPdf,
  onJumpToDeepProblem,
}: MockExamBankProps) {
  const [bankTab, setBankTab] = useState<BankTab>(() => {
    if (initialTab) return initialTab;
    try {
      const p = new URLSearchParams(window.location.search).get('tab');
      if (p === 'exercises') return 'exercises';
    } catch {
      // ignore
    }
    return 'custom';
  });
  const [tbExerciseCount, setTbExerciseCount] = useState<number>(2710);
  const [selectedPaperId, setSelectedPaperId] = useState<number>(initialPaperId ?? 1);
  const [quizRuleMode, setQuizRuleMode] = useState<QuizRuleMode>('instant');
  const [onlyObjective, setOnlyObjective] = useState<boolean>(false);
  const [curIndex, setCurIndex] = useState<number>(initialQuestionIdx ?? 0);
  const [showAnswerMap, setShowAnswerMap] = useState<Record<string, boolean>>({});
  const [showDashboard, setShowDashboard] = useState<boolean>(
    () => practiceState.paperSubmissions.length > 0,
  );
  const [lastSubmission, setLastSubmission] = useState<MockPaperSubmission | null>(null);
  const [lastSubmissionElapsedSec, setLastSubmissionElapsedSec] = useState<number | null>(null);
  const [expandedSubId, setExpandedSubId] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [sessionSalt] = useState<number>(() => getSessionShuffleSalt());
  const [retryNonceMap, setRetryNonceMap] = useState<Record<string, number>>({});

  // Learning-science interactive states: confidence ratings, calibration log, method precheck, lab toggle, MathLive toggle
  const [confidenceMap, setConfidenceMap] = useState<Record<string, ConfidenceLevel>>({});
  const [confidenceLog, setConfidenceLog] = useState<ConfidenceLogEntry[]>(() => loadConfidenceLog());
  const [methodPickMap, setMethodPickMap] = useState<Record<string, string>>({});
  const [openLabMap, setOpenLabMap] = useState<Record<string, boolean>>({});
  const [symbolicOpenMap, setSymbolicOpenMap] = useState<Record<string, boolean>>({});
  const [coreMethodsData, setCoreMethodsData] = useState<CoreMethodsDataset | null>(null);
  const [readRefKeys, setReadRefKeys] = useState<Record<string, number>>(() => loadReadRefKeys());
  const [folioNotes, setFolioNotes] = useState<FolioNoteState>(() => loadFolioNotes());
  const [savedFolioId, setSavedFolioId] = useState<string | null>(null);
  // Feature 1: Dynamic mistake reinforcement queue
  const [reinforceQueue, setReinforceQueue] = useState<ReinforceEntry[]>([]);
  const [lastReinforceMsg, setLastReinforceMsg] = useState<string | null>(null);
  // Feature 3: Competition-standard exam generator
  const [stdStrategy, setStdStrategy] = useState<StandardExamStrategy>('balanced');
  const [stdExamNo, setStdExamNo] = useState<number>(101);
  const [stdSessionIds, setStdSessionIds] = useState<string[]>([]);
  // Feature 4 & 7: Single-question focused drill from browse + browse quick filters
  const [singleDrillId, setSingleDrillId] = useState<string | null>(null);
  const [browseOnlyDiagram, setBrowseOnlyDiagram] = useState<boolean>(false);
  const [browseOnlyBookmarked, setBrowseOnlyBookmarked] = useState<boolean>(false);
  const [browseOnlyWalkthrough, setBrowseOnlyWalkthrough] = useState<boolean>(false);
  const [browseOnlyHighFreq, setBrowseOnlyHighFreq] = useState<boolean>(false);
  const [browseOpenAnsMap, setBrowseOpenAnsMap] = useState<Record<string, boolean>>({});
  const [activeMethodId, setActiveMethodId] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('method') || null;
    } catch {
      return null;
    }
  });
  const quizMainTopRef = useRef<HTMLDivElement | null>(null);
  const prevDeckKeyRef = useRef<string>(`${bankTab}:${selectedPaperId}`);

  useEffect(() => {
    const curKey = `${bankTab}:${selectedPaperId}`;
    if (prevDeckKeyRef.current !== curKey) {
      prevDeckKeyRef.current = curKey;
      setActiveMethodId(null);
      setReinforceQueue([]);
      setLastReinforceMsg(null);
    }
  }, [bankTab, selectedPaperId]);

  useEffect(() => {
    const unsubRead = subscribeReadRefChanges(() => setReadRefKeys(loadReadRefKeys()));
    const unsubFolio = subscribeFolioNotes(() => setFolioNotes(loadFolioNotes()));
    return () => {
      unsubRead();
      unsubFolio();
    };
  }, []);

  useEffect(() => {
    let alive = true;
    fetchJsonCached<CoreMethodsDataset>('core-methods', 'core-methods.json')
      .then((d) => {
        if (alive && d?.methods?.length) setCoreMethodsData(d);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const calibrationBuckets = useMemo(
    () => computeCalibrationBuckets(confidenceLog),
    [confidenceLog],
  );

  // Exam mode countdown timer (default 120 min)
  const [timerDurationMin, setTimerDurationMin] = useState<number>(120);
  const [timerRemainingSec, setTimerRemainingSec] = useState<number>(120 * 60);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const autoSubmitRef = useRef<() => void>(() => undefined);

  // Interleaved mixed-drill generator state (default across all modules)
  const [customChapters, setCustomChapters] = useState<string[]>(() => chapters.map((c) => c.id));
  const [customOnlyObj, setCustomOnlyObj] = useState<boolean>(false);
  const [customCount, setCustomCount] = useState<number>(18);
  const [customShuffle, setCustomShuffle] = useState<boolean>(true);
  const [customSessionIds, setCustomSessionIds] = useState<string[]>([]);
  const [customSessionId, setCustomSessionId] = useState<number>(1001);
  const [customSessionTitle, setCustomSessionTitle] = useState<string>('全模块交错混刷 #1');

  // Browse search state
  const [browseChapter, setBrowseChapter] = useState<string>('all');
  const [browseType, setBrowseType] = useState<'all' | MockQuestionType>('all');
  const [browseQuery, setBrowseQuery] = useState<string>('');
  const [browseExactOnly, setBrowseExactOnly] = useState<boolean>(false);
  const [browsePage, setBrowsePage] = useState<number>(1);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const quizAreaRef = useRef<HTMLDivElement | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2200);
  };

  // Auto-build default standard exam set when dataset loads
  useEffect(() => {
    if (!dataset || stdSessionIds.length > 0) return;
    const picked = buildStandardExamSet(dataset.questions, chapters, stdStrategy, practiceState);
    if (picked.length > 0) {
      setStdSessionIds(picked.map((q) => q.id));
    }
  }, [dataset, chapters, stdSessionIds.length, stdStrategy, practiceState]);

  const isYauSite = /丘赛|丘成桐|数学物理/i.test(SITE_CONFIG.brandTitle);
  const stdDurationLabel = isYauSite ? '2 小时（120 分钟）' : '3.5 小时（210 分钟）';
  const stdTotalPts = isYauSite ? 120 : 100;

  // Auto-build default cross-module interleaved mixed drill as soon as dataset loads
  useEffect(() => {
    if (!dataset || customSessionIds.length > 0) return;
    const picked = buildInterleavedQuestions(
      dataset.questions,
      chapters.map((c) => c.id),
      18,
    );
    if (picked.length > 0) {
      setCustomSessionIds(picked.map((q) => q.id));
      setCustomSessionTitle(`全模块交错混刷（${picked.length} 题 · 跨 ${chapters.length} 模块）`);
    }
  }, [dataset, chapters, customSessionIds.length]);

  // React to deep jumps from KnowledgeFramework / Topbar SRS badge / Resume
  useEffect(() => {
    if (!initialJumpNonce) return;
    if (initialTab === 'srs') {
      setBankTab('srs');
      setCurIndex(0);
      setLastSubmission(null);
      return;
    }
    if (initialPaperId !== undefined) {
      setSelectedPaperId(initialPaperId);
      setBankTab('paper');
      setCurIndex(initialQuestionIdx ?? 0);
      setLastSubmission(null);
    } else if (initialChapterFilter && initialChapterFilter !== 'all') {
      setCustomChapters([initialChapterFilter]);
      setCustomOnlyObj(true);
      setCustomCount(30);
      setBankTab('custom');
      if (dataset) {
        const pool = dataset.questions.filter(
          (q) => q.chapterId === initialChapterFilter && Boolean(q.answerKeys?.length),
        );
        const picked = shuffleArray(pool).slice(0, 30);
        const chObj = chapters.find((c) => c.id === initialChapterFilter);
        setCustomSessionIds(picked.map((q) => q.id));
        setCustomSessionId((n) => n + 1);
        setCustomSessionTitle(`${chObj?.title ?? initialChapterFilter} 客观题冲刺（${picked.length}题）`);
        setCurIndex(0);
        setLastSubmission(null);
      }
    }
  }, [initialJumpNonce, initialTab, initialPaperId, initialQuestionIdx, initialChapterFilter, dataset, chapters]);

  const qById = useMemo(() => {
    const m = new Map<string, MockQuestion>();
    dataset?.questions.forEach((q) => m.set(q.id, q));
    return m;
  }, [dataset]);

  const wrongQuestions = useMemo(() => {
    if (!dataset) return [];
    return dataset.questions.filter((q) => isCurrentlyWrong(q, practiceState));
  }, [dataset, practiceState]);

  const srsDueQuestions = useMemo(() => {
    if (!dataset) return [];
    const now = Date.now();
    return dataset.questions.filter((q) => isSrsDue(srsState[q.dedupeKey], now));
  }, [dataset, srsState]);

  const srsScheduledCount = useMemo(() => {
    if (!dataset) return 0;
    return dataset.questions.filter((q) => {
      const it = srsState[q.dedupeKey];
      return it && it.stage !== 3;
    }).length;
  }, [dataset, srsState]);

  const bookmarkedQuestions = useMemo(() => {
    if (!dataset) return [];
    return dataset.questions.filter((q) => Boolean(practiceState.bookmarkedKeys[q.dedupeKey]));
  }, [dataset, practiceState]);

  const activeDeckInfo = useMemo<{
    deckId: number;
    title: string;
    questions: MockQuestion[];
  }>(() => {
    if (!dataset) return { deckId: 1, title: '', questions: [] };
    if (bankTab === 'paper') {
      const paper: MockPaper | undefined =
        dataset.papers.find((p) => p.id === selectedPaperId) ?? dataset.papers[0];
      if (!paper) return { deckId: 1, title: '', questions: [] };
      let qs = paper.questionIds
        .map((id) => qById.get(id))
        .filter((x): x is MockQuestion => Boolean(x));
      if (onlyObjective) {
        qs = qs.filter((q) => Boolean(q.answerKeys && q.answerKeys.length > 0));
      }
      return { deckId: paper.id, title: paper.title, questions: qs };
    }
    if (bankTab === 'custom') {
      const qs = customSessionIds
        .map((id) => qById.get(id))
        .filter((x): x is MockQuestion => Boolean(x));
      return { deckId: customSessionId, title: customSessionTitle, questions: qs };
    }
    if (bankTab === 'standard') {
      const qs = stdSessionIds
        .map((id) => qById.get(id))
        .filter((x): x is MockQuestion => Boolean(x));
      return {
        deckId: -(2000 + stdExamNo),
        title: `考场标准模拟卷 #${stdExamNo}（${STRATEGY_META[stdStrategy].label}）`,
        questions: qs,
      };
    }
    if (bankTab === 'srs') {
      return {
        deckId: -902,
        title: `今日错题间隔复习（${srsDueQuestions.length} 题到期）`,
        questions: srsDueQuestions,
      };
    }
    if (bankTab === 'wrong') {
      return { deckId: -900, title: `错题本专练（${wrongQuestions.length} 题）`, questions: wrongQuestions };
    }
    if (bankTab === 'bookmark') {
      return {
        deckId: -901,
        title: `收藏夹复习（${bookmarkedQuestions.length} 题）`,
        questions: bookmarkedQuestions,
      };
    }
    return { deckId: 0, title: '', questions: [] };
  }, [
    dataset,
    bankTab,
    selectedPaperId,
    onlyObjective,
    qById,
    customSessionIds,
    customSessionId,
    customSessionTitle,
    stdSessionIds,
    stdExamNo,
    stdStrategy,
    srsDueQuestions,
    wrongQuestions,
    bookmarkedQuestions,
  ]);

  const baseQuestions = activeDeckInfo.questions;
  const singleDrillQuestion = useMemo(
    () => (singleDrillId ? qById.get(singleDrillId) ?? null : null),
    [singleDrillId, qById],
  );
  const activeQuestions = useMemo(
    () =>
      singleDrillQuestion
        ? [singleDrillQuestion]
        : [...baseQuestions, ...reinforceQueue.map((r) => r.question)],
    [singleDrillQuestion, baseQuestions, reinforceQueue],
  );
  const safeIndex = Math.max(0, Math.min(activeQuestions.length - 1, curIndex));
  const currentQ = activeQuestions[safeIndex] ?? null;
  const currentReinforceEntry =
    !singleDrillQuestion && safeIndex >= baseQuestions.length
      ? reinforceQueue[safeIndex - baseQuestions.length] ?? null
      : null;
  const currentRound = practiceState.paperRounds[activeDeckInfo.deckId] ?? 1;

  const triggerReinforceFor = (missedQ: MockQuestion) => {
    if (!dataset || singleDrillQuestion) return;
    const chObj = chapters.find((c) => c.id === missedQ.chapterId);
    const chTitle = chObj ? chObj.title.split('（')[0] : missedQ.chapterId;
    const batch = buildReinforceBatch(missedQ, dataset.questions, reinforceQueue, chTitle);
    if (batch.length === 0) return;
    setReinforceQueue((prev) => [...prev, ...batch]);
    setLastReinforceMsg(
      `命中「${chTitle}」，末尾已追加 ${batch.length} 题（本题 3 遍重练 + 同考点关联变式交错混排，开新一轮自动清零）`,
    );
  };

  const handleGenerateStandardExam = (nextStrategy?: StandardExamStrategy) => {
    if (!dataset) return;
    const strat = nextStrategy ?? stdStrategy;
    const picked = buildStandardExamSet(dataset.questions, chapters, strat, practiceState);
    const nextNo = stdExamNo + 1;
    setStdStrategy(strat);
    setStdExamNo(nextNo);
    setStdSessionIds(picked.map((q) => q.id));
    setReinforceQueue([]);
    setLastReinforceMsg(null);
    setSingleDrillId(null);
    onStartNewRound(-(2000 + nextNo), picked.map((q) => q.dedupeKey));
    setCurIndex(0);
    setLastSubmission(null);
    setShowAnswerMap({});
    showToast(`已生成考场标准模拟卷 #${nextNo}（${STRATEGY_META[strat].label}）`);
  };

  const handleExportWrongMd = () => {
    if (wrongQuestions.length === 0) {
      showToast('当前错题本为空，无需导出');
      return;
    }
    const md = buildWrongBookMarkdown(SITE_CONFIG.brandTitle, wrongQuestions, practiceState);
    const slug = isYauSite ? 'yau' : 'zpy';
    downloadMarkdownFile(`${slug}-wrong-questions-${new Date().toISOString().slice(0, 10)}.md`, md);
    showToast(`已导出错题本 Markdown（共 ${wrongQuestions.length} 题）`);
  };

  const handleExportStandardExamMd = () => {
    if (baseQuestions.length === 0) return;
    const md = buildStandardExamMarkdown(
      SITE_CONFIG.brandTitle,
      stdExamNo,
      STRATEGY_META[stdStrategy].label,
      stdDurationLabel,
      stdTotalPts,
      baseQuestions,
      true,
    );
    const slug = isYauSite ? 'yau' : 'zpy';
    downloadMarkdownFile(`${slug}-standard-exam-${stdExamNo}.md`, md);
    showToast(`已导出标准模拟卷 #${stdExamNo}（含参考解答 .md）`);
  };

  const handleCopyAiPrompt = async (q: MockQuestion) => {
    const prompt = buildAiTutorPrompt(
      SITE_CONFIG.brandTitle,
      q,
      practiceState.selfNotes[q.dedupeKey],
    );
    try {
      await navigator.clipboard.writeText(prompt);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = prompt;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    showToast('已复制精讲提问词（含题干、教材页码与草稿），可直接粘贴给 AI 深挖');
  };

  // Deterministic per-round + per-retry option shuffle (skips 判断题 & positional wording like 「以上都对」)
  const currentShuffled = useMemo(() => {
    if (!currentQ || currentQ.options.length === 0) return null;
    const retryNonce = retryNonceMap[currentQ.dedupeKey] ?? 0;
    return buildShuffledOptions(
      currentQ.options,
      (o) => o.key,
      (o) => o.text,
      `${activeDeckInfo.deckId}:${currentQ.dedupeKey}`,
      currentRound,
      retryNonce,
      sessionSalt,
      currentQ.type,
    );
  }, [currentQ, activeDeckInfo.deckId, currentRound, retryNonceMap, sessionSalt]);

  // Report phone quiz focus mode so bottom tab bar hides while actively answering
  useEffect(() => {
    onQuizFocusChange(bankTab !== 'browse' && bankTab !== 'exercises' && activeQuestions.length > 0);
  }, [bankTab, activeQuestions.length, onQuizFocusChange]);

  // Track resume progress on paper mode
  useEffect(() => {
    if (bankTab === 'paper' && activeDeckInfo.deckId > 0 && activeDeckInfo.title) {
      onTrackQuizProgress(activeDeckInfo.deckId, activeDeckInfo.title, safeIndex);
    }
  }, [bankTab, activeDeckInfo.deckId, activeDeckInfo.title, safeIndex, onTrackQuizProgress]);

  // Countdown tick for 整卷模考 mode
  useEffect(() => {
    if (quizRuleMode !== 'exam' || !timerRunning) return;
    const id = window.setInterval(() => {
      setTimerRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setTimerRunning(false);
          autoSubmitRef.current();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [quizRuleMode, timerRunning]);

  // Keyboard shortcuts: A-D / 1-4 to pick option, Left/Right to navigate questions, Esc to return from Core Methods
  useEffect(() => {
    if (bankTab === 'browse' || bankTab === 'exercises') return;
    if (activeMethodId) {
      const onEsc = (e: KeyboardEvent) => {
        if (e.key === 'Escape' && !document.querySelector('[role="dialog"][aria-modal="true"]')) {
          setActiveMethodId(null);
        }
      };
      window.addEventListener('keydown', onEsc);
      return () => window.removeEventListener('keydown', onEsc);
    }
    if (!currentQ) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'MATH-FIELD' ||
          Boolean(target.closest?.('math-field')) ||
          target.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurIndex((i) => Math.max(0, i - 1));
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCurIndex((i) => Math.min(activeQuestions.length - 1, i + 1));
        return;
      }

      if (currentQ.options.length > 0 && currentShuffled) {
        // Locked once graded in this round
        if (practiceState.submittedKeys[currentQ.dedupeKey]) return;
        const upper = e.key.toUpperCase();
        const numMap: Record<string, number> = { '1': 0, '2': 1, '3': 2, '4': 3 };
        let origKey: string | null = null;
        if (upper in { A: 1, B: 1, C: 1, D: 1 }) {
          if (currentShuffled.displayToOrig[upper]) {
            origKey = currentShuffled.displayToOrig[upper];
          }
        } else if (e.key in numMap) {
          const entry = currentShuffled.entries[numMap[e.key]];
          if (entry) origKey = entry.originalKey;
        }
        if (origKey) {
          e.preventDefault();
          const curConf = confidenceMap[currentQ.dedupeKey] ?? 'unsure';
          const isMultiQ = currentQ.type === '多选题';
          if (!isMultiQ && quizRuleMode === 'instant' && currentQ.answerKeys?.length) {
            const isOk = currentQ.answerKeys.length === 1 && currentQ.answerKeys[0] === origKey;
            if (!isOk) triggerReinforceFor(currentQ);
            setConfidenceLog(
              appendConfidenceLog({
                key: currentQ.dedupeKey,
                ts: Date.now(),
                isCorrect: isOk,
                confidence: curConf,
              }),
            );
          }
          onRecordOptionSelect(
            currentQ.dedupeKey,
            origKey,
            isMultiQ,
            quizRuleMode === 'instant',
            currentQ.answerKeys,
            currentRound,
            curConf,
          );
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeMethodId,
    bankTab,
    currentQ,
    currentShuffled,
    practiceState.submittedKeys,
    activeQuestions.length,
    quizRuleMode,
    currentRound,
    onRecordOptionSelect,
  ]);

  const dashboardStats = useMemo(() => {
    const subs = practiceState.paperSubmissions;
    const totalRounds = subs.length;
    const avgAcc =
      totalRounds > 0
        ? Math.round(subs.reduce((sum, s) => sum + s.accuracyPct, 0) / totalRounds)
        : null;
    const bestAcc = totalRounds > 0 ? Math.max(...subs.map((s) => s.accuracyPct)) : null;
    const latestAcc = totalRounds > 0 ? subs[0].accuracyPct : null;

    let deckObjTotal = 0;
    let deckObjDone = 0;
    let deckObjCorrect = 0;
    for (const q of activeQuestions) {
      if (q.answerKeys && q.answerKeys.length > 0) {
        deckObjTotal += 1;
        const g = getGradeResult(q, practiceState);
        if (g === 'correct') {
          deckObjDone += 1;
          deckObjCorrect += 1;
        } else if (g === 'wrong') {
          deckObjDone += 1;
        }
      }
    }
    return { totalRounds, avgAcc, bestAcc, latestAcc, deckObjTotal, deckObjDone, deckObjCorrect };
  }, [practiceState, activeQuestions]);

  // Weak-spot analysis by question type & chapter (with 「专练这一类」)
  const weakSpotStats = useMemo(() => {
    if (!dataset) return { byType: [], byChapter: [] };
    type Bucket = {
      key: string;
      label: string;
      total: number;
      attempted: number;
      correct: number;
      wrong: number;
      accPct: number | null;
      questionIds: string[];
      wrongIds: string[];
    };

    const typeMap = new Map<string, Bucket>();
    const chMap = new Map<string, Bucket>();

    const getBucket = (map: Map<string, Bucket>, key: string, label: string): Bucket => {
      let b = map.get(key);
      if (!b) {
        b = { key, label, total: 0, attempted: 0, correct: 0, wrong: 0, accPct: null, questionIds: [], wrongIds: [] };
        map.set(key, b);
      }
      return b;
    };

    for (const q of dataset.questions) {
      const chObj = chapters.find((c) => c.id === q.chapterId);
      const chLabel = chObj
        ? chObj.num === 8
          ? `第8–9章 ${chObj.title}`
          : `第${chObj.num}章 ${chObj.title}`
        : q.chapterId;

      const tb = getBucket(typeMap, q.type, q.type);
      const cb = getBucket(chMap, q.chapterId, chLabel);

      const grade = getGradeResult(q, practiceState);
      const rating = practiceState.selfRatings[q.dedupeKey];
      const isOk = grade === 'correct' || rating === 'mastered';
      const isErr = grade === 'wrong' || rating === 'missed' || rating === 'fuzzy';

      for (const b of [tb, cb]) {
        b.total += 1;
        b.questionIds.push(q.id);
        if (isOk) {
          b.attempted += 1;
          b.correct += 1;
        } else if (isErr) {
          b.attempted += 1;
          b.wrong += 1;
          b.wrongIds.push(q.id);
        }
      }
    }

    const finalize = (map: Map<string, Bucket>) =>
      Array.from(map.values())
        .map((b) => ({
          ...b,
          accPct: b.attempted > 0 ? Math.round((b.correct / b.attempted) * 100) : null,
        }))
        .sort((a, b) => {
          if (a.accPct !== null && b.accPct !== null) return a.accPct - b.accPct;
          if (a.accPct !== null) return -1;
          if (b.accPct !== null) return 1;
          return b.total - a.total;
        });

    return {
      byType: finalize(typeMap),
      byChapter: finalize(chMap),
    };
  }, [dataset, chapters, practiceState]);

  const handleDrillCategory = (label: string, wrongIds: string[], allIds: string[]) => {
    const rest = shuffleArray(allIds.filter((id) => !wrongIds.includes(id)));
    const pickedIds = [...wrongIds, ...rest].slice(0, 20);
    handleDrillWrongIds(pickedIds, `专练 · ${label}（${pickedIds.length}题）`);
  };

  const browseExpanded = useMemo(
    () => expandSearchQuery(browseQuery, { exactOnly: browseExactOnly }),
    [browseQuery, browseExactOnly],
  );

  const browseList = useMemo(() => {
    if (!dataset) return [];
    const t3: MockQuestion[] = [];
    const t2: MockQuestion[] = [];
    const t1: MockQuestion[] = [];
    for (const item of dataset.questions) {
      if (browseChapter !== 'all' && item.chapterId !== browseChapter) continue;
      if (browseType !== 'all' && item.type !== browseType) continue;
      if (browseOnlyDiagram && !item.hasDiagram) continue;
      if (browseOnlyBookmarked && !practiceState.bookmarkedKeys[item.dedupeKey]) continue;
      if (browseOnlyWalkthrough && !item.relatedProblemId) continue;
      if (browseOnlyHighFreq && !isHighFreqQuestion(item)) continue;
      const sc = scoreSmartText(
        `${item.stemMarkdown} ${item.answerMarkdown} ${item.options.map((o) => o.text).join(' ')}`,
        browseExpanded,
      );
      if (sc === 3) t3.push(item);
      else if (sc === 2) t2.push(item);
      else if (sc === 1) t1.push(item);
    }
    return [...t3, ...t2, ...t1];
  }, [
    dataset,
    browseChapter,
    browseType,
    browseOnlyDiagram,
    browseOnlyBookmarked,
    browseOnlyWalkthrough,
    browseOnlyHighFreq,
    practiceState.bookmarkedKeys,
    browseExpanded,
  ]);

  const handleGenerateCustomQuiz = () => {
    if (!dataset) return;
    const chSet = new Set(customChapters);
    let pool = dataset.questions.filter((q) => chSet.has(q.chapterId));
    if (customOnlyObj) {
      pool = pool.filter((q) => Boolean(q.answerKeys && q.answerKeys.length > 0));
    }
    const picked = customShuffle
      ? buildInterleavedQuestions(pool, customChapters, customCount)
      : customCount > 0
        ? pool.slice(0, customCount)
        : pool;
    const nextSid = customSessionId + 1;
    const chTag =
      customChapters.length === chapters.length
        ? '跨 6 模块交错'
        : customChapters.map((c) => c.toUpperCase()).join('+');
    const title = `交错混刷（${chTag} · ${picked.length} 题）`;

    onStartNewRound(nextSid, picked.map((q) => q.dedupeKey));
    setCustomSessionId(nextSid);
    setCustomSessionIds(picked.map((q) => q.id));
    setCustomSessionTitle(title);
    setCurIndex(0);
    setLastSubmission(null);
    setShowAnswerMap({});
  };

  const handleDrillWrongIds = (ids: string[], label: string) => {
    const picked = ids.map((id) => qById.get(id)).filter((x): x is MockQuestion => Boolean(x));
    if (picked.length === 0) return;
    const nextSid = customSessionId + 1;
    onStartNewRound(nextSid, picked.map((q) => q.dedupeKey));
    setCustomSessionId(nextSid);
    setCustomSessionIds(picked.map((q) => q.id));
    setCustomSessionTitle(label);
    setBankTab('custom');
    setCurIndex(0);
    setLastSubmission(null);
    setShowAnswerMap({});
  };

  const handleSubmitRoundNow = () => {
    if (activeQuestions.length === 0) return;
    const elapsed =
      quizRuleMode === 'exam' ? Math.max(1, timerDurationMin * 60 - timerRemainingSec) : null;
    setTimerRunning(false);
    const sub = onSubmitExamRound(
      activeDeckInfo.deckId,
      activeDeckInfo.title,
      currentRound,
      activeQuestions,
    );
    setLastSubmission(sub);
    setLastSubmissionElapsedSec(elapsed);
    setShowDashboard(true);
    const rev: Record<string, boolean> = {};
    activeQuestions.forEach((q) => {
      rev[q.dedupeKey] = true;
    });
    setShowAnswerMap((prev) => ({ ...prev, ...rev }));
    showToast(`已结算第 ${sub.round} 轮 · 正确率 ${sub.accuracyPct}%`);
  };
  autoSubmitRef.current = handleSubmitRoundNow;

  const handleExportBackup = () => {
    onExportUnifiedBackup();
    showToast('已导出全站学习进度与笔记备份（JSON v2）');
  };

  const handleImportFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = onImportUnifiedBackup(String(reader.result ?? ''));
      showToast(res.message);
    };
    reader.onerror = () => {
      showToast('读取备份文件失败，请重试');
    };
    reader.readAsText(file);
  };

  const renderAnswerSheet = (onSelectCell?: () => void) => {
    const objPct =
      dashboardStats.deckObjTotal > 0
        ? Math.round((dashboardStats.deckObjDone / dashboardStats.deckObjTotal) * 100)
        : 0;
    return (
      <div className="sheet-card">
        <div className="sheet-card__head">
          <div>
            <strong>答题卡</strong>
            <span className="sheet-card__sub num">
              {baseQuestions.length} 题
              {reinforceQueue.length > 0 ? ` + ${reinforceQueue.length} 强化` : ''} · 第 {currentRound} 轮
            </span>
          </div>
          {dashboardStats.deckObjTotal > 0 && (
            <span className="badge badge--accent num">
              已判 {dashboardStats.deckObjDone}/{dashboardStats.deckObjTotal}
            </span>
          )}
        </div>

        {dashboardStats.deckObjTotal > 0 && (
          <div className="sheet-progress">
            <div className="mini-progress mini-progress--md">
              <span className="mini-progress__fill" style={{ width: `${objPct}%` }} />
            </div>
            <span className="sheet-progress__meta num">
              对 {dashboardStats.deckObjCorrect} 题
              {dashboardStats.deckObjDone > 0
                ? ` · 实时 ${Math.round((dashboardStats.deckObjCorrect / dashboardStats.deckObjDone) * 100)}%`
                : ''}
            </span>
          </div>
        )}

        <div className="sheet-grid">
          {(singleDrillQuestion ? activeQuestions : baseQuestions).map((q, idx) => {
            const grade = getGradeResult(q, practiceState);
            const picked = (practiceState.selectedOptions[q.dedupeKey]?.length ?? 0) > 0;
            const rating = practiceState.selfRatings[q.dedupeKey];
            const isOk = grade === 'correct' || rating === 'mastered';
            const isWrong = grade === 'wrong' || rating === 'missed';
            const isPending = !isOk && !isWrong && (picked || rating === 'fuzzy');
            const isCurrent = idx === safeIndex;

            let cls = 'sheet-cell num';
            if (isCurrent) cls += ' sheet-cell--active';
            if (isOk) cls += ' sheet-cell--ok';
            else if (isWrong) cls += ' sheet-cell--wrong';
            else if (isPending) cls += ' sheet-cell--picked';

            const statusLabel = isOk ? '正确' : isWrong ? '错误' : isPending ? '已选待交' : '未作答';

            return (
              <button
                key={`${q.id}-${idx}`}
                type="button"
                className={cls}
                onClick={() => {
                  setCurIndex(idx);
                  setActiveMethodId(null);
                  onSelectCell?.();
                }}
                aria-label={`第 ${idx + 1} 题（${q.type}，${statusLabel}）`}
                title={`第 ${idx + 1} 题 · ${statusLabel}`}
              >
                <span className="sheet-cell__num">{idx + 1}</span>
                {isOk && <Check size={10} className="sheet-cell__mark" aria-hidden="true" />}
                {isWrong && <X size={10} className="sheet-cell__mark" aria-hidden="true" />}
                {isPending && <span className="sheet-cell__dot" aria-hidden="true" />}
              </button>
            );
          })}
        </div>

        {/* Dynamic Mistake Reinforcement Appended Grid (cn-exam-studio pattern) */}
        {!singleDrillQuestion && reinforceQueue.length > 0 && (
          <div className="reinforce-sheet" role="region" aria-label="错题强化追加题号">
            <div className="reinforce-sheet__head">
              <span className="reinforce-sheet__title">
                错题强化追加 (+{reinforceQueue.length} 题)
              </span>
              <button
                type="button"
                className="btn btn--ghost btn--xs"
                onClick={() => {
                  setReinforceQueue([]);
                  setLastReinforceMsg(null);
                  if (safeIndex >= baseQuestions.length) {
                    setCurIndex(Math.max(0, baseQuestions.length - 1));
                  }
                }}
              >
                清空
              </button>
            </div>
            <div className="sheet-grid reinforce-sheet__grid">
              {reinforceQueue.map((entry, rIdx) => {
                const absIdx = baseQuestions.length + rIdx;
                const isCur = absIdx === safeIndex;
                const isRetry = entry.tag !== '关';
                const cls = [
                  'sheet-cell num reinforce-cell',
                  isRetry ? 'reinforce-cell--retry' : 'reinforce-cell--rel',
                  isCur ? 'sheet-cell--active' : '',
                ]
                  .filter(Boolean)
                  .join(' ');
                return (
                  <button
                    key={entry.uid}
                    type="button"
                    className={cls}
                    title={entry.reason}
                    onClick={() => {
                      setCurIndex(absIdx);
                      setActiveMethodId(null);
                      onSelectCell?.();
                    }}
                  >
                    <span className="sheet-cell__num">{absIdx + 1}</span>
                    <span className="reinforce-cell__tag">{entry.tag}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="sheet-legend" aria-label="答题卡状态图例">
          <span className="sheet-legend__item">
            <span className="sheet-legend__dot sheet-legend__dot--ok">✓</span>正确
          </span>
          <span className="sheet-legend__item">
            <span className="sheet-legend__dot sheet-legend__dot--wrong">✕</span>错误
          </span>
          <span className="sheet-legend__item">
            <span className="sheet-legend__dot sheet-legend__dot--picked">•</span>待交
          </span>
          <span className="sheet-legend__item">
            <span className="sheet-legend__dot sheet-legend__dot--cur" />当前
          </span>
        </div>

        <div className="sheet-actions">
          <button
            type="button"
            className="btn btn--primary btn--full"
            onClick={() => {
              handleSubmitRoundNow();
              onSelectCell?.();
            }}
          >
            <Send size={15} aria-hidden="true" />
            <span>{quizRuleMode === 'exam' ? '整卷交卷并计分' : '结算并记入历次正确率'}</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--full"
            onClick={() => {
              onStartNewRound(
                activeDeckInfo.deckId,
                baseQuestions.map((q) => q.dedupeKey),
              );
              setReinforceQueue([]);
              setLastReinforceMsg(null);
              setLastSubmission(null);
              setShowAnswerMap({});
              setCurIndex(0);
              onSelectCell?.();
            }}
          >
            <Play size={14} aria-hidden="true" />
            <span>开第 {currentRound + 1} 轮重刷</span>
          </button>
        </div>
      </div>
    );
  };

  const openCoreMethod = (methodId: string, onAfterPick?: () => void) => {
    setActiveMethodId(methodId);
    onAfterPick?.();
    window.setTimeout(() => {
      quizMainTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const jumpToAnchorQuestion = (onAfterPick?: () => void) => {
    if (coreMethodsData?.anchorPaperId != null) {
      setBankTab('paper');
      setOnlyObjective(false);
      setSelectedPaperId(coreMethodsData.anchorPaperId);
      setCurIndex(coreMethodsData.anchorQuestionIndex ?? 0);
    }
    setActiveMethodId(null);
    onAfterPick?.();
  };

  const renderMethodRailCard = (onAfterPick?: () => void) => {
    if (!coreMethodsData || coreMethodsData.methods.length === 0) return null;
    const isOnAnchor = Boolean(
      coreMethodsData.anchorQuestionId && currentQ?.id === coreMethodsData.anchorQuestionId,
    );
    return (
      <div className="sheet-card method-rail-card" role="region" aria-label={coreMethodsData.sidebarTitle}>
        <div className="sheet-card__head">
          <div>
            <strong>{coreMethodsData.sidebarTitle}</strong>
            <span className="sheet-card__sub">{coreMethodsData.sidebarSubtitle}</span>
          </div>
          <span className="badge badge--accent num">{coreMethodsData.methods.length} 通法</span>
        </div>

        <div className="method-rail-list">
          {coreMethodsData.methods.map((m) => {
            const isActive = activeMethodId === m.id;
            return (
              <button
                key={m.id}
                type="button"
                className={isActive ? 'method-rail-btn method-rail-btn--active' : 'method-rail-btn'}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => openCoreMethod(m.id, onAfterPick)}
                title={`${m.title}（${m.textbookRefs.length} 处教材精确页 · ${m.exercises.length} 道配套习题）`}
              >
                <span className="method-rail-btn__code num">{m.code}</span>
                <span className="method-rail-btn__body">
                  <span className="method-rail-btn__title">{m.shortTitle}</span>
                  <span className="method-rail-btn__hint">
                    <RichInline text={m.sidebarHint} /> · {m.textbookRefs.length}书/{m.exercises.length}题
                  </span>
                </span>
                <ArrowRight size={13} className="method-rail-btn__arrow" aria-hidden="true" />
              </button>
            );
          })}
        </div>

        <div className="sheet-actions">
          {activeMethodId ? (
            <button
              type="button"
              className="btn btn--primary btn--full btn--sm"
              onClick={() => {
                setActiveMethodId(null);
                onAfterPick?.();
              }}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              <span>返回当前题目（第 {safeIndex + 1} 题）</span>
            </button>
          ) : coreMethodsData.anchorPaperId != null && !isOnAnchor ? (
            <button
              type="button"
              className="btn btn--secondary btn--full btn--sm"
              onClick={() => jumpToAnchorQuestion(onAfterPick)}
            >
              <Compass size={14} aria-hidden="true" />
              <span>直达 {coreMethodsData.anchorQuestionLabel}</span>
            </button>
          ) : (
            <div className="method-rail-footnote">
              点击上方任一方法在主面板深度查阅原书精确页与习题，随时可一键切回当前题。
            </div>
          )}
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="mock-page">
        <header className="page-header">
          <div className="page-header__main">
            <h1>在线刷题</h1>
            <p className="page-header__sub">正在载入完整历届真题与自动判分题库…</p>
          </div>
        </header>
        <SkeletonCards count={4} label={`正在加载 ${SITE_CONFIG.courseName} 完整题库…`} />
      </div>
    );
  }

  if (error || !dataset) {
    return (
      <EmptyState
        icon={<AlertTriangle size={24} />}
        title="题库加载失败"
        description={error ?? '数据为空，请重试。'}
        action={
          <button type="button" className="btn btn--primary btn--sm" onClick={onRetryLoad}>
            重新加载题库
          </button>
        }
      />
    );
  }

  return (
    <div className="mock-page">
      <ToastNotice message={toastMsg} />

      {/* Page Header */}
      <header className="page-header">
        <div className="page-header__main">
          <h1>在线刷题</h1>
          <p className="page-header__sub">
            {dataset.papers.length} 套完整试卷共 {dataset.summary.totalQuestions} 题（
            {dataset.summary.gradableCount} 道自动判分 · {dataset.summary.errataCount} 处原卷勘误），支持多轮重刷与错题消灭。
          </p>
        </div>
        <div className="page-header__meta">
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => setShowDashboard((v) => !v)}
          >
            <TrendingUp size={14} aria-hidden="true" />
            <span>{showDashboard ? '收起曲线' : `正确率曲线（${dashboardStats.totalRounds}）`}</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={handleExportWrongMd}
            title="将当前错题本导出为可打印 Markdown（含解析与教材页码）"
          >
            <FileText size={14} aria-hidden="true" />
            <span>导出错题 (.md)</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={handleExportBackup}
            title="导出本地刷题进度与错题记录"
          >
            <Download size={14} aria-hidden="true" />
            <span>导出进度</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => fileInputRef.current?.click()}
            title="导入之前导出的 JSON 进度备份"
          >
            <Upload size={14} aria-hidden="true" />
            <span>导入备份</span>
          </button>
          <UsageTipPopover
            summary="支持「即时判分」和「整卷模考」双模式；键盘 A–D 或 1–4 可快速作答，← / → 切换上一题与下一题。每轮结算后自动写入上方正确率曲线与错题本。"
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="visually-hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImportFile(f);
              e.target.value = '';
            }}
          />
        </div>
      </header>

      {/* First-visit Slim Bar OR Full 4-KPI + Chart Dashboard */}
      {dashboardStats.totalRounds === 0 && !showDashboard ? (
        <div className="slim-stats-bar" aria-label="刷题进度摘要">
          <div className="slim-stats-bar__info num">
            <TrendingUp size={15} aria-hidden="true" />
            <span>
              尚无交卷记录 · 题库共 <strong>{dataset.summary.totalQuestions}</strong> 题 · 错题本{' '}
              <strong>{wrongQuestions.length}</strong> 题
              {srsDueQuestions.length > 0 ? ` · 今日待复习 ${srsDueQuestions.length} 题` : ''}
            </span>
          </div>
          <div className="btn-group">
            {resumeState.paperId &&
              (resumeState.paperId !== selectedPaperId || bankTab !== 'paper') && (
                <button
                  type="button"
                  className="btn btn--secondary btn--xs"
                  onClick={() => {
                    setBankTab('paper');
                    setSelectedPaperId(resumeState.paperId!);
                    setCurIndex(resumeState.questionIdx ?? 0);
                  }}
                >
                  继续上次（套卷 {resumeState.paperId}）
                </button>
              )}
            <button
              type="button"
              className="btn btn--ghost btn--xs"
              onClick={() => setShowDashboard(true)}
            >
              展开统计与走势图
            </button>
          </div>
        </div>
      ) : (
        <section className="dashboard-panel" aria-label="刷题统计与正确率走势">
        <div className="kpi-grid">
          <div className="kpi-tile">
            <span className="kpi-tile__icon kpi-tile__icon--accent" aria-hidden="true">
              <Layers size={18} />
            </span>
            <div className="kpi-tile__body">
              <span className="kpi-tile__val num">{dashboardStats.totalRounds}</span>
              <span className="kpi-tile__label">已交卷刷题轮次</span>
            </div>
          </div>
          <div className="kpi-tile">
            <span className="kpi-tile__icon kpi-tile__icon--success" aria-hidden="true">
              <CheckCircle2 size={18} />
            </span>
            <div className="kpi-tile__body">
              <span className="kpi-tile__val num">
                {dashboardStats.latestAcc !== null ? `${dashboardStats.latestAcc}%` : '—'}
              </span>
              <span className="kpi-tile__label">最近一次正确率</span>
            </div>
          </div>
          <div className="kpi-tile">
            <span className="kpi-tile__icon kpi-tile__icon--info" aria-hidden="true">
              <TrendingUp size={18} />
            </span>
            <div className="kpi-tile__body">
              <span className="kpi-tile__val num">
                {dashboardStats.avgAcc !== null
                  ? `${dashboardStats.avgAcc}% / ${dashboardStats.bestAcc}%`
                  : '—'}
              </span>
              <span className="kpi-tile__label">历史平均 / 最高正确率</span>
            </div>
          </div>
          <div className="kpi-tile">
            <span className="kpi-tile__icon kpi-tile__icon--warn" aria-hidden="true">
              <AlertTriangle size={18} />
            </span>
            <div className="kpi-tile__body">
              <span className="kpi-tile__val num">{wrongQuestions.length}</span>
              <span className="kpi-tile__label">当前错题本待消灭</span>
            </div>
          </div>
        </div>

        {showDashboard && (
          <div className="dashboard-panel__chart">
            <AccuracyTrendChart
              submissions={practiceState.paperSubmissions}
              onStartFirstRound={() => {
                setBankTab('custom');
                quizAreaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
            />

            {/* Confidence vs. Accuracy Calibration Chart */}
            <div style={{ marginTop: 'var(--space-4)' }} aria-label="自信度与实际正确率校准图">
              <div className="weak-panel__head" style={{ marginBottom: '6px' }}>
                <strong>自信度校准曲线（Confidence vs. Accuracy）</strong>
                <span className="weak-panel__hint">
                  共记录 {confidenceLog.length} 次自信度作答 · 高自信误判将进入 8h 加急复习
                </span>
              </div>
              <div className="calibration-grid">
                {calibrationBuckets.map((b) => (
                  <div key={b.level} className="calibration-cell">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>{b.label}</strong>
                      <span className="num">
                        {b.total > 0 ? `${b.accuracyPct}%（${b.correct}/${b.total}）` : '暂无记录'}
                      </span>
                    </div>
                    <div className="calibration-bar" aria-hidden="true">
                      <div
                        className="calibration-bar__fill"
                        style={{
                          width: `${b.total > 0 ? b.accuracyPct : 0}%`,
                          background:
                            b.level === 'sure' && b.highConfErrors > 0 ? '#B84A27' : '#265C8F',
                        }}
                      />
                    </div>
                    <div style={{ marginTop: '5px', fontSize: '11px', color: 'var(--color-text-3)' }}>
                      理想基准约 {b.expectedPct}%
                      {b.highConfErrors > 0 ? ` · 高危盲区 ${b.highConfErrors} 次` : ''}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Weak-Spot Analysis by Question Type & Chapter */}
            <div className="weak-analysis-grid" aria-label="题型与章节弱项分析">
              <div className="weak-panel">
                <div className="weak-panel__head">
                  <strong>按题型正确率分析</strong>
                  <span className="weak-panel__hint">优先专练薄弱题型</span>
                </div>
                <div className="weak-panel__list">
                  {weakSpotStats.byType.map((row) => (
                    <div key={row.key} className="weak-row">
                      <div className="weak-row__main">
                        <span className="weak-row__label">{row.label}</span>
                        <span className="weak-row__meta num">
                          {row.attempted > 0
                            ? `对 ${row.correct}/${row.attempted}（${row.accPct}%）· 共 ${row.total} 题`
                            : `未作答 · 共 ${row.total} 题`}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn--secondary btn--xs"
                        onClick={() => handleDrillCategory(row.label, row.wrongIds, row.questionIds)}
                      >
                        专练这一类
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="weak-panel">
                <div className="weak-panel__head">
                  <strong>按章节正确率分析</strong>
                  <span className="weak-panel__hint">按正确率从低到高排序</span>
                </div>
                <div className="weak-panel__list">
                  {weakSpotStats.byChapter.map((row) => (
                    <div key={row.key} className="weak-row">
                      <div className="weak-row__main">
                        <span className="weak-row__label">{row.label}</span>
                        <span className="weak-row__meta num">
                          {row.attempted > 0
                            ? `对 ${row.correct}/${row.attempted}（${row.accPct}%）· 共 ${row.total} 题`
                            : `未作答 · 共 ${row.total} 题`}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn--secondary btn--xs"
                        onClick={() => handleDrillCategory(row.label, row.wrongIds, row.questionIds)}
                      >
                        专练这一类
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {practiceState.paperSubmissions.length > 0 && (
              <div className="table-scroll" style={{ marginTop: 'var(--space-4)' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>时间</th>
                      <th>套卷 / 自由组卷</th>
                      <th>轮次</th>
                      <th>答对 / 总题</th>
                      <th>正确率</th>
                      <th>错题</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {practiceState.paperSubmissions.slice(0, 12).map((sub) => {
                      const pctCls =
                        sub.accuracyPct >= 85
                          ? 'badge badge--success'
                          : sub.accuracyPct >= 60
                            ? 'badge badge--accent'
                            : 'badge badge--error';
                      const isExpanded = expandedSubId === sub.id;
                      return (
                        <tr key={sub.id}>
                          <td className="num">{formatTime(sub.ts)}</td>
                          <td>
                            <strong>{sub.paperTitle ?? `套卷 ${sub.paperId}`}</strong>
                          </td>
                          <td className="num">第 {sub.round} 轮</td>
                          <td className="num">
                            {sub.objectiveCorrect} / {sub.objectiveTotal}
                          </td>
                          <td>
                            <span className={`${pctCls} num`}>{sub.accuracyPct}%</span>
                          </td>
                          <td className="num">{sub.wrongQuestionIds.length} 题</td>
                          <td>
                            <div className="btn-group">
                              {sub.wrongQuestionIds.length > 0 && (
                                <button
                                  type="button"
                                  className="btn btn--secondary btn--xs"
                                  onClick={() =>
                                    handleDrillWrongIds(
                                      sub.wrongQuestionIds,
                                      `重刷错题（${sub.paperTitle ?? '历史轮次'} 第${sub.round}轮）`,
                                    )
                                  }
                                >
                                  重刷 {sub.wrongQuestionIds.length} 错题
                                </button>
                              )}
                              {sub.wrongQuestionIds.length > 0 && (
                                <button
                                  type="button"
                                  className="btn btn--ghost btn--xs"
                                  onClick={() => setExpandedSubId(isExpanded ? null : sub.id)}
                                >
                                  {isExpanded ? '收起' : '预览'}
                                </button>
                              )}
                            </div>
                            {isExpanded && (
                              <div className="sub-wrong-preview">
                                {sub.wrongQuestionIds.slice(0, 8).map((wid) => {
                                  const wq = qById.get(wid);
                                  if (!wq) return null;
                                  return (
                                    <div key={wid} className="sub-wrong-item">
                                      <span>
                                        [{wq.id}]{' '}
                                        <RichInline text={stripMarkdownPlain(wq.stemMarkdown).slice(0, 56)} />…
                                      </span>
                                      <span className="badge badge--success">
                                        标答 {wq.answerKeys?.join('') ?? '见解析'}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
        </section>
      )}

      {/* Underline Sub-tabs + Mode Segmented Control */}
      <div className="subtabs-bar" ref={quizAreaRef}>
        <ScrollStrip role="tablist" ariaLabel="刷题入口模式" className="underline-tabs-strip">
          {(
            [
              ['custom', '交错混刷', null],
              ['standard', '考场标准组卷', stdSessionIds.length || 6],
              ['paper', '按套卷刷题', dataset.papers.length],
              ['exercises', '教材课后习题', tbExerciseCount],
              ['srs', '今日复习', srsDueQuestions.length],
              ['wrong', '错题本', wrongQuestions.length],
              ['bookmark', '收藏夹', bookmarkedQuestions.length],
              ['browse', '全库检索', dataset.summary.totalQuestions],
            ] as Array<[BankTab, string, number | null]>
          ).map(([id, label, count]) => (
            <button
              key={id}
              type="button"
              role="tab"
              className="underline-tab"
              aria-selected={bankTab === id}
              onClick={() => {
                setBankTab(id);
                setSingleDrillId(null);
                if (id !== 'browse') {
                  setCurIndex(0);
                  setLastSubmission(null);
                }
              }}
            >
              <span>{label}</span>
              {count !== null && <span className="underline-tab__count num">{count}</span>}
            </button>
          ))}
        </ScrollStrip>

        {bankTab !== 'browse' && bankTab !== 'exercises' && (
          <div className="segmented" role="group" aria-label="判分方式">
            <button
              type="button"
              className="segmented__btn"
              aria-pressed={quizRuleMode === 'instant'}
              onClick={() => setQuizRuleMode('instant')}
            >
              即时判分
            </button>
            <button
              type="button"
              className="segmented__btn"
              aria-pressed={quizRuleMode === 'exam'}
              onClick={() => setQuizRuleMode('exam')}
            >
              整卷模考
            </button>
          </div>
        )}
      </div>

      {/* Mode A-Std: Competition-Standard Full Exam Generator */}
      {bankTab === 'standard' && (
        <section className="surface-card standard-exam-card" aria-label="全真考场标准组卷">
          <div className="content-section__head" style={{ flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <div className="badge-row" style={{ marginBottom: '4px' }}>
                <span className="badge badge--ink num">卷号 #{stdExamNo}</span>
                <span className="badge badge--accent">
                  建议时长 {stdDurationLabel} · 满分 {stdTotalPts} 分 · 全 {chapters.length} 模块覆盖
                </span>
              </div>
              <p className="section-hint" style={{ margin: 0 }}>
                {STRATEGY_META[stdStrategy].desc}
              </p>
            </div>
            <div className="btn-group">
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => handleGenerateStandardExam()}
              >
                <Shuffle size={14} aria-hidden="true" />
                <span>重新随机组一套</span>
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={handleExportStandardExamMd}
              >
                <Download size={14} aria-hidden="true" />
                <span>导出 {stdTotalPts} 分试卷 (.md)</span>
              </button>
            </div>
          </div>
          <div className="btn-group" role="group" aria-label="标准组卷策略" style={{ marginTop: '10px', flexWrap: 'wrap' }}>
            {(['balanced', 'highfreq', 'wrong_unseen'] as StandardExamStrategy[]).map((st) => (
              <button
                key={st}
                type="button"
                className={stdStrategy === st ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                aria-pressed={stdStrategy === st}
                onClick={() => handleGenerateStandardExam(st)}
              >
                {STRATEGY_META[st].label}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Mode A: Searchable Grouped Paper Combobox */}
      {bankTab === 'paper' && (
        <div className="paper-picker-bar">
          <div className="paper-picker-bar__combo">
            <PaperCombobox
              papers={dataset.papers}
              selectedPaperId={selectedPaperId}
              paperRounds={practiceState.paperRounds}
              onSelectPaper={(id) => {
                setSelectedPaperId(id);
                setCurIndex(0);
                setLastSubmission(null);
              }}
            />
          </div>
          <ToggleSwitch
            id="only-objective-switch"
            checked={onlyObjective}
            onChange={(next) => {
              setOnlyObjective(next);
              setCurIndex(0);
            }}
            label="仅看可自动判分客观题"
          />
        </div>
      )}

      {/* Mode B: Interleaved Mixed Drill (Default Recommended Mode) */}
      {bankTab === 'custom' && (
        <>
          <div className="interleave-banner" role="note" aria-label="交错混刷学习科学说明">
            <span>
              <strong>默认已开启跨模块交错混刷：</strong>
              交替切换 6 大模块会让你觉得更费劲，但实证研究（Samani &amp; Pan, <em>npj Science of Learning</em> 2021）表明其迁移测试中位数成绩比按章集中刷高出 <strong>+50%～+125%</strong>。
            </span>
            <button
              type="button"
              className="btn btn--secondary btn--xs"
              onClick={() => {
                setBankTab('paper');
                setCurIndex(0);
                setLastSubmission(null);
              }}
            >
              切换按套卷刷题
            </button>
          </div>
          <section className="surface-card custom-gen-card" aria-label="交错混刷组卷设置">
            <div className="content-section__head">
              <h3>跨模块交错混刷设置</h3>
              <button type="button" className="btn btn--primary btn--sm" onClick={handleGenerateCustomQuiz}>
                <Shuffle size={14} aria-hidden="true" />
                <span>重新抽取交错混刷卷</span>
              </button>
            </div>

            <ScrollStrip role="group" ariaLabel="选择抽题模块" className="custom-gen-card__chips">
              <button
                type="button"
                className={customChapters.length === chapters.length ? 'chip chip--active' : 'chip'}
                aria-pressed={customChapters.length === chapters.length}
                onClick={() => setCustomChapters(chapters.map((c) => c.id))}
              >
                全选 {chapters.length} 模块
              </button>
              {chapters.map((ch) => {
                const on = customChapters.includes(ch.id);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    className={on ? 'chip chip--active' : 'chip'}
                    aria-pressed={on}
                    onClick={() =>
                      setCustomChapters((prev) =>
                        on
                          ? prev.length > 1
                            ? prev.filter((x) => x !== ch.id)
                            : prev
                          : [...prev, ch.id],
                      )
                    }
                  >
                    模块 {ch.num} · {ch.title}
                  </button>
                );
              })}
            </ScrollStrip>

            <div className="custom-quiz-controls">
              <ToggleSwitch
                checked={customOnlyObj}
                onChange={setCustomOnlyObj}
                label="仅抽自动判分客观题"
              />
              <ToggleSwitch
                checked={customShuffle}
                onChange={setCustomShuffle}
                label="强制跨模块交错排布"
              />
              <div className="btn-group">
                <span className="section-hint">题量：</span>
                {[12, 18, 30, 50, 0].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    className={customCount === cnt ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                    onClick={() => setCustomCount(cnt)}
                  >
                    {cnt === 0 ? '全部' : `${cnt} 题`}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </>
      )}

      {/* Exhaustive Local Textbook Exercise Bank */}
      {bankTab === 'exercises' && (
        <Suspense fallback={<SkeletonCards count={3} label="正在打开教材课后习题库…" />}>
          <TextbookExerciseBank
            chapters={chapters}
            onOpenPdf={onOpenPdf}
            onLoadedCount={setTbExerciseCount}
          />
        </Suspense>
      )}

      {/* Exam Mode Countdown Timer Bar */}
      {bankTab !== 'browse' && bankTab !== 'exercises' && quizRuleMode === 'exam' && (
        <div className="exam-timer-bar" role="region" aria-label="整卷模考计时器">
          <div className="exam-timer-bar__left">
            <Timer size={16} aria-hidden="true" />
            <strong>整卷模考倒计时</strong>
            <span
              className={
                timerRemainingSec <= 300
                  ? 'exam-timer-readout exam-timer-readout--warn num'
                  : 'exam-timer-readout num'
              }
            >
              {formatCountdown(timerRemainingSec)}
            </span>
          </div>
          <div className="btn-group">
            <select
              className="select-input"
              aria-label="选择模考时长"
              value={timerDurationMin}
              disabled={timerRunning}
              onChange={(e) => {
                const mins = Number(e.target.value);
                setTimerDurationMin(mins);
                setTimerRemainingSec(mins * 60);
              }}
            >
              {[30, 60, 90, 120].map((m) => (
                <option key={m} value={m}>
                  {m} 分钟
                </option>
              ))}
            </select>
            <button
              type="button"
              className={timerRunning ? 'btn btn--secondary btn--sm' : 'btn btn--primary btn--sm'}
              onClick={() => setTimerRunning((r) => !r)}
            >
              {timerRunning ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
              <span>{timerRunning ? '暂停' : '开始计时'}</span>
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                setTimerRunning(false);
                setTimerRemainingSec(timerDurationMin * 60);
              }}
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>重置</span>
            </button>
          </div>
        </div>
      )}

      {/* Submission Result Banner */}
      {lastSubmission && bankTab !== 'browse' && bankTab !== 'exercises' && (
        <section className="role-card role-card--answer submission-banner" aria-label="本轮交卷成绩单">
          <div className="submission-banner__top">
            <div className="submission-banner__title">
              <Award size={18} aria-hidden="true" />
              <strong>
                {lastSubmission.paperTitle} · 第 {lastSubmission.round} 轮成绩单
              </strong>
            </div>
            <div className="badge-row">
              <span
                className={
                  lastSubmission.accuracyPct >= 85
                    ? 'badge badge--success num'
                    : lastSubmission.accuracyPct >= 60
                      ? 'badge badge--accent num'
                      : 'badge badge--error num'
                }
              >
                正确率 {lastSubmission.accuracyPct}%（{lastSubmission.objectiveCorrect} /{' '}
                {lastSubmission.objectiveTotal} 客观题）
              </span>
              {lastSubmissionElapsedSec !== null && (
                <span className="badge num">
                  <Clock size={12} aria-hidden="true" />
                  用时 {formatCountdown(lastSubmissionElapsedSec)}（均题{' '}
                  {Math.max(1, Math.round(lastSubmissionElapsedSec / Math.max(1, lastSubmission.totalQuestions)))}s）
                </span>
              )}
            </div>
          </div>
          <div className="btn-group">
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => {
                onStartNewRound(
                  activeDeckInfo.deckId,
                  activeQuestions.map((q) => q.dedupeKey),
                );
                setLastSubmission(null);
                setShowAnswerMap({});
                setCurIndex(0);
              }}
            >
              <Play size={14} aria-hidden="true" />
              <span>开第 {currentRound + 1} 轮再刷一遍</span>
            </button>
            {lastSubmission.wrongQuestionIds.length > 0 && (
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() =>
                  handleDrillWrongIds(
                    lastSubmission.wrongQuestionIds,
                    `消灭本轮错题（${lastSubmission.wrongQuestionIds.length} 题）`,
                  )
                }
              >
                重刷本轮 {lastSubmission.wrongQuestionIds.length} 道错题
              </button>
            )}
          </div>
        </section>
      )}

      {/* Interactive Quiz Workbench */}
      {((bankTab !== 'browse' && bankTab !== 'exercises') || Boolean(singleDrillQuestion)) && (
        <>
          {activeQuestions.length === 0 ? (
            <EmptyState
              icon={bankTab === 'wrong' ? <CheckCircle2 size={24} /> : <Layers size={24} />}
              title={
                bankTab === 'custom'
                  ? '还未生成本轮冲刺卷'
                  : bankTab === 'srs'
                    ? '今日待复习错题已全部清空'
                    : bankTab === 'wrong'
                      ? '太棒了，错题本目前为空'
                      : bankTab === 'bookmark'
                        ? '收藏夹暂无题目'
                        : '当前筛选下暂无题目'
              }
              description={
                bankTab === 'custom'
                  ? '选择章节与题量后，一键抽取一套可自动计分的随机冲刺卷。'
                  : bankTab === 'srs'
                    ? srsScheduledCount > 0
                      ? `当前有 ${srsScheduledCount} 道错题已按 1 / 3 / 7 天遗忘曲线排期，到期后会自动提醒。`
                      : '刷题答错的题目会自动进入 1 / 3 / 7 天间隔复习队列。'
                    : bankTab === 'wrong'
                      ? '去套卷或自由组卷中挑战一轮，答错的题目会自动归集到这里。'
                      : '可关闭「仅看可自动判分客观题」或切换其他套卷。'
              }
              action={
                bankTab === 'custom' ? (
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={handleGenerateCustomQuiz}
                  >
                    <Shuffle size={14} aria-hidden="true" />
                    <span>快速生成 20 题全书随机客观卷</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => {
                      setBankTab('paper');
                      setOnlyObjective(false);
                    }}
                  >
                    返回套卷刷题
                  </button>
                )
              }
            />
          ) : (
            <div className="quiz-layout" ref={quizMainTopRef}>
              {activeMethodId && coreMethodsData ? (
                <section className="quiz-main" aria-label={coreMethodsData.title}>
                  <Suspense fallback={<SkeletonCards count={2} label="正在载入核心方法专题与本地教材索引…" />}>
                    <CoreMethodsPanel
                      dataset={coreMethodsData}
                      activeMethodId={activeMethodId}
                      onSelectMethod={(id) => openCoreMethod(id)}
                      onReturnToQuestion={() => setActiveMethodId(null)}
                      currentQuestionLabel={`${activeDeckInfo.title.slice(0, 18)} · 第 ${safeIndex + 1} 题`}
                      onJumpAnchorQuestion={
                        coreMethodsData.anchorPaperId != null
                          ? () => jumpToAnchorQuestion()
                          : undefined
                      }
                      isOnAnchorQuestion={Boolean(
                        coreMethodsData.anchorQuestionId &&
                          currentQ?.id === coreMethodsData.anchorQuestionId,
                      )}
                      onOpenPdf={onOpenPdf}
                      onOpenExerciseBank={() => {
                        setActiveMethodId(null);
                        setBankTab('exercises');
                      }}
                    />
                  </Suspense>
                </section>
              ) : currentQ ? (
                <section className="quiz-main" aria-label="当前刷题作答区">
                  {/* Single-Question Focused Drill Return Bar */}
                  {singleDrillQuestion && (
                    <div className="reinforce-banner" role="status">
                      <div className="reinforce-banner__main">
                        <span className="badge badge--ink">单题精刷模式</span>
                        <span>当前正在精刷来自全库检索的题目 [{singleDrillQuestion.id}]</span>
                      </div>
                      <button
                        type="button"
                        className="btn btn--secondary btn--xs"
                        onClick={() => {
                          setSingleDrillId(null);
                          setBankTab('browse');
                        }}
                      >
                        <ArrowLeft size={13} aria-hidden="true" />
                        <span>返回全库检索</span>
                      </button>
                    </div>
                  )}

                  {/* Dynamic Mistake Reinforcement Banner (cn-exam-studio pattern) */}
                  {!singleDrillQuestion && reinforceQueue.length > 0 && (
                    <div className="reinforce-banner" role="status">
                      <div className="reinforce-banner__main">
                        <span className="badge badge--ink">
                          <Sparkles size={11} aria-hidden="true" />
                          错题强化已激活（动态交错巩固）
                        </span>
                        <span className="reinforce-banner__text">
                          {lastReinforceMsg ??
                            `末尾已追加 ${reinforceQueue.length} 道错题重练与关联变式题`}
                        </span>
                      </div>
                      <div className="btn-group">
                        <button
                          type="button"
                          className="btn btn--secondary btn--xs"
                          onClick={() => {
                            setCurIndex(baseQuestions.length);
                            setActiveMethodId(null);
                          }}
                        >
                          跳至强化区
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--xs"
                          onClick={() => {
                            setReinforceQueue([]);
                            setLastReinforceMsg(null);
                            if (safeIndex >= baseQuestions.length) {
                              setCurIndex(Math.max(0, baseQuestions.length - 1));
                            }
                          }}
                        >
                          清空追加
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Question Meta Header */}
                  <header className="quiz-card-head">
                    <div className="badge-row">
                      <span className="badge badge--accent">
                        {singleDrillQuestion ? '单题精刷' : activeDeckInfo.title}
                      </span>
                      {currentReinforceEntry && (
                        <span className="badge badge--warning">
                          强化队列 · {currentReinforceEntry.tag}（{currentReinforceEntry.reason}）
                        </span>
                      )}
                      <span className="badge num">第 {currentRound} 轮</span>
                      <span className="badge">{currentQ.type}</span>
                      <span className="badge num">{currentQ.score}</span>
                      {currentQ.sourceLabel && <span className="badge">{currentQ.sourceLabel}</span>}
                      {formatSrsStatus(srsState[currentQ.dedupeKey]) && (
                        <span className="badge badge--warning num">
                          <Clock size={11} aria-hidden="true" />
                          {formatSrsStatus(srsState[currentQ.dedupeKey])}
                        </span>
                      )}
                    </div>
                    <div className="btn-group">
                      <button
                        type="button"
                        className={
                          practiceState.bookmarkedKeys[currentQ.dedupeKey]
                            ? 'icon-btn icon-btn--active'
                            : 'icon-btn'
                        }
                        aria-pressed={Boolean(practiceState.bookmarkedKeys[currentQ.dedupeKey])}
                        aria-label={
                          practiceState.bookmarkedKeys[currentQ.dedupeKey] ? '取消收藏本题' : '收藏本题'
                        }
                        title={
                          practiceState.bookmarkedKeys[currentQ.dedupeKey] ? '已收藏（点击取消）' : '收藏本题'
                        }
                        onClick={() => onToggleBookmark(currentQ.dedupeKey)}
                      >
                        <Star
                          size={17}
                          fill={
                            practiceState.bookmarkedKeys[currentQ.dedupeKey] ? 'currentColor' : 'none'
                          }
                          aria-hidden="true"
                        />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label="重做本题并重新乱序选项"
                        title="重做本题（重新乱序选项）"
                        onClick={() => {
                          onResetQuestionRound(currentQ.dedupeKey);
                          setRetryNonceMap((prev) => ({
                            ...prev,
                            [currentQ.dedupeKey]: (prev[currentQ.dedupeKey] ?? 0) + 1,
                          }));
                          setShowAnswerMap((m) => ({ ...m, [currentQ.dedupeKey]: false }));
                        }}
                      >
                        <RotateCcw size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </header>

                  {/* Original Stem Card */}
                  <div className="role-card role-card--question">
                    <div className="role-card__meta">
                      <div className="badge-row">
                        <span className="badge badge--ink">
                          原题 · 第 {safeIndex + 1} / {activeQuestions.length} 题
                        </span>
                        {currentShuffled?.isShuffled && (
                          <span className="badge">
                            <Shuffle size={12} aria-hidden="true" />
                            选项已自动乱序
                          </span>
                        )}
                      </div>
                      <span className="kbd-tip">快捷键：A–D / 1–4 作答 · ← / → 切题</span>
                    </div>
                    <RichExamContent markdown={currentQ.stemMarkdown} />

                    {/* Inline Embedded Cross-Referenced Problem / Formula Context (v24) */}
                    {currentQ.crossRefs && currentQ.crossRefs.length > 0 && (
                      <div className="crossref-embed-box" role="region" aria-label="题面引用关联内容补全">
                        <div className="crossref-embed-box__head">
                          <div className="crossref-embed-box__title">
                            <Link2 size={14} aria-hidden="true" />
                            <strong>题面引用内容补全（{currentQ.crossRefs.length} 处）</strong>
                            <span className="crossref-embed-box__sub">
                              本题引用了其它题目/原书公式，已自动补全在题面内
                            </span>
                          </div>
                        </div>
                        <div className="crossref-embed-list">
                          {currentQ.crossRefs.map((ref, idx) => (
                            <div key={`${ref.label}-${idx}`} className="crossref-item">
                              <div className="crossref-item__bar">
                                <div className="crossref-item__toggle crossref-item__toggle--static">
                                  <span className="badge badge--warning badge--xs">题面引用</span>
                                  <strong className="crossref-item__label">{ref.label}</strong>
                                  <span className="badge badge--xs num">原件 P.{ref.page}</span>
                                </div>
                                <div className="btn-group">
                                  {ref.targetQuestionId && (
                                    <button
                                      type="button"
                                      className="btn btn--ghost btn--xs"
                                      onClick={() => {
                                        setSingleDrillId(ref.targetQuestionId!);
                                        setCurIndex(0);
                                        setActiveMethodId(null);
                                        window.scrollTo({ top: 0, behavior: 'smooth' });
                                      }}
                                    >
                                      <span>直达引用原题</span>
                                      <ArrowUpRight size={12} aria-hidden="true" />
                                    </button>
                                  )}
                                  {(ref.pdfPath || currentQ.sourcePdf?.pdfUrl) && (
                                    <button
                                      type="button"
                                      className="btn btn--secondary btn--xs"
                                      onClick={() =>
                                        onOpenPdf({
                                          kind: 'pdf',
                                          pdfUrl: ref.pdfPath ?? currentQ.sourcePdf!.pdfUrl,
                                          title: ref.label,
                                          subtitle: `${currentQ.sourceLabel ?? currentQ.id} 题面引用`,
                                          pageNum: ref.page,
                                          totalPages: currentQ.sourcePdf?.totalPages,
                                        })
                                      }
                                    >
                                      <FileText size={12} aria-hidden="true" />
                                      <span>原卷 P.{ref.page}</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                              {ref.excerpt && (
                                <div className="crossref-item__excerpt">
                                  <RichExamContent markdown={ref.excerpt} />
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Errata Callout */}
                  {currentQ.errata && (
                    <div className="callout callout--warning">
                      <AlertTriangle size={16} className="callout__icon" aria-hidden="true" />
                      <div className="callout__body">
                        <strong>{currentQ.errata.tag}：</strong>
                        <RichInline text={currentQ.errata.note} />
                      </div>
                    </div>
                  )}

                  {/* Pre-Solve Method Identification Prompt (Interleaving Skill Builder) */}
                  {bankTab === 'custom' && (
                    <div className="method-precheck" role="region" aria-label="动笔前先判核心方法">
                      <span className="method-precheck__title">
                        <HelpCircle size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: '4px' }} aria-hidden="true" />
                        先判方法（交错训练核心）：本题应归入哪一模块切入？
                      </span>
                      <div className="btn-group" style={{ flexWrap: 'wrap' }}>
                        {chapters.map((ch) => {
                          const pickedCh = methodPickMap[currentQ.dedupeKey];
                          const isChosen = pickedCh === ch.id;
                          const isActual = ch.id === currentQ.chapterId;
                          return (
                            <button
                              key={ch.id}
                              type="button"
                              className={
                                pickedCh
                                  ? isActual
                                    ? 'chip chip--active chip--sm'
                                    : 'chip chip--sm'
                                  : 'chip chip--sm'
                              }
                              onClick={() =>
                                setMethodPickMap((m) => ({ ...m, [currentQ.dedupeKey]: ch.id }))
                              }
                            >
                              模块 {ch.num} · {ch.title.split('（')[0]}
                              {pickedCh && isActual ? ' ✓' : ''}
                              {pickedCh && isChosen && !isActual ? ' ✕' : ''}
                            </button>
                          );
                        })}
                      </div>
                      {methodPickMap[currentQ.dedupeKey] && (
                        <span style={{ fontSize: '12px', color: 'var(--color-text-2)' }}>
                          {methodPickMap[currentQ.dedupeKey] === currentQ.chapterId
                            ? '✓ 方法判别准确！现在选择把握度并作答。'
                            : `参考归类：模块 ${chapters.find((c) => c.id === currentQ.chapterId)?.num ?? ''} · ${chapters.find((c) => c.id === currentQ.chapterId)?.title ?? currentQ.chapterId}`}
                        </span>
                      )}
                    </div>
                  )}

                  {/* 3-Level Confidence Picker (Before Grading) */}
                  {(() => {
                    const curConf = confidenceMap[currentQ.dedupeKey] ?? 'unsure';
                    return (
                      <div className="confidence-row" role="group" aria-label="作答把握度评分">
                        <span className="confidence-row__label">答题前标定把握度：</span>
                        {(['guess', 'unsure', 'sure'] as ConfidenceLevel[]).map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            className={curConf === lvl ? 'confidence-pill confidence-pill--active' : 'confidence-pill'}
                            aria-pressed={curConf === lvl}
                            title={CONFIDENCE_META[lvl].desc}
                            onClick={() =>
                              setConfidenceMap((m) => ({ ...m, [currentQ.dedupeKey]: lvl }))
                            }
                          >
                            {CONFIDENCE_META[lvl].label}
                          </button>
                        ))}
                        <span style={{ fontSize: '11px', color: 'var(--color-text-3)' }}>
                          {CONFIDENCE_META[curConf].desc}
                        </span>
                      </div>
                    );
                  })()}

                  {/* Selectable Option Cards (auto-shuffled per round/retry & locked once graded) */}
                  {currentQ.options.length > 0 && currentShuffled && (() => {
                    const isMulti = currentQ.type === '多选题';
                    const sel = practiceState.selectedOptions[currentQ.dedupeKey] ?? [];
                    const submitted = Boolean(practiceState.submittedKeys[currentQ.dedupeKey]);
                    const gradeNow = getGradeResult(currentQ, practiceState);
                    const curConf = confidenceMap[currentQ.dedupeKey] ?? 'unsure';
                    const showGraded =
                      submitted ||
                      Boolean(showAnswerMap[currentQ.dedupeKey]);
                    const selDisplayLabels = sel
                      .map((k) => currentShuffled.origToDisplay[k] ?? k)
                      .sort();
                    const answerDisplayLabels = (currentQ.answerKeys ?? [])
                      .map((k) => currentShuffled.origToDisplay[k] ?? k)
                      .sort();

                    return (
                      <div className="option-list" role="group" aria-label="题目选项">
                        {currentShuffled.entries.map(({ item: opt, originalKey, displayKey }) => {
                          const picked = sel.includes(originalKey);
                          const isKey = currentQ.answerKeys?.includes(originalKey) ?? false;
                          let cls = 'option-card';
                          if (submitted) cls += ' option-card--locked';
                          if (showGraded && isKey) cls += ' option-card--correct';
                          else if (showGraded && picked && !isKey) cls += ' option-card--wrong';
                          else if (picked) cls += ' option-card--selected';

                          return (
                            <button
                              key={`${originalKey}-${displayKey}`}
                              type="button"
                              className={cls}
                              disabled={submitted}
                              aria-pressed={picked}
                              onClick={() => {
                                if (!isMulti && quizRuleMode === 'instant' && currentQ.answerKeys?.length) {
                                  const isOk =
                                    currentQ.answerKeys.length === 1 &&
                                    currentQ.answerKeys[0] === originalKey;
                                  if (!isOk) triggerReinforceFor(currentQ);
                                  setConfidenceLog(
                                    appendConfidenceLog({
                                      key: currentQ.dedupeKey,
                                      ts: Date.now(),
                                      isCorrect: isOk,
                                      confidence: curConf,
                                    }),
                                  );
                                }
                                onRecordOptionSelect(
                                  currentQ.dedupeKey,
                                  originalKey,
                                  isMulti,
                                  quizRuleMode === 'instant',
                                  currentQ.answerKeys,
                                  currentRound,
                                  curConf,
                                );
                              }}
                            >
                              <span className="option-card__bubble">{displayKey}</span>
                              <span className="option-card__text">
                                <RichInline text={opt.text} />
                              </span>
                              {showGraded && isKey && (
                                <span className="option-card__status option-card__status--ok">
                                  <CheckCircle2 size={18} aria-hidden="true" />
                                  <span className="visually-hidden">正确答案</span>
                                </span>
                              )}
                              {showGraded && picked && !isKey && (
                                <span className="option-card__status option-card__status--err">
                                  <XCircle size={18} aria-hidden="true" />
                                  <span className="visually-hidden">错误选项</span>
                                </span>
                              )}
                            </button>
                          );
                        })}

                        {submitted && gradeNow === 'wrong' && curConf === 'sure' && (
                          <div className="high-conf-alert" role="alert">
                            <span>
                              <strong>高自信误判预警（Hypercorrection）：</strong>
                              你标了「确定」但答错了！系统已将本题列入 <strong>8 小时加急复习</strong>，建议立即打开下方交互实验修正物理直觉。
                            </span>
                            {currentQ.diagramType && (
                              <button
                                type="button"
                                className="btn btn--primary btn--xs"
                                onClick={() =>
                                  setOpenLabMap((m) => ({ ...m, [currentQ.dedupeKey]: true }))
                                }
                              >
                                <FlaskConical size={13} aria-hidden="true" />
                                <span>立即打开配套交互实验</span>
                              </button>
                            )}
                          </div>
                        )}

                        {submitted && (
                          <div className="option-lock-bar" role="status">
                            <span
                              className={
                                gradeNow === 'correct'
                                  ? 'badge badge--success'
                                  : gradeNow === 'wrong'
                                    ? 'badge badge--error'
                                    : 'badge'
                              }
                            >
                              {gradeNow === 'correct'
                                ? `本轮已判对锁定（选 ${selDisplayLabels.join('')} · 把握度：${CONFIDENCE_META[curConf].label}${curConf === 'guess' ? ' · 明日回访巩固' : ''}）`
                                : gradeNow === 'wrong'
                                  ? `本轮已判错锁定（选 ${selDisplayLabels.join('')} · 正确 ${answerDisplayLabels.join('')} · ${curConf === 'sure' ? '8h 加急复习' : '已入错题本'}）`
                                  : '本题本轮已提交锁定'}
                            </span>
                            <button
                              type="button"
                              className="btn btn--ghost btn--xs"
                              onClick={() => {
                                onResetQuestionRound(currentQ.dedupeKey);
                                setRetryNonceMap((prev) => ({
                                  ...prev,
                                  [currentQ.dedupeKey]: (prev[currentQ.dedupeKey] ?? 0) + 1,
                                }));
                                setShowAnswerMap((m) => ({ ...m, [currentQ.dedupeKey]: false }));
                              }}
                            >
                              <RotateCcw size={13} aria-hidden="true" />
                              <span>重做本题（重新乱序）</span>
                            </button>
                          </div>
                        )}

                        {isMulti && !submitted && quizRuleMode === 'instant' && (
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            style={{ alignSelf: 'flex-start' }}
                            disabled={sel.length === 0}
                            onClick={() => {
                              if (currentQ.answerKeys?.length) {
                                const isOk = isExactMatch(sel, currentQ.answerKeys);
                                if (!isOk) triggerReinforceFor(currentQ);
                                setConfidenceLog(
                                  appendConfidenceLog({
                                    key: currentQ.dedupeKey,
                                    ts: Date.now(),
                                    isCorrect: isOk,
                                    confidence: curConf,
                                  }),
                                );
                              }
                              onSubmitMultiOption(
                                currentQ.dedupeKey,
                                currentQ.answerKeys,
                                currentRound,
                                curConf,
                              );
                            }}
                          >
                            提交多选答案（已选：{selDisplayLabels.join('') || '无'}）
                          </button>
                        )}
                      </div>
                    );
                  })()}

                  {/* Subjective / Fill-in-the-blank Input + Lazy Local MathLive Symbolic Checker */}
                  {currentQ.options.length === 0 && (() => {
                    const curConf = confidenceMap[currentQ.dedupeKey] ?? 'unsure';
                    const targetFormula = extractExpectedFormula(currentQ.answerMarkdown);
                    const isSymOpen = Boolean(symbolicOpenMap[currentQ.dedupeKey]);
                    return (
                      <div className="practice-draft-wrap">
                        <textarea
                          className="textarea"
                          rows={3}
                          placeholder="可先写下你的推导步骤或最终表达式，也可开启下方「公式键盘 / 符号判等」进行离线符号等价验算…"
                          value={practiceState.selfNotes[currentQ.dedupeKey] ?? ''}
                          onChange={(e) => onUpdateSelfNote(currentQ.dedupeKey, e.target.value)}
                        />
                        <div className="practice-draft-actions">
                          <div className="btn-group">
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              onClick={() =>
                                setShowAnswerMap((m) => ({
                                  ...m,
                                  [currentQ.dedupeKey]: !m[currentQ.dedupeKey],
                                }))
                              }
                            >
                              <Eye size={14} aria-hidden="true" />
                              <span>
                                {showAnswerMap[currentQ.dedupeKey] ? '隐藏标准答案' : '查看标准答案与解析'}
                              </span>
                            </button>
                            <button
                              type="button"
                              className={isSymOpen ? 'btn btn--secondary btn--sm' : 'btn btn--ghost btn--sm'}
                              aria-pressed={isSymOpen}
                              onClick={() =>
                                setSymbolicOpenMap((m) => ({
                                  ...m,
                                  [currentQ.dedupeKey]: !m[currentQ.dedupeKey],
                                }))
                              }
                            >
                              <Calculator size={14} aria-hidden="true" />
                              <span>{isSymOpen ? '收起公式键盘' : '公式键盘 / 符号判等'}</span>
                            </button>
                          </div>
                          <div className="btn-group">
                            {(['mastered', 'fuzzy', 'missed'] as SelfRating[]).map((r) => (
                              <button
                                key={r}
                                type="button"
                                className={
                                  practiceState.selfRatings[currentQ.dedupeKey] === r
                                    ? 'chip chip--active chip--sm'
                                    : 'chip chip--sm'
                                }
                                onClick={() => {
                                  if (r === 'missed') {
                                    triggerReinforceFor(currentQ);
                                  }
                                  if (r === 'mastered' || r === 'missed') {
                                    setConfidenceLog(
                                      appendConfidenceLog({
                                        key: currentQ.dedupeKey,
                                        ts: Date.now(),
                                        isCorrect: r === 'mastered',
                                        confidence: curConf,
                                      }),
                                    );
                                  }
                                  onRecordSubjective(
                                    currentQ.dedupeKey,
                                    r,
                                    quizRuleMode,
                                    currentRound,
                                    curConf,
                                  );
                                }}
                              >
                                {RATING_LABELS[r]}
                              </button>
                            ))}
                          </div>
                        </div>

                        {isSymOpen && (
                          <Suspense
                            fallback={
                              <div className="symbolic-box__loading">
                                正在按需载入本地 MathLive 公式键盘与 Compute Engine…
                              </div>
                            }
                          >
                            <SymbolicMathInput
                              expectedLatex={targetFormula}
                              expectedHint={
                                targetFormula
                                  ? '输入最终解析式等号右侧后点击「符号等价验算」'
                                  : '支持本地 LaTeX 公式输入与草稿整理'
                              }
                              onGraded={(ok) => {
                                setConfidenceLog(
                                  appendConfidenceLog({
                                    key: currentQ.dedupeKey,
                                    ts: Date.now(),
                                    isCorrect: ok,
                                    confidence: curConf,
                                  }),
                                );
                              }}
                            />
                          </Suspense>
                        )}
                      </div>
                    );
                  })()}

                  {/* Collapsible Matching Interactive Physics Lab */}
                  {currentQ.diagramType && LAB_META_BY_ID[currentQ.diagramType] && (
                    <div>
                      <div className="lab-inline-toggle">
                        <span>
                          <FlaskConical size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: '5px' }} aria-hidden="true" />
                          <strong>配套交互物理实验：</strong>
                          <RichInline text={LAB_META_BY_ID[currentQ.diagramType].title} />
                        </span>
                        <button
                          type="button"
                          className={
                            openLabMap[currentQ.dedupeKey]
                              ? 'btn btn--secondary btn--xs'
                              : 'btn btn--primary btn--xs'
                          }
                          aria-expanded={Boolean(openLabMap[currentQ.dedupeKey])}
                          onClick={() =>
                            setOpenLabMap((m) => ({
                              ...m,
                              [currentQ.dedupeKey]: !m[currentQ.dedupeKey],
                            }))
                          }
                        >
                          {openLabMap[currentQ.dedupeKey] ? '收起交互实验' : '展开预测与拖拽实验'}
                        </button>
                      </div>
                      {openLabMap[currentQ.dedupeKey] && (
                        <DiagramRenderer
                          type={currentQ.diagramType}
                          onJumpToExam={onJumpToDeepProblem}
                        />
                      )}
                    </div>
                  )}

                  {/* Peek Answer Ghost Button */}
                  {currentQ.options.length > 0 &&
                    !practiceState.submittedKeys[currentQ.dedupeKey] &&
                    !showAnswerMap[currentQ.dedupeKey] && (
                      <div>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() =>
                            setShowAnswerMap((m) => ({ ...m, [currentQ.dedupeKey]: true }))
                          }
                        >
                          <Eye size={14} aria-hidden="true" />
                          <span>提前偷看解析</span>
                        </button>
                      </div>
                    )}

                  {/* Revealed Answer & Explanation */}
                  {(Boolean(showAnswerMap[currentQ.dedupeKey]) ||
                    (currentQ.options.length > 0 &&
                      Boolean(practiceState.submittedKeys[currentQ.dedupeKey]))) && (() => {
                    const isOfficial = /官方|参考答案|评分标准|Official Solution/i.test(currentQ.answerMarkdown);
                    return (
                      <div
                        className={
                          isOfficial ? 'role-card role-card--answer' : 'role-card role-card--guide'
                        }
                      >
                        <div className="role-card__meta">
                          <span className={isOfficial ? 'badge badge--success' : 'badge badge--accent'}>
                            {isOfficial ? '官方参考解答与解析' : '参考解析与思路提示'}
                          </span>
                          {currentShuffled?.isShuffled && currentQ.answerKeys && currentQ.answerKeys.length > 0 && (
                            <span className="badge badge--success num">
                              本轮对应正确选项：
                              {currentQ.answerKeys
                                .map((k) => currentShuffled.origToDisplay[k] ?? k)
                                .sort()
                                .join('')}
                              （原卷 {currentQ.answerKeys.join('')}）
                            </span>
                          )}
                        </div>
                        <RichExamContent markdown={currentQ.answerMarkdown} />
                        {(currentQ.verbatimFolios?.length ?? 0) > 0 && (() => {
                          const syncedCount = currentQ.verbatimFolios!.filter((vf) =>
                            vf.anchorKey && userState
                              ? Boolean(userState.checkedIds[vf.anchorKey])
                              : Boolean(folioNotes.checked[vf.id]),
                          ).length;
                          return (
                          <div className="solution-folio-section" aria-label="解析对应教材原文高亮与书旁批注">
                            <div className="solution-folio-section__head">
                              <BookOpen size={14} aria-hidden="true" />
                              <span>
                                解析对应教材原文高亮 · 建议写在该段书旁 · 已勾书 {syncedCount}/
                                {currentQ.verbatimFolios!.length}（勾选与个人笔记与「考点精读 / 我的旁批注本」实时同步）
                              </span>
                            </div>
                            <div className="folio-stack">
                              {currentQ.verbatimFolios!.map((vf, vIdx) => {
                                const endPg = vf.endPageNum >= vf.pageNum ? vf.endPageNum : vf.pageNum;
                                const isRangeRead = Boolean(
                                  readRefKeys[makeRefReadKey(vf.pdfUrl, vf.pageNum, endPg)],
                                );
                                const useSynced = Boolean(
                                  vf.anchorKey && userState && onToggleAnchorChecked && onUpdateAnchorNote,
                                );
                                const isChecked = useSynced
                                  ? Boolean(userState!.checkedIds[vf.anchorKey!])
                                  : Boolean(folioNotes.checked[vf.id]);
                                const customNote = useSynced
                                  ? userState!.customNotes[vf.anchorKey!] ?? ''
                                  : folioNotes.notes[vf.id] ?? '';
                                const hasNextQ = curIndex + 1 < activeQuestions.length;
                                const nextFolio = currentQ.verbatimFolios![vIdx + 1];
                                return (
                                  <TextbookFolioCard
                                    key={vf.id}
                                    folioId={vf.id}
                                    pageBadge={vf.pageLabel}
                                    starBadge={vf.badgeText || '★ 必背核心'}
                                    isRangeRead={isRangeRead}
                                    excerpt={vf.excerpt}
                                    highlight={vf.highlight}
                                    locatorLabel={`${vf.bookTitle} · ${vf.section} · ${vf.pageLabel}`}
                                    marginNote={vf.marginNote}
                                    isChecked={isChecked}
                                    customNote={customNote}
                                    isSaved={savedFolioId === vf.id || customNote.trim().length > 0}
                                    onToggleChecked={() => {
                                      if (useSynced) onToggleAnchorChecked!(vf.anchorKey!);
                                      else setFolioNotes(toggleFolioChecked(vf.id));
                                    }}
                                    onUpdateNote={(val) => {
                                      if (useSynced) onUpdateAnchorNote!(vf.anchorKey!, val);
                                      else setFolioNotes(updateFolioNote(vf.id, val));
                                      setSavedFolioId(vf.id);
                                    }}
                                    onOpenPdf={
                                      vf.pdfUrl
                                        ? () =>
                                            onOpenPdf({
                                              kind: 'pdf',
                                              pdfUrl: vf.pdfUrl,
                                              title: vf.bookTitle,
                                              subtitle: `${vf.section} · 推荐 ${formatPageRange(vf.pageNum, endPg)}`,
                                              pageNum: vf.pageNum,
                                              sectionStartPage: vf.pageNum,
                                              endPageNum: endPg,
                                              totalPages: vf.totalPages,
                                              downloadUrl: vf.pdfUrl,
                                              downloadName: vf.docFile,
                                            })
                                        : undefined
                                    }
                                    onOpenContext={
                                      vf.corpusId
                                        ? () => onOpenContext(vf.corpusId!, vf.highlight)
                                        : undefined
                                    }
                                    onCheckAndNext={
                                      nextFolio || hasNextQ
                                        ? () => {
                                            if (useSynced) {
                                              if (!isChecked) onToggleAnchorChecked!(vf.anchorKey!);
                                            } else {
                                              setFolioNotes(markFolioChecked(vf.id));
                                            }
                                            if (nextFolio) {
                                              document
                                                .getElementById(`folio-${nextFolio.id}`)
                                                ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                            } else if (hasNextQ) {
                                              setCurIndex((i) => Math.min(activeQuestions.length - 1, i + 1));
                                              quizMainTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                            }
                                          }
                                        : undefined
                                    }
                                    nextLabel={nextFolio ? '勾完跳下一处' : '勾完跳下一题'}
                                  />
                                );
                              })}
                            </div>
                          </div>
                          );
                        })()}
                      </div>
                    );
                  })()}

                  {/* Curated Core Textbook Direct Page-Jump Strip */}
                  {(currentQ.textbookRefs?.length ?? 0) > 0 && (
                    <div className="textbook-ref-strip" aria-label="本题对应核心教材与精准起止页码">
                      <div className="textbook-ref-strip__head">
                        <BookOpen size={14} aria-hidden="true" />
                        <span>对应核心教材精读</span>
                        <span className="textbook-ref-strip__hint">· 标注起止页码，读完该区间自动提示</span>
                      </div>
                      <div className="textbook-ref-strip__list">
                        {currentQ.textbookRefs!.map((ref, idx) => {
                          const endPg = ref.endPageNum && ref.endPageNum >= ref.pageNum ? ref.endPageNum : ref.pageNum;
                          const span = endPg - ref.pageNum + 1;
                          const isRead = Boolean(readRefKeys[makeRefReadKey(ref.pdfUrl, ref.pageNum, endPg)]);
                          return (
                            <button
                              key={`${ref.pdfUrl}-${ref.pageNum}-${idx}`}
                              type="button"
                              className={isRead ? 'textbook-ref-btn textbook-ref-btn--read' : 'textbook-ref-btn'}
                              title={`打开 ${ref.bookTitle}（${ref.topic}），精读第 ${ref.pageNum}–${endPg} 页（共 ${span} 页），读到第 ${endPg} 页自动提示完成`}
                              onClick={() =>
                                onOpenPdf({
                                  kind: 'pdf',
                                  pdfUrl: ref.pdfUrl,
                                  title: ref.bookTitle,
                                  subtitle: `${ref.topic} · 推荐 ${formatPageRange(ref.pageNum, endPg)}`,
                                  pageNum: ref.pageNum,
                                  sectionStartPage: ref.pageNum,
                                  endPageNum: endPg,
                                  totalPages: ref.totalPages,
                                  downloadUrl: ref.pdfUrl,
                                  downloadName: ref.docFile,
                                })
                              }
                            >
                              <span className="textbook-ref-btn__book">{ref.bookTitle}</span>
                              <span className="textbook-ref-btn__topic">
                                <RichInline text={ref.topic} />
                              </span>
                              <span className="textbook-ref-btn__page num">
                                {formatPageRange(ref.pageNum, endPg)}
                                <span className="textbook-ref-btn__tot">/{ref.totalPages}</span>
                                {isRead && <span className="textbook-ref-btn__done">✓ 已读</span>}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Source Chips, Deep Walkthrough Link & AI Tutor Prompt Copier */}
                  <div className="source-chip-row">
                    <span className="source-chip-row__label">溯源：</span>
                    {currentQ.sourcePdf && (
                      <button
                        type="button"
                        className="source-chip source-chip--muted"
                        onClick={() =>
                          onOpenPdf({
                            kind: 'pdf',
                            pdfUrl: currentQ.sourcePdf!.pdfUrl,
                            title: currentQ.sourceLabel ?? currentQ.sourcePdf!.docFile,
                            subtitle: currentQ.sourcePdf!.docFile,
                            pageNum: currentQ.sourcePdf!.pageNum,
                            totalPages: currentQ.sourcePdf!.totalPages,
                          })
                        }
                      >
                        <FileText size={13} aria-hidden="true" />
                        <span>原卷 PDF P{currentQ.sourcePdf.pageNum}</span>
                      </button>
                    )}
                    {currentQ.pptAnchors?.slice(0, 1).map((pa) => (
                      <button
                        key={pa.pptId}
                        type="button"
                        className="source-chip"
                        onClick={() => onOpenPptRef(pa.docFile, pa.slideNum)}
                      >
                        <Presentation size={13} aria-hidden="true" />
                        <span>
                          PPT {pa.title.slice(0, 14)}（P{pa.slideNum}）
                        </span>
                      </button>
                    ))}
                    {currentQ.anchors.slice(0, 1).map((a) => (
                      <button
                        key={a.corpusId}
                        type="button"
                        className="source-chip source-chip--muted"
                        onClick={() => onOpenContext(a.corpusId)}
                      >
                        <BookOpen size={13} aria-hidden="true" />
                        <span>
                          教材 {a.section.slice(0, 14)} {a.page}
                        </span>
                      </button>
                    ))}
                    {currentQ.crossRefs?.map((ref, idx) => (
                      <button
                        key={`q-xref-${ref.label}-${idx}`}
                        type="button"
                        className="source-chip source-chip--crossref"
                        title={`本题题面引用了「${ref.label}」，点击查看出处（P.${ref.page}）`}
                        onClick={() => {
                          if (ref.pdfPath || currentQ.sourcePdf?.pdfUrl) {
                            onOpenPdf({
                              kind: 'pdf',
                              pdfUrl: ref.pdfPath ?? currentQ.sourcePdf!.pdfUrl,
                              title: ref.label,
                              subtitle: `${currentQ.sourceLabel ?? currentQ.id} 题面引用`,
                              pageNum: ref.page,
                              totalPages: currentQ.sourcePdf?.totalPages,
                            });
                          } else if (ref.targetQuestionId) {
                            setSingleDrillId(ref.targetQuestionId);
                            setCurIndex(0);
                          }
                        }}
                      >
                        <Link2 size={12} aria-hidden="true" />
                        <span>
                          引用 · {ref.label}（P.{ref.page}）
                        </span>
                      </button>
                    ))}
                    {currentQ.relatedProblemId && (
                      <button
                        type="button"
                        className="btn btn--secondary btn--xs"
                        onClick={() => onJumpToDeepProblem(currentQ.relatedProblemId!)}
                      >
                        <ClipboardCheck size={13} aria-hidden="true" />
                        <span>打开本题深度精讲</span>
                        <ArrowUpRight size={13} aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      className="source-chip"
                      onClick={() => void handleCopyAiPrompt(currentQ)}
                      title="一键复制含题干、教材页码与草稿的结构化精讲提问词"
                    >
                      <Copy size={13} aria-hidden="true" />
                      <span>复制精讲提问词</span>
                    </button>
                  </div>

                  {/* Per-question Attempt History */}
                  {(practiceState.attemptHistory[currentQ.dedupeKey]?.length ?? 0) > 0 && (
                    <div className="history-box">
                      <span className="badge">
                        <History size={12} aria-hidden="true" />
                        历史作答 {practiceState.attemptHistory[currentQ.dedupeKey].length} 次
                      </span>
                      <ul className="attempt-list">
                        {practiceState.attemptHistory[currentQ.dedupeKey].slice(0, 5).map((h, i) => (
                          <li key={i} className="attempt-list__row">
                            <span className="attempt-list__time num">{formatTime(h.ts)}</span>
                            <span className="badge badge--xs num">第 {h.round} 轮</span>
                            {h.selected && (
                              <span
                                className={
                                  h.isCorrect ? 'badge badge--xs badge--success' : 'badge badge--xs badge--error'
                                }
                              >
                                选 {h.selected.join('')} · {h.isCorrect ? '✓' : '✕'}
                              </span>
                            )}
                            {h.selfRating && (
                              <span className="badge badge--xs">{RATING_LABELS[h.selfRating]}</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Desktop Prev / Next Footer */}
                  <footer className="quiz-nav-footer">
                    <button
                      type="button"
                      className="btn btn--secondary"
                      disabled={safeIndex <= 0}
                      onClick={() => setCurIndex((i) => Math.max(0, i - 1))}
                    >
                      <ArrowLeft size={15} aria-hidden="true" />
                      <span>上一题</span>
                    </button>
                    <span className="pager-count num">
                      {safeIndex + 1} / {activeQuestions.length}
                    </span>
                    <button
                      type="button"
                      className="btn btn--primary"
                      disabled={safeIndex >= activeQuestions.length - 1}
                      onClick={() => setCurIndex((i) => Math.min(activeQuestions.length - 1, i + 1))}
                    >
                      <span>下一题</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  </footer>
                </section>
              ) : null}

              {/* Desktop Sticky Right Rail */}
              <aside className="quiz-rail desktop-only-rail" aria-label="本轮题号答题卡与核心方法导航">
                {renderAnswerSheet()}
                {renderMethodRailCard()}
              </aside>

              {/* Mobile Sticky Bottom Bar + Sheet */}
              <div className="mobile-quiz-bar">
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  disabled={safeIndex <= 0}
                  onClick={() => setCurIndex((i) => Math.max(0, i - 1))}
                >
                  <ArrowLeft size={15} aria-hidden="true" />
                  <span>上一题</span>
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setMobileSheetOpen(true)}
                >
                  <Grid2x2 size={15} aria-hidden="true" />
                  <span className="num">
                    {safeIndex + 1} / {activeQuestions.length} · 答题卡
                  </span>
                </button>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  disabled={safeIndex >= activeQuestions.length - 1}
                  onClick={() => setCurIndex((i) => Math.min(activeQuestions.length - 1, i + 1))}
                >
                  <span>下一题</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>

              <MobileSheet
                open={mobileSheetOpen}
                title={`答题卡（${activeQuestions.length} 题）`}
                variant="sheet"
                onClose={() => setMobileSheetOpen(false)}
              >
                {renderAnswerSheet(() => setMobileSheetOpen(false))}
                <div style={{ marginTop: 12 }}>
                  {renderMethodRailCard(() => setMobileSheetOpen(false))}
                </div>
              </MobileSheet>
            </div>
          )}
        </>
      )}

      {/* Mode E: Full Bank Search & Browse */}
      {bankTab === 'browse' && !singleDrillQuestion && (
        <div className="browse-section">
          <div className="toolbar-row">
            <ScrollStrip role="group" ariaLabel="按章节筛选题库" className="toolbar-row__strip">
              <button
                type="button"
                className={browseChapter === 'all' ? 'chip chip--active' : 'chip'}
                aria-pressed={browseChapter === 'all'}
                onClick={() => {
                  setBrowseChapter('all');
                  setBrowsePage(1);
                }}
              >
                全部章节
              </button>
              {chapters.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  className={browseChapter === ch.id ? 'chip chip--active' : 'chip'}
                  aria-pressed={browseChapter === ch.id}
                  onClick={() => {
                    setBrowseChapter(ch.id);
                    setBrowsePage(1);
                  }}
                >
                  {ch.num === 8 ? '第8–9章' : `第${ch.num}章`}
                </button>
              ))}
            </ScrollStrip>

            <div className="toolbar-row__right">
              <select
                className="select-input"
                aria-label="按题型筛选"
                value={browseType}
                onChange={(e) => {
                  setBrowseType(e.target.value as 'all' | MockQuestionType);
                  setBrowsePage(1);
                }}
              >
                <option value="all">全部题型</option>
                <option value="单选题">单选题</option>
                <option value="多选题">多选题</option>
                <option value="判断题">判断题</option>
                <option value="填空题">填空题</option>
                <option value="问答题">问答题</option>
              </select>

              <div className="search-field" style={{ width: '230px' }}>
                <Search size={14} className="search-field__icon" aria-hidden="true" />
                <input
                  type="search"
                  className="search-field__input"
                  placeholder="搜题干或答案关键词…"
                  value={browseQuery}
                  onChange={(e) => {
                    setBrowseQuery(e.target.value);
                    setBrowsePage(1);
                  }}
                />
                {browseQuery && (
                  <button
                    type="button"
                    className="icon-btn icon-btn--xs"
                    aria-label="清空搜索"
                    onClick={() => {
                      setBrowseQuery('');
                      setBrowsePage(1);
                    }}
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Quick Special Filter Toggles (Feature 7) */}
          <div className="btn-group" role="group" aria-label="快捷筛选条件" style={{ marginBottom: 'var(--space-3)', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={browseOnlyDiagram ? 'chip chip--active chip--sm' : 'chip chip--sm'}
              aria-pressed={browseOnlyDiagram}
              onClick={() => {
                setBrowseOnlyDiagram((v) => !v);
                setBrowsePage(1);
              }}
            >
              仅含原卷附图
            </button>
            <button
              type="button"
              className={browseOnlyBookmarked ? 'chip chip--active chip--sm' : 'chip chip--sm'}
              aria-pressed={browseOnlyBookmarked}
              onClick={() => {
                setBrowseOnlyBookmarked((v) => !v);
                setBrowsePage(1);
              }}
            >
              仅收藏（{bookmarkedQuestions.length}）
            </button>
            <button
              type="button"
              className={browseOnlyWalkthrough ? 'chip chip--active chip--sm' : 'chip chip--sm'}
              aria-pressed={browseOnlyWalkthrough}
              onClick={() => {
                setBrowseOnlyWalkthrough((v) => !v);
                setBrowsePage(1);
              }}
            >
              直连深度精讲
            </button>
            <button
              type="button"
              className={browseOnlyHighFreq ? 'chip chip--active chip--sm' : 'chip chip--sm'}
              aria-pressed={browseOnlyHighFreq}
              onClick={() => {
                setBrowseOnlyHighFreq((v) => !v);
                setBrowsePage(1);
              }}
            >
              高频母题
            </button>
          </div>

          {browseExpanded.availableAliases.length > 0 && (
            <div className="smart-alias-hint" style={{ marginBottom: 'var(--space-3)' }}>
              {browseExactOnly ? (
                <span>已开启「仅搜原词」（未展开同义词）</span>
              ) : (
                <>
                  <span>已启用同义词扩展（优先匹配全称）：</span>
                  {browseExpanded.expandedAliases.slice(0, 4).map((al) => (
                    <span key={al} className="badge badge--accent badge--xs">
                      {al}
                    </span>
                  ))}
                </>
              )}
              <button
                type="button"
                className={browseExactOnly ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                aria-pressed={browseExactOnly}
                onClick={() => {
                  setBrowseExactOnly((v) => !v);
                  setBrowsePage(1);
                }}
              >
                {browseExactOnly ? '恢复同义词扩展' : '仅搜原词'}
              </button>
            </div>
          )}

          <div className="results-summary-bar">
            <span className="badge num">
              <List size={13} aria-hidden="true" />
              匹配 {browseList.length} 题 · 第 {browsePage} /{' '}
              {Math.max(1, Math.ceil(browseList.length / 20))} 页
            </span>
            <div className="btn-group">
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={browsePage <= 1}
                onClick={() => setBrowsePage((p) => p - 1)}
              >
                上一页
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                disabled={browsePage >= Math.ceil(browseList.length / 20)}
                onClick={() => setBrowsePage((p) => p + 1)}
              >
                下一页
              </button>
            </div>
          </div>

          {browseList.length === 0 ? (
            <EmptyState
              icon={<Bookmark size={22} />}
              title="没有找到匹配的题目"
              description="试试清空关键词或放宽章节与题型条件。"
              action={
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => {
                    setBrowseChapter('all');
                    setBrowseType('all');
                    setBrowseQuery('');
                    setBrowseOnlyDiagram(false);
                    setBrowseOnlyBookmarked(false);
                    setBrowseOnlyWalkthrough(false);
                    setBrowseOnlyHighFreq(false);
                    setBrowsePage(1);
                  }}
                >
                  重置筛选
                </button>
              }
            />
          ) : (
            <div className="result-stack">
              {browseList.slice((browsePage - 1) * 20, browsePage * 20).map((q) => {
                const isAnsOpen = Boolean(browseOpenAnsMap[q.id]);
                return (
                <article key={q.id} className="result-card">
                  <div className="badge-row" style={{ justifyContent: 'space-between' }}>
                    <div className="badge-row">
                      <span className="badge badge--accent num">{q.id}</span>
                      <span className="badge">{q.type}</span>
                      <span className="badge">{q.sourceLabel}</span>
                      {isHighFreqQuestion(q) && (
                        <span className="badge badge--warning">★ 高频母题</span>
                      )}
                      {q.answerKeys && (
                        <span className="badge badge--success">标答 {q.answerKeys.join('')}</span>
                      )}
                    </div>
                    <div className="btn-group">
                      <button
                        type="button"
                        className="btn btn--primary btn--xs"
                        onClick={() => {
                          setSingleDrillId(q.id);
                          setCurIndex(0);
                          setActiveMethodId(null);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                      >
                        <Play size={12} aria-hidden="true" />
                        <span>单题刷本题</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn--secondary btn--xs"
                        onClick={() =>
                          setBrowseOpenAnsMap((m) => ({ ...m, [q.id]: !m[q.id] }))
                        }
                      >
                        {isAnsOpen ? <EyeOff size={12} aria-hidden="true" /> : <Eye size={12} aria-hidden="true" />}
                        <span>{isAnsOpen ? '收起解析' : '看答案与解析'}</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn--ghost btn--xs"
                        onClick={() => void handleCopyAiPrompt(q)}
                        title="复制本题精讲提问词"
                      >
                        <Copy size={12} aria-hidden="true" />
                        <span>提问词</span>
                      </button>
                    </div>
                  </div>
                  <RichExamContent markdown={q.stemMarkdown} />
                  {q.crossRefs && q.crossRefs.length > 0 && (
                    <div className="crossref-embed-box crossref-embed-box--compact">
                      {q.crossRefs.map((ref, idx) => (
                        <div key={`b-xref-${idx}`} className="crossref-item__excerpt">
                          <div className="badge-row" style={{ marginBottom: '4px' }}>
                            <span className="badge badge--warning badge--xs">题面引用 · {ref.label}</span>
                            <span className="badge badge--xs num">原件 P.{ref.page}</span>
                          </div>
                          {ref.excerpt && <RichExamContent markdown={ref.excerpt} />}
                        </div>
                      ))}
                    </div>
                  )}
                  {q.options.length > 0 && (
                    <div className="browse-opts">
                      {q.options.map((o) => (
                        <span key={o.key} className="browse-opt-pill">
                          <strong>{o.key}.</strong> <RichInline text={o.text} />
                        </span>
                      ))}
                    </div>
                  )}
                  {isAnsOpen && (
                  <div className="role-card role-card--guide" style={{ marginTop: 'var(--space-2)' }}>
                    <RichExamContent markdown={q.answerMarkdown} />
                    {(q.verbatimFolios?.length ?? 0) > 0 && (
                      <div className="solution-folio-section" aria-label="解析对应教材原文高亮与书旁批注">
                        <div className="solution-folio-section__head">
                          <BookOpen size={14} aria-hidden="true" />
                          <span>解析对应教材原文高亮 · 建议写在该段书旁（与考点精读实时同步）</span>
                        </div>
                        <div className="folio-stack">
                          {q.verbatimFolios!.map((vf) => {
                            const endPg = vf.endPageNum >= vf.pageNum ? vf.endPageNum : vf.pageNum;
                            const isRangeRead = Boolean(
                              readRefKeys[makeRefReadKey(vf.pdfUrl, vf.pageNum, endPg)],
                            );
                            const useSynced = Boolean(
                              vf.anchorKey && userState && onToggleAnchorChecked && onUpdateAnchorNote,
                            );
                            const isChecked = useSynced
                              ? Boolean(userState!.checkedIds[vf.anchorKey!])
                              : Boolean(folioNotes.checked[vf.id]);
                            const customNote = useSynced
                              ? userState!.customNotes[vf.anchorKey!] ?? ''
                              : folioNotes.notes[vf.id] ?? '';
                            return (
                              <TextbookFolioCard
                                key={vf.id}
                                folioId={`b-${vf.id}`}
                                pageBadge={vf.pageLabel}
                                starBadge={vf.badgeText || '★ 必背核心'}
                                isRangeRead={isRangeRead}
                                excerpt={vf.excerpt}
                                highlight={vf.highlight}
                                locatorLabel={`${vf.bookTitle} · ${vf.section} · ${vf.pageLabel}`}
                                marginNote={vf.marginNote}
                                isChecked={isChecked}
                                customNote={customNote}
                                isSaved={savedFolioId === vf.id || customNote.trim().length > 0}
                                onToggleChecked={() => {
                                  if (useSynced) onToggleAnchorChecked!(vf.anchorKey!);
                                  else setFolioNotes(toggleFolioChecked(vf.id));
                                }}
                                onUpdateNote={(val) => {
                                  if (useSynced) onUpdateAnchorNote!(vf.anchorKey!, val);
                                  else setFolioNotes(updateFolioNote(vf.id, val));
                                  setSavedFolioId(vf.id);
                                }}
                                onOpenPdf={
                                  vf.pdfUrl
                                    ? () =>
                                        onOpenPdf({
                                          kind: 'pdf',
                                          pdfUrl: vf.pdfUrl,
                                          title: vf.bookTitle,
                                          subtitle: `${vf.section} · 推荐 ${formatPageRange(vf.pageNum, endPg)}`,
                                          pageNum: vf.pageNum,
                                          sectionStartPage: vf.pageNum,
                                          endPageNum: endPg,
                                          totalPages: vf.totalPages,
                                          downloadUrl: vf.pdfUrl,
                                          downloadName: vf.docFile,
                                        })
                                    : undefined
                                }
                                onOpenContext={
                                  vf.corpusId
                                    ? () => onOpenContext(vf.corpusId!, vf.highlight)
                                    : undefined
                                }
                              />
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                  )}
                  {(q.textbookRefs?.length ?? 0) > 0 && (
                    <div className="textbook-ref-strip" aria-label="本题对应核心教材与精准起止页码">
                      <div className="textbook-ref-strip__head">
                        <BookOpen size={14} aria-hidden="true" />
                        <span>对应核心教材精读</span>
                        <span className="textbook-ref-strip__hint">· 起止页码，读完提示</span>
                      </div>
                      <div className="textbook-ref-strip__list">
                        {q.textbookRefs!.map((ref, idx) => {
                          const endPg = ref.endPageNum && ref.endPageNum >= ref.pageNum ? ref.endPageNum : ref.pageNum;
                          const isRead = Boolean(readRefKeys[makeRefReadKey(ref.pdfUrl, ref.pageNum, endPg)]);
                          return (
                            <button
                              key={`${ref.pdfUrl}-${ref.pageNum}-${idx}`}
                              type="button"
                              className={isRead ? 'textbook-ref-btn textbook-ref-btn--read' : 'textbook-ref-btn'}
                              onClick={() =>
                                onOpenPdf({
                                  kind: 'pdf',
                                  pdfUrl: ref.pdfUrl,
                                  title: ref.bookTitle,
                                  subtitle: `${ref.topic} · 推荐 ${formatPageRange(ref.pageNum, endPg)}`,
                                  pageNum: ref.pageNum,
                                  sectionStartPage: ref.pageNum,
                                  endPageNum: endPg,
                                  totalPages: ref.totalPages,
                                  downloadUrl: ref.pdfUrl,
                                  downloadName: ref.docFile,
                                })
                              }
                            >
                              <span className="textbook-ref-btn__book">{ref.bookTitle}</span>
                              <span className="textbook-ref-btn__topic">
                                <RichInline text={ref.topic} />
                              </span>
                              <span className="textbook-ref-btn__page num">
                                {formatPageRange(ref.pageNum, endPg)}
                                <span className="textbook-ref-btn__tot">/{ref.totalPages}</span>
                                {isRead && <span className="textbook-ref-btn__done">✓ 已读</span>}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
