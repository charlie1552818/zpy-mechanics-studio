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
  Box,
  Calculator,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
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
  Star,
  Timer,
  TrendingUp,
  Upload,
  X,
  XCircle,
  Zap,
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
  buildStandardExamMarkdown,
  buildStandardExamSet,
  buildWrongBookMarkdown,
  downloadMarkdownFile,
  isHighFreqQuestion,
} from '../utils/examExport';
import type { StandardExamStrategy } from '../utils/examExport';
import {
  appendReinforcementForMisses,
  hydrateReinforceEntries,
  loadStoredReinforcementMap,
  saveStoredReinforcementMap,
  serializeReinforceEntries,
} from '../utils/reinforcementEngine';
import type { ReinforceAttemptState, ReinforceEntry } from '../utils/reinforcementEngine';
import { buildCurrentOriginUrl } from '../utils/crossSiteBridge';
import { CrossSiteSupportPanel } from './CrossSiteBridgeUi';
import { getCrossSiteLinksForMockQuestion } from '../data/crossSiteLinks';
import { DiagramRenderer } from './InteractiveDiagrams';
import { LAB_META_BY_ID } from './labs/labCatalog';
import { THREE_LAB_IDS } from './labs/threeSceneRegistry';
import {
  CONFIDENCE_META,
  appendConfidenceLog,
  computeCalibrationBuckets,
  loadConfidenceLog,
} from '../utils/learningScience';
import type { ConfidenceLevel, ConfidenceLogEntry } from '../utils/learningScience';
import { captureQuestionToClipboard } from '../utils/questionScreenshot';
import type { ScreenshotMetaBadge } from '../utils/questionScreenshot';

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
type TypeFilter = 'all' | MockQuestionType;

interface DisplaySlot {
  uid: string;
  question: MockQuestion;
  isReinforce: boolean;
  reinforceEntry?: ReinforceEntry;
}

const SHUFFLE_PREF_KEY = `${SITE_CONFIG.appId}-shuffle-enabled-v1`;

function loadShufflePref(): boolean {
  try {
    const raw = window.localStorage.getItem(SHUFFLE_PREF_KEY);
    if (raw === '0' || raw === 'false') return false;
  } catch {
    // Ignore storage errors
  }
  return true;
}

