import { SITE_CONFIG } from './data/siteConfig';
import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Waves,
  Sun,
  Moon,
  CloudMoon,
  ClipboardCheck,
  Download,
  FileText,
  Keyboard,
  Layers,
  Network,
  RefreshCw,
  Search,
  Target,
  X,
  Zap,
} from 'lucide-react';
import { STUDY_INDEX } from './data/studyIndex.generated';
import type {
  ContextDrawerTarget,
  CorpusRecord,
  MaterialsManifest,
  MockAttemptRecord,
  MockExamDataset,
  MockPaperSubmission,
  MockPracticeState,
  MockQuestion,
  NotesCorpusRecord,
  PptCorpusRecord,
  ProblemAttemptRecord,
  StudyData,
  UserAnnotationState,
} from './types';
import { SkeletonCards, ToastNotice, UsageTipPopover } from './components/UiPrimitives';
import { WeChatNoticeBanner } from './components/WeChatNoticeBanner';
import { ExamCountdownPopover } from './components/ExamCountdownWidget';
import {
  THEME_CYCLE,
  THEME_META,
  cycleThemeManually,
  loadEffectiveTheme,
  type EffectiveThemeResult,
  type ThemeMode,
} from './utils/themeSchedule';
import { YauTrackPopoverButton } from './components/YauTrackSwitcher';
import { fetchJsonCached } from './utils/corpusCache';
import { applySrsOutcome, isSrsDue, loadSrsState, saveSrsState } from './utils/srsStore';
import type { SrsStateMap } from './utils/srsStore';
import { applyConfidenceSrsOutcome } from './utils/learningScience';
import type { ConfidenceLevel } from './utils/learningScience';
import { clearResumeState, loadResumeState, saveResumeState } from './utils/resumeStore';
import type { ResumeState } from './utils/resumeStore';
import {
  BACKUP_SCHEMA_VERSION,
  loadBackupMeta,
  saveBackupMeta,
  shouldRemindBackup,
  validateBackupJson,
} from './utils/backupMeta';
import type { BackupMetaState } from './utils/backupMeta';
import { loadExamDate, saveExamDate } from './utils/examPlanStore';
import { isWeChatBrowser } from './utils/wechat';
import { captureIncomingCrossSiteReturn, clearStoredCrossSiteReturn } from './utils/crossSiteBridge';
import type { CrossSiteReturnState } from './utils/crossSiteBridge';
import { CrossSiteReturnBanner } from './components/CrossSiteBridgeUi';

// Route-level & overlay code splitting for faster first load on mobile & mainland networks
const KnowledgeFramework = lazy(() =>
  import('./components/KnowledgeFramework').then((m) => ({ default: m.KnowledgeFramework })),
);
const KnowledgeStudio = lazy(() =>
  import('./components/KnowledgeStudio').then((m) => ({ default: m.KnowledgeStudio })),
);
const TopicClozeStudio = lazy(() =>
  import('./components/TopicClozeStudio').then((m) => ({ default: m.TopicClozeStudio })),
);
const CramBlindStudio = lazy(() =>
  import('./components/CramBlindStudio').then((m) => ({ default: m.CramBlindStudio })),
);
const ProblemWalkthrough = lazy(() =>
  import('./components/ProblemWalkthrough').then((m) => ({ default: m.ProblemWalkthrough })),
);
const MockExamBank = lazy(() =>
  import('./components/MockExamBank').then((m) => ({ default: m.MockExamBank })),
);
const TextbookReader = lazy(() =>
  import('./components/TextbookReader').then((m) => ({ default: m.TextbookReader })),
);
const ContextDrawer = lazy(() =>
  import('./components/ContextDrawer').then((m) => ({ default: m.ContextDrawer })),
);
const CommandPaletteModal = lazy(() =>
  import('./components/StudyOverlays').then((m) => ({ default: m.CommandPaletteModal })),
);
const ShortcutsHelpModal = lazy(() =>
  import('./components/StudyOverlays').then((m) => ({ default: m.ShortcutsHelpModal })),
);

const STORAGE_KEY = `${SITE_CONFIG.appId}-annotations-v1`;
const MOCK_STORAGE_KEY = `${SITE_CONFIG.appId}-quiz-v1`;

type WorkspaceView = 'framework' | 'knowledge' | 'topics' | 'cram' | 'problems' | 'mockbank' | 'reader';


const NAV_ITEMS: Array<{
  id: WorkspaceView;
  label: string;
  shortLabel: string;
  title: string;
  icon: typeof Network;
}> = [
  {
    id: 'framework',
    label: '导图与资料',
    shortLabel: '导图',
    title: SITE_CONFIG.navTooltips.framework,
    icon: Network,
  },
  {
    id: 'knowledge',
    label: '考点精读',
    shortLabel: '考点',
    title: SITE_CONFIG.navTooltips.knowledge,
    icon: BookOpen,
  },
  {
    id: 'topics',
    label: '挖空专题',
    shortLabel: '专题',
    title: '按考纲分值权重分组的交互推导与证明挖空专题',
    icon: Target,
  },
  {
    id: 'cram',
    label: '盲背速查',
    shortLabel: '速背',
    title: '高频二级结论、符号陷阱与大题套路盲背抽认卡',
    icon: Zap,
  },
  {
    id: 'problems',
    label: '真题精讲',
    shortLabel: '真题',
    title: SITE_CONFIG.navTooltips.problems,
    icon: ClipboardCheck,
  },
  {
    id: 'mockbank',
    label: '在线刷题',
    shortLabel: '刷题',
    title: SITE_CONFIG.navTooltips.mockbank,
    icon: Layers,
  },
  {
    id: 'reader',
    label: '全文检索',
    shortLabel: '检索',
    title: SITE_CONFIG.navTooltips.reader,
    icon: Search,
  },
];

function readUrlParams() {
  const params = new URLSearchParams(window.location.search);
  const rawView = params.get('view');
  const view: WorkspaceView =
    rawView === 'framework' ||
    rawView === 'knowledge' ||
    rawView === 'topics' ||
    rawView === 'cram' ||
    rawView === 'problems' ||
    rawView === 'mockbank' ||
    rawView === 'reader'
      ? rawView
      : 'framework';
  const chapter = params.get('chapter') || 'all';
  const card = params.get('card') || STUDY_INDEX.cardIndex[0]?.id || '';
  const problem = params.get('problem') || STUDY_INDEX.problemIndex[0]?.id || '';
  const rawMode = params.get('mode');
  const mode: 'practice' | 'guided' | 'blind' =
    rawMode === 'practice' || rawMode === 'blind' ? rawMode : 'guided';
  const rawPaper = params.get('paper');
  const paper = rawPaper && /^\d+$/.test(rawPaper) ? Number(rawPaper) : undefined;
  const rawQ = params.get('q');
  const q = rawQ && /^\d+$/.test(rawQ) ? Number(rawQ) : undefined;
  return { view, chapter, card, problem, mode, paper, q };
}

function loadUserState(): UserAnnotationState {
  const empty: UserAnnotationState = {
    checkedIds: {},
    customNotes: {},
    solvedProblems: {},
    problemDrafts: {},
    problemMcqPicks: {},
    problemRatings: {},
    problemAttempts: {},
  };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<UserAnnotationState>;
    return {
      checkedIds: parsed.checkedIds ?? {},
      customNotes: parsed.customNotes ?? {},
      solvedProblems: parsed.solvedProblems ?? {},
      problemDrafts: parsed.problemDrafts ?? {},
      problemMcqPicks: parsed.problemMcqPicks ?? {},
      problemRatings: parsed.problemRatings ?? {},
      problemAttempts: parsed.problemAttempts ?? {},
    };
  } catch {
    return empty;
  }
}

function loadMockPracticeState(): MockPracticeState {
  const empty: MockPracticeState = {
    doneKeys: {},
    bookmarkedKeys: {},
    selectedOptions: {},
    submittedKeys: {},
    selfNotes: {},
    selfRatings: {},
    attemptHistory: {},
    paperRounds: {},
    paperSubmissions: [],
  };
  try {
    const raw = window.localStorage.getItem(MOCK_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<MockPracticeState>;
    return {
      doneKeys: parsed.doneKeys ?? {},
      bookmarkedKeys: parsed.bookmarkedKeys ?? {},
      selectedOptions: parsed.selectedOptions ?? {},
      submittedKeys: parsed.submittedKeys ?? {},
      selfNotes: parsed.selfNotes ?? {},
      selfRatings: parsed.selfRatings ?? {},
      attemptHistory: parsed.attemptHistory ?? {},
      paperRounds: parsed.paperRounds ?? {},
      paperSubmissions: parsed.paperSubmissions ?? [],
    };
  } catch {
    return empty;
  }
}

export default function App() {
  const initial = useMemo(() => readUrlParams(), []);
  const [activeView, setActiveView] = useState<WorkspaceView>(initial.view);
  const [selectedChapter, setSelectedChapter] = useState<string>(initial.chapter);
  const [selectedCardId, setSelectedCardId] = useState<string>(initial.card);
  const [selectedProblemId, setSelectedProblemId] = useState<string>(initial.problem);
  const [studyMode, setStudyMode] = useState<'practice' | 'guided' | 'blind'>(initial.mode);
  const [userState, setUserState] = useState<UserAnnotationState>(() => loadUserState());
  const [mockPractice, setMockPractice] = useState<MockPracticeState>(() =>
    loadMockPracticeState(),
  );
  const [srsState, setSrsState] = useState<SrsStateMap>(() => loadSrsState());
  const [resumeState, setResumeState] = useState<ResumeState>(() => loadResumeState());
  const [backupMeta, setBackupMeta] = useState<BackupMetaState>(() => loadBackupMeta());
  const [examDate, setExamDate] = useState<string>(() => loadExamDate());
  const [fullStudyData, setFullStudyData] = useState<StudyData | null>(null);
  const [swWaitingWorker, setSwWaitingWorker] = useState<ServiceWorker | null>(null);
  const [globalToast, setGlobalToast] = useState<string | null>(null);

  const flashToast = useCallback((msg: string) => {
    setGlobalToast(msg);
    window.setTimeout(() => setGlobalToast(null), 2600);
  }, []);

  const ensureFullStudyData = useCallback(async (): Promise<StudyData> => {
    if (fullStudyData) return fullStudyData;
    const mod = await import('./data/studyData.json');
    const loaded = mod.default as StudyData;
    setFullStudyData(loaded);
    return loaded;
  }, [fullStudyData]);

  // Lazy-load full 226KB studyData.json only for views that render full cards/problems
  useEffect(() => {
    if (
      (activeView === 'knowledge' || activeView === 'problems' || activeView === 'reader') &&
      !fullStudyData
    ) {
      void ensureFullStudyData();
    }
  }, [activeView, fullStudyData, ensureFullStudyData]);

  // Listen for prompt-type SW update events
  useEffect(() => {
    const onSwUpdate = (e: Event) => {
      const worker = (e as CustomEvent<{ worker?: ServiceWorker }>).detail?.worker ?? null;
      if (worker) setSwWaitingWorker(worker);
    };
    window.addEventListener('ds-sw-update', onSwUpdate);
    return () => window.removeEventListener('ds-sw-update', onSwUpdate);
  }, []);

  useEffect(() => {
    saveBackupMeta(backupMeta);
  }, [backupMeta]);

  const handleChangeExamDate = useCallback((nextDate: string) => {
    setExamDate(nextDate);
    saveExamDate(nextDate);
  }, []);

  const bumpBackupCounter = useCallback(() => {
    setBackupMeta((prev) => ({
      ...prev,
      firstActivityAt: prev.firstActivityAt ?? Date.now(),
      answersSinceBackup: prev.answersSinceBackup + 1,
    }));
  }, []);

  // Cross-view deep links
  const [readerSeedQuery, setReaderSeedQuery] = useState<string>('');
  const [readerSeedSubTab, setReaderSeedSubTab] = useState<
    'search' | 'ppt' | 'notesPdf' | 'notes' | undefined
  >(undefined);
  const [readerSeedDoc, setReaderSeedDoc] = useState<string | undefined>(undefined);
  const [mockSeedChapter, setMockSeedChapter] = useState<string | undefined>(undefined);
  const [mockSeedPaperId, setMockSeedPaperId] = useState<number | undefined>(initial.paper);
  const [mockSeedQuestionIdx, setMockSeedQuestionIdx] = useState<number | undefined>(initial.q);
  const [mockSeedTab, setMockSeedTab] = useState<
    'paper' | 'custom' | 'standard' | 'srs' | 'wrong' | 'bookmark' | 'browse' | undefined
  >(initial.paper !== undefined ? 'paper' : undefined);
  const [mockJumpNonce, setMockJumpNonce] = useState<number>(initial.paper !== undefined ? 1 : 0);
  const [crossSiteReturn, setCrossSiteReturn] = useState<CrossSiteReturnState | null>(() =>
    captureIncomingCrossSiteReturn(),
  );

  // Lazy-loaded datasets (cached in IndexedDB)
  const [corpus, setCorpus] = useState<CorpusRecord[] | null>(null);
  const [corpusLoading, setCorpusLoading] = useState<boolean>(false);
  const [corpusError, setCorpusError] = useState<string | null>(null);

  const [pptCorpus, setPptCorpus] = useState<PptCorpusRecord[] | null>(null);
  const [pptLoading, setPptLoading] = useState<boolean>(false);
  const [pptError, setPptError] = useState<string | null>(null);

  const [notesCorpus, setNotesCorpus] = useState<NotesCorpusRecord[] | null>(null);
  const [notesLoading, setNotesLoading] = useState<boolean>(false);
  const [notesError, setNotesError] = useState<string | null>(null);

  const [manifest, setManifest] = useState<MaterialsManifest | null>(null);
  const [manifestLoading, setManifestLoading] = useState<boolean>(false);
  const [manifestError, setManifestError] = useState<string | null>(null);

  const [mockDataset, setMockDataset] = useState<MockExamDataset | null>(null);
  const [mockLoading, setMockLoading] = useState<boolean>(false);
  const [mockError, setMockError] = useState<string | null>(null);

  const [drawerTarget, setDrawerTarget] = useState<ContextDrawerTarget | null>(null);
  const [themeState, setThemeState] = useState<EffectiveThemeResult>(() => loadEffectiveTheme());
  const theme: ThemeMode = themeState.theme;
  const [scrolled, setScrolled] = useState(false);
  const [readerFocusNonce, setReaderFocusNonce] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [mobileQuizFocus, setMobileQuizFocus] = useState(false);
  const inWeChat = useMemo(() => isWeChatBrowser(), []);
  const [wechatDismissed, setWechatDismissed] = useState(false);

  // Sync data-theme + meta theme-color across all 4 ds-exam-studio UI modes
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', THEME_META[theme].themeColor);
    }
  }, [theme]);

  // Automatic Beijing-time (UTC+8) UI schedule watcher (every 20s + on tab visibility return)
  useEffect(() => {
    const syncByBeijingClock = () => {
      const next = loadEffectiveTheme();
      setThemeState((prev) => {
        if (prev.theme !== next.theme) {
          const root = document.documentElement;
          root.classList.add('theme-switching');
          root.setAttribute('data-theme', next.theme);
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
              root.classList.remove('theme-switching');
            });
          });
          setGlobalToast(
            `北京时间 ${next.scheduled.timeLabel}（${next.scheduled.slotLabel}），已自动切换至：${THEME_META[next.theme].label}`,
          );
          window.setTimeout(() => setGlobalToast(null), 3000);
          return next;
        }
        if (
          prev.isManual !== next.isManual ||
          prev.scheduled.slotKey !== next.scheduled.slotKey ||
          prev.scheduled.timeLabel !== next.scheduled.timeLabel
        ) {
          return next;
        }
        return prev;
      });
    };

    const timerId = window.setInterval(syncByBeijingClock, 20000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncByBeijingClock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timerId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const handleToggleTheme = useCallback(() => {
    const root = document.documentElement;
    root.classList.add('theme-switching');
    const next = cycleThemeManually(themeState.theme);
    root.setAttribute('data-theme', next.theme);
    setThemeState(next);
    setGlobalToast(
      next.isManual
        ? `已手动切换至：${THEME_META[next.theme].label}（当前时段内有效，下一北京时间时段自动恢复）`
        : `已恢复当前北京时间自动主题：${THEME_META[next.theme].label}`,
    );
    window.setTimeout(() => setGlobalToast(null), 2600);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        root.classList.remove('theme-switching');
      });
    });
  }, [themeState.theme]);

  // Scroll state
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Global keyboard shortcuts: Ctrl/Cmd + K (Command Palette), ? (Shortcut Help)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShortcutsOpen(false);
        setPaletteOpen((v) => !v);
        return;
      }
      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const el = e.target as HTMLElement | null;
        if (
          el &&
          (el.tagName === 'INPUT' ||
            el.tagName === 'TEXTAREA' ||
            el.tagName === 'SELECT' ||
            el.tagName === 'MATH-FIELD' ||
            Boolean(el.closest?.('math-field')) ||
            el.isContentEditable)
        ) {
          return;
        }
        e.preventDefault();
        setPaletteOpen(false);
        setShortcutsOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Sync URL query params (strictly preserved format)
  useEffect(() => {
    const params = new URLSearchParams();
    params.set('view', activeView);
    if (selectedChapter !== 'all') params.set('chapter', selectedChapter);
    if (activeView === 'knowledge' && selectedCardId) params.set('card', selectedCardId);
    if (activeView === 'problems' && selectedProblemId) {
      params.set('problem', selectedProblemId);
      params.set('mode', studyMode);
    }
    const nextUrl = `${window.location.pathname}?${params.toString()}`;
    window.history.replaceState(null, '', nextUrl);
  }, [activeView, selectedChapter, selectedCardId, selectedProblemId, studyMode]);

  // Persist localStorage keys (exact formats preserved)
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(userState));
    } catch {
      // Ignore quota errors
    }
  }, [userState]);

  useEffect(() => {
    try {
      window.localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(mockPractice));
    } catch {
      // Ignore quota errors
    }
  }, [mockPractice]);

  useEffect(() => {
    saveSrsState(srsState);
  }, [srsState]);

  useEffect(() => {
    saveResumeState(resumeState);
  }, [resumeState]);

  // Track resume progress for knowledge & problems automatically (with per-item timestamps)
  useEffect(() => {
    if (activeView === 'knowledge' && selectedCardId) {
      const card = STUDY_INDEX.cardIndex.find((c) => c.id === selectedCardId);
      if (card) {
        const now = Date.now();
        setResumeState((prev) => ({
          ...prev,
          lastView: 'knowledge',
          knowledgeCardId: card.id,
          knowledgeCardTitle: card.title,
          knowledgeCardUpdatedAt: now,
          updatedAt: now,
        }));
      }
    } else if (activeView === 'problems' && selectedProblemId) {
      const prob = STUDY_INDEX.problemIndex.find((p) => p.id === selectedProblemId);
      if (prob) {
        const now = Date.now();
        setResumeState((prev) => ({
          ...prev,
          lastView: 'problems',
          problemId: prob.id,
          problemTitle: prob.title,
          problemUpdatedAt: now,
          updatedAt: now,
        }));
      }
    }
  }, [activeView, selectedCardId, selectedProblemId]);

  const handleTrackQuizProgress = useCallback(
    (paperId: number, paperTitle: string, questionIdx: number) => {
      if (paperId <= 0) return;
      const now = Date.now();
      setResumeState((prev) => ({
        ...prev,
        lastView: 'mockbank',
        paperId,
        paperTitle,
        questionIdx,
        paperUpdatedAt: now,
        updatedAt: now,
      }));
    },
    [],
  );

  const handleClearResume = useCallback(() => {
    clearResumeState();
    setResumeState({});
    flashToast('已清除继续学习记录');
  }, [flashToast]);

  // Reset mobile focus mode when leaving mockbank
  useEffect(() => {
    if (activeView !== 'mockbank') {
      setMobileQuizFocus(false);
    }
  }, [activeView]);

  // Cached dataset loaders (IndexedDB + network)
  const fetchCorpus = useCallback(async () => {
    setCorpusLoading(true);
    setCorpusError(null);
    try {
      const data = await fetchJsonCached<CorpusRecord[]>(
        'textbook-corpus',
        `${import.meta.env.BASE_URL}textbook-corpus.json`,
      );
      setCorpus(data);
    } catch (err) {
      setCorpusError(err instanceof Error ? err.message : '网络读取失败');
    } finally {
      setCorpusLoading(false);
    }
  }, []);

  const fetchPptCorpus = useCallback(async () => {
    setPptLoading(true);
    setPptError(null);
    try {
      const data = await fetchJsonCached<PptCorpusRecord[]>(
        'ppt-corpus',
        `${import.meta.env.BASE_URL}ppt-corpus.json`,
      );
      setPptCorpus(data);
    } catch (err) {
      setPptError(err instanceof Error ? err.message : '网络读取失败');
    } finally {
      setPptLoading(false);
    }
  }, []);

  const fetchNotesCorpus = useCallback(async () => {
    setNotesLoading(true);
    setNotesError(null);
    try {
      const data = await fetchJsonCached<NotesCorpusRecord[]>(
        'notes-corpus',
        `${import.meta.env.BASE_URL}notes-corpus.json`,
      );
      setNotesCorpus(data);
    } catch (err) {
      setNotesError(err instanceof Error ? err.message : '网络读取失败');
    } finally {
      setNotesLoading(false);
    }
  }, []);

  const fetchManifest = useCallback(async () => {
    setManifestLoading(true);
    setManifestError(null);
    try {
      const data = await fetchJsonCached<MaterialsManifest>(
        'materials-manifest',
        `${import.meta.env.BASE_URL}materials-manifest.json`,
      );
      setManifest(data);
    } catch (err) {
      setManifestError(err instanceof Error ? err.message : '网络读取失败');
    } finally {
      setManifestLoading(false);
    }
  }, []);

  const fetchMockExams = useCallback(async () => {
    setMockLoading(true);
    setMockError(null);
    try {
      const data = await fetchJsonCached<MockExamDataset>(
        'mock-exams',
        `${import.meta.env.BASE_URL}mock-exams.json`,
      );
      setMockDataset(data);
    } catch (err) {
      setMockError(err instanceof Error ? err.message : '网络读取失败');
    } finally {
      setMockLoading(false);
    }
  }, []);

  useEffect(() => {
    if (
      (activeView === 'reader' || drawerTarget?.kind === 'textbook') &&
      !corpus &&
      !corpusLoading &&
      !corpusError
    ) {
      void fetchCorpus();
    }
  }, [activeView, drawerTarget, corpus, corpusLoading, corpusError, fetchCorpus]);

  useEffect(() => {
    if (
      (activeView === 'reader' || drawerTarget?.kind === 'ppt') &&
      !pptCorpus &&
      !pptLoading &&
      !pptError
    ) {
      void fetchPptCorpus();
    }
  }, [activeView, drawerTarget, pptCorpus, pptLoading, pptError, fetchPptCorpus]);

  useEffect(() => {
    if (
      (activeView === 'reader' || (drawerTarget?.kind === 'pdf' && Boolean(drawerTarget.docKey))) &&
      !notesCorpus &&
      !notesLoading &&
      !notesError
    ) {
      void fetchNotesCorpus();
    }
  }, [activeView, drawerTarget, notesCorpus, notesLoading, notesError, fetchNotesCorpus]);

  useEffect(() => {
    if (
      (activeView === 'framework' || activeView === 'reader') &&
      !manifest &&
      !manifestLoading &&
      !manifestError
    ) {
      void fetchManifest();
    }
  }, [activeView, manifest, manifestLoading, manifestError, fetchManifest]);

  useEffect(() => {
    if (activeView === 'mockbank' && !mockDataset && !mockLoading && !mockError) {
      void fetchMockExams();
    }
  }, [activeView, mockDataset, mockLoading, mockError, fetchMockExams]);

  // Handlers for annotations & problems
  const handleToggleChecked = useCallback(
    (key: string) => {
      setUserState((prev) => ({
        ...prev,
        checkedIds: { ...prev.checkedIds, [key]: !prev.checkedIds[key] },
      }));
      bumpBackupCounter();
    },
    [bumpBackupCounter],
  );

  const handleUpdateCustomNote = useCallback((key: string, note: string) => {
    setUserState((prev) => ({
      ...prev,
      customNotes: { ...prev.customNotes, [key]: note },
    }));
  }, []);

  const handleToggleSolved = useCallback((pid: string) => {
    setUserState((prev) => ({
      ...prev,
      solvedProblems: { ...prev.solvedProblems, [pid]: !prev.solvedProblems[pid] },
    }));
  }, []);

  const handlePracticeMcqPick = useCallback((pid: string, label: string, isCorrect: boolean) => {
    setUserState((prev) => {
      // Lock once picked for this attempt; require clicking 「重置重刷」 to retry
      if (prev.problemMcqPicks[pid]) return prev;
      const rec: ProblemAttemptRecord = { ts: Date.now(), selected: label, isCorrect };
      const prevHist = prev.problemAttempts[pid] ?? [];
      return {
        ...prev,
        problemMcqPicks: { ...prev.problemMcqPicks, [pid]: label },
        solvedProblems: isCorrect ? { ...prev.solvedProblems, [pid]: true } : prev.solvedProblems,
        problemAttempts: { ...prev.problemAttempts, [pid]: [rec, ...prevHist].slice(0, 20) },
      };
    });
  }, []);

  const handlePracticeDraftChange = useCallback((pid: string, draft: string) => {
    setUserState((prev) => ({
      ...prev,
      problemDrafts: { ...prev.problemDrafts, [pid]: draft },
    }));
  }, []);

  const handlePracticeRate = useCallback((pid: string, rating: 'mastered' | 'fuzzy' | 'missed') => {
    setUserState((prev) => {
      const draft = prev.problemDrafts[pid]?.trim();
      const rec: ProblemAttemptRecord = {
        ts: Date.now(),
        selfRating: rating,
        draft: draft ? draft.slice(0, 100) : undefined,
      };
      const prevHist = prev.problemAttempts[pid] ?? [];
      return {
        ...prev,
        problemRatings: { ...prev.problemRatings, [pid]: rating },
        solvedProblems:
          rating === 'mastered' ? { ...prev.solvedProblems, [pid]: true } : prev.solvedProblems,
        problemAttempts: { ...prev.problemAttempts, [pid]: [rec, ...prevHist].slice(0, 20) },
      };
    });
  }, []);

  const handlePracticeReset = useCallback((pid: string) => {
    setUserState((prev) => {
      const nextPicks = { ...prev.problemMcqPicks };
      const nextRatings = { ...prev.problemRatings };
      const nextDrafts = { ...prev.problemDrafts };
      delete nextPicks[pid];
      delete nextRatings[pid];
      delete nextDrafts[pid];
      return {
        ...prev,
        problemMcqPicks: nextPicks,
        problemRatings: nextRatings,
        problemDrafts: nextDrafts,
      };
    });
  }, []);

  // Handlers for Mock Exam Bank + automatic SRS 1/3/7 day scheduling
  const handleToggleMockDone = useCallback((dedupeKey: string) => {
    setMockPractice((prev) => ({
      ...prev,
      doneKeys: { ...prev.doneKeys, [dedupeKey]: !prev.doneKeys[dedupeKey] },
    }));
  }, []);

  const handleToggleMockBookmark = useCallback((dedupeKey: string) => {
    setMockPractice((prev) => ({
      ...prev,
      bookmarkedKeys: { ...prev.bookmarkedKeys, [dedupeKey]: !prev.bookmarkedKeys[dedupeKey] },
    }));
  }, []);

  const handleRecordOptionSelect = useCallback(
    (
      dedupeKey: string,
      optionKey: string,
      isMulti: boolean,
      instantGrade: boolean,
      answerKeys: string[] | undefined,
      round: number,
      confidence?: ConfidenceLevel,
      forceUnlock = false,
    ) => {
      // Lock graded questions in the current round unless unlocked in Wrong-Book / SRS Redo mode
      if (!forceUnlock && mockPractice.submittedKeys[dedupeKey]) {
        return;
      }

      const curNow =
        forceUnlock && mockPractice.submittedKeys[dedupeKey]
          ? []
          : mockPractice.selectedOptions[dedupeKey] ?? [];
      const nextNow = isMulti
        ? curNow.includes(optionKey)
          ? curNow.filter((k) => k !== optionKey)
          : [...curNow, optionKey].sort()
        : [optionKey];

      const srsGrade =
        !isMulti && instantGrade && answerKeys && answerKeys.length > 0
          ? [...nextNow].sort().join('') === [...answerKeys].sort().join('')
          : undefined;

      setMockPractice((prev) => {
        if (!forceUnlock && prev.submittedKeys[dedupeKey]) {
          return prev;
        }
        const cur =
          forceUnlock && prev.submittedKeys[dedupeKey]
            ? []
            : prev.selectedOptions[dedupeKey] ?? [];
        const next = isMulti
          ? cur.includes(optionKey)
            ? cur.filter((k) => k !== optionKey)
            : [...cur, optionKey].sort()
          : [optionKey];

        if (!isMulti && instantGrade) {
          const ok =
            answerKeys && answerKeys.length > 0
              ? [...next].sort().join('') === [...answerKeys].sort().join('')
              : undefined;
          const rec: MockAttemptRecord = {
            ts: Date.now(),
            mode: 'instant',
            round,
            selected: next,
            isCorrect: ok,
            confidence,
          };
          const prevHist = prev.attemptHistory[dedupeKey] ?? [];
          return {
            ...prev,
            selectedOptions: { ...prev.selectedOptions, [dedupeKey]: next },
            submittedKeys: { ...prev.submittedKeys, [dedupeKey]: true },
            doneKeys: { ...prev.doneKeys, [dedupeKey]: true },
            attemptHistory: {
              ...prev.attemptHistory,
              [dedupeKey]: [rec, ...prevHist].slice(0, 30),
            },
          };
        }

        return {
          ...prev,
          selectedOptions: { ...prev.selectedOptions, [dedupeKey]: next },
          submittedKeys: { ...prev.submittedKeys, [dedupeKey]: false },
        };
      });

      if (srsGrade !== undefined) {
        setSrsState((prev) =>
          applyConfidenceSrsOutcome(prev, dedupeKey, srsGrade, confidence ?? 'unsure'),
        );
      }
      bumpBackupCounter();
    },
    [bumpBackupCounter, mockPractice.selectedOptions, mockPractice.submittedKeys],
  );

  const handleSubmitMultiOption = useCallback(
    (
      dedupeKey: string,
      answerKeys: string[] | undefined,
      round: number,
      confidence?: ConfidenceLevel,
      forceUnlock = false,
    ) => {
      if (!forceUnlock && mockPractice.submittedKeys[dedupeKey]) return;
      const selNow = mockPractice.selectedOptions[dedupeKey] ?? [];
      if (selNow.length === 0) return;

      const srsGrade =
        answerKeys && answerKeys.length > 0
          ? [...selNow].sort().join('') === [...answerKeys].sort().join('')
          : undefined;

      setMockPractice((prev) => {
        if (!forceUnlock && prev.submittedKeys[dedupeKey]) return prev;
        const sel = prev.selectedOptions[dedupeKey] ?? [];
        if (sel.length === 0) return prev;
        const ok =
          answerKeys && answerKeys.length > 0 && sel.length > 0
            ? [...sel].sort().join('') === [...answerKeys].sort().join('')
            : undefined;
        const rec: MockAttemptRecord = {
          ts: Date.now(),
          mode: 'instant',
          round,
          selected: sel,
          isCorrect: ok,
          confidence,
        };
        const prevHist = prev.attemptHistory[dedupeKey] ?? [];
        return {
          ...prev,
          submittedKeys: { ...prev.submittedKeys, [dedupeKey]: true },
          doneKeys: { ...prev.doneKeys, [dedupeKey]: true },
          attemptHistory: {
            ...prev.attemptHistory,
            [dedupeKey]: [rec, ...prevHist].slice(0, 30),
          },
        };
      });

      if (srsGrade !== undefined) {
        setSrsState((prev) =>
          applyConfidenceSrsOutcome(prev, dedupeKey, srsGrade, confidence ?? 'unsure'),
        );
      }
      bumpBackupCounter();
    },
    [bumpBackupCounter, mockPractice.selectedOptions, mockPractice.submittedKeys],
  );

  const handleRecordSubjective = useCallback(
    (
      dedupeKey: string,
      rating: 'mastered' | 'fuzzy' | 'missed',
      mode: 'exam' | 'instant',
      round: number,
      confidence?: ConfidenceLevel,
    ) => {
      setMockPractice((prev) => {
        const noteText = prev.selfNotes[dedupeKey]?.trim();
        const rec: MockAttemptRecord = {
          ts: Date.now(),
          mode,
          round,
          selfRating: rating,
          confidence,
          note: noteText ? noteText.slice(0, 80) : undefined,
        };
        const prevHist = prev.attemptHistory[dedupeKey] ?? [];
        return {
          ...prev,
          selfRatings: { ...prev.selfRatings, [dedupeKey]: rating },
          doneKeys: { ...prev.doneKeys, [dedupeKey]: true },
          attemptHistory: {
            ...prev.attemptHistory,
            [dedupeKey]: [rec, ...prevHist].slice(0, 30),
          },
        };
      });
      if (rating === 'missed') {
        setSrsState((prev) =>
          applyConfidenceSrsOutcome(prev, dedupeKey, false, confidence ?? 'unsure'),
        );
      } else if (rating === 'mastered') {
        setSrsState((prev) =>
          applyConfidenceSrsOutcome(prev, dedupeKey, true, confidence ?? 'unsure'),
        );
      }
    },
    [],
  );

  const handleResetQuestionRound = useCallback((dedupeKey: string) => {
    setMockPractice((prev) => {
      const nextSel = { ...prev.selectedOptions };
      const nextSub = { ...prev.submittedKeys };
      const nextRate = { ...prev.selfRatings };
      delete nextSel[dedupeKey];
      delete nextSub[dedupeKey];
      delete nextRate[dedupeKey];
      return {
        ...prev,
        selectedOptions: nextSel,
        submittedKeys: nextSub,
        selfRatings: nextRate,
      };
    });
  }, []);

  const handleSubmitExamRound = useCallback(
    (
      paperId: number,
      paperTitle: string,
      round: number,
      questions: MockQuestion[],
    ): MockPaperSubmission => {
      const now = Date.now();
      let answeredCount = 0;
      let objectiveCorrect = 0;
      let objectiveTotal = 0;
      let subjectiveMastered = 0;
      let subjectiveTotal = 0;
      const wrongQuestionIds: string[] = [];
      const answersSnapshot: Record<string, string[]> = {};
      const srsBatch: Array<{ key: string; ok: boolean }> = [];

      for (const q of questions) {
        const sel = mockPractice.selectedOptions[q.dedupeKey] ?? [];
        const note = mockPractice.selfNotes[q.dedupeKey]?.trim() ?? '';
        const rating = mockPractice.selfRatings[q.dedupeKey];
        const hasObj = Boolean(q.answerKeys && q.answerKeys.length > 0);
        if (hasObj) {
          objectiveTotal += 1;
          if (sel.length > 0) {
            answeredCount += 1;
            answersSnapshot[q.id] = sel;
            const ok = [...sel].sort().join('') === [...(q.answerKeys ?? [])].sort().join('');
            srsBatch.push({ key: q.dedupeKey, ok });
            if (ok) objectiveCorrect += 1;
            else wrongQuestionIds.push(q.id);
          } else {
            wrongQuestionIds.push(q.id);
          }
        } else {
          subjectiveTotal += 1;
          if (rating || note.length > 0) answeredCount += 1;
          if (rating === 'mastered') subjectiveMastered += 1;
          else if (rating === 'missed') wrongQuestionIds.push(q.id);
        }
      }

      const denom = objectiveTotal > 0 ? objectiveTotal : Math.max(1, subjectiveTotal);
      const numer = objectiveTotal > 0 ? objectiveCorrect : subjectiveMastered;
      const accuracyPct = Math.round((numer / denom) * 100);

      const submission: MockPaperSubmission = {
        id: `sub-${paperId}-r${round}-${now}`,
        paperId,
        paperTitle,
        round,
        ts: now,
        answeredCount,
        totalQuestions: questions.length,
        objectiveCorrect,
        objectiveTotal,
        subjectiveMastered,
        subjectiveTotal,
        accuracyPct,
        wrongQuestionIds,
        answersSnapshot,
      };

      setMockPractice((prev) => {
        const nextSubmitted = { ...prev.submittedKeys };
        const nextDone = { ...prev.doneKeys };
        const nextHistory = { ...prev.attemptHistory };

        for (const q of questions) {
          const sel = prev.selectedOptions[q.dedupeKey] ?? [];
          const hasObj = Boolean(q.answerKeys && q.answerKeys.length > 0);
          if (hasObj && sel.length > 0) {
            const alreadyLoggedThisRound = Boolean(prev.submittedKeys[q.dedupeKey]);
            nextSubmitted[q.dedupeKey] = true;
            nextDone[q.dedupeKey] = true;
            if (!alreadyLoggedThisRound) {
              const ok = [...sel].sort().join('') === [...(q.answerKeys ?? [])].sort().join('');
              const rec: MockAttemptRecord = {
                ts: now,
                mode: 'exam',
                round,
                selected: sel,
                isCorrect: ok,
              };
              nextHistory[q.dedupeKey] = [rec, ...(nextHistory[q.dedupeKey] ?? [])].slice(0, 30);
            }
          }
        }

        return {
          ...prev,
          submittedKeys: nextSubmitted,
          doneKeys: nextDone,
          attemptHistory: nextHistory,
          paperSubmissions: [submission, ...prev.paperSubmissions].slice(0, 80),
        };
      });

      if (srsBatch.length > 0) {
        setSrsState((prev) => {
          let next = prev;
          for (const item of srsBatch) {
            next = applySrsOutcome(next, item.key, item.ok, now);
          }
          return next;
        });
      }

      return submission;
    },
    [mockPractice],
  );

  const handleStartNewRound = useCallback((paperId: number, dedupeKeys: string[]) => {
    setMockPractice((prev) => {
      const nextSel = { ...prev.selectedOptions };
      const nextSub = { ...prev.submittedKeys };
      const nextRate = { ...prev.selfRatings };
      for (const dk of dedupeKeys) {
        delete nextSel[dk];
        delete nextSub[dk];
        delete nextRate[dk];
      }
      const nextRound = (prev.paperRounds[paperId] ?? 1) + 1;
      return {
        ...prev,
        selectedOptions: nextSel,
        submittedKeys: nextSub,
        selfRatings: nextRate,
        paperRounds: { ...prev.paperRounds, [paperId]: nextRound },
      };
    });
  }, []);

  const handleUpdateMockSelfNote = useCallback((dedupeKey: string, note: string) => {
    setMockPractice((prev) => ({
      ...prev,
      selfNotes: { ...prev.selfNotes, [dedupeKey]: note },
    }));
  }, []);

  const handleExportUnifiedBackup = useCallback(() => {
    const payload = {
      app: SITE_CONFIG.appId,
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      practiceState: mockPractice,
      userState,
      srsState,
      examDate: examDate || null,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${SITE_CONFIG.appId}-backup-v${BACKUP_SCHEMA_VERSION}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMeta((prev) => ({
      ...prev,
      lastBackupAt: Date.now(),
      answersSinceBackup: 0,
      dismissedUntil: null,
    }));
    flashToast('已导出全站进度与笔记备份（v2 JSON）');
  }, [mockPractice, userState, srsState, examDate, flashToast]);

  const handleImportUnifiedBackup = useCallback(
    (rawText: string): { ok: boolean; message: string } => {
      const res = validateBackupJson(rawText);
      if (!res.ok) {
        return { ok: false, message: res.error };
      }
      const { practiceState: nextPractice, userState: nextUser, srsState: nextSrs, examDate: nextExam } =
        res.data;
      if (nextPractice) {
        setMockPractice((prev) => ({
          ...prev,
          ...nextPractice,
          paperSubmissions: Array.isArray(nextPractice.paperSubmissions)
            ? nextPractice.paperSubmissions
            : prev.paperSubmissions,
        }));
      }
      if (nextUser) {
        setUserState((prev) => ({
          ...prev,
          ...nextUser,
          checkedIds: { ...prev.checkedIds, ...(nextUser.checkedIds ?? {}) },
          customNotes: { ...prev.customNotes, ...(nextUser.customNotes ?? {}) },
          solvedProblems: { ...prev.solvedProblems, ...(nextUser.solvedProblems ?? {}) },
        }));
      }
      if (nextSrs) setSrsState(nextSrs);
      if (typeof nextExam === 'string') handleChangeExamDate(nextExam);
      setBackupMeta((prev) => ({
        ...prev,
        lastBackupAt: Date.now(),
        answersSinceBackup: 0,
      }));
      return {
        ok: true,
        message: `已成功导入备份（v${res.data.schemaVersion}），刷题进度与笔记已同步恢复`,
      };
    },
    [handleChangeExamDate],
  );

  const buildNotesAndExport = useCallback(
    async (mode: 'download' | 'print') => {
      const [sd, notesMod] = await Promise.all([
        ensureFullStudyData(),
        import('./utils/notesExport'),
      ]);
      let ds = mockDataset;
      if (!ds) {
        try {
          ds = await fetchJsonCached<MockExamDataset>(
            'mock-exams',
            `${import.meta.env.BASE_URL}mock-exams.json`,
          );
          setMockDataset(ds);
        } catch {
          ds = null;
        }
      }
      const wrongQs: MockQuestion[] = ds
        ? ds.questions.filter((q) => {
            if (mockPractice.selfRatings[q.dedupeKey] === 'missed') return true;
            if (!q.answerKeys?.length || !mockPractice.submittedKeys[q.dedupeKey]) return false;
            const picked = mockPractice.selectedOptions[q.dedupeKey] ?? [];
            if (picked.length === 0) return false;
            return [...picked].sort().join('') !== [...q.answerKeys].sort().join('');
          })
        : [];
      const { markdown, stats } = notesMod.buildPersonalNotesMarkdown({
        chapters: sd.chapters,
        cards: sd.knowledgeCards,
        problems: sd.problems,
        userState,
        wrongQuestions: wrongQs,
      });
      if (mode === 'download') {
        const fname = `${SITE_CONFIG.brandTitle}_备赛笔记_${new Date().toISOString().slice(0, 10)}.md`;
        notesMod.downloadMarkdownFile(fname, markdown);
        flashToast(`已导出个人笔记（${stats.notes} 条笔记 · ${stats.mastered} 项掌握 · ${stats.wrongs} 道错题）`);
      } else {
        notesMod.openPrintableNotesWindow(markdown);
      }
    },
    [ensureFullStudyData, mockDataset, mockPractice, userState, flashToast],
  );

  const handleExportNotesMd = useCallback(() => {
    void buildNotesAndExport('download');
  }, [buildNotesAndExport]);

  const handlePrintNotes = useCallback(() => {
    void buildNotesAndExport('print');
  }, [buildNotesAndExport]);

  // Cross-view jumps
  const handleOpenContext = useCallback((corpusId: string, highlight?: string) => {
    setDrawerTarget({ kind: 'textbook', corpusId, highlight });
  }, []);

  const handleOpenPptRef = useCallback(
    (docFile: string, slideNum: number, highlight?: string) => {
      setDrawerTarget({ kind: 'ppt', docFile, slideNum, highlight });
    },
    [],
  );

  const handleOpenPdf = useCallback(
    (target: Extract<ContextDrawerTarget, { kind: 'pdf' }>) => {
      setDrawerTarget(target);
    },
    [],
  );

  const handleJumpToCard = useCallback((cardId: string) => {
    setSelectedChapter('all');
    setSelectedCardId(cardId);
    setActiveView('knowledge');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleJumpToProblem = useCallback((problemId: string) => {
    setSelectedChapter('all');
    setSelectedProblemId(problemId);
    setActiveView('problems');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleJumpToReaderQuery = useCallback((q: string) => {
    setReaderSeedQuery(q);
    setReaderSeedSubTab('search');
    setReaderSeedDoc('all');
    setActiveView('reader');
    setReaderFocusNonce((n) => n + 1);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleJumpToReaderDoc = useCallback((docFile: string, isPpt: boolean) => {
    setReaderSeedQuery('');
    setReaderSeedSubTab(isPpt ? 'ppt' : 'search');
    setReaderSeedDoc(docFile);
    setActiveView('reader');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleJumpToChapterCards = useCallback((chapterId: string) => {
    setSelectedChapter(chapterId);
    const first = STUDY_INDEX.cardIndex.find((c) => c.chapterId === chapterId);
    if (first) setSelectedCardId(first.id);
    setActiveView('knowledge');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleJumpToChapterProblems = useCallback((chapterId: string) => {
    setSelectedChapter(chapterId);
    const first = STUDY_INDEX.problemIndex.find((p) => p.chapterId === chapterId);
    if (first) setSelectedProblemId(first.id);
    setActiveView('problems');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleJumpToChapterQuiz = useCallback((chapterId: string) => {
    setMockSeedPaperId(undefined);
    setMockSeedQuestionIdx(undefined);
    setMockSeedTab(undefined);
    setMockSeedChapter(chapterId);
    setMockJumpNonce((n) => n + 1);
    setActiveView('mockbank');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleJumpToPaper = useCallback((paperId: number, questionIdx?: number) => {
    setMockSeedChapter(undefined);
    setMockSeedTab('paper');
    setMockSeedPaperId(paperId);
    setMockSeedQuestionIdx(questionIdx);
    setMockJumpNonce((n) => n + 1);
    setActiveView('mockbank');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleJumpToSrsReview = useCallback(() => {
    setMockSeedChapter(undefined);
    setMockSeedPaperId(undefined);
    setMockSeedQuestionIdx(undefined);
    setMockSeedTab('srs');
    setMockJumpNonce((n) => n + 1);
    setActiveView('mockbank');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const solvedCount = useMemo(
    () => Object.values(userState.solvedProblems).filter(Boolean).length,
    [userState.solvedProblems],
  );

  const dueSrsCount = useMemo(() => {
    const now = Date.now();
    return Object.values(srsState).filter((item) => isSrsDue(item, now)).length;
  }, [srsState]);

  const latestRoundAcc =
    mockPractice.paperSubmissions.length > 0
      ? `${mockPractice.paperSubmissions[0].accuracyPct}%`
      : '待刷';

  const planMetrics = useMemo(() => {
    let weakCount = 0;
    let weakestId = STUDY_INDEX.chapters[0]?.id ?? 'ch1';
    let weakestLabel = '第1章 绪论';
    let minScore = 999;

    for (const ch of STUDY_INDEX.chapters) {
      const chCards = STUDY_INDEX.cardIndex.filter((c) => c.chapterId === ch.id);
      let aTot = 0;
      let aDone = 0;
      for (const c of chCards) {
        aTot += c.anchorCount;
        for (let i = 0; i < c.anchorCount; i += 1) {
          if (userState.checkedIds[`${c.id}-a-${i}`]) aDone += 1;
        }
      }
      const chProbs = STUDY_INDEX.problemIndex.filter((p) => p.chapterId === ch.id);
      const pDone = chProbs.filter((p) => Boolean(userState.solvedProblems[p.id])).length;
      const pct =
        chProbs.length > 0
          ? Math.round(((aTot > 0 ? (aDone / aTot) * 100 : 0) + (pDone / chProbs.length) * 100) / 2)
          : aTot > 0
            ? Math.round((aDone / aTot) * 100)
            : 0;
      if (pct < 80) weakCount += 1;
      if (pct < minScore) {
        minScore = pct;
        weakestId = ch.id;
        weakestLabel = `模块 ${ch.num} ${ch.title}`;
      }
    }

    const donePapers = new Set(
      mockPractice.paperSubmissions.filter((s) => s.paperId > 0 && s.paperId <= 22).map((s) => s.paperId),
    ).size;
    const remainingSets = Math.max(0, 22 - donePapers);

    return { weakCount, weakestId, weakestLabel, remainingSets };
  }, [userState.checkedIds, userState.solvedProblems, mockPractice.paperSubmissions]);

  const hasAnyProgress = useMemo(
    () =>
      Object.keys(mockPractice.selectedOptions).length > 0 ||
      mockPractice.paperSubmissions.length > 0 ||
      Object.values(userState.checkedIds).some(Boolean) ||
      Object.values(userState.customNotes).some((n) => n.trim().length > 0),
    [mockPractice, userState],
  );

  const backupReminder = useMemo(
    () => shouldRemindBackup(backupMeta, hasAnyProgress),
    [backupMeta, hasAnyProgress],
  );

  const isMac =
    typeof navigator !== 'undefined' &&
    /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);

  return (
    <div className={mobileQuizFocus ? 'app-shell app-shell--quiz-focus' : 'app-shell'}>
      <ToastNotice message={globalToast} />

      <a className="skip-link" href="#main-workspace">
        跳至备赛工作区
      </a>

      <WeChatNoticeBanner
        visible={inWeChat && !wechatDismissed}
        onDismiss={() => setWechatDismissed(true)}
        onExportBackup={handleExportUnifiedBackup}
      />

      {backupReminder.due && (
        <div
          className={swWaitingWorker ? 'backup-pill backup-pill--above-toast no-print' : 'backup-pill no-print'}
          role="region"
          aria-label="学习进度备份提醒"
          title={backupReminder.reason}
        >
          <span className="backup-pill__dot" aria-hidden="true" />
          <span className="backup-pill__text num">{backupReminder.shortLabel}</span>
          <button
            type="button"
            className="backup-pill__btn"
            onClick={handleExportUnifiedBackup}
            title={backupReminder.reason}
          >
            <Download size={12} aria-hidden="true" />
            <span>备份</span>
          </button>
          <button
            type="button"
            className="backup-pill__close"
            aria-label="3 天后再提醒"
            title="3 天后再提醒"
            onClick={() =>
              setBackupMeta((prev) => ({
                ...prev,
                dismissedUntil: Date.now() + 3 * 24 * 60 * 60 * 1000,
              }))
            }
          >
            <X size={12} aria-hidden="true" />
          </button>
        </div>
      )}

      <header className={scrolled ? 'topbar topbar--scrolled' : 'topbar'}>
        <div className="topbar__inner">
          <div className="brand-cluster">
            <a
              href="?view=framework"
              className="brand"
              onClick={(e) => {
                e.preventDefault();
                setActiveView('framework');
              }}
            >
              <span className="brand__mark" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                  <rect x="2.5" y="4.5" width="5.5" height="5.5" fill="currentColor" />
                  <rect x="16" y="5.25" width="4.5" height="4.5" stroke="currentColor" strokeWidth="1.75" />
                  <line x1="2" y1="12.5" x2="22" y2="12.5" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
                  <polygon points="12,13.5 7.5,20.5 16.5,20.5" fill="currentColor" />
                  <line x1="4" y1="21" x2="20" y2="21" stroke="currentColor" strokeWidth="1.75" strokeLinecap="square" />
                </svg>
              </span>
              <span className="brand__name">{SITE_CONFIG.brandTitle}</span>
            </a>
            <YauTrackPopoverButton activeView={activeView} />
          </div>

          <nav className="primary-tabs" role="tablist" aria-label="复习工作台主视图">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const selected = activeView === item.id;
              return (
                <button
                  key={item.id}
                  id={`tab-${item.id}`}
                  type="button"
                  role="tab"
                  className="primary-tab"
                  aria-selected={selected}
                  aria-controls={`panel-${item.id}`}
                  title={item.title}
                  onClick={() => setActiveView(item.id)}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span className="primary-tab__full">{item.label}</span>
                  <span className="primary-tab__short">{item.shortLabel}</span>
                </button>
              );
            })}
          </nav>

          <div className="topbar__actions">
            <button
              type="button"
              className="topbar-search-btn"
              onClick={() => setPaletteOpen(true)}
              aria-label="打开全局快搜与直达（快捷键 Ctrl+K）"
              title="打开全局快搜与直达（Ctrl/⌘ K）"
            >
              <Search size={15} aria-hidden="true" />
              <span className="topbar-search-btn__label">搜索</span>
              <kbd className="kbd-hint">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
            </button>

            {dueSrsCount > 0 && (
              <button
                type="button"
                className="srs-due-pill num"
                onClick={handleJumpToSrsReview}
                title="点击前往今日待复习错题"
              >
                今日待复习 {dueSrsCount} 题
              </button>
            )}

            <ExamCountdownPopover
              solvedCount={solvedCount}
              totalProblems={STUDY_INDEX.problemIndex.length}
              latestRoundAcc={latestRoundAcc}
              examDate={examDate}
              onChangeExamDate={handleChangeExamDate}
              weakChaptersCount={planMetrics.weakCount}
              weakestChapterLabel={planMetrics.weakestLabel}
              remainingSetsCount={planMetrics.remainingSets}
              dueSrsCount={dueSrsCount}
              onJumpToWeakest={() => handleJumpToChapterCards(planMetrics.weakestId)}
              onJumpToProblems={() => setActiveView('problems')}
              onExportNotesMd={handleExportNotesMd}
              onPrintNotes={handlePrintNotes}
              onExportBackup={handleExportUnifiedBackup}
            />

            <button
              type="button"
              className="icon-btn topbar-help-btn"
              onClick={() => setShortcutsOpen(true)}
              aria-label="键盘快捷键速查（按 ?）"
              title="键盘快捷键速查（?）"
            >
              <Keyboard size={16} aria-hidden="true" />
            </button>

            {(() => {
              const nextTheme =
                THEME_CYCLE[(THEME_CYCLE.indexOf(theme) + 1) % THEME_CYCLE.length];
              const sch = themeState.scheduled;
              const modeHint = themeState.isManual
                ? `手动覆盖中（当前北京时间 ${sch.timeLabel} · ${sch.slotLabel}）`
                : `按北京时间 ${sch.timeLabel} 自动生效（${sch.slotLabel}）`;
              const pairHint = `今日白天随机：上午${THEME_META[sch.amTheme].short} / 下午${THEME_META[sch.pmTheme].short} · 午休海岸夜 · 夜晚直角黑夜`;
              const fullTitle = `当前：${THEME_META[theme].label} · ${modeHint} · ${pairHint} · 点击切换至「${THEME_META[nextTheme].short}」`;
              return (
                <button
                  type="button"
                  className="theme-cycle-btn"
                  onClick={handleToggleTheme}
                  aria-label={fullTitle}
                  title={fullTitle}
                >
                  {theme === 'suncoast' ? (
                    <Waves size={16} aria-hidden="true" />
                  ) : theme === 'suncoast-dark' ? (
                    <CloudMoon size={16} aria-hidden="true" />
                  ) : theme === 'light' ? (
                    <Sun size={16} aria-hidden="true" />
                  ) : (
                    <Moon size={16} aria-hidden="true" />
                  )}
                  <span className="theme-cycle-btn__label">{THEME_META[theme].short}</span>
                </button>
              );
            })()}
          </div>
        </div>
      </header>

      <main id="main-workspace" className="workspace">
        <CrossSiteReturnBanner
          returnState={crossSiteReturn}
          onDismiss={() => {
            clearStoredCrossSiteReturn();
            setCrossSiteReturn(null);
          }}
        />
        <div
          id={`panel-${activeView}`}
          role="tabpanel"
          aria-labelledby={`tab-${activeView}`}
          className="workspace__panel"
        >
          {activeView === 'knowledge' && (
            <header className="page-header" aria-label="考点精读页眉">
              <div className="page-header__main">
                <h1>考点精读</h1>
                <p className="page-header__sub">
                  {STUDY_INDEX.cardIndex.length} 张分模块高频考纲卡片，提炼核心要点与权威原文锚点左右对照。
                </p>
              </div>
              <div className="page-header__meta">
                {resumeState.knowledgeCardId && resumeState.knowledgeCardId !== selectedCardId && (
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => handleJumpToCard(resumeState.knowledgeCardId!)}
                  >
                    继续上次卡片
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={handleExportNotesMd}
                >
                  <FileText size={14} aria-hidden="true" />
                  <span>导出我的笔记</span>
                </button>
                <span className="badge badge--accent num">
                  {STUDY_INDEX.meta.verifiedQuotesCount} 处教材定位
                </span>
                <UsageTipPopover summary="左侧按章切换考点卡；上方为 PPT 提炼要点与避坑提醒，下方左栏为教材逐字原文（可复制段首或打开上下文），右栏可勾选掌握并自动保存个人笔记。" />
              </div>
            </header>
          )}

          {activeView === 'problems' && (
            <header className="page-header" aria-label="真题精讲页眉">
              <div className="page-header__main">
                <h1>真题精讲</h1>
                <p className="page-header__sub">
                  {SITE_CONFIG.problemsPageSub}
                </p>
              </div>
              <div className="page-header__meta">
                {resumeState.problemId && resumeState.problemId !== selectedProblemId && (
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => handleJumpToProblem(resumeState.problemId!)}
                  >
                    继续上次真题
                  </button>
                )}
                <span className="badge badge--accent num">
                  已掌握 {solvedCount} / {STUDY_INDEX.problemIndex.length}
                </span>
                <UsageTipPopover summary="暖白强边框卡片为试卷原题；下方提供 PPT/教材直达定位、审题触发信号、逐项排除、分步演练播放器及松绿标准答案卡。右上角可切换三种学习模式。" />
              </div>
            </header>
          )}

          {activeView === 'reader' && (
            <header className="page-header" aria-label="全文检索页眉">
              <div className="page-header__main">
                <h1>全文检索</h1>
                <p className="page-header__sub">
                  {SITE_CONFIG.readerPageSub}
                </p>
              </div>
              <div className="page-header__meta">
                <span className="badge badge--accent num">
                  {(
                    (corpus?.length ?? manifest?.textbookParagraphsIndexed ?? STUDY_INDEX.meta.wordParagraphsIndexed) +
                    (pptCorpus?.length ?? manifest?.pptSlidesIndexed ?? STUDY_INDEX.meta.pptSlidesIndexed) +
                    (notesCorpus?.length ?? manifest?.notesPagesIndexed ?? 0)
                  ).toLocaleString()}{' '}
                  检索单元
                </span>
                <UsageTipPopover
                  summary={SITE_CONFIG.readerUsageTip}
                  showRoleLegend={false}
                />
              </div>
            </header>
          )}

          <Suspense fallback={<SkeletonCards count={4} label="正在加载视图模块…" />}>
            {activeView === 'framework' && (
              <KnowledgeFramework
                chapters={STUDY_INDEX.chapters}
                cardIndex={STUDY_INDEX.cardIndex}
                problemIndex={STUDY_INDEX.problemIndex}
                userState={userState}
                mockPractice={mockPractice}
                resumeState={resumeState}
                dueSrsCount={dueSrsCount}
                inWeChat={inWeChat}
                manifest={manifest}
                manifestLoading={manifestLoading}
                manifestError={manifestError}
                onRetryManifest={fetchManifest}
                onClearResume={handleClearResume}
                onExportNotesMd={handleExportNotesMd}
                onSwitchView={setActiveView}
                onJumpToCard={handleJumpToCard}
                onJumpToProblem={handleJumpToProblem}
                onJumpToChapterCards={handleJumpToChapterCards}
                onJumpToChapterProblems={handleJumpToChapterProblems}
                onJumpToChapterQuiz={handleJumpToChapterQuiz}
                onJumpToPaper={handleJumpToPaper}
                onJumpToSrsReview={handleJumpToSrsReview}
                onJumpToReaderDoc={handleJumpToReaderDoc}
                onOpenPptRef={handleOpenPptRef}
                onOpenPdf={handleOpenPdf}
              />
            )}

            {activeView === 'knowledge' &&
              (fullStudyData ? (
                <KnowledgeStudio
                  chapters={fullStudyData.chapters}
                  cards={fullStudyData.knowledgeCards}
                  problems={fullStudyData.problems}
                  selectedChapter={selectedChapter}
                  selectedCardId={selectedCardId}
                  userState={userState}
                  onSelectChapter={setSelectedChapter}
                  onSelectCard={setSelectedCardId}
                  onToggleChecked={handleToggleChecked}
                  onUpdateCustomNote={handleUpdateCustomNote}
                  onOpenContext={handleOpenContext}
                  onOpenPptRef={handleOpenPptRef}
                  onOpenPdf={handleOpenPdf}
                  onJumpToProblem={handleJumpToProblem}
                />
              ) : (
                <SkeletonCards count={4} label="正在载入考纲精读卡片…" />
              ))}

            {activeView === 'topics' && (
              <TopicClozeStudio
                onJumpToProblem={handleJumpToProblem}
                onJumpToCard={handleJumpToCard}
                onOpenPdf={handleOpenPdf}
              />
            )}

            {activeView === 'cram' && (
              <CramBlindStudio
                chapters={STUDY_INDEX.chapters}
                onJumpToCard={handleJumpToCard}
                onOpenPdf={handleOpenPdf}
              />
            )}

            {activeView === 'problems' &&
              (fullStudyData ? (
                <ProblemWalkthrough
                  chapters={fullStudyData.chapters}
                  problems={fullStudyData.problems}
                  selectedChapter={selectedChapter}
                  selectedProblemId={selectedProblemId}
                  studyMode={studyMode}
                  userState={userState}
                  onSelectChapter={setSelectedChapter}
                  onSelectProblem={setSelectedProblemId}
                  onChangeStudyMode={setStudyMode}
                  onToggleChecked={handleToggleChecked}
                  onToggleSolved={handleToggleSolved}
                  onPracticeMcqPick={handlePracticeMcqPick}
                  onPracticeDraftChange={handlePracticeDraftChange}
                  onPracticeRate={handlePracticeRate}
                  onPracticeReset={handlePracticeReset}
                  onOpenContext={handleOpenContext}
                  onOpenPptRef={handleOpenPptRef}
                  onOpenPdf={handleOpenPdf}
                />
              ) : (
                <SkeletonCards count={4} label="正在载入经典真题精讲…" />
              ))}

            {activeView === 'mockbank' && (
              <MockExamBank
                dataset={mockDataset}
                loading={mockLoading}
                error={mockError}
                onRetryLoad={fetchMockExams}
                chapters={STUDY_INDEX.chapters}
                initialChapterFilter={mockSeedChapter}
                initialPaperId={mockSeedPaperId}
                initialQuestionIdx={mockSeedQuestionIdx}
                initialTab={mockSeedTab}
                initialJumpNonce={mockJumpNonce}
                practiceState={mockPractice}
                userState={userState}
                onToggleAnchorChecked={handleToggleChecked}
                onUpdateAnchorNote={handleUpdateCustomNote}
                srsState={srsState}
                resumeState={resumeState}
                onTrackQuizProgress={handleTrackQuizProgress}
                onQuizFocusChange={setMobileQuizFocus}
                onToggleDone={handleToggleMockDone}
                onToggleBookmark={handleToggleMockBookmark}
                onRecordOptionSelect={handleRecordOptionSelect}
                onSubmitMultiOption={handleSubmitMultiOption}
                onRecordSubjective={handleRecordSubjective}
                onResetQuestionRound={handleResetQuestionRound}
                onSubmitExamRound={handleSubmitExamRound}
                onStartNewRound={handleStartNewRound}
                onUpdateSelfNote={handleUpdateMockSelfNote}
                onExportUnifiedBackup={handleExportUnifiedBackup}
                onImportUnifiedBackup={handleImportUnifiedBackup}
                onOpenContext={handleOpenContext}
                onOpenPptRef={handleOpenPptRef}
                onOpenPdf={handleOpenPdf}
                onJumpToDeepProblem={handleJumpToProblem}
              />
            )}

            {activeView === 'reader' && (
              <TextbookReader
                corpus={corpus}
                loading={corpusLoading}
                error={corpusError}
                pptCorpus={pptCorpus}
                pptLoading={pptLoading}
                pptError={pptError}
                notesCorpus={notesCorpus}
                notesLoading={notesLoading}
                notesError={notesError}
                cards={fullStudyData?.knowledgeCards ?? []}
                problems={fullStudyData?.problems ?? []}
                userState={userState}
                initialQuery={readerSeedQuery}
                initialSubTab={readerSeedSubTab}
                initialDocFilter={readerSeedDoc}
                focusSearchNonce={readerFocusNonce}
                onRetryLoad={fetchCorpus}
                onRetryPptLoad={fetchPptCorpus}
                onRetryNotesLoad={fetchNotesCorpus}
                onToggleChecked={handleToggleChecked}
                onUpdateCustomNote={handleUpdateCustomNote}
                onJumpToCard={handleJumpToCard}
                onOpenContext={handleOpenContext}
                onOpenPptRef={handleOpenPptRef}
                onOpenPdf={handleOpenPdf}
                onExportNotesMd={handleExportNotesMd}
                onPrintNotes={handlePrintNotes}
              />
            )}
          </Suspense>
        </div>
      </main>

      {/* Mobile bottom tab bar (< 768px; automatically hidden during phone quiz focus mode) */}
      <nav className="mobile-bottom-nav" role="tablist" aria-label="移动端主导航">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const selected = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              className="mobile-bottom-nav__btn"
              aria-selected={selected}
              aria-controls={`panel-${item.id}`}
              onClick={() => setActiveView(item.id)}
            >
              <Icon size={20} aria-hidden="true" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {drawerTarget && (
        <Suspense fallback={null}>
          <ContextDrawer
            target={drawerTarget}
            corpus={corpus}
            corpusLoading={corpusLoading}
            corpusError={corpusError}
            onRetryCorpus={fetchCorpus}
            pptCorpus={pptCorpus}
            pptLoading={pptLoading}
            pptError={pptError}
            onRetryPpt={fetchPptCorpus}
            notesCorpus={notesCorpus}
            onClose={() => setDrawerTarget(null)}
          />
        </Suspense>
      )}

      {paletteOpen && (
        <Suspense fallback={null}>
          <CommandPaletteModal
            open={paletteOpen}
            cards={STUDY_INDEX.cardIndex}
            problems={STUDY_INDEX.problemIndex}
            papers={mockDataset?.papers}
            onClose={() => setPaletteOpen(false)}
            onSelectCard={handleJumpToCard}
            onSelectProblem={handleJumpToProblem}
            onSelectPaper={(pid) => handleJumpToPaper(pid)}
            onSearchReader={handleJumpToReaderQuery}
          />
        </Suspense>
      )}

      {swWaitingWorker && (
        <div className="sw-update-toast no-print" role="status" aria-live="polite">
          <span>发现新版本内容已就绪</span>
          <button
            type="button"
            className="btn btn--primary btn--xs"
            onClick={() => swWaitingWorker.postMessage({ type: 'SKIP_WAITING' })}
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>点击刷新</span>
          </button>
          <button
            type="button"
            className="icon-btn icon-btn--xs"
            aria-label="稍后刷新"
            onClick={() => setSwWaitingWorker(null)}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      {shortcutsOpen && (
        <Suspense fallback={null}>
          <ShortcutsHelpModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
        </Suspense>
      )}
    </div>
  );
}