function saveShufflePref(enabled: boolean): void {
  try {
    window.localStorage.setItem(SHUFFLE_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

function getPaperPdfTarget(paper: MockPaper | undefined, qs: MockQuestion[]): PdfOpenTarget | null {
  if (!paper) return null;
  for (const q of qs) {
    if (q.sourcePdf?.pdfUrl) {
      return {
        kind: 'pdf',
        pdfUrl: q.sourcePdf.pdfUrl,
        title: paper.title,
        subtitle: q.sourcePdf.docFile,
        pageNum: q.sourcePdf.pageNum || 1,
        totalPages: q.sourcePdf.totalPages,
        downloadUrl: q.sourcePdf.pdfUrl,
        downloadName: q.sourcePdf.docFile,
      };
    }
  }
  return null;
}

function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

const RATING_LABELS: Record<SelfRating, string> = {
  mastered: '已掌握',
  fuzzy: '有点模糊',
  missed: '不会，加入错题',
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
            第 {hovered.sub.round} 轮 · {hovered.sub.objectiveCorrect}/{hovered.sub.objectiveTotal} 题正确 ·{' '}
            {hovered.sub.accuracyPct}% · {formatTime(hovered.sub.ts)}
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
    forceUnlock?: boolean,
  ) => void;
  onSubmitMultiOption: (
    dedupeKey: string,
    answerKeys: string[] | undefined,
    round: number,
    confidence?: ConfidenceLevel,
    forceUnlock?: boolean,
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
  onToggleDone,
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
      const sp = new URLSearchParams(window.location.search);
      const p = sp.get('tab');
      if (p === 'exercises') return 'exercises';
      if (sp.get('paper')) return 'paper';
    } catch {
      // ignore
    }
    return 'custom';
  });
  const [tbExerciseCount, setTbExerciseCount] = useState<number>(2710);
  const [selectedPaperId, setSelectedPaperId] = useState<number>(initialPaperId ?? 1);
  const [quizRuleMode, setQuizRuleMode] = useState<QuizRuleMode>('instant');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [shuffleEnabled, setShuffleEnabled] = useState<boolean>(() => loadShufflePref());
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

  // Full ds-exam-studio parity: persistent isolated reinforcement gauntlet + unlocked wrong/SRS redo + anti-spoiler history
  const [reinforceQueue, setReinforceQueue] = useState<ReinforceEntry[]>([]);
  const [reinforceRetryMap, setReinforceRetryMap] = useState<Record<string, ReinforceAttemptState>>({});
  const [historyExpandedKey, setHistoryExpandedKey] = useState<string | null>(null);
  const [retainedReviewKeys, setRetainedReviewKeys] = useState<string[]>([]);
  const [tabRedoAnswered, setTabRedoAnswered] = useState<Record<string, boolean>>({});
  const [reviewRedoRoundNonce, setReviewRedoRoundNonce] = useState<number>(0);

  const reinforceQueueRef = useRef<ReinforceEntry[]>([]);
  const reinforceRetryMapRef = useRef<Record<string, ReinforceAttemptState>>({});
  const reinfSeqRef = useRef<number>(0);
  const hydratedReinfKeyRef = useRef<string | null>(null);
  const practiceStateRef = useRef<MockPracticeState>(practiceState);
  practiceStateRef.current = practiceState;

  // Competition-standard exam generator
  const [stdStrategy, setStdStrategy] = useState<StandardExamStrategy>('balanced');
  const [stdExamNo, setStdExamNo] = useState<number>(101);
  const [stdSessionIds, setStdSessionIds] = useState<string[]>([]);

  // Single-question focused drill from browse + browse quick filters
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
  const labSectionRef = useRef<HTMLDivElement | null>(null);
  const stemCardRef = useRef<HTMLDivElement | null>(null);
  const errataCardRef = useRef<HTMLDivElement | null>(null);
  const optionListRef = useRef<HTMLDivElement | null>(null);
  const symbolicLatexRef = useRef<Record<string, string>>({});
  const [screenshotBusyKey, setScreenshotBusyKey] = useState<string | null>(null);
  const [screenshotCopiedKey, setScreenshotCopiedKey] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2600);
  };

  const handleToggleShuffle = (next: boolean) => {
    setShuffleEnabled(next);
    saveShufflePref(next);
    showToast(next ? '已开启选项自动乱序，避免背位置字母' : '已切换为原卷固定选项顺序');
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
  const stdDurationLabel = isYauSite ? '2 小时 · 120 分钟' : '3.5 小时 · 210 分钟';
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
      setCustomSessionTitle(`全模块交错混刷 · ${picked.length} 题 · 跨 ${chapters.length} 模块`);
    }
  }, [dataset, chapters, customSessionIds.length]);

  // React to deep jumps from KnowledgeFramework / Topbar SRS badge / Resume / Cross-site URL params
  useEffect(() => {
    if (!initialJumpNonce) return;
    setSingleDrillId(null);
    setTypeFilter('all');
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
        setCustomSessionTitle(`${chObj?.title ?? initialChapterFilter} 客观题冲刺 · ${picked.length} 题`);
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

  // Clear review-redo retention only when switching main sub-tabs
  useEffect(() => {
    setRetainedReviewKeys([]);
    setTabRedoAnswered({});
  }, [bankTab]);

  // Unfiltered deck before typeFilter so live type counts stay accurate
  const rawDeckInfo = useMemo<{
    deckId: number;
    title: string;
    questions: MockQuestion[];
  }>(() => {
    if (!dataset) return { deckId: 1, title: '', questions: [] };
    if (bankTab === 'paper') {
      const paper: MockPaper | undefined =
        dataset.papers.find((p) => p.id === selectedPaperId) ?? dataset.papers[0];
      if (!paper) return { deckId: 1, title: '', questions: [] };
      const qs = paper.questionIds
        .map((id) => qById.get(id))
        .filter((x): x is MockQuestion => Boolean(x));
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
        title: `考场标准模拟卷 #${stdExamNo} · ${STRATEGY_META[stdStrategy].label}`,
        questions: qs,
      };
    }
    if (bankTab === 'srs') {
      const dueKeys = new Set(srsDueQuestions.map((q) => q.dedupeKey));
      const retainedExtra = retainedReviewKeys
        .filter((dk) => !dueKeys.has(dk))
        .map((dk) => dataset.questions.find((q) => q.dedupeKey === dk))
        .filter((x): x is MockQuestion => Boolean(x));
      return {
        deckId: -902,
        title: `今日错题间隔复习 · ${srsDueQuestions.length} 题到期`,
        questions: [...srsDueQuestions, ...retainedExtra],
      };
    }
    if (bankTab === 'wrong') {
      const wrongKeySet = new Set(wrongQuestions.map((q) => q.dedupeKey));
      const retainedExtra = retainedReviewKeys
        .filter((dk) => !wrongKeySet.has(dk))
        .map((dk) => dataset.questions.find((q) => q.dedupeKey === dk))
        .filter((x): x is MockQuestion => Boolean(x));
      return {
        deckId: -900,
        title: `错题本重做 · ${wrongQuestions.length} 题待消灭`,
        questions: [...wrongQuestions, ...retainedExtra],
      };
    }
    if (bankTab === 'bookmark') {
      return {
        deckId: -901,
        title: `收藏夹复习 · ${bookmarkedQuestions.length} 题`,
        questions: bookmarkedQuestions,
      };
    }
    return { deckId: 0, title: '', questions: [] };
  }, [
    dataset,
    bankTab,
    selectedPaperId,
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
    retainedReviewKeys,
  ]);

  const typeFilterCounts = useMemo(() => {
    const qs = rawDeckInfo.questions;
    const map: Record<string, number> = { all: qs.length };
    for (const q of qs) {
      map[q.type] = (map[q.type] ?? 0) + 1;
    }
    return map;
  }, [rawDeckInfo.questions]);

  const activeDeckInfo = useMemo(() => {
    if (typeFilter === 'all') return rawDeckInfo;
    const filtered = rawDeckInfo.questions.filter((q) => q.type === typeFilter);
    return { ...rawDeckInfo, questions: filtered };
  }, [rawDeckInfo, typeFilter]);

  const baseQuestions = activeDeckInfo.questions;
  const currentRound = practiceState.paperRounds[activeDeckInfo.deckId] ?? 1;
  const isReviewRedoTab = bankTab === 'wrong' || bankTab === 'srs';
  const deckReinfKey = `${bankTab}:${activeDeckInfo.deckId}:r${currentRound}:${typeFilter}`;

  const singleDrillQuestion = useMemo(
    () => (singleDrillId ? qById.get(singleDrillId) ?? null : null),
    [singleDrillId, qById],
  );

  const persistReinforceState = (
    deckKey: string,
    entries: ReinforceEntry[],
    attempts: Record<string, ReinforceAttemptState>,
    cleared = false,
  ) => {
    const map = loadStoredReinforcementMap();
    map[deckKey] = {
      cleared,
      seq: reinfSeqRef.current,
      entries: serializeReinforceEntries(entries),
      attempts,
    };
    saveStoredReinforcementMap(map);
  };

  const clearStoredReinforceForDeck = (tab: BankTab, deckId: number) => {
    const map = loadStoredReinforcementMap();
    const prefix = `${tab}:${deckId}:`;
    let changed = false;
    for (const k of Object.keys(map)) {
      if (k.startsWith(prefix)) {
        delete map[k];
        changed = true;
      }
    }
    if (changed) saveStoredReinforcementMap(map);
    hydratedReinfKeyRef.current = null;
  };

  const updateReinforceAttempts = (
    updater: (
      prev: Record<string, ReinforceAttemptState>,
    ) => Record<string, ReinforceAttemptState>,
  ) => {
    const next = updater(reinforceRetryMapRef.current);
    reinforceRetryMapRef.current = next;
    setReinforceRetryMap(next);
    persistReinforceState(deckReinfKey, reinforceQueueRef.current, next, false);
  };

  const deckWrongQuestions = useMemo(() => {
    return baseQuestions.filter((q) => {
      if (getGradeResult(q, practiceState) === 'wrong') return true;
      if (practiceState.selfRatings[q.dedupeKey] === 'missed') return true;
      return false;
    });
  }, [baseQuestions, practiceState]);

  // Hydrate persisted reinforcement tail OR auto-backfill from already-wrong questions in the active round
  useEffect(() => {
    if (!dataset || bankTab === 'browse' || bankTab === 'exercises' || singleDrillQuestion || baseQuestions.length === 0) {
      reinforceQueueRef.current = [];
      reinforceRetryMapRef.current = {};
      setReinforceQueue([]);
      setReinforceRetryMap({});
      hydratedReinfKeyRef.current = null;
      return;
    }

    const allowAutoBackfill =
      !isReviewRedoTab &&
      (quizRuleMode === 'instant' ||
        Boolean(lastSubmission && lastSubmission.paperId === activeDeckInfo.deckId));
    const hydrationToken = `${deckReinfKey}|${allowAutoBackfill ? '1' : '0'}`;
    if (hydratedReinfKeyRef.current === hydrationToken) return;
    hydratedReinfKeyRef.current = hydrationToken;

    const storedMap = loadStoredReinforcementMap();
    const stored = storedMap[deckReinfKey];

    if (stored?.cleared) {
      reinforceQueueRef.current = [];
      reinforceRetryMapRef.current = {};
      setReinforceQueue([]);
      setReinforceRetryMap({});
      return;
    }

    let curQueue = stored?.entries ? hydrateReinforceEntries(stored.entries, qById) : [];
    const curAttempts: Record<string, ReinforceAttemptState> = stored?.attempts
      ? { ...stored.attempts }
      : {};
    reinfSeqRef.current = Math.max(reinfSeqRef.current, stored?.seq ?? 0);

    if (allowAutoBackfill) {
      const curState = practiceStateRef.current;
      const missingWrong = baseQuestions.filter((q) => {
        const isWrongNow =
          getGradeResult(q, curState) === 'wrong' || curState.selfRatings[q.dedupeKey] === 'missed';
        if (!isWrongNow) return false;
        return !curQueue.some((e) => e.originDedupeKey === q.dedupeKey && e.role === 'retry');
      });

      if (missingWrong.length > 0) {
        const res = appendReinforcementForMisses({
          missedList: missingWrong,
          allQuestions: dataset.questions,
          chapters,
          baseDeckDedupeKeys: new Set(baseQuestions.map((q) => q.dedupeKey)),
          existingQueue: curQueue,
          attemptMap: curAttempts,
          seqStart: reinfSeqRef.current,
          allowRetrigger: false,
        });
        curQueue = res.nextQueue;
        reinfSeqRef.current = res.nextSeq;
        if (res.addedRepeats + res.addedRelated > 0) {
          persistReinforceState(deckReinfKey, curQueue, curAttempts, false);
        }
      }
    }

    reinforceQueueRef.current = curQueue;
    reinforceRetryMapRef.current = curAttempts;
    setReinforceQueue(curQueue);
    setReinforceRetryMap(curAttempts);
  }, [
    dataset,
    chapters,
    bankTab,
    singleDrillQuestion,
    isReviewRedoTab,
    deckReinfKey,
    activeDeckInfo.deckId,
    baseQuestions,
    quizRuleMode,
    lastSubmission,
    qById,
  ]);

  // Unified queue: main deck questions + dynamically appended reinforcement gauntlet slots
  const displaySlots = useMemo<DisplaySlot[]>(() => {
    if (singleDrillQuestion) {
      return [
        {
          uid: `single-${singleDrillQuestion.id}`,
          question: singleDrillQuestion,
          isReinforce: false,
        },
      ];
    }
    const base: DisplaySlot[] = baseQuestions.map((q, idx) => ({
      uid: `base-${idx}-${q.id}`,
      question: q,
      isReinforce: false,
    }));
    const extra: DisplaySlot[] = reinforceQueue.map((entry) => ({
      uid: entry.uid,
      question: entry.question,
      isReinforce: true,
      reinforceEntry: entry,
    }));
    return [...base, ...extra];
  }, [singleDrillQuestion, baseQuestions, reinforceQueue]);

  const safeIndex = Math.max(0, Math.min(displaySlots.length - 1, curIndex));
  const currentSlot = displaySlots[safeIndex] ?? null;
  const currentQ = currentSlot?.question ?? null;

  // Isolate ALL reinforcement slots (both retry AND related) so none are ever pre-locked
  const isReinforceSlot = Boolean(currentSlot?.isReinforce);
  const retryLocal: ReinforceAttemptState | null =
    isReinforceSlot && currentSlot
      ? reinforceRetryMap[currentSlot.uid] ?? { selected: [], submitted: false }
      : null;
  const isFreshRedoSlot = Boolean(
    isReviewRedoTab && !isReinforceSlot && currentQ && !tabRedoAnswered[currentQ.dedupeKey],
  );

  // Auto-collapse attempt history whenever moving to another slot
  useEffect(() => {
    setHistoryExpandedKey(null);
  }, [currentSlot?.uid]);

  // Paper prev / next navigation + source PDF target for 「按套卷刷题」
  const paperNavInfo = useMemo(() => {
    if (!dataset || bankTab !== 'paper') {
      return {
        prevPaper: null as MockPaper | null,
        nextPaper: null as MockPaper | null,
        pdfTarget: null as PdfOpenTarget | null,
      };
    }
    const idx = dataset.papers.findIndex((p) => p.id === selectedPaperId);
    const safePaperIdx = idx >= 0 ? idx : 0;
    const curPaper = dataset.papers[safePaperIdx];
    return {
      prevPaper: safePaperIdx > 0 ? dataset.papers[safePaperIdx - 1] : null,
      nextPaper: safePaperIdx < dataset.papers.length - 1 ? dataset.papers[safePaperIdx + 1] : null,
      pdfTarget: getPaperPdfTarget(curPaper, rawDeckInfo.questions),
    };
  }, [dataset, bankTab, selectedPaperId, rawDeckInfo.questions]);

  // Trigger persistent interleaved reinforcement queue on misses (3 retries + related gauntlet questions)
  const triggerReinforcementForMisses = (
    missedList: MockQuestion[],
    allowRetrigger = false,
    silent = false,
  ) => {
    if (!dataset || singleDrillQuestion || missedList.length === 0) return;
    const pinnedQueueIndex =
      safeIndex >= baseQuestions.length ? safeIndex - baseQuestions.length : undefined;
    const res = appendReinforcementForMisses({
      missedList,
      allQuestions: dataset.questions,
      chapters,
      baseDeckDedupeKeys: new Set(baseQuestions.map((q) => q.dedupeKey)),
      existingQueue: reinforceQueueRef.current,
      attemptMap: reinforceRetryMapRef.current,
      seqStart: reinfSeqRef.current,
      pinnedQueueIndex,
      allowRetrigger,
    });
    if (res.addedRepeats + res.addedRelated === 0) return;

    reinfSeqRef.current = res.nextSeq;
    reinforceQueueRef.current = res.nextQueue;
    setReinforceQueue(res.nextQueue);
    persistReinforceState(deckReinfKey, res.nextQueue, reinforceRetryMapRef.current, false);

    if (!silent) {
      const topicHint =
        res.triggerTopics.length > 0 ? `【${res.triggerTopics.slice(0, 2).join(' / ')}】` : '';
      showToast(
        `错题闯关已追加${topicHint}：+${res.addedRepeats} 遍原题重做${
          res.addedRelated > 0 ? ` + ${res.addedRelated} 道同考点关联题` : ''
        }，已交错排布`,
      );
    }
  };

  const retainCurrentInReviewTab = (dedupeKey: string) => {
    if (!isReviewRedoTab) return;
    setRetainedReviewKeys((prev) => (prev.includes(dedupeKey) ? prev : [...prev, dedupeKey]));
  };

  const handlePickOption = (originalKey: string) => {
    if (!currentQ || !currentSlot) return;
    const isMulti = currentQ.type === '多选题' || (currentQ.answerKeys?.length ?? 0) > 1;
    const curConf = confidenceMap[currentQ.dedupeKey] ?? 'unsure';

    if (isReinforceSlot) {
      const cur = reinforceRetryMapRef.current[currentSlot.uid] ?? {
        selected: [],
        submitted: false,
      };
      if (cur.submitted) return;
      if (isMulti) {
        const exists = cur.selected.includes(originalKey);
        const nextSel = exists
          ? cur.selected.filter((k) => k !== originalKey)
          : [...cur.selected, originalKey];
        updateReinforceAttempts((prev) => ({
          ...prev,
          [currentSlot.uid]: { ...cur, selected: nextSel },
        }));
        return;
      }
      const nextState: ReinforceAttemptState = {
        ...cur,
        selected: [originalKey],
        submitted: true,
      };
      updateReinforceAttempts((prev) => ({
        ...prev,
        [currentSlot.uid]: nextState,
      }));
      if (currentQ.answerKeys?.length) {
        const isOk = isExactMatch([originalKey], currentQ.answerKeys);
        setConfidenceLog(
          appendConfidenceLog({
            key: currentQ.dedupeKey,
            ts: Date.now(),
            isCorrect: isOk,
            confidence: curConf,
          }),
        );
        if (!isOk) {
          triggerReinforcementForMisses([currentQ], true);
        }
      }
      return;
    }

    const alreadySubmitted = isFreshRedoSlot
      ? false
      : Boolean(practiceState.submittedKeys[currentQ.dedupeKey]);
    if (alreadySubmitted) return;

    const isInstantNow = quizRuleMode === 'instant' || isReviewRedoTab;
    const isObjGradedNow = !isMulti && isInstantNow && Boolean(currentQ.answerKeys?.length);
    const isOkNow = isObjGradedNow && isExactMatch([originalKey], currentQ.answerKeys);
    const willBeWrong = isObjGradedNow && !isOkNow;

    if (isObjGradedNow) {
      setConfidenceLog(
        appendConfidenceLog({
          key: currentQ.dedupeKey,
          ts: Date.now(),
          isCorrect: isOkNow,
          confidence: curConf,
        }),
      );
    }

    if (isReviewRedoTab) {
      retainCurrentInReviewTab(currentQ.dedupeKey);
      if (!isMulti) {
        setTabRedoAnswered((prev) => ({ ...prev, [currentQ.dedupeKey]: true }));
      }
    }

    onRecordOptionSelect(
      currentQ.dedupeKey,
      originalKey,
      isMulti,
      isInstantNow,
      currentQ.answerKeys,
      currentRound,
      curConf,
      isFreshRedoSlot,
    );

    if (willBeWrong) {
      triggerReinforcementForMisses([currentQ], isReviewRedoTab);
    } else if (isReviewRedoTab && !isMulti && currentQ.answerKeys?.length) {
      showToast('错题重做答对，当前题已标记消灭，离开此页后移出待消灭列表');
    }
  };

  const handleSubmitMulti = () => {
    if (!currentQ || !currentSlot) return;
    const curConf = confidenceMap[currentQ.dedupeKey] ?? 'unsure';

    if (isReinforceSlot) {
      const cur = reinforceRetryMapRef.current[currentSlot.uid] ?? {
        selected: [],
        submitted: false,
      };
      if (cur.selected.length === 0 || cur.submitted) return;
      updateReinforceAttempts((prev) => ({
        ...prev,
        [currentSlot.uid]: { ...cur, submitted: true },
      }));
      if (currentQ.answerKeys?.length) {
        const isOk = isExactMatch(cur.selected, currentQ.answerKeys);
        setConfidenceLog(
          appendConfidenceLog({
            key: currentQ.dedupeKey,
            ts: Date.now(),
            isCorrect: isOk,
            confidence: curConf,
          }),
        );
        if (!isOk) {
          triggerReinforcementForMisses([currentQ], true);
        }
      }
      return;
    }

    const sel = practiceState.selectedOptions[currentQ.dedupeKey] ?? [];
    const alreadySubmitted = isFreshRedoSlot
      ? false
      : Boolean(practiceState.submittedKeys[currentQ.dedupeKey]);
    if (alreadySubmitted || sel.length === 0) return;

    const isOkNow =
      Boolean(currentQ.answerKeys?.length) && isExactMatch(sel, currentQ.answerKeys);
    const willBeWrong = Boolean(currentQ.answerKeys?.length) && !isOkNow;

    if (currentQ.answerKeys?.length) {
      setConfidenceLog(
        appendConfidenceLog({
          key: currentQ.dedupeKey,
          ts: Date.now(),
          isCorrect: isOkNow,
          confidence: curConf,
        }),
      );
    }

    if (isReviewRedoTab) {
      retainCurrentInReviewTab(currentQ.dedupeKey);
      setTabRedoAnswered((prev) => ({ ...prev, [currentQ.dedupeKey]: true }));
    }

    onSubmitMultiOption(
      currentQ.dedupeKey,
      currentQ.answerKeys,
      currentRound,
      curConf,
      isFreshRedoSlot,
    );

    if (willBeWrong) {
      triggerReinforcementForMisses([currentQ], isReviewRedoTab);
    } else if (isReviewRedoTab && currentQ.answerKeys?.length) {
      showToast('错题重做答对，当前题已标记消灭');
    }
  };

  const handleRateSubjective = (rating: SelfRating) => {
    if (!currentQ || !currentSlot) return;
    const curConf = confidenceMap[currentQ.dedupeKey] ?? 'unsure';

    if (rating === 'mastered' || rating === 'missed') {
      setConfidenceLog(
        appendConfidenceLog({
          key: currentQ.dedupeKey,
          ts: Date.now(),
          isCorrect: rating === 'mastered',
          confidence: curConf,
        }),
      );
    }

    if (isReinforceSlot) {
      const cur = reinforceRetryMapRef.current[currentSlot.uid] ?? {
        selected: [],
        submitted: false,
      };
      updateReinforceAttempts((prev) => ({
        ...prev,
        [currentSlot.uid]: { ...cur, rating, submitted: true },
      }));
      if (rating === 'missed') {
        triggerReinforcementForMisses([currentQ], true);
      }
      return;
    }

    if (isReviewRedoTab) {
      retainCurrentInReviewTab(currentQ.dedupeKey);
      setTabRedoAnswered((prev) => ({ ...prev, [currentQ.dedupeKey]: true }));
    }

    onRecordSubjective(currentQ.dedupeKey, rating, quizRuleMode, currentRound, curConf);

    if (rating === 'missed') {
      triggerReinforcementForMisses([currentQ], isReviewRedoTab);
    } else if (isReviewRedoTab && rating === 'mastered') {
      showToast('主观错题已标记掌握');
    }
  };

  const handleResetCurrentQuestion = () => {
    if (!currentQ || !currentSlot) return;
    if (isReinforceSlot) {
      updateReinforceAttempts((prev) => {
        const next = { ...prev };
        delete next[currentSlot.uid];
        return next;
      });
      setRetryNonceMap((prev) => ({
        ...prev,
        [currentQ.dedupeKey]: (prev[currentQ.dedupeKey] ?? 0) + 1,
      }));
      showToast('已重置该道强化题并重新乱序选项，可直接重新作答');
      return;
    }
    onResetQuestionRound(currentQ.dedupeKey);
    if (isReviewRedoTab) {
      setTabRedoAnswered((prev) => {
        const next = { ...prev };
        delete next[currentQ.dedupeKey];
        return next;
      });
    }
    setRetryNonceMap((prev) => ({
      ...prev,
      [currentQ.dedupeKey]: (prev[currentQ.dedupeKey] ?? 0) + 1,
    }));
    setShowAnswerMap((m) => ({ ...m, [currentQ.dedupeKey]: false }));
    showToast('已重置当前题目并重新乱序选项');
  };

  const handleGenerateStandardExam = (nextStrategy?: StandardExamStrategy) => {
    if (!dataset) return;
    const strat = nextStrategy ?? stdStrategy;
    const picked = buildStandardExamSet(dataset.questions, chapters, strat, practiceState);
    const nextNo = stdExamNo + 1;
    setStdStrategy(strat);
    setStdExamNo(nextNo);
    setStdSessionIds(picked.map((q) => q.id));
    reinforceQueueRef.current = [];
    reinforceRetryMapRef.current = {};
    setReinforceQueue([]);
    setReinforceRetryMap({});
    setSingleDrillId(null);
    setTypeFilter('all');
    onStartNewRound(-(2000 + nextNo), picked.map((q) => q.dedupeKey));
    setCurIndex(0);
    setLastSubmission(null);
    setShowAnswerMap({});
    showToast(`已生成考场标准模拟卷 #${nextNo} · ${STRATEGY_META[strat].label}`);
  };

  const handleExportWrongMd = () => {
    if (wrongQuestions.length === 0) {
      showToast('当前错题本为空，无需导出');
      return;
    }
    const md = buildWrongBookMarkdown(SITE_CONFIG.brandTitle, wrongQuestions, practiceState);
    const slug = isYauSite ? 'yau' : 'zpy';
    downloadMarkdownFile(`${slug}-wrong-questions-${new Date().toISOString().slice(0, 10)}.md`, md);
    showToast(`已导出错题本 Markdown，共 ${wrongQuestions.length} 题`);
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
    showToast(`已导出标准模拟卷 #${stdExamNo}，含参考解答 .md`);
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
    showToast('已复制精讲提问词，含题干、教材页码与草稿');
  };

  const handleScreenshotCurrentQuestion = async (forceDownload = false) => {
    if (!currentQ || !currentSlot) return;
    const busyId = currentSlot.uid;
    if (screenshotBusyKey === busyId) return;
    setScreenshotBusyKey(busyId);

    const hasOptions = currentQ.options.length > 0 && Boolean(currentShuffled);
    let selectedDisplayLabels: string[] = [];
    let draftText = '';
    let symbolicLatex = '';
    let selfRatingLabel = '';

    if (hasOptions && currentShuffled) {
      const sel = isReinforceSlot
        ? retryLocal?.selected ?? []
        : isFreshRedoSlot && Boolean(practiceState.submittedKeys[currentQ.dedupeKey])
          ? []
          : practiceState.selectedOptions[currentQ.dedupeKey] ?? [];
      selectedDisplayLabels = sel.map((k) => currentShuffled.origToDisplay[k] ?? k).sort();
    } else {
      draftText = isReinforceSlot
        ? retryLocal?.note ?? ''
        : practiceState.selfNotes[currentQ.dedupeKey] ?? '';
      const domMf = quizAreaRef.current?.querySelector('math-field') as
        | (HTMLElement & { value?: string })
        | null;
      symbolicLatex = (domMf?.value ?? symbolicLatexRef.current[currentQ.dedupeKey] ?? '').trim();
      const subjRating = isReinforceSlot
        ? retryLocal?.rating
        : isFreshRedoSlot
          ? undefined
          : practiceState.selfRatings[currentQ.dedupeKey];
      if (subjRating === 'mastered') selfRatingLabel = '已掌握';
      else if (subjRating === 'fuzzy') selfRatingLabel = '有点模糊';
      else if (subjRating === 'missed') selfRatingLabel = '不会';
    }

    const metaBadges: ScreenshotMetaBadge[] = [
      { text: singleDrillQuestion ? '单题精刷' : activeDeckInfo.title, tone: 'accent' },
      { text: currentQ.type },
    ];
    if ((currentQ.answerKeys?.length ?? 0) > 1) {
      metaBadges.push({ text: '多选', tone: 'accent' });
    }
    if (currentQ.score) {
      metaBadges.push({ text: currentQ.score });
    }
    if (currentQ.sourceLabel) {
      metaBadges.push({ text: currentQ.sourceLabel });
    }

    const res = await captureQuestionToClipboard({
      stemSourceEl: stemCardRef.current,
      optionsSourceEl: hasOptions ? optionListRef.current : null,
      errataSourceEl: currentQ.errata ? errataCardRef.current : null,
      metaBadges,
      hasOptions,
      selectedDisplayLabels,
      draftText,
      symbolicLatex,
      selfRatingLabel,
      footerCaption: `${SITE_CONFIG.brandTitle} · ${singleDrillQuestion ? currentQ.id : `${activeDeckInfo.title} · 第 ${safeIndex + 1}/${displaySlots.length} 题`}`,
      fallbackFilename: `${SITE_CONFIG.appId}-${currentQ.id}.png`,
      forceDownload,
    });

    setScreenshotBusyKey(null);
    if (res.ok) {
      setScreenshotCopiedKey(busyId);
      window.setTimeout(() => {
        setScreenshotCopiedKey((prev) => (prev === busyId ? null : prev));
      }, 2200);
    }
    showToast(res.message);
  };

  const handleScreenshotBrowseQuestion = async (
    q: MockQuestion,
    cardEl: HTMLElement | null,
    forceDownload = false,
  ) => {
    const busyId = `browse:${q.id}`;
    if (screenshotBusyKey === busyId) return;
    setScreenshotBusyKey(busyId);

    const hasOptions = q.options.length > 0;
    const savedSelected = hasOptions ? [...(practiceState.selectedOptions[q.dedupeKey] ?? [])].sort() : [];
    const savedDraft = !hasOptions ? practiceState.selfNotes[q.dedupeKey] ?? '' : '';
    const savedRating = !hasOptions ? practiceState.selfRatings[q.dedupeKey] : undefined;
    const selfRatingLabel =
      savedRating === 'mastered'
        ? '已掌握'
        : savedRating === 'fuzzy'
          ? '有点模糊'
          : savedRating === 'missed'
            ? '不会'
            : '';

    const metaBadges: ScreenshotMetaBadge[] = [
      { text: q.id, tone: 'accent' },
      { text: q.type },
    ];
    if (q.sourceLabel) metaBadges.push({ text: q.sourceLabel });

    const res = await captureQuestionToClipboard({
      stemSourceEl: cardEl,
      metaBadges,
      hasOptions,
      selectedDisplayLabels: savedSelected,
      draftText: savedDraft,
      selfRatingLabel,
      footerCaption: `${SITE_CONFIG.brandTitle} · ${q.id}`,
      fallbackFilename: `${SITE_CONFIG.appId}-${q.id}.png`,
      forceDownload,
    });

    setScreenshotBusyKey(null);
    if (res.ok) {
      setScreenshotCopiedKey(busyId);
      window.setTimeout(() => {
        setScreenshotCopiedKey((prev) => (prev === busyId ? null : prev));
      }, 2200);
    }
    showToast(res.message);
  };

  // Deterministic per-round + per-slot option shuffle (respects visible 「选项自动乱序」 switch)
  const currentShuffled = useMemo(() => {
    if (!currentQ || currentQ.options.length === 0) return null;
    const baseNonce = retryNonceMap[currentQ.dedupeKey] ?? 0;
    const retryNonce = isReinforceSlot
      ? baseNonce + 101 + safeIndex * 7
      : isReviewRedoTab
        ? baseNonce + 53 + reviewRedoRoundNonce * 11
        : baseNonce;
    return buildShuffledOptions(
      currentQ.options,
      (o) => o.key,
      (o) => o.text,
      `${activeDeckInfo.deckId}:${currentQ.dedupeKey}`,
      currentRound,
      retryNonce,
      sessionSalt,
      currentQ.type,
      shuffleEnabled,
    );
  }, [
    currentQ,
    activeDeckInfo.deckId,
    currentRound,
    retryNonceMap,
    sessionSalt,
    shuffleEnabled,
    isReinforceSlot,
    isReviewRedoTab,
    reviewRedoRoundNonce,
    safeIndex,
  ]);

  // Report phone quiz focus mode so bottom tab bar hides while actively answering
  useEffect(() => {
    onQuizFocusChange(bankTab !== 'browse' && bankTab !== 'exercises' && displaySlots.length > 0);
  }, [bankTab, displaySlots.length, onQuizFocusChange]);

  // Track resume progress on paper mode
  useEffect(() => {
    if (bankTab === 'paper' && activeDeckInfo.deckId > 0 && activeDeckInfo.title) {
      onTrackQuizProgress(
        activeDeckInfo.deckId,
        activeDeckInfo.title,
        Math.min(safeIndex, Math.max(0, baseQuestions.length - 1)),
      );
    }
  }, [bankTab, activeDeckInfo.deckId, activeDeckInfo.title, safeIndex, baseQuestions.length, onTrackQuizProgress]);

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
    if (!currentQ || !currentSlot) return;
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
        setCurIndex((i) => Math.min(displaySlots.length - 1, i + 1));
        return;
      }

      if (currentQ.options.length > 0 && currentShuffled) {
        const lockedNow = isReinforceSlot
          ? Boolean(retryLocal?.submitted)
          : isFreshRedoSlot
            ? false
            : Boolean(practiceState.submittedKeys[currentQ.dedupeKey]);
        if (lockedNow) return;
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
          handlePickOption(origKey);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeMethodId,
    bankTab,
    currentQ,
    currentSlot,
    currentShuffled,
    isReinforceSlot,
    isFreshRedoSlot,
    retryLocal,
    practiceState.submittedKeys,
    displaySlots.length,
    quizRuleMode,
    currentRound,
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

    let totalAttemptedUnique = 0;
    if (dataset) {
      for (const q of dataset.questions) {
        const touched =
          Boolean(practiceState.doneKeys[q.dedupeKey]) ||
          Boolean(practiceState.submittedKeys[q.dedupeKey]) ||
          Boolean(practiceState.selfRatings[q.dedupeKey]) ||
          (practiceState.attemptHistory[q.dedupeKey]?.length ?? 0) > 0;
        if (touched) totalAttemptedUnique += 1;
      }
    }

    let deckObjTotal = 0;
    let deckObjDone = 0;
    let deckObjCorrect = 0;
    let deckObjWrong = 0;
    let deckObjPending = 0;
    let deckSubjTotal = 0;
    let deckSubjDone = 0;
    let deckSubjMastered = 0;
    let deckSubjFuzzy = 0;
    let deckSubjMissed = 0;
    let deckSubjUnrated = 0;

    for (const q of baseQuestions) {
      const isFreshRedo = isReviewRedoTab && !tabRedoAnswered[q.dedupeKey];
      if (q.answerKeys && q.answerKeys.length > 0) {
        deckObjTotal += 1;
        if (!isFreshRedo) {
          const g = getGradeResult(q, practiceState);
          const picked = (practiceState.selectedOptions[q.dedupeKey]?.length ?? 0) > 0;
          if (g === 'correct') {
            deckObjDone += 1;
            deckObjCorrect += 1;
          } else if (g === 'wrong') {
            deckObjDone += 1;
            deckObjWrong += 1;
          } else if (picked) {
            deckObjPending += 1;
          }
        }
      } else {
        deckSubjTotal += 1;
        if (!isFreshRedo) {
          const r = practiceState.selfRatings[q.dedupeKey];
          const hasNote = (practiceState.selfNotes[q.dedupeKey]?.trim().length ?? 0) > 0;
          const markedDone =
            Boolean(r) ||
            Boolean(practiceState.doneKeys[q.dedupeKey]) ||
            Boolean(practiceState.submittedKeys[q.dedupeKey]) ||
            hasNote ||
            Boolean(showAnswerMap[q.dedupeKey]);
          if (markedDone) deckSubjDone += 1;
          if (r === 'mastered') deckSubjMastered += 1;
          else if (r === 'fuzzy') deckSubjFuzzy += 1;
          else if (r === 'missed') deckSubjMissed += 1;
          else if (markedDone) deckSubjUnrated += 1;
        }
      }
    }

    const deckGradedCorrect = deckObjCorrect + deckSubjMastered;
    const deckGradedWrong = deckObjWrong + deckSubjMissed;
    const deckGradedFuzzy = deckSubjFuzzy;
    const deckGradedTotal = deckGradedCorrect + deckGradedWrong + deckGradedFuzzy;
    const deckLiveAccPct =
      deckGradedTotal > 0 ? Math.round((deckGradedCorrect / deckGradedTotal) * 100) : null;
    const deckTotalDone = deckObjDone + deckObjPending + deckSubjDone;

    return {
      totalRounds,
      avgAcc,
      bestAcc,
      latestAcc,
      totalAttemptedUnique,
      deckObjTotal,
      deckObjDone,
      deckObjCorrect,
      deckObjWrong,
      deckObjPending,
      deckGradedCorrect,
      deckGradedWrong,
      deckGradedFuzzy,
      deckGradedTotal,
      deckLiveAccPct,
      deckSubjTotal,
      deckSubjDone,
      deckSubjMastered,
      deckSubjFuzzy,
      deckSubjMissed,
      deckSubjUnrated,
      deckTotalDone,
    };
  }, [dataset, practiceState, baseQuestions, showAnswerMap, isReviewRedoTab, tabRedoAnswered]);

  // Weak-spot analysis by question type & chapter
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
    handleDrillWrongIds(pickedIds, `专练 · ${label} · ${pickedIds.length} 题`);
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
    const title = `交错混刷 · ${chTag} · ${picked.length} 题`;

    onStartNewRound(nextSid, picked.map((q) => q.dedupeKey));
    setCustomSessionId(nextSid);
    setCustomSessionIds(picked.map((q) => q.id));
    setCustomSessionTitle(title);
    setTypeFilter('all');
    reinforceQueueRef.current = [];
    reinforceRetryMapRef.current = {};
    setReinforceQueue([]);
    setReinforceRetryMap({});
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
    setTypeFilter('all');
    setSingleDrillId(null);
    reinforceQueueRef.current = [];
    reinforceRetryMapRef.current = {};
    setReinforceQueue([]);
    setReinforceRetryMap({});
    setBankTab('custom');
    setCurIndex(0);
    setLastSubmission(null);
    setShowAnswerMap({});
  };

  const handleSubmitRoundNow = () => {
    if (baseQuestions.length === 0) return;
    const elapsed =
      quizRuleMode === 'exam' ? Math.max(1, timerDurationMin * 60 - timerRemainingSec) : null;
    setTimerRunning(false);
    const sub = onSubmitExamRound(
      activeDeckInfo.deckId,
      activeDeckInfo.title,
      currentRound,
      baseQuestions,
    );
    setLastSubmission(sub);
    setLastSubmissionElapsedSec(elapsed);
    setShowDashboard(true);
    const rev: Record<string, boolean> = {};
    const missedInRound: MockQuestion[] = [];
    baseQuestions.forEach((q) => {
      rev[q.dedupeKey] = true;
      const sel = practiceState.selectedOptions[q.dedupeKey] ?? [];
      if (q.answerKeys?.length) {
        if (sel.length > 0 && !isExactMatch(sel, q.answerKeys)) {
          missedInRound.push(q);
        }
      } else if (practiceState.selfRatings[q.dedupeKey] === 'missed') {
        missedInRound.push(q);
      }
    });
    setShowAnswerMap((prev) => ({ ...prev, ...rev }));
    if (missedInRound.length > 0 && !isReviewRedoTab) {
      triggerReinforcementForMisses(missedInRound, false, true);
      showToast(
        `已结算第 ${sub.round} 轮 · 正确率 ${sub.accuracyPct}%，已为 ${missedInRound.length} 道错题追加闯关队列`,
      );
    } else {
      showToast(`已结算第 ${sub.round} 轮 · 正确率 ${sub.accuracyPct}%`);
    }
  };
  autoSubmitRef.current = handleSubmitRoundNow;

  const handleExportBackup = () => {
    onExportUnifiedBackup();
    showToast('已导出全站学习进度与笔记备份 JSON v2');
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
    const totalPct =
      baseQuestions.length > 0
        ? Math.round((dashboardStats.deckTotalDone / baseQuestions.length) * 100)
        : 0;

    const renderBaseCell = (q: MockQuestion, idx: number) => {
      const isObj = q.options.length > 0;
      const isFreshRedoCell = isReviewRedoTab && !tabRedoAnswered[q.dedupeKey];
      const grade = isFreshRedoCell ? 'ungraded' : getGradeResult(q, practiceState);
      const picked = isFreshRedoCell
        ? false
        : (practiceState.selectedOptions[q.dedupeKey]?.length ?? 0) > 0;
      const rating = isFreshRedoCell ? undefined : practiceState.selfRatings[q.dedupeKey];
      const hasNote = (practiceState.selfNotes[q.dedupeKey]?.trim().length ?? 0) > 0;
      const isViewed = Boolean(showAnswerMap[q.dedupeKey]);
      const isSubjDoneRaw =
        !isObj &&
        !isFreshRedoCell &&
        (Boolean(practiceState.doneKeys[q.dedupeKey]) ||
          Boolean(practiceState.submittedKeys[q.dedupeKey]) ||
          hasNote ||
          isViewed);

      const isOk = grade === 'correct' || rating === 'mastered';
      const isWrong = grade === 'wrong' || rating === 'missed';
      const isFuzzy = !isOk && !isWrong && rating === 'fuzzy';
      const isSubjDone = !isOk && !isWrong && !isFuzzy && isSubjDoneRaw;
      const isPending = !isOk && !isWrong && !isFuzzy && !isSubjDone && picked;
      const isCurrent = idx === safeIndex;

      let cls = 'sheet-cell num';
      if (isCurrent) cls += ' sheet-cell--active';
      if (isOk) cls += ' sheet-cell--ok';
      else if (isWrong) cls += ' sheet-cell--wrong';
      else if (isFuzzy) cls += ' sheet-cell--fuzzy';
      else if (isSubjDone) cls += ' sheet-cell--done';
      else if (isPending) cls += ' sheet-cell--picked';

      const statusLabel = isOk
        ? isObj
          ? '正确'
          : '主观已掌握'
        : isWrong
          ? isObj
            ? '错误'
            : '主观不会'
          : isFuzzy
            ? '主观模糊'
            : isSubjDone
              ? hasNote
                ? '主观已写草稿'
                : '主观已看解析待自评'
              : isPending
                ? '已选待交'
                : '未作答';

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
          aria-label={`第 ${idx + 1} 题 ${q.type} ${statusLabel}`}
          title={`第 ${idx + 1} 题 · ${q.type} · ${statusLabel}`}
        >
          <span className="sheet-cell__num">{idx + 1}</span>
          {isOk && <Check size={10} className="sheet-cell__mark" aria-hidden="true" />}
          {isWrong && <X size={10} className="sheet-cell__mark" aria-hidden="true" />}
          {isFuzzy && (
            <span className="sheet-cell__glyph" aria-hidden="true">
              ~
            </span>
          )}
          {isSubjDone && (
            <span className="sheet-cell__glyph sheet-cell__glyph--done" aria-hidden="true">
              ✎
            </span>
          )}
          {isPending && <span className="sheet-cell__dot" aria-hidden="true" />}
        </button>
      );
    };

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
          {baseQuestions.length > 0 && (
            <span className="badge badge--accent num">
              已做 {dashboardStats.deckTotalDone}/{baseQuestions.length}
            </span>
          )}
        </div>

        {/* Live Unified Accuracy Strip (syncs BOTH objective grades AND subjective self-ratings) */}
        {baseQuestions.length > 0 && (
          <div className="sheet-live-acc num" aria-label="当前试卷实时正确率">
            <span className="sheet-live-acc__ok">对 {dashboardStats.deckGradedCorrect} 题</span>
            <span className="sheet-live-acc__sep">·</span>
            <span className="sheet-live-acc__err">错 {dashboardStats.deckGradedWrong} 题</span>
            {dashboardStats.deckGradedFuzzy > 0 && (
              <>
                <span className="sheet-live-acc__sep">·</span>
                <span className="sheet-live-acc__fuzzy">模糊 {dashboardStats.deckGradedFuzzy}</span>
              </>
            )}
            <strong
              className={
                dashboardStats.deckLiveAccPct === null
                  ? 'sheet-live-acc__pct'
                  : dashboardStats.deckLiveAccPct >= 80
                    ? 'sheet-live-acc__pct sheet-live-acc__pct--good'
                    : dashboardStats.deckLiveAccPct >= 60
                      ? 'sheet-live-acc__pct sheet-live-acc__pct--mid'
                      : 'sheet-live-acc__pct sheet-live-acc__pct--bad'
              }
            >
              实时 {dashboardStats.deckLiveAccPct !== null ? `${dashboardStats.deckLiveAccPct}%` : '—'}
            </strong>
          </div>
        )}

        {baseQuestions.length > 0 && (
          <div className="sheet-progress">
            <div className="mini-progress mini-progress--md">
              <span className="mini-progress__fill" style={{ width: `${totalPct}%` }} />
            </div>
            {(dashboardStats.deckSubjTotal > 0 || dashboardStats.deckObjPending > 0) && (
              <div className="sheet-progress__meta num">
                {dashboardStats.deckObjTotal > 0 && (
                  <span>
                    客观 {dashboardStats.deckObjDone + dashboardStats.deckObjPending}/{dashboardStats.deckObjTotal}
                    {dashboardStats.deckObjDone > 0 || dashboardStats.deckObjPending > 0
                      ? ` · 对${dashboardStats.deckObjCorrect} 错${dashboardStats.deckObjWrong}${
                          dashboardStats.deckObjPending > 0 ? ` 待交${dashboardStats.deckObjPending}` : ''
                        }`
                      : ''}
                  </span>
                )}
                {dashboardStats.deckSubjTotal > 0 && (
                  <span>
                    解答 {dashboardStats.deckSubjDone}/{dashboardStats.deckSubjTotal}
                    {dashboardStats.deckSubjDone > 0
                      ? ` · 掌握${dashboardStats.deckSubjMastered} 模糊${dashboardStats.deckSubjFuzzy} 不会${dashboardStats.deckSubjMissed}${
                          dashboardStats.deckSubjUnrated > 0 ? ` 待评${dashboardStats.deckSubjUnrated}` : ''
                        }`
                      : ''}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        <div className="sheet-grid">
          {(singleDrillQuestion ? [singleDrillQuestion] : baseQuestions).map((q, idx) =>
            renderBaseCell(q, idx),
          )}
        </div>

        {/* Dynamic Wrong-Question Reinforcement Gauntlet Tray (ds-exam-studio parity) */}
        {!singleDrillQuestion && reinforceQueue.length > 0 && (() => {
          const retryTotal = reinforceQueue.filter((e) => e.role === 'retry').length;
          const relTotal = reinforceQueue.length - retryTotal;
          let reinfDone = 0;
          let reinfOk = 0;
          let reinfWrong = 0;
          let reinfFuzzy = 0;
          for (const entry of reinforceQueue) {
            const st = reinforceRetryMap[entry.uid];
            if (!st) continue;
            if (st.submitted) {
              reinfDone += 1;
              if (entry.question.answerKeys?.length) {
                if (isExactMatch(st.selected, entry.question.answerKeys)) reinfOk += 1;
                else reinfWrong += 1;
              } else if (st.rating === 'mastered') {
                reinfOk += 1;
              } else if (st.rating === 'missed') {
                reinfWrong += 1;
              } else if (st.rating === 'fuzzy') {
                reinfFuzzy += 1;
              }
            } else if (st.note && st.note.trim().length > 0) {
              reinfDone += 1;
            }
          }
          let relCounter = 0;
          return (
            <div className="sheet-reinforce-block" aria-label="错题强化闯关题号">
              <div className="sheet-reinforce-block__head">
                <span className="sheet-reinforce-block__title num">
                  <Zap size={12} aria-hidden="true" />
                  错题强化闯关 · 重 {retryTotal} · 关 {relTotal}
                </span>
                <button
                  type="button"
                  className="btn btn--ghost btn--xs"
                  onClick={() => {
                    reinforceQueueRef.current = [];
                    reinforceRetryMapRef.current = {};
                    setReinforceQueue([]);
                    setReinforceRetryMap({});
                    persistReinforceState(deckReinfKey, [], {}, true);
                    if (safeIndex >= baseQuestions.length) {
                      setCurIndex(Math.max(0, baseQuestions.length - 1));
                    }
                    showToast('已清空当前轮次的错题强化队列');
                  }}
                >
                  清空
                </button>
              </div>
              <div className="sheet-reinforce-block__meta num">
                <span>强化已做 {reinfDone}/{reinforceQueue.length}</span>
                {reinfOk + reinfWrong + reinfFuzzy > 0 && (
                  <span>
                    对 {reinfOk} · 错 {reinfWrong}
                    {reinfFuzzy > 0 ? ` · 模糊 ${reinfFuzzy}` : ''}
                  </span>
                )}
              </div>
              <div
                className={
                  reinforceQueue.length > 15
                    ? 'sheet-grid-tray sheet-grid-tray--reinf'
                    : 'sheet-grid-tray'
                }
              >
                <div className="sheet-grid sheet-grid--unbounded">
                  {reinforceQueue.map((entry, rIdx) => {
                    const slotIndex = baseQuestions.length + rIdx;
                    const q = entry.question;
                    const isCurrent = slotIndex === safeIndex;
                    let isOk = false;
                    let isWrong = false;
                    let isFuzzy = false;
                    let isDone = false;

                    const st = reinforceRetryMap[entry.uid];
                    if (st?.submitted) {
                      if (q.answerKeys?.length) {
                        isOk = isExactMatch(st.selected, q.answerKeys);
                        isWrong = !isOk;
                      } else if (st.rating === 'mastered') {
                        isOk = true;
                      } else if (st.rating === 'missed') {
                        isWrong = true;
                      } else if (st.rating === 'fuzzy') {
                        isFuzzy = true;
                      } else {
                        isDone = true;
                      }
                    } else if (st?.note && st.note.trim().length > 0) {
                      isDone = true;
                    }

                    const isRetryEntry = entry.role === 'retry';
                    if (!isRetryEntry) relCounter += 1;
                    const badgeLabel = isRetryEntry
                      ? entry.repeatIndex
                        ? `重${entry.repeatIndex}`
                        : '重'
                      : `关${relCounter}`;

                    let cls = `sheet-cell sheet-cell--reinforce ${
                      isRetryEntry ? 'sheet-cell--reinf-retry' : 'sheet-cell--reinf-rel'
                    } num`;
                    if (isCurrent) cls += ' sheet-cell--active';
                    if (isOk) cls += ' sheet-cell--ok';
                    else if (isWrong) cls += ' sheet-cell--wrong';
                    else if (isFuzzy) cls += ' sheet-cell--fuzzy';
                    else if (isDone) cls += ' sheet-cell--done';

                    const reasonSummary = entry.reasons.length > 0 ? entry.reasons.join(' · ') : entry.tag;
                    return (
                      <button
                        key={entry.uid}
                        type="button"
                        className={cls}
                        onClick={() => {
                          setCurIndex(slotIndex);
                          setActiveMethodId(null);
                          onSelectCell?.();
                        }}
                        aria-label={`强化第 ${rIdx + 1} 题 ${badgeLabel} ${reasonSummary}`}
                        title={`强化 +${rIdx + 1} · ${badgeLabel} · ${reasonSummary} · ${q.id}`}
                      >
                        <span className="sheet-cell__num">{badgeLabel}</span>
                        {isOk && <Check size={10} className="sheet-cell__mark" aria-hidden="true" />}
                        {isWrong && <X size={10} className="sheet-cell__mark" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>
              {reinforceQueue.length > 15 && (
                <div className="sheet-reinf-tray-foot num">
                  <span>共追加 {reinforceQueue.length} 题 · 重刷 {retryTotal} + 关联 {relTotal}</span>
                  <span>↕ 框内滚动查看</span>
                </div>
              )}
            </div>
          );
        })()}

        <div className="sheet-legend" aria-label="答题卡状态图例">
          <span className="sheet-legend__item">
            <span className="sheet-legend__dot sheet-legend__dot--ok">✓</span>正确/掌握
          </span>
          <span className="sheet-legend__item">
            <span className="sheet-legend__dot sheet-legend__dot--wrong">✕</span>错误/不会
          </span>
          <span className="sheet-legend__item">
            <span className="sheet-legend__dot sheet-legend__dot--fuzzy">~</span>模糊
          </span>
          <span className="sheet-legend__item">
            <span className="sheet-legend__dot sheet-legend__dot--done">✎</span>已作答
          </span>
          <span className="sheet-legend__item">
            <span className="sheet-legend__dot sheet-legend__dot--picked">•</span>待交
          </span>
          <span className="sheet-legend__item">
            <span className="sheet-legend__dot sheet-legend__dot--reinf-retry">重</span>原题重刷
          </span>
          <span className="sheet-legend__item">
            <span className="sheet-legend__dot sheet-legend__dot--reinf-rel">关</span>同考点题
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
          {!isReviewRedoTab && !singleDrillQuestion && deckWrongQuestions.length > 0 && (
            <button
              type="button"
              className="btn btn--accent-outline btn--full"
              onClick={() => {
                handleDrillWrongIds(
                  deckWrongQuestions.map((q) => q.id),
                  `错题重做 · ${activeDeckInfo.title} · ${deckWrongQuestions.length} 题`,
                );
                onSelectCell?.();
              }}
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>重做错题 · {deckWrongQuestions.length} 题</span>
            </button>
          )}
          {!isReviewRedoTab && !singleDrillQuestion && deckWrongQuestions.length > 0 && reinforceQueue.length === 0 && (
            <button
              type="button"
              className="btn btn--secondary btn--full"
              onClick={() => {
                triggerReinforcementForMisses(deckWrongQuestions, false);
                onSelectCell?.();
              }}
            >
              <Zap size={14} aria-hidden="true" />
              <span>生成错题闯关队列</span>
            </button>
          )}
          {isReviewRedoTab ? (
            <button
              type="button"
              className="btn btn--secondary btn--full"
              onClick={() => {
                setTabRedoAnswered({});
                setRetainedReviewKeys([]);
                setShowAnswerMap({});
                setReviewRedoRoundNonce((n) => n + 1);
                reinforceQueueRef.current = [];
                reinforceRetryMapRef.current = {};
                setReinforceQueue([]);
                setReinforceRetryMap({});
                clearStoredReinforceForDeck(bankTab, activeDeckInfo.deckId);
                setCurIndex(0);
                onSelectCell?.();
                showToast('已重置当前页错题重做队列并重新乱序全部选项');
              }}
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>重刷全部错题并重新乱序</span>
            </button>
          ) : (
            <button
              type="button"
              className="btn btn--secondary btn--full"
              onClick={() => {
                onStartNewRound(
                  activeDeckInfo.deckId,
                  baseQuestions.map((q) => q.dedupeKey),
                );
                reinforceQueueRef.current = [];
                reinforceRetryMapRef.current = {};
                setReinforceQueue([]);
                setReinforceRetryMap({});
                clearStoredReinforceForDeck(bankTab, activeDeckInfo.deckId);
                setLastSubmission(null);
                setShowAnswerMap({});
                setCurIndex(0);
                onSelectCell?.();
              }}
            >
              <Play size={14} aria-hidden="true" />
              <span>开第 {currentRound + 1} 轮重刷</span>
            </button>
          )}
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
      setTypeFilter('all');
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
                title={`${m.title} · ${m.textbookRefs.length} 处教材精确页 · ${m.exercises.length} 道配套习题`}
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
              <span>返回当前题目 · 第 {safeIndex + 1} 题</span>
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

  const crossSiteItemsForCurrentQ = currentQ ? getCrossSiteLinksForMockQuestion(currentQ) : [];
  const currentMockOriginUrl =
    bankTab === 'paper'
      ? buildCurrentOriginUrl({
          view: 'mockbank',
          paper: selectedPaperId,
          q: Math.min(safeIndex, Math.max(0, baseQuestions.length - 1)),
        })
      : buildCurrentOriginUrl({ view: 'mockbank' });

  return (
    <div className="mock-page">
      <ToastNotice message={toastMsg} />

      {/* Page Header */}
      <header className="page-header">
        <div className="page-header__main">
          <h1>在线刷题</h1>
          <p className="page-header__sub">
            {dataset.papers.length} 套完整试卷共 {dataset.summary.totalQuestions} 题 ·{' '}
            {dataset.summary.gradableCount} 道自动判分 · {dataset.summary.errataCount} 处原卷勘误，支持多轮重刷、错题自动解锁重做与同考点闯关。
          </p>
        </div>
        <div className="page-header__meta">
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => setShowDashboard((v) => !v)}
          >
            <TrendingUp size={14} aria-hidden="true" />
            <span>{showDashboard ? '收起曲线' : `正确率曲线 · ${dashboardStats.totalRounds}`}</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={handleExportWrongMd}
            title="将当前错题本导出为可打印 Markdown，含解析与教材页码"
          >
            <FileText size={14} aria-hidden="true" />
            <span>导出错题 .md</span>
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
            summary="支持「即时判分」和「整卷模考」双模式；键盘 A–D 或 1–4 快速作答，← / → 切换题目。答错后自动在文末追加 3 遍原题重做与同考点关联闯关题，进入错题本或今日复习时自动解锁重做。"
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

      {/* First-visit Slim Bar OR Full 5-KPI + Chart Dashboard */}
      {dashboardStats.totalRounds === 0 && !showDashboard ? (
        <div className="slim-stats-bar" aria-label="刷题进度摘要">
          <div className="slim-stats-bar__info num">
            <TrendingUp size={15} aria-hidden="true" />
            <span>
              已刷覆盖 <strong>{dashboardStats.totalAttemptedUnique}</strong> /{' '}
              <strong>{dataset.summary.totalQuestions}</strong> 题 · 错题本{' '}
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
                  继续上次 · 套卷 {resumeState.paperId}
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
          <div className="kpi-grid kpi-grid--5">
            <div className="kpi-tile">
              <span className="kpi-tile__icon kpi-tile__icon--info" aria-hidden="true">
                <ClipboardCheck size={18} />
              </span>
              <div className="kpi-tile__body">
                <span className="kpi-tile__val num">
                  {dashboardStats.totalAttemptedUnique} / {dataset.summary.totalQuestions}
                </span>
                <span className="kpi-tile__label">已刷总覆盖</span>
              </div>
            </div>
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
                <span className="kpi-tile__label">历史平均 / 最高</span>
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
                  <strong>自信度校准曲线 · Confidence vs. Accuracy</strong>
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
                          {b.total > 0 ? `${b.accuracyPct}% · ${b.correct}/${b.total}` : '暂无记录'}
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
                              ? `对 ${row.correct}/${row.attempted} · ${row.accPct}% · 共 ${row.total} 题`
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
                              ? `对 ${row.correct}/${row.attempted} · ${row.accPct}% · 共 ${row.total} 题`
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
                                        `重刷错题 · ${sub.paperTitle ?? '历史轮次'} 第${sub.round}轮`,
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
                if (id !== 'browse' && id !== 'exercises') {
                  setTypeFilter('all');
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
                <span>导出 {stdTotalPts} 分试卷 .md</span>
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

      {/* Mode A: Paper Selector with Prev/Next Buttons + Direct In-Site Source PDF */}
      {bankTab === 'paper' && (
        <div className="paper-picker-bar">
          <div className="paper-picker-nav">
            <button
              type="button"
              className="btn btn--secondary btn--sm paper-picker-nav__step"
              disabled={!paperNavInfo.prevPaper}
              title={paperNavInfo.prevPaper ? `切到上一套：${paperNavInfo.prevPaper.title}` : '已是第一套'}
              onClick={() => {
                if (!paperNavInfo.prevPaper) return;
                setSelectedPaperId(paperNavInfo.prevPaper.id);
                setCurIndex(0);
                setLastSubmission(null);
              }}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              <span>上一套</span>
            </button>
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
            <button
              type="button"
              className="btn btn--secondary btn--sm paper-picker-nav__step"
              disabled={!paperNavInfo.nextPaper}
              title={paperNavInfo.nextPaper ? `切到下一套：${paperNavInfo.nextPaper.title}` : '已是最后一套'}
              onClick={() => {
                if (!paperNavInfo.nextPaper) return;
                setSelectedPaperId(paperNavInfo.nextPaper.id);
                setCurIndex(0);
                setLastSubmission(null);
              }}
            >
              <span>下一套</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>

          {paperNavInfo.pdfTarget && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => onOpenPdf(paperNavInfo.pdfTarget!)}
              title={`站内翻阅：${paperNavInfo.pdfTarget.title}`}
            >
              <FileText size={14} aria-hidden="true" />
              <span>查看原卷 PDF</span>
            </button>
          )}
        </div>
      )}

      {/* Permanent Type Filter Bar + Visible Option Shuffle Switch (ds-exam-studio parity) */}
      {bankTab !== 'browse' && bankTab !== 'exercises' && !singleDrillQuestion && (
        <div className="type-filter-bar" aria-label="题型筛选与选项乱序控制">
          <ScrollStrip role="group" ariaLabel="按题型筛选当前队列" className="type-filter-bar__strip">
            {(
              [
                ['all', '全部题型'],
                ['单选题', '单选题'],
                ['多选题', '多选题'],
                ['判断题', '判断题'],
                ['填空题', '填空题'],
                ['问答题', '问答题'],
              ] as Array<[TypeFilter, string]>
            )
              .filter(([key]) => key === 'all' || (typeFilterCounts[key] ?? 0) > 0 || typeFilter === key)
              .map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={typeFilter === key ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                  aria-pressed={typeFilter === key}
                  onClick={() => {
                    setTypeFilter(key);
                    setCurIndex(0);
                  }}
                >
                  <span>{label}</span>
                  <span className="chip__count num">{typeFilterCounts[key] ?? 0}</span>
                </button>
              ))}
          </ScrollStrip>
          <div className="type-filter-bar__right">
            <ToggleSwitch
              id="option-shuffle-switch"
              checked={shuffleEnabled}
              onChange={handleToggleShuffle}
              label="选项自动乱序"
            />
          </div>
        </div>
      )}

      {/* Mode B: Interleaved Mixed Drill (Default Recommended Mode) */}
      {bankTab === 'custom' && (
        <>
          <div className="interleave-banner" role="note" aria-label="交错混刷学习科学说明">
            <span>
              <strong>默认已开启跨模块交错混刷：</strong>
              交替切换 6 大模块会让你觉得更费劲，但 Samani &amp; Pan 于 <em>npj Science of Learning</em> 2021 的实证研究表明，交错练习在迁移测试上的中位数成绩比按章集中刷高出 <strong>+50%～+125%</strong>。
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
        <section className="role-card role-card--answer submission-banner" aria-label="交卷成绩单">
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
                正确率 {lastSubmission.accuracyPct}% · {lastSubmission.objectiveCorrect} /{' '}
                {lastSubmission.objectiveTotal} 客观题
              </span>
              {lastSubmissionElapsedSec !== null && (
                <span className="badge num">
                  <Clock size={12} aria-hidden="true" />
                  用时 {formatCountdown(lastSubmissionElapsedSec)} · 均题{' '}
                  {Math.max(1, Math.round(lastSubmissionElapsedSec / Math.max(1, lastSubmission.totalQuestions)))}s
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
                  baseQuestions.map((q) => q.dedupeKey),
                );
                reinforceQueueRef.current = [];
                reinforceRetryMapRef.current = {};
                setReinforceQueue([]);
                setReinforceRetryMap({});
                clearStoredReinforceForDeck(bankTab, activeDeckInfo.deckId);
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
                    `消灭错题 · ${lastSubmission.wrongQuestionIds.length} 题`,
                  )
                }
              >
                重刷 {lastSubmission.wrongQuestionIds.length} 道错题
              </button>
            )}
          </div>
        </section>
      )}

      {/* Wrong-Book / SRS Unlocked Redo Control Bar */}
      {isReviewRedoTab && !singleDrillQuestion && baseQuestions.length > 0 && (
        <div className="reinforce-banner wrong-redo-banner" role="region" aria-label="错题重做控制栏">
          <div className="reinforce-banner__main">
            <RotateCcw size={16} aria-hidden="true" />
            <span>
              <strong>错题重做模式已自动解锁：</strong>
              所有选项已解锁并重新乱序，直接点击选项即可重做；已重做{' '}
              <strong className="num">
                {Object.keys(tabRedoAnswered).length}/{baseQuestions.length}
              </strong>{' '}
              题，答对后离开此页自动移出待消灭列表，答错将继续触发原题重做与同考点闯关。
            </span>
          </div>
          <div className="btn-group">
            <button
              type="button"
              className="btn btn--primary btn--xs"
              onClick={() => {
                setTabRedoAnswered({});
                setRetainedReviewKeys([]);
                setShowAnswerMap({});
                setReviewRedoRoundNonce((n) => n + 1);
                reinforceQueueRef.current = [];
                reinforceRetryMapRef.current = {};
                setReinforceQueue([]);
                setReinforceRetryMap({});
                clearStoredReinforceForDeck(bankTab, activeDeckInfo.deckId);
                setCurIndex(0);
                showToast('已重置当前页错题重做队列并重新乱序全部选项');
              }}
            >
              重新乱序再刷一轮
            </button>
          </div>
        </div>
      )}

      {/* Interactive Quiz Workbench */}
      {((bankTab !== 'browse' && bankTab !== 'exercises') || Boolean(singleDrillQuestion)) && (
        <>
          {displaySlots.length === 0 ? (
            <EmptyState
              icon={bankTab === 'wrong' ? <CheckCircle2 size={24} /> : <Layers size={24} />}
              title={
                typeFilter !== 'all'
                  ? `当前队列下暂无「${typeFilter}」`
                  : bankTab === 'custom'
                    ? '还未生成冲刺卷'
                    : bankTab === 'srs'
                      ? '今日待复习错题已全部清空'
                      : bankTab === 'wrong'
                        ? '错题本目前为空'
                        : bankTab === 'bookmark'
                          ? '收藏夹暂无题目'
                          : '当前筛选下暂无题目'
              }
              description={
                typeFilter !== 'all'
                  ? '可切回「全部题型」查看完整题目。'
                  : bankTab === 'custom'
                    ? '选择模块与题量后，一键抽取一套可自动计分的交错混刷卷。'
                    : bankTab === 'srs'
                      ? srsScheduledCount > 0
                        ? `当前有 ${srsScheduledCount} 道错题已按间隔复习排期，到期后自动提醒。`
                        : '刷题答错的题目会自动进入间隔复习队列。'
                      : bankTab === 'wrong'
                        ? '在套卷或交错混刷中作答，答错的题目会自动归集到这里并开放重做。'
                        : '可切换其他套卷或恢复全部题型。'
              }
              action={
                typeFilter !== 'all' ? (
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => {
                      setTypeFilter('all');
                      setCurIndex(0);
                    }}
                  >
                    显示全部题型
                  </button>
                ) : bankTab === 'custom' ? (
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={handleGenerateCustomQuiz}
                  >
                    <Shuffle size={14} aria-hidden="true" />
                    <span>快速生成交错混刷卷</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => {
                      setBankTab('paper');
                      setTypeFilter('all');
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
              ) : currentQ && currentSlot ? (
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

                  {/* Dynamic Mistake Reinforcement Banner */}
                  {!singleDrillQuestion && reinforceQueue.length > 0 && (() => {
                    const retryCnt = reinforceQueue.filter((e) => e.role === 'retry').length;
                    const relCnt = reinforceQueue.length - retryCnt;
                    return (
                      <div className="reinforce-banner" role="status">
                        <div className="reinforce-banner__main">
                          <Zap size={15} aria-hidden="true" />
                          <span>
                            <strong>错题闯关已激活：</strong>
                            文末已交错追加 <strong className="num">{retryCnt}</strong> 遍原题重做与{' '}
                            <strong className="num">{relCnt}</strong> 道同考点关联题，强化槽位独立计分且自动重新乱序。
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
                            跳至闯关区
                          </button>
                          <button
                            type="button"
                            className="btn btn--ghost btn--xs"
                            onClick={() => {
                              reinforceQueueRef.current = [];
                              reinforceRetryMapRef.current = {};
                              setReinforceQueue([]);
                              setReinforceRetryMap({});
                              persistReinforceState(deckReinfKey, [], {}, true);
                              if (safeIndex >= baseQuestions.length) {
                                setCurIndex(Math.max(0, baseQuestions.length - 1));
                              }
                            }}
                          >
                            清空追加
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Question Meta Header */}
                  <header className="quiz-card-head">
                    <div className="badge-row">
                      {currentSlot.isReinforce && currentSlot.reinforceEntry && (
                        <span
                          className={
                            currentSlot.reinforceEntry.role === 'retry'
                              ? 'badge badge--reinf-retry'
                              : 'badge badge--reinf-rel'
                          }
                          title={currentSlot.reinforceEntry.reasons.join(' · ')}
                        >
                          <Zap size={11} aria-hidden="true" />
                          {currentSlot.reinforceEntry.role === 'retry' ? '原题重刷' : '同考点闯关'} ·{' '}
                          {currentSlot.reinforceEntry.tag}
                        </span>
                      )}
                      <span className="badge badge--accent">
                        {singleDrillQuestion ? '单题精刷' : activeDeckInfo.title}
                      </span>
                      <span className="badge num">第 {currentRound} 轮</span>
                      <span className="badge">{currentQ.type}</span>
                      {(currentQ.answerKeys?.length ?? 0) > 1 && (
                        <span className="badge badge--accent">多选</span>
                      )}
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
                      {currentQ.diagramType && LAB_META_BY_ID[currentQ.diagramType] && (
                        <button
                          type="button"
                          className={
                            openLabMap[currentQ.dedupeKey]
                              ? 'btn btn--primary btn--xs'
                              : 'btn btn--secondary btn--xs'
                          }
                          title={`打开配套${THREE_LAB_IDS.has(currentQ.diagramType) ? ' 3D WebGL 交互' : '交互'}可视化实验：${LAB_META_BY_ID[currentQ.diagramType].title}`}
                          onClick={() => {
                            setOpenLabMap((m) => ({
                              ...m,
                              [currentQ.dedupeKey]: true,
                            }));
                            window.setTimeout(() => {
                              labSectionRef.current?.scrollIntoView({
                                behavior: 'smooth',
                                block: 'nearest',
                              });
                            }, 60);
                          }}
                        >
                          {THREE_LAB_IDS.has(currentQ.diagramType) ? (
                            <Box size={14} aria-hidden="true" />
                          ) : (
                            <FlaskConical size={14} aria-hidden="true" />
                          )}
                          <span>
                            {THREE_LAB_IDS.has(currentQ.diagramType) ? '3D 交互图解' : '交互图解'}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        className={
                          screenshotCopiedKey === currentSlot.uid
                            ? 'btn btn--secondary btn--xs qshot-btn--copied'
                            : 'btn btn--secondary btn--xs'
                        }
                        disabled={screenshotBusyKey === currentSlot.uid}
                        title="复制题目、选项与我的作答截图到剪贴板，不含解析；按住 Shift 点击可另存 PNG"
                        aria-label="复制题目、选项与我的作答截图到剪贴板，不含解析"
                        onClick={(e) => void handleScreenshotCurrentQuestion(e.shiftKey)}
                      >
                        {screenshotCopiedKey === currentSlot.uid ? (
                          <Check size={14} aria-hidden="true" />
                        ) : (
                          <Camera size={14} aria-hidden="true" />
                        )}
                        <span>
                          {screenshotBusyKey === currentSlot.uid
                            ? '截图中…'
                            : screenshotCopiedKey === currentSlot.uid
                              ? '已复制截图'
                              : '截图题目'}
                        </span>
                      </button>
                      <button
                        type="button"
                        className={
                          practiceState.bookmarkedKeys[currentQ.dedupeKey]
                            ? 'icon-btn icon-btn--active'
                            : 'icon-btn'
                        }
                        aria-pressed={Boolean(practiceState.bookmarkedKeys[currentQ.dedupeKey])}
                        aria-label={
                          practiceState.bookmarkedKeys[currentQ.dedupeKey] ? '取消收藏该题' : '收藏该题'
                        }
                        title={
                          practiceState.bookmarkedKeys[currentQ.dedupeKey] ? '已收藏，点击取消' : '收藏该题'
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
                        aria-label="重做该题并重新乱序选项"
                        title="重做该题并重新乱序选项"
                        onClick={handleResetCurrentQuestion}
                      >
                        <RotateCcw size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </header>

                  {/* Original Stem Card */}
                  <div className="role-card role-card--question" ref={stemCardRef}>
                    <div className="role-card__meta">
                      <div className="badge-row">
                        <span className="badge badge--ink">
                          {currentSlot.isReinforce
                            ? `强化闯关 +${safeIndex - baseQuestions.length + 1} / ${reinforceQueue.length}`
                            : `原题 · 第 ${safeIndex + 1} / ${baseQuestions.length} 题`}
                        </span>
                        {currentShuffled && (
                          <span className="badge">
                            <Shuffle size={12} aria-hidden="true" />
                            {currentShuffled.isShuffled ? '选项已自动乱序' : '原卷选项顺序'}
                          </span>
                        )}
                      </div>
                      <span className="kbd-tip">快捷键：A–D / 1–4 作答 · ← / → 切题</span>
                    </div>
                    <RichExamContent markdown={currentQ.stemMarkdown} />

                    {/* Inline Embedded Cross-Referenced Problem / Formula Context */}
                    {currentQ.crossRefs && currentQ.crossRefs.length > 0 && (
                      <div className="crossref-embed-box" role="region" aria-label="题面引用关联内容补全">
                        <div className="crossref-embed-box__head">
                          <div className="crossref-embed-box__title">
                            <Link2 size={14} aria-hidden="true" />
                            <strong>题面引用内容补全 · {currentQ.crossRefs.length} 处</strong>
                            <span className="crossref-embed-box__sub">
                              该题引用了其它题目或原书公式，已自动补全在题面内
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
                    <div className="callout callout--warning" ref={errataCardRef}>
                      <AlertTriangle size={16} className="callout__icon" aria-hidden="true" />
                      <div className="callout__body">
                        <strong>{currentQ.errata.tag}：</strong>
                        <RichInline text={currentQ.errata.note} />
                      </div>
                    </div>
                  )}

                  {/* Pre-Solve Method Identification Prompt (Interleaving Skill Builder) */}
                  {bankTab === 'custom' && !isReinforceSlot && (
                    <div className="method-precheck" role="region" aria-label="动笔前判定切入模块">
                      <span className="method-precheck__title">
                        <HelpCircle size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: '4px' }} aria-hidden="true" />
                        交错训练切入判定：该题应归入哪一模块？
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
                                pickedCh && isActual ? 'chip chip--active chip--sm' : 'chip chip--sm'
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
                            ? '✓ 模块归类准确，接下来标定把握度并作答。'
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

                  {/* Selectable Option Cards (isolated per reinforcement slot + unlocked on wrong/SRS redo) */}
                  {currentQ.options.length > 0 && currentShuffled && (() => {
                    const isMulti = currentQ.type === '多选题' || (currentQ.answerKeys?.length ?? 0) > 1;
                    const sel = isReinforceSlot
                      ? retryLocal?.selected ?? []
                      : isFreshRedoSlot && Boolean(practiceState.submittedKeys[currentQ.dedupeKey])
                        ? []
                        : practiceState.selectedOptions[currentQ.dedupeKey] ?? [];
                    const submitted = isReinforceSlot
                      ? Boolean(retryLocal?.submitted)
                      : isFreshRedoSlot
                        ? false
                        : Boolean(practiceState.submittedKeys[currentQ.dedupeKey]);
                    const gradeNow: 'ungraded' | 'correct' | 'wrong' = isReinforceSlot
                      ? !submitted || sel.length === 0 || !currentQ.answerKeys?.length
                        ? 'ungraded'
                        : isExactMatch(sel, currentQ.answerKeys)
                          ? 'correct'
                          : 'wrong'
                      : isFreshRedoSlot
                        ? 'ungraded'
                        : getGradeResult(currentQ, practiceState);
                    const curConf = confidenceMap[currentQ.dedupeKey] ?? 'unsure';
                    const showGraded =
                      submitted ||
                      (isReinforceSlot
                        ? Boolean(retryLocal?.showAns)
                        : Boolean(showAnswerMap[currentQ.dedupeKey]));
                    const selDisplayLabels = sel
                      .map((k) => currentShuffled.origToDisplay[k] ?? k)
                      .sort();
                    const answerDisplayLabels = (currentQ.answerKeys ?? [])
                      .map((k) => currentShuffled.origToDisplay[k] ?? k)
                      .sort();

                    return (
                      <div className="option-list" role="group" aria-label="题目选项" ref={optionListRef}>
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
                              data-user-picked={picked ? '1' : '0'}
                              onClick={() => handlePickOption(originalKey)}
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
                              <strong>高自信误判提醒：</strong>
                              你标了「确定」但答错了，系统已将该题列入 <strong>8 小时加急复习</strong>，建议打开下方交互实验核对物理直觉。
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
                                <span>打开配套交互实验</span>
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
                              {isReinforceSlot
                                ? gradeNow === 'correct'
                                  ? `强化闯关答对 · 选 ${selDisplayLabels.join('')} · 独立计分不覆盖原卷`
                                  : gradeNow === 'wrong'
                                    ? `强化闯关仍错 · 选 ${selDisplayLabels.join('')} · 正确 ${answerDisplayLabels.join('')} · 文末已再追加重做`
                                    : '强化题已提交'
                                : gradeNow === 'correct'
                                  ? isReviewRedoTab
                                    ? `错题重做答对 · 选 ${selDisplayLabels.join('')} · 已标记消灭`
                                    : `已判对锁定 · 选 ${selDisplayLabels.join('')} · 把握度：${CONFIDENCE_META[curConf].label}${
                                        curConf === 'guess' ? ' · 明日回访巩固' : ''
                                      }`
                                  : gradeNow === 'wrong'
                                    ? `已判错锁定 · 选 ${selDisplayLabels.join('')} · 正确 ${answerDisplayLabels.join('')} · 已入错题本并追加闯关`
                                    : '当前轮次已提交锁定'}
                            </span>
                            <button
                              type="button"
                              className="btn btn--ghost btn--xs"
                              onClick={handleResetCurrentQuestion}
                            >
                              <RotateCcw size={13} aria-hidden="true" />
                              <span>重做并重新乱序</span>
                            </button>
                          </div>
                        )}

                        {isMulti && !submitted && (quizRuleMode === 'instant' || isReinforceSlot || isReviewRedoTab) && (
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            style={{ alignSelf: 'flex-start' }}
                            disabled={sel.length === 0}
                            data-screenshot-exclude="true"
                            onClick={handleSubmitMulti}
                          >
                            提交多选答案 · 已选 {selDisplayLabels.join('') || '无'}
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
                    const subjRating = isReinforceSlot
                      ? retryLocal?.rating
                      : isFreshRedoSlot
                        ? undefined
                        : practiceState.selfRatings[currentQ.dedupeKey];
                    const subjNoteValue = isReinforceSlot
                      ? retryLocal?.note ?? ''
                      : practiceState.selfNotes[currentQ.dedupeKey] ?? '';
                    const subjShowAns = isReinforceSlot
                      ? Boolean(retryLocal?.showAns)
                      : Boolean(showAnswerMap[currentQ.dedupeKey]);
                    const subjHasNote = subjNoteValue.trim().length > 0;
                    const subjDone = isReinforceSlot
                      ? Boolean(subjRating) || Boolean(retryLocal?.submitted) || subjHasNote || subjShowAns
                      : !isFreshRedoSlot &&
                        (Boolean(subjRating) ||
                          Boolean(practiceState.doneKeys[currentQ.dedupeKey]) ||
                          Boolean(practiceState.submittedKeys[currentQ.dedupeKey]) ||
                          subjHasNote ||
                          subjShowAns);

                    return (
                      <div className="practice-draft-wrap">
                        <div className="practice-draft-head">
                          <span className="section-hint">
                            {isReinforceSlot
                              ? '强化闯关草稿区，自评不会覆盖原卷历史记录'
                              : isFreshRedoSlot
                                ? '错题重做草稿区，重新回忆推导后点下方自评掌握度'
                                : '主观题作答区，输入后右侧答题卡自动标注 ✎ 已作答'}
                          </span>
                          {subjRating === 'mastered' ? (
                            <span className="badge badge--success">✓ 已掌握</span>
                          ) : subjRating === 'fuzzy' ? (
                            <span className="badge badge--warning">~ 有点模糊</span>
                          ) : subjRating === 'missed' ? (
                            <span className="badge badge--error">✕ 不会 · 已入错题本</span>
                          ) : subjDone ? (
                            <span className="badge badge--accent">✎ 已作答 · 待自评</span>
                          ) : null}
                        </div>
                        <textarea
                          className="textarea"
                          rows={3}
                          placeholder="在这里写下你的推导步骤或最终表达式，也可开启下方「公式键盘 / 符号判等」进行离线符号等价验算…"
                          value={subjNoteValue}
                          onChange={(e) => {
                            if (isReinforceSlot) {
                              const val = e.target.value;
                              updateReinforceAttempts((prev) => ({
                                ...prev,
                                [currentSlot.uid]: {
                                  ...(prev[currentSlot.uid] ?? { selected: [], submitted: false }),
                                  note: val,
                                },
                              }));
                            } else {
                              onUpdateSelfNote(currentQ.dedupeKey, e.target.value);
                            }
                          }}
                        />
                        <div className="practice-draft-actions">
                          <div className="btn-group">
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              onClick={() => {
                                const willOpen = !subjShowAns;
                                if (isReinforceSlot) {
                                  updateReinforceAttempts((prev) => ({
                                    ...prev,
                                    [currentSlot.uid]: {
                                      ...(prev[currentSlot.uid] ?? { selected: [], submitted: false }),
                                      showAns: willOpen,
                                      submitted: willOpen ? true : Boolean(prev[currentSlot.uid]?.submitted),
                                    },
                                  }));
                                } else {
                                  setShowAnswerMap((m) => ({
                                    ...m,
                                    [currentQ.dedupeKey]: willOpen,
                                  }));
                                  if (willOpen && !practiceState.doneKeys[currentQ.dedupeKey]) {
                                    onToggleDone(currentQ.dedupeKey);
                                  }
                                }
                              }}
                            >
                              <Eye size={14} aria-hidden="true" />
                              <span>{subjShowAns ? '隐藏标准答案' : '查看标准答案与解析'}</span>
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
                                className={subjRating === r ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                                onClick={() => handleRateSubjective(r)}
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
                              onLatexChange={(val) => {
                                symbolicLatexRef.current[currentQ.dedupeKey] = val;
                              }}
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

                  {/* Collapsible Matching Interactive Lab (2D + 3D WebGL) */}
                  {currentQ.diagramType && LAB_META_BY_ID[currentQ.diagramType] && (
                    <div ref={labSectionRef}>
                      <div className="lab-inline-toggle">
                        <span className="lab-inline-toggle__label">
                          {THREE_LAB_IDS.has(currentQ.diagramType) ? (
                            <Box size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: '5px' }} aria-hidden="true" />
                          ) : (
                            <FlaskConical size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: '5px' }} aria-hidden="true" />
                          )}
                          <strong>配套交互力学实验：</strong>
                          <RichInline text={LAB_META_BY_ID[currentQ.diagramType].title} />
                          {THREE_LAB_IDS.has(currentQ.diagramType) && (
                            <span className="badge badge--3d badge--xs" style={{ marginLeft: '6px' }}>
                              3D WebGL
                            </span>
                          )}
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
                          {openLabMap[currentQ.dedupeKey]
                            ? '收起交互实验'
                            : THREE_LAB_IDS.has(currentQ.diagramType)
                              ? '展开 3D 实景与 2D 实验'
                              : '展开预测与拖拽实验'}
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
                    !(isReinforceSlot
                      ? retryLocal?.submitted
                      : !isFreshRedoSlot && practiceState.submittedKeys[currentQ.dedupeKey]) &&
                    !(isReinforceSlot ? retryLocal?.showAns : showAnswerMap[currentQ.dedupeKey]) && (
                      <div>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => {
                            if (isReinforceSlot) {
                              updateReinforceAttempts((prev) => ({
                                ...prev,
                                [currentSlot.uid]: {
                                  ...(prev[currentSlot.uid] ?? { selected: [], submitted: false }),
                                  showAns: true,
                                },
                              }));
                            } else {
                              setShowAnswerMap((m) => ({ ...m, [currentQ.dedupeKey]: true }));
                            }
                          }}
                        >
                          <Eye size={14} aria-hidden="true" />
                          <span>提前查看解析</span>
                        </button>
                      </div>
                    )}

                  {/* Revealed Answer & Explanation */}
                  {(isReinforceSlot
                    ? Boolean(retryLocal?.showAns) ||
                      (currentQ.options.length > 0 && Boolean(retryLocal?.submitted))
                    : Boolean(showAnswerMap[currentQ.dedupeKey]) ||
                      (!isFreshRedoSlot &&
                        currentQ.options.length > 0 &&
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
                              当前轮次正确选项：
                              {currentQ.answerKeys
                                .map((k) => currentShuffled.origToDisplay[k] ?? k)
                                .sort()
                                .join('')}
                              {' · '}原卷 {currentQ.answerKeys.join('')}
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
                                  {currentQ.verbatimFolios!.length}，与考点精读实时同步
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
                                  const hasNextQ = safeIndex + 1 < displaySlots.length;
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
                                                setCurIndex((i) => Math.min(displaySlots.length - 1, i + 1));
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
                    <div className="textbook-ref-strip" aria-label="该题对应核心教材与精准起止页码">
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
                              title={`打开 ${ref.bookTitle} · ${ref.topic}，精读第 ${ref.pageNum}–${endPg} 页，共 ${span} 页`}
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

                  {/* Cross-Site Direct Mathematical Support Panel with One-Click Round-Trip Return */}
                  {crossSiteItemsForCurrentQ.length > 0 && (
                    <CrossSiteSupportPanel
                      items={crossSiteItemsForCurrentQ}
                      originLabel={`${activeDeckInfo.title} · 第 ${safeIndex + 1} 题`}
                      originUrlOverride={currentMockOriginUrl}
                      compact
                    />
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
                          PPT {pa.title.slice(0, 14)} P{pa.slideNum}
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
                        title={`该题引用了「${ref.label}」，点击查看出处 P.${ref.page}`}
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
                          引用 · {ref.label} P.{ref.page}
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
                        <span>打开深度精讲</span>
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

                  {/* Per-question Attempt History (Default Collapsed Anti-Spoiler) */}
                  {(practiceState.attemptHistory[currentQ.dedupeKey]?.length ?? 0) > 0 && (() => {
                    const hist = practiceState.attemptHistory[currentQ.dedupeKey];
                    const isOpen = historyExpandedKey === currentSlot.uid;
                    return (
                      <div className="history-box">
                        <button
                          type="button"
                          className="history-spoiler-btn"
                          aria-expanded={isOpen}
                          onClick={() => setHistoryExpandedKey(isOpen ? null : currentSlot.uid)}
                        >
                          <span className="history-spoiler-btn__left num">
                            <History size={13} aria-hidden="true" />
                            <span>
                              历史作答 {hist.length} 次 · {isOpen ? '点击收起' : '默认折叠防透题'}
                            </span>
                          </span>
                          {isOpen ? (
                            <ChevronUp size={14} aria-hidden="true" />
                          ) : (
                            <ChevronDown size={14} aria-hidden="true" />
                          )}
                        </button>
                        {isOpen && (
                          <ul className="attempt-list">
                            {hist.slice(0, 6).map((h, i) => (
                              <li key={i} className="attempt-list__row">
                                <span className="attempt-list__time num">{formatTime(h.ts)}</span>
                                <span className="badge badge--xs num">第 {h.round} 轮</span>
                                {h.selected && (
                                  <span
                                    className={
                                      h.isCorrect ? 'badge badge--xs badge--success' : 'badge badge--xs badge--error'
                                    }
                                  >
                                    {currentShuffled?.isShuffled ? '原卷选' : '选'} {h.selected.join('')} ·{' '}
                                    {h.isCorrect ? '✓' : '✕'}
                                  </span>
                                )}
                                {h.selfRating && (
                                  <span className="badge badge--xs">{RATING_LABELS[h.selfRating]}</span>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })()}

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
                      {safeIndex + 1} / {displaySlots.length}
                    </span>
                    <button
                      type="button"
                      className="btn btn--primary"
                      disabled={safeIndex >= displaySlots.length - 1}
                      onClick={() => setCurIndex((i) => Math.min(displaySlots.length - 1, i + 1))}
                    >
                      <span>下一题</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  </footer>
                </section>
              ) : null}

              {/* Desktop Sticky Right Rail */}
              <aside className="quiz-rail desktop-only-rail" aria-label="题号答题卡与核心方法导航">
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
                    {safeIndex + 1} / {displaySlots.length} · 答题卡
                  </span>
                </button>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  disabled={safeIndex >= displaySlots.length - 1}
                  onClick={() => setCurIndex((i) => Math.min(displaySlots.length - 1, i + 1))}
                >
                  <span>下一题</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>

              <MobileSheet
                open={mobileSheetOpen}
                title={`答题卡 · ${displaySlots.length} 题`}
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

          {/* Quick Special Filter Toggles */}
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
              仅收藏 · {bookmarkedQuestions.length}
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
                <span>已开启「仅搜原词」，未展开同义词</span>
              ) : (
                <>
                  <span>已启用同义词扩展，优先匹配全称：</span>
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
                    <div className="badge-row" style={{ justifyContent: 'space-between' }} data-screenshot-exclude="true">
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
                          <span>单题精刷</span>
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
                          className={
                            screenshotCopiedKey === `browse:${q.id}`
                              ? 'btn btn--secondary btn--xs qshot-btn--copied'
                              : 'btn btn--ghost btn--xs'
                          }
                          disabled={screenshotBusyKey === `browse:${q.id}`}
                          onClick={(e) =>
                            void handleScreenshotBrowseQuestion(
                              q,
                              e.currentTarget.closest('article'),
                              e.shiftKey,
                            )
                          }
                          title="复制题目、选项与已存作答截图到剪贴板，不含解析；按住 Shift 点击可另存 PNG"
                        >
                          {screenshotCopiedKey === `browse:${q.id}` ? (
                            <Check size={12} aria-hidden="true" />
                          ) : (
                            <Camera size={12} aria-hidden="true" />
                          )}
                          <span>
                            {screenshotBusyKey === `browse:${q.id}`
                              ? '截图中…'
                              : screenshotCopiedKey === `browse:${q.id}`
                                ? '已复制'
                                : '截图'}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--xs"
                          onClick={() => void handleCopyAiPrompt(q)}
                          title="复制精讲提问词"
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
                        {q.options.map((o) => {
                          const savedPicked = (practiceState.selectedOptions[q.dedupeKey] ?? []).includes(o.key);
                          return (
                            <span
                              key={o.key}
                              className="browse-opt-pill"
                              data-user-picked={savedPicked ? '1' : '0'}
                            >
                              <strong>{o.key}.</strong> <RichInline text={o.text} />
                            </span>
                          );
                        })}
                      </div>
                    )}
                    {isAnsOpen && (
                      <div className="role-card role-card--guide" style={{ marginTop: 'var(--space-2)' }}>
                        <RichExamContent markdown={q.answerMarkdown} />
                        {(q.verbatimFolios?.length ?? 0) > 0 && (
                          <div className="solution-folio-section" aria-label="解析对应教材原文高亮与书旁批注">
                            <div className="solution-folio-section__head">
                              <BookOpen size={14} aria-hidden="true" />
                              <span>解析对应教材原文高亮 · 建议写在该段书旁，与考点精读实时同步</span>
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
                      <div className="textbook-ref-strip" aria-label="该题对应核心教材与精准起止页码">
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
