import { SITE_CONFIG } from '../data/siteConfig';
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Box,
  Calculator,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Eye,
  EyeOff,
  HelpCircle,
  History,
  ListFilter,
  Mic,
  Presentation,
  RotateCcw,
  Search,
  Shuffle,
  Sparkles,
  StepForward,
  X,
  XCircle,
} from 'lucide-react';
import type { Chapter, ContextDrawerTarget, Problem, UserAnnotationState } from '../types';
import { DiagramRenderer } from './InteractiveDiagrams';
import { LAB_META_BY_ID } from './labs/labCatalog';
import { THREE_LAB_IDS } from './labs/threeSceneRegistry';
import { LocatorBar, VerbatimCitationBlock } from './VerbatimLocatorBar';
import { RichExamContent, RichInline, stripMarkdownPlain } from './RichExamContent';
import { parsePptRefChips } from '../utils/pptRefParser';
import { buildShuffledOptions, getSessionShuffleSalt } from '../utils/optionShuffle';
import { formatPageRange, loadReadRefKeys, makeRefReadKey, subscribeReadRefChanges } from '../utils/refReadStore';
import { EmptyState, MobileSheet, ScrollStrip, ToastNotice } from './UiPrimitives';
import { captureQuestionToClipboard } from '../utils/questionScreenshot';
import type { FallbackOptionItem, ScreenshotMetaBadge } from '../utils/questionScreenshot';
import { buildCurrentOriginUrl } from '../utils/crossSiteBridge';
import { CrossSiteSupportPanel } from './CrossSiteBridgeUi';
import { getCrossSiteLinksForProblem } from '../data/crossSiteLinks';
import {
  FADING_LABELS,
  loadFadingState,
  recordFadingSuccess,
  recordPredictionOutcome,
  saveFadingState,
} from '../utils/learningScience';
import type { FadingLevel, FadingStateMap } from '../utils/learningScience';

const SymbolicMathInput = lazy(() =>
  import('./SymbolicMathInput').then((m) => ({ default: m.SymbolicMathInput })),
);

interface PrincipleChoice {
  id: string;
  label: string;
  keywords: string[];
  chapters: string[];
}

const ZPY_PRINCIPLES: PrincipleChoice[] = [
  { id: 'stat', label: '静力平衡 / 摩擦自锁', keywords: ['平衡', '反力', '力偶', '摩擦', '自锁', '桁架', '零杆', '侧倾'], chapters: ['ch1'] },
  { id: 'kin', label: '复合运动 / 科氏 / 瞬心', keywords: ['瞬心', '纯滚动', '科氏', '牵连', '角速度', '欧拉角', '轮对', '速度合成', '加速度'], chapters: ['ch2'] },
  { id: 'dyn', label: '动量矩 / 动能 / 达朗贝尔 / 碰撞', keywords: ['动量矩', '动能', '达朗贝尔', '碰撞', '恢复系数', '冲量', '打击中心', '脱离', '质心'], chapters: ['ch3'] },
  { id: 'ana', label: '虚位移 / 拉格朗日 / 微振动稳定性', keywords: ['虚位移', '虚功', '拉格朗日', '固有频率', '模态', '稳定性', '势能', '广义坐标'], chapters: ['ch3'] },
  { id: 'mm1', label: '基本变形 / 内力图 / 扭转弯曲', keywords: ['剪力', '弯矩', '扭转', '挠度', '变形协调', '超静定', '拉压', '弯曲'], chapters: ['ch4'] },
  { id: 'mm2', label: '莫尔圆 / 强度理论 / 压杆稳定', keywords: ['莫尔圆', '主应力', '强度理论', 'Mises', 'Tresca', '欧拉', '压杆', '屈曲', 'Elastica', '失稳'], chapters: ['ch5'] },
  { id: 'en', label: '卡氏定理 / 图乘法 / 动载电桥实验', keywords: ['卡氏', '图乘', '应变能', '力法', '动荷系数', '冲击', '电桥', '应变片', '应变花', '温补'], chapters: ['ch6'] },
];

const YAU_PRINCIPLES: PrincipleChoice[] = [
  { id: 'cm1', label: '拉格朗日 / Noether 对称性 / 微振动', keywords: ['Lagrange', '拉格朗日', 'Noether', '诺特', '守恒', '小振动', '微振动', '分岔', '有效势'], chapters: ['ch1'] },
  { id: 'cm2', label: '哈密顿相空间 / 正则变换 / 刚体欧拉', keywords: ['Hamilton', '哈密顿', '泊松', 'Liouville', '正则', '刚体', '欧拉方程', '惯量'], chapters: ['ch1'] },
  { id: 'em', label: '麦克斯韦 / 边值镜像 / 多极与辐射', keywords: ['Maxwell', 'Gauss', 'Ampere', 'Biot', '亥姆霍兹', '镜像', '多极', '辐射', 'Larmor', 'Born-Infeld', '磁场'], chapters: ['ch2'] },
  { id: 'stat', label: '系综配分函数 / 量子统计 / 相变', keywords: ['配分函数', '自由能', '热容', '玻色', '费米', 'BEC', 'Ising', '伊辛', '熵', '态密度', '黑洞热力学'], chapters: ['ch3'] },
  { id: 'qm', label: '量子对称 / 升降算符 / 微扰与散射', keywords: ['时间反演', '反幺正', 'Kramers', '升降算符', '谐振子', '角动量', 'SU(2)', '微扰', '变分', '波函数', '隧穿'], chapters: ['ch4'] },
  { id: 'gr', label: '度规变分 / Killing 矢量 / 黑洞视界', keywords: ['Killing', '克氏符', '测地线', '度规', '黎曼', 'Schwarzschild', '史瓦西', '霍金', '视界', 'Kruskal', 'Penrose'], chapters: ['ch5'] },
  { id: 'qft', label: '对称破缺 / Wick 收缩 / 费曼图与 RG', keywords: ['Goldstone', '自发对称性破缺', 'O(N)', '库仑规范', '传播子', 'Wick', '费曼', '重整化', 'beta', '对易'], chapters: ['ch6'] },
];

function extractTargetFormula(markdown: string): string | undefined {
  const blocks = [...markdown.matchAll(/\$\$([^$]+)\$\$/g)].map((m) => m[1].trim());
  const inlines = [...markdown.matchAll(/\$([^$\n]+)\$/g)].map((m) => m[1].trim());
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

function detectStepPrinciple(
  stepText: string,
  chapterId: string,
  choices: PrincipleChoice[],
): PrincipleChoice {
  const hay = stepText.toLowerCase();
  let best = choices[0];
  let bestScore = -1;
  for (const ch of choices) {
    let score = ch.chapters.includes(chapterId) ? 2 : 0;
    for (const kw of ch.keywords) {
      if (hay.includes(kw.toLowerCase())) score += 3;
    }
    if (score > bestScore) {
      bestScore = score;
      best = ch;
    }
  }
  return best;
}

type SelfRating = 'mastered' | 'fuzzy' | 'missed';
const RATING_LABELS: Record<SelfRating, string> = {
  mastered: '已掌握',
  fuzzy: '有点模糊',
  missed: '不会（需重刷）',
};

function formatTime(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${mi}`;
}

interface Props {
  chapters: Chapter[];
  problems: Problem[];
  selectedChapter: string;
  selectedProblemId: string;
  studyMode: 'practice' | 'guided' | 'blind';
  userState: UserAnnotationState;
  onSelectChapter: (chId: string) => void;
  onSelectProblem: (pid: string) => void;
  onChangeStudyMode: (mode: 'practice' | 'guided' | 'blind') => void;
  onToggleChecked: (key: string) => void;
  onToggleSolved: (pid: string) => void;
  onPracticeMcqPick: (pid: string, label: string, isCorrect: boolean) => void;
  onPracticeDraftChange: (pid: string, draft: string) => void;
  onPracticeRate: (pid: string, rating: SelfRating) => void;
  onPracticeReset: (pid: string) => void;
  onOpenContext: (corpusId: string, highlight?: string) => void;
  onOpenPptRef: (docFile: string, slideNum: number, highlight?: string) => void;
  onOpenPdf: (target: Extract<ContextDrawerTarget, { kind: 'pdf' }>) => void;
  onOpenOralSim?: (problemTitle: string) => void;
}

type TypeFilter = 'all' | 'mcq' | 'short_answer' | 'calculation' | 'comprehensive';

async function copyText(str: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(str);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = str;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }
  return true;
}

export function ProblemWalkthrough({
  chapters,
  problems,
  selectedChapter,
  selectedProblemId,
  studyMode,
  userState,
  onSelectChapter,
  onSelectProblem,
  onChangeStudyMode,
  onToggleChecked,
  onToggleSolved,
  onPracticeMcqPick,
  onPracticeDraftChange,
  onPracticeRate,
  onPracticeReset,
  onOpenContext,
  onOpenPptRef,
  onOpenPdf,
  onOpenOralSim,
}: Props) {
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [revealedCount, setRevealedCount] = useState<number>(99);
  const [showAnswerInBlind, setShowAnswerInBlind] = useState(false);
  const [practiceSubmittedMap, setPracticeSubmittedMap] = useState<Record<string, boolean>>({});
  const [practiceShowFullMap, setPracticeShowFullMap] = useState<Record<string, boolean>>({});
  const [historyOpenMap, setHistoryOpenMap] = useState<Record<string, boolean>>({});
  const [sessionSalt] = useState<number>(() => getSessionShuffleSalt());
  const [retryNonceMap, setRetryNonceMap] = useState<Record<string, number>>({});
  const [copiedWhich, setCopiedWhich] = useState<string | null>(null);
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [shotBusy, setShotBusy] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const stemSectionRef = useRef<HTMLElement | null>(null);
  const practiceOptionsRef = useRef<HTMLDivElement | null>(null);

  // Step-by-step walkthrough player state (guided mode + backward fading + predict-before-reveal + self-explanation)
  const [activeStepIdx, setActiveStepIdx] = useState<number>(0);
  const [stepPlayerFocused, setStepPlayerFocused] = useState<boolean>(false);
  const [fadingMap, setFadingMap] = useState<FadingStateMap>(() => loadFadingState());
  const [readRefKeys, setReadRefKeys] = useState<Record<string, number>>(() => loadReadRefKeys());

  useEffect(() => subscribeReadRefChanges(() => setReadRefKeys(loadReadRefKeys())), []);
  const [predictBeforeReveal, setPredictBeforeReveal] = useState<boolean>(true);
  const [revealedStepsMap, setRevealedStepsMap] = useState<Record<string, boolean>>({});
  const [stepDraftsMap, setStepDraftsMap] = useState<Record<string, string>>({});
  const [stepPredictMap, setStepPredictMap] = useState<Record<string, string>>({});
  const [stepPrincipleMap, setStepPrincipleMap] = useState<Record<string, string>>({});
  const [stepMathOpenMap, setStepMathOpenMap] = useState<Record<string, boolean>>({});
  const [fadingNotice, setFadingNotice] = useState<string | null>(null);

  const principleChoices = useMemo(
    () => (SITE_CONFIG.appId.includes('yau') ? YAU_PRINCIPLES : ZPY_PRINCIPLES),
    [],
  );

  const visibleProblems = useMemo(() => {
    return problems.filter((p) => {
      if (selectedChapter !== 'all' && p.chapterId !== selectedChapter) return false;
      if (typeFilter === 'mcq' && p.type !== 'mcq') return false;
      if (typeFilter === 'short_answer' && p.type !== 'short_answer') return false;
      if (typeFilter === 'calculation' && p.type !== 'calculation') return false;
      if (typeFilter === 'comprehensive' && p.type !== 'comprehensive') return false;
      if (!searchTerm.trim()) return true;
      const q = searchTerm.trim().toLowerCase();
      return (
        p.title.toLowerCase().includes(q) ||
        p.stem.toLowerCase().includes(q) ||
        p.sourceBadge.toLowerCase().includes(q) ||
        p.typeLabel.toLowerCase().includes(q)
      );
    });
  }, [problems, selectedChapter, typeFilter, searchTerm]);

  const activeIndex = useMemo(() => {
    const idx = visibleProblems.findIndex((p) => p.id === selectedProblemId);
    return idx >= 0 ? idx : 0;
  }, [visibleProblems, selectedProblemId]);

  const activeProblem = visibleProblems[activeIndex] ?? null;

  const totalUnits = activeProblem
    ? activeProblem.type === 'mcq'
      ? activeProblem.options?.length ?? 0
      : activeProblem.steps.length
    : 0;

  useEffect(() => {
    setCopiedWhich(null);
    setActiveStepIdx(0);
    setStepPlayerFocused(false);
    setFadingNotice(null);
    if (studyMode === 'blind') {
      setRevealedCount(0);
      setShowAnswerInBlind(false);
    } else {
      setRevealedCount(99);
      setShowAnswerInBlind(true);
    }
  }, [activeProblem?.id, studyMode]);

  const activeFadingRec = activeProblem
    ? fadingMap[activeProblem.id] ?? { level: 0 as FadingLevel, streakAtLevel: 0 }
    : { level: 0 as FadingLevel, streakAtLevel: 0 };

  const handleSetFadingLevel = (level: FadingLevel) => {
    if (!activeProblem) return;
    const next: FadingStateMap = {
      ...fadingMap,
      [activeProblem.id]: { level, streakAtLevel: 0 },
    };
    setFadingMap(next);
    saveFadingState(next);
    setRevealedStepsMap({});
    setFadingNotice(null);
  };

  const handleIndependentStepSuccess = (stepKey: string) => {
    if (!activeProblem) return;
    setRevealedStepsMap((prev) => ({ ...prev, [stepKey]: true }));
    const res = recordFadingSuccess(fadingMap, activeProblem.id);
    setFadingMap(res.next);
    if (res.advanced) {
      setFadingNotice(`连续 2 次独立推出成功！已自动进阶至「${FADING_LABELS[res.newLevel]}」`);
    } else {
      const curStreak = res.next[activeProblem.id]?.streakAtLevel ?? 0;
      setFadingNotice(
        activeFadingRec.level < 3
          ? `已记录独立求解（当前等级连胜 ${curStreak}/2，再完成 ${Math.max(1, 2 - curStreak)} 次自动进阶）`
          : '已处于最高阶「独立求解」训练等级！',
      );
    }
  };

  const handleCopyBlock = async (id: string, text: string) => {
    await copyText(text);
    setCopiedWhich(id);
    window.setTimeout(() => setCopiedWhich(null), 1800);
  };

  const handleScreenshotProblem = async (forceDownload = false) => {
    if (!activeProblem || shotBusy) return;
    setShotBusy(true);
    const hasOptions = activeProblem.type === 'mcq' && Boolean(activeProblem.options?.length);
    const pickedOrig = userState.problemMcqPicks[activeProblem.id];
    let selectedDisplayLabels: string[] = [];
    let fallbackOptions: FallbackOptionItem[] | undefined;

    if (hasOptions && activeProblem.options) {
      if (practiceOptionsRef.current) {
        const shuffled = buildShuffledOptions(
          activeProblem.options,
          (o) => o.label,
          (o) => o.optionText,
          `prob:${activeProblem.id}`,
          1,
          retryNonceMap[activeProblem.id] ?? 0,
          sessionSalt,
          '单选题',
        );
        if (pickedOrig) {
          selectedDisplayLabels = [shuffled.origToDisplay[pickedOrig] ?? pickedOrig];
        }
      } else {
        fallbackOptions = activeProblem.options.map((o) => ({
          label: o.label,
          text: o.optionText,
          isPicked: pickedOrig === o.label,
        }));
        if (pickedOrig) selectedDisplayLabels = [pickedOrig];
      }
    }

    const draftText = !hasOptions ? userState.problemDrafts[activeProblem.id] ?? '' : '';
    const r = !hasOptions ? userState.problemRatings[activeProblem.id] : undefined;
    const selfRatingLabel =
      r === 'mastered' ? '已掌握' : r === 'fuzzy' ? '有点模糊' : r === 'missed' ? '不会' : '';

    const metaBadges: ScreenshotMetaBadge[] = [
      { text: activeProblem.sourceBadge, tone: 'accent' },
      { text: activeProblem.typeLabel },
    ];

    const res = await captureQuestionToClipboard({
      stemSourceEl: stemSectionRef.current,
      optionsSourceEl: hasOptions ? practiceOptionsRef.current : null,
      fallbackOptions,
      titleSourceEl: titleRef.current,
      metaBadges,
      hasOptions,
      selectedDisplayLabels,
      draftText,
      selfRatingLabel,
      footerCaption: `${SITE_CONFIG.brandTitle} · 真题精讲 · ${activeProblem.sourceBadge}`,
      fallbackFilename: `${SITE_CONFIG.appId}-${activeProblem.id}.png`,
      forceDownload,
    });

    setShotBusy(false);
    if (res.ok) {
      setCopiedWhich('screenshot');
      window.setTimeout(() => {
        setCopiedWhich((prev) => (prev === 'screenshot' ? null : prev));
      }, 2200);
    }
    setToastMsg(res.message);
    window.setTimeout(() => setToastMsg(null), 2600);
  };

  const renderDirectLocateBar = (prob: Problem) => {
    const pptChips = parsePptRefChips(prob.pptRef, prob.chapterId);
    const seenCorpus = new Set<string>();
    const tbLocators = prob.triggers
      .map((t) => t.locator)
      .filter((loc) => {
        if (seenCorpus.has(loc.corpusId)) return false;
        seenCorpus.add(loc.corpusId);
        return true;
      })
      .slice(0, 2);
    const tbRefs = prob.textbookRefs ?? [];
    if (pptChips.length === 0 && tbLocators.length === 0 && tbRefs.length === 0) return null;

    return (
      <>
        {tbRefs.length > 0 && (
          <div className="textbook-ref-strip" aria-label="本题对应核心教材与精准起止页码">
            <div className="textbook-ref-strip__head">
              <BookOpen size={14} aria-hidden="true" />
              <span>对应核心教材精读</span>
              <span className="textbook-ref-strip__hint">· 标注起止页码，读完该区间自动提示</span>
            </div>
            <div className="textbook-ref-strip__list">
              {tbRefs.map((ref, idx) => {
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
                    <span className="textbook-ref-btn__topic">{ref.topic}</span>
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
        {(pptChips.length > 0 || tbLocators.length > 0) && (
          <div className="source-chip-row" aria-label="本题直达原卷与教材摘录">
            <span className="source-chip-row__label">直达原件：</span>
            {pptChips.map((chip) => (
              <button
                key={`${chip.docFile}-${chip.slideNum}`}
                type="button"
                className="source-chip"
                onClick={() => onOpenPptRef(chip.docFile, chip.slideNum)}
              >
                <Presentation size={13} aria-hidden="true" />
                <span>原卷 {chip.label}</span>
              </button>
            ))}
            {tbLocators.map((loc, idx) => (
              <button
                key={`${loc.corpusId}-${idx}`}
                type="button"
                className="source-chip source-chip--muted"
                onClick={() => onOpenContext(loc.corpusId)}
              >
                <BookOpen size={13} aria-hidden="true" />
                <span>
                  摘录 {loc.section || loc.chapter} {loc.page}
                </span>
              </button>
            ))}
          </div>
        )}
      </>
    );
  };

  const renderProblemHistory = (prob: Problem) => {
    const attempts = userState.problemAttempts[prob.id] ?? [];
    const isOpen = Boolean(historyOpenMap[prob.id]);
    if (attempts.length === 0) return null;

    return (
      <div className="history-box">
        <button
          type="button"
          className="btn btn--ghost btn--xs"
          onClick={() =>
            setHistoryOpenMap((prev) => ({ ...prev, [prob.id]: !prev[prob.id] }))
          }
        >
          <History size={13} aria-hidden="true" />
          <span>{isOpen ? '收起历史作答' : `历史作答（${attempts.length} 次）`}</span>
        </button>

        {isOpen && (
          <ul className="attempt-list">
            {attempts.map((a, idx) => (
              <li key={`${a.ts}-${idx}`} className="attempt-list__row">
                <span className="attempt-list__time num">{formatTime(a.ts)}</span>
                {a.selected && (
                  <span className={a.isCorrect ? 'badge badge--success' : 'badge badge--error'}>
                    选 {a.selected} · {a.isCorrect ? '正确 ✓' : '错误 ✕'}
                  </span>
                )}
                {a.selfRating && (
                  <span className="badge">自评：{RATING_LABELS[a.selfRating]}</span>
                )}
                {a.draft && <span className="attempt-list__draft">草稿：{a.draft}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };

  const renderSidebarBody = (onPicked?: () => void) => (
    <>
      <div className="rail-search">
        <div className="search-field">
          <Search size={14} className="search-field__icon" aria-hidden="true" />
          <label htmlFor="prob-search" className="visually-hidden">
            筛选真题标题或题干
          </label>
          <input
            id="prob-search"
            type="search"
            className="search-field__input"
            placeholder={SITE_CONFIG.problemSearchPlaceholder}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button
              type="button"
              className="icon-btn icon-btn--xs"
              aria-label="清空真题搜索"
              onClick={() => setSearchTerm('')}
            >
              <X size={13} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {visibleProblems.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck size={20} />}
          title="无匹配真题"
          description="试试重置题型、试卷或章节筛选。"
          action={
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => {
                setTypeFilter('all');
                setSearchTerm('');
                onSelectChapter('all');
              }}
            >
              重置筛选
            </button>
          }
        />
      ) : (
        <ul className="rail-list">
          {visibleProblems.map((p) => {
            const solved = Boolean(userState.solvedProblems[p.id]);
            const active = activeProblem?.id === p.id;
            const paperTag = p.sourceBadge.split(' ')[0];
            return (
              <li key={p.id} className="rail-item">
                <button
                  type="button"
                  className={active ? 'rail-item__btn rail-item__btn--active' : 'rail-item__btn'}
                  aria-current={active ? 'true' : undefined}
                  onClick={() => {
                    onSelectProblem(p.id);
                    onPicked?.();
                  }}
                >
                  <div className="rail-item__badges">
                    <span className="badge badge--xs">{p.typeLabel}</span>
                    <span className="badge badge--xs badge--accent">{paperTag}</span>
                    {solved && (
                      <CheckCircle2
                        size={14}
                        className="rail-item__check"
                        aria-label="已掌握"
                      />
                    )}
                  </div>
                  <span className="rail-item__title">
                    <RichInline text={p.title} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );

  const showWalkthrough =
    studyMode === 'guided' ||
    (studyMode === 'practice' &&
      activeProblem &&
      (Boolean(userState.problemMcqPicks[activeProblem.id]) ||
        Boolean(practiceSubmittedMap[activeProblem.id]) ||
        Boolean(practiceShowFullMap[activeProblem.id]))) ||
    studyMode === 'blind';

  const isBlindMasked = studyMode === 'blind' && !showAnswerInBlind && revealedCount === 0;

  return (
    <div className="problems-page">
      {/* Single-row Toolbar: Type/Paper Chips + Chapter Select + Mode Segmented */}
      <div className="toolbar-row toolbar-row--problems">
        <button
          type="button"
          className="btn btn--secondary btn--sm mobile-only-btn"
          onClick={() => setMobileRailOpen(true)}
        >
          <ListFilter size={15} aria-hidden="true" />
          <span>目录（{visibleProblems.length}）</span>
        </button>

        <ScrollStrip role="group" ariaLabel="按题型与试卷筛选" className="toolbar-row__strip">
          {(
            [
              ['all', `全部 ${problems.length}`],
              ['calculation', '推导与计算'],
              ['comprehensive', '综合提高题'],
              ['short_answer', '简答与证明'],
              ['mcq', '概念辨析'],
            ] as Array<[TypeFilter, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={typeFilter === id ? 'chip chip--active' : 'chip'}
              aria-pressed={typeFilter === id}
              onClick={() => setTypeFilter(id)}
            >
              {label}
            </button>
          ))}
        </ScrollStrip>

        <div className="toolbar-row__right">
          <label htmlFor="prob-chapter-select" className="visually-hidden">
            按章节筛选真题
          </label>
          <select
            id="prob-chapter-select"
            className="select-input"
            value={selectedChapter}
            onChange={(e) => onSelectChapter(e.target.value)}
          >
            <option value="all">全部章节</option>
            {chapters
              .filter((ch) => problems.some((p) => p.chapterId === ch.id))
              .map((ch) => (
                <option key={ch.id} value={ch.id}>
                  第{ch.num}章 {ch.title}
                </option>
              ))}
          </select>

          <div className="segmented segmented--mode-row" role="group" aria-label="真题复习模式">
            <button
              type="button"
              className="segmented__btn"
              aria-pressed={studyMode === 'practice'}
              onClick={() => onChangeStudyMode('practice')}
              title="先独立在演草区推导或作答，隐藏解析，提交后再核对"
            >
              沉浸演草
            </button>
            <button
              type="button"
              className="segmented__btn"
              aria-pressed={studyMode === 'guided'}
              onClick={() => onChangeStudyMode('guided')}
              title="完整展开审题触发信号、分步精讲、教材原文与满分答案"
            >
              老师带做
            </button>
            <button
              type="button"
              className="segmented__btn"
              aria-pressed={studyMode === 'blind'}
              onClick={() => onChangeStudyMode('blind')}
              title="默认遮挡解答，按步骤逐条点击揭晓自检"
            >
              自测步进
            </button>
          </div>

          {onOpenOralSim && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => onOpenOralSim(activeProblem?.title ?? 'Yau Mathematical Physics Oral Practice')}
              title="打开丘赛总决赛 40 分钟准备 + 30 分钟英文口试本地计时与录音模拟器"
            >
              <Mic size={14} aria-hidden="true" />
              <span>40+30 英文口试</span>
            </button>
          )}
        </div>
      </div>

      <div className="two-pane">
        <aside className="sticky-rail desktop-only-rail" aria-label="真题精讲目录">
          {renderSidebarBody()}
        </aside>

        <section className="pane-main" aria-label="真题精讲主工作区">
          {!activeProblem ? (
            <EmptyState
              icon={<ClipboardCheck size={24} />}
              title="请选择一道真题"
              description="从左侧目录挑选真题，支持「沉浸演草」「老师带做」「自测步进」三态切换。"
            />
          ) : (
            <div className="reading-flow">
              {/* Problem Header */}
              <header className="detail-card-head">
                <div className="detail-card-head__row">
                  <div className="badge-row">
                    <span className="badge badge--accent">{activeProblem.sourceBadge}</span>
                    <span className="badge">{activeProblem.typeLabel}</span>
                    {activeProblem.diagramType && (
                      <span className="badge badge--info">含交互图解</span>
                    )}
                  </div>

                  <div className="btn-group">
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      disabled={activeIndex <= 0}
                      onClick={() => onSelectProblem(visibleProblems[activeIndex - 1].id)}
                    >
                      <ArrowLeft size={14} aria-hidden="true" />
                      <span>上一题</span>
                    </button>
                    <span className="pager-count num">
                      {activeIndex + 1} / {visibleProblems.length}
                    </span>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      disabled={activeIndex >= visibleProblems.length - 1}
                      onClick={() => onSelectProblem(visibleProblems[activeIndex + 1].id)}
                    >
                      <span>下一题</span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={
                        userState.solvedProblems[activeProblem.id]
                          ? 'btn btn--success btn--sm'
                          : 'btn btn--secondary btn--sm'
                      }
                      aria-pressed={Boolean(userState.solvedProblems[activeProblem.id])}
                      onClick={() => onToggleSolved(activeProblem.id)}
                    >
                      <CheckCircle2 size={15} aria-hidden="true" />
                      <span>{userState.solvedProblems[activeProblem.id] ? '已掌握' : '标记掌握'}</span>
                    </button>
                  </div>
                </div>
                <h2 className="detail-card-head__title" ref={titleRef}>
                  <RichInline text={activeProblem.title} />
                </h2>
              </header>

              {/* Original Question Card (原题 role) */}
              <section className="role-card role-card--question" aria-label="真题原题题面" ref={stemSectionRef}>
                <div className="role-card__meta" data-screenshot-exclude="true">
                  <span className="badge badge--ink">原题</span>
                  <div className="btn-group">
                    <button
                      type="button"
                      className={
                        copiedWhich === 'screenshot'
                          ? 'btn btn--secondary btn--xs qshot-btn--copied'
                          : 'btn btn--secondary btn--xs'
                      }
                      disabled={shotBusy}
                      title="复制题目、选项与我的作答截图到剪贴板，不含解析；按住 Shift 点击可另存 PNG"
                      onClick={(e) => void handleScreenshotProblem(e.shiftKey)}
                    >
                      {copiedWhich === 'screenshot' ? (
                        <Check size={13} aria-hidden="true" />
                      ) : (
                        <Camera size={13} aria-hidden="true" />
                      )}
                      <span>
                        {shotBusy
                          ? '截图中…'
                          : copiedWhich === 'screenshot'
                            ? '已复制截图'
                            : '复制截图'}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--xs"
                      onClick={() =>
                        handleCopyBlock('stem', `${activeProblem.title}\n\n${activeProblem.stem}`)
                      }
                    >
                      {copiedWhich === 'stem' ? <Check size={13} /> : <Copy size={13} />}
                      <span>{copiedWhich === 'stem' ? '已复制题面' : '复制题面'}</span>
                    </button>
                  </div>
                </div>

                <RichExamContent markdown={activeProblem.stem} />
                {renderDirectLocateBar(activeProblem)}
                {activeProblem.diagramType && LAB_META_BY_ID[activeProblem.diagramType] && (
                  <div className="problem-lab-box" style={{ marginTop: 'var(--space-4)' }}>
                    <div className="content-section__head" style={{ marginBottom: 'var(--space-2)' }}>
                      <div className="badge-row">
                        <h3 style={{ margin: 0 }}>配套交互可视化实验</h3>
                        {THREE_LAB_IDS.has(activeProblem.diagramType) && (
                          <span className="badge badge--3d badge--xs">
                            <Box size={11} aria-hidden="true" />
                            <span>3D WebGL</span>
                          </span>
                        )}
                      </div>
                      <span className="section-hint">
                        针对易错：<RichInline text={LAB_META_BY_ID[activeProblem.diagramType].misconception} />
                      </span>
                    </div>
                    <DiagramRenderer type={activeProblem.diagramType} onJumpToExam={onSelectProblem} />
                  </div>
                )}
              </section>

              <CrossSiteSupportPanel
                items={getCrossSiteLinksForProblem(activeProblem.id, activeProblem.chapterId)}
                originLabel={activeProblem.title}
                originUrlOverride={buildCurrentOriginUrl({
                  view: 'problems',
                  problem: activeProblem.id,
                  mode: studyMode,
                })}
              />

              {/* Practice Mode Interactive Area */}
              {studyMode === 'practice' && (
                <section className="surface-card" aria-label="沉浸演草区">
                  <div className="content-section__head">
                    <div className="badge-row">
                      <h3>沉浸演草 · 独立作答</h3>
                      {activeProblem.type === 'mcq' && activeProblem.options && (
                        <span className="badge">
                          <Shuffle size={12} aria-hidden="true" />
                          每次乱序
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => {
                        onPracticeReset(activeProblem.id);
                        setRetryNonceMap((m) => ({
                          ...m,
                          [activeProblem.id]: (m[activeProblem.id] ?? 0) + 1,
                        }));
                        setPracticeSubmittedMap((m) => ({ ...m, [activeProblem.id]: false }));
                        setPracticeShowFullMap((m) => ({ ...m, [activeProblem.id]: false }));
                      }}
                    >
                      <RotateCcw size={14} aria-hidden="true" />
                      <span>重置重刷（重新乱序）</span>
                    </button>
                  </div>

                  {activeProblem.type === 'mcq' && activeProblem.options ? (() => {
                    const shuffled = buildShuffledOptions(
                      activeProblem.options,
                      (o) => o.label,
                      (o) => o.optionText,
                      `prob:${activeProblem.id}`,
                      1,
                      retryNonceMap[activeProblem.id] ?? 0,
                      sessionSalt,
                      '单选题',
                    );
                    const picked = userState.problemMcqPicks[activeProblem.id];
                    const isAnswered = Boolean(picked);
                    const pickedCorrect =
                      isAnswered &&
                      Boolean(activeProblem.options.find((o) => o.label === picked)?.isCorrect);
                    const correctEntry = shuffled.entries.find((e) => e.item.isCorrect);
                    const pickedDisplay = picked ? shuffled.origToDisplay[picked] ?? picked : '';

                    return (
                      <div className="option-list" ref={practiceOptionsRef}>
                        {shuffled.entries.map(({ item: opt, originalKey, displayKey }) => {
                          const isPicked = picked === originalKey;
                          let cls = 'option-card';
                          if (isAnswered) cls += ' option-card--locked';
                          if (isAnswered && opt.isCorrect) cls += ' option-card--correct';
                          else if (isAnswered && isPicked && !opt.isCorrect) cls += ' option-card--wrong';
                          return (
                            <button
                              key={`${originalKey}-${displayKey}`}
                              type="button"
                              className={cls}
                              disabled={isAnswered}
                              data-user-picked={isPicked ? '1' : '0'}
                              onClick={() =>
                                onPracticeMcqPick(activeProblem.id, originalKey, opt.isCorrect)
                              }
                            >
                              <span className="option-card__bubble">{displayKey}</span>
                              <span className="option-card__text">
                                <RichInline text={opt.optionText} />
                              </span>
                              {isAnswered && opt.isCorrect && (
                                <span className="option-card__status option-card__status--ok">
                                  <CheckCircle2 size={18} aria-hidden="true" />
                                </span>
                              )}
                              {isAnswered && isPicked && !opt.isCorrect && (
                                <span className="option-card__status option-card__status--err">
                                  <XCircle size={18} aria-hidden="true" />
                                </span>
                              )}
                            </button>
                          );
                        })}

                        {isAnswered && (
                          <div className="option-lock-bar" role="status">
                            <span
                              className={
                                pickedCorrect ? 'badge badge--success' : 'badge badge--error'
                              }
                            >
                              {pickedCorrect
                                ? `本题已判对锁定（本轮选 ${pickedDisplay}${
                                    shuffled.isShuffled && correctEntry
                                      ? ` · 原卷 ${correctEntry.originalKey}`
                                      : ''
                                  }）`
                                : `本题已判错锁定（你选 ${pickedDisplay} · 正确为本轮 ${
                                    correctEntry?.displayKey ?? ''
                                  }${
                                    shuffled.isShuffled && correctEntry
                                      ? ` / 原卷 ${correctEntry.originalKey}`
                                      : ''
                                  }）`}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })() : (
                    <div className="practice-draft-wrap">
                      <label htmlFor={`draft-${activeProblem.id}`} className="visually-hidden">
                        写下你的受力分析与力学推导草稿
                      </label>
                      <textarea
                        id={`draft-${activeProblem.id}`}
                        className="textarea"
                        rows={5}
                        placeholder="在此记录受力简图、平衡方程、运动学关系、内力公式或能量法推导步骤，完成后点击「提交并核对标准解答」…"
                        value={userState.problemDrafts[activeProblem.id] ?? ''}
                        onChange={(e) => onPracticeDraftChange(activeProblem.id, e.target.value)}
                      />
                      <div className="practice-draft-actions">
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() => {
                            setPracticeSubmittedMap((m) => ({ ...m, [activeProblem.id]: true }));
                            setPracticeShowFullMap((m) => ({ ...m, [activeProblem.id]: true }));
                          }}
                        >
                          <Eye size={14} aria-hidden="true" />
                          <span>提交并核对标准解答</span>
                        </button>
                        <div className="btn-group">
                          <span className="section-hint">自评：</span>
                          {(['mastered', 'fuzzy', 'missed'] as SelfRating[]).map((r) => (
                            <button
                              key={r}
                              type="button"
                              className={
                                userState.problemRatings[activeProblem.id] === r
                                  ? 'chip chip--active chip--sm'
                                  : 'chip chip--sm'
                              }
                              onClick={() => onPracticeRate(activeProblem.id, r)}
                            >
                              {RATING_LABELS[r]}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {renderProblemHistory(activeProblem)}
                </section>
              )}

              {/* Blind Mode Controls */}
              {studyMode === 'blind' && (
                <div className="blind-bar" role="region" aria-label="盲测揭晓控制">
                  <div className="btn-group">
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      disabled={revealedCount >= totalUnits}
                      onClick={() => setRevealedCount((c) => Math.min(totalUnits, c + 1))}
                    >
                      <StepForward size={14} aria-hidden="true" />
                      <span>
                        逐步揭晓（{Math.min(revealedCount, totalUnits)}/{totalUnits}）
                      </span>
                    </button>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => {
                        setRevealedCount(99);
                        setShowAnswerInBlind(true);
                      }}
                    >
                      <Eye size={14} aria-hidden="true" />
                      <span>全部显示</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => {
                        setRevealedCount(0);
                        setShowAnswerInBlind(false);
                      }}
                    >
                      <EyeOff size={14} aria-hidden="true" />
                      <span>重新遮挡</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Walkthrough & Answers */}
              {showWalkthrough && (
                <div className={isBlindMasked ? 'blind-shell blind-shell--masked' : 'blind-shell'}>
                  {isBlindMasked && (
                    <div className="blind-overlay">
                      <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() => {
                          setRevealedCount(1);
                          setShowAnswerInBlind(false);
                        }}
                      >
                        <Eye size={16} aria-hidden="true" />
                        <span>点击显示解析与答案</span>
                      </button>
                    </div>
                  )}

                  <div className={isBlindMasked ? 'blind-content blind-content--blur' : 'blind-content'}>
                    {/* 1. Triggers */}
                    {activeProblem.triggers.length > 0 && (
                      <section className="content-section" aria-label="审题触发信号">
                        <div className="content-section__head">
                          <h3>审题触发信号</h3>
                        </div>
                        <div className="trigger-grid">
                          {activeProblem.triggers.map((t, idx) => (
                            <div key={idx} className="trigger-card">
                              <div className="trigger-pair">
                                <span className="trigger-pair__cue">「<RichInline text={t.stemClause} />」</span>
                                <ArrowRight size={13} className="trigger-pair__arrow" aria-hidden="true" />
                                <span className="badge badge--accent"><RichInline text={t.knowledgePoint} /></span>
                              </div>
                              <p className="trigger-card__why">
                                <RichInline text={t.why} />
                              </p>
                              <LocatorBar locator={t.locator} onOpenContext={onOpenContext} />
                            </div>
                          ))}
                        </div>
                      </section>
                    )}

                    {/* 2. Option-by-option Elimination (MCQ) */}
                    {activeProblem.type === 'mcq' && activeProblem.options && (
                      <section className="content-section" aria-label="逐项排除与考点拆解">
                        <div className="content-section__head">
                          <h3>逐项排除</h3>
                        </div>
                        <div className="elim-stack">
                          {activeProblem.options
                            .slice(0, Math.max(1, revealedCount))
                            .map((opt) => (
                              <article
                                key={opt.label}
                                className={
                                  opt.isCorrect ? 'elim-card elim-card--correct' : 'elim-card'
                                }
                              >
                                <header className="elim-card__head">
                                  <div className="elim-card__title">
                                    <span className="option-card__bubble option-card__bubble--sm">
                                      {opt.label}
                                    </span>
                                    <strong>
                                      <RichInline text={opt.optionText} />
                                    </strong>
                                  </div>
                                  <span
                                    className={
                                      opt.isCorrect ? 'badge badge--success' : 'badge badge--error'
                                    }
                                  >
                                    {opt.isCorrect ? '正确 ✓' : '排除 ✕'} · <RichInline text={opt.examReadyVerdict} />
                                  </span>
                                </header>
                                <p className="elim-card__body">
                                  <RichInline text={opt.teacherWalkthrough} />
                                </p>
                                <div className="margin-callout">
                                  <strong>旁批：</strong>
                                  <RichInline text={opt.marginNote} />
                                </div>
                                {opt.citations.map((c, ci) => (
                                  <VerbatimCitationBlock
                                    key={ci}
                                    citation={c}
                                    onOpenContext={onOpenContext}
                                  />
                                ))}
                              </article>
                            ))}
                        </div>
                      </section>
                    )}

                    {/* 3. Step-by-step Walkthrough with Interactive Step Player */}
                    {activeProblem.steps.length > 0 && (
                      <section className="content-section" aria-label="分步解题精讲">
                        <div className="stepper-bar">
                          <div className="stepper-bar__left">
                            <span className="badge badge--accent">辅导精讲</span>
                            <h3>{activeProblem.type === 'mcq' ? '核心推导逻辑' : '分步解题精讲'}</h3>
                            {activeProblem.steps.length > 1 && (
                              <div className="stepper-dots" role="tablist" aria-label="步骤进度指示">
                                {activeProblem.steps.map((s, idx) => (
                                  <button
                                    key={idx}
                                    type="button"
                                    role="tab"
                                    aria-selected={stepPlayerFocused && activeStepIdx === idx}
                                    aria-label={`跳至第 ${idx + 1} 步：${stripMarkdownPlain(s.title)}`}
                                    title={`第 ${idx + 1} 步：${stripMarkdownPlain(s.title)}`}
                                    className={
                                      stepPlayerFocused
                                        ? idx === activeStepIdx
                                          ? 'stepper-dot stepper-dot--active'
                                          : idx < activeStepIdx
                                            ? 'stepper-dot stepper-dot--done'
                                            : 'stepper-dot'
                                        : 'stepper-dot stepper-dot--done'
                                    }
                                    onClick={() => {
                                      setStepPlayerFocused(true);
                                      setActiveStepIdx(idx);
                                    }}
                                  />
                                ))}
                              </div>
                            )}
                          </div>

                          {activeProblem.steps.length > 1 && (
                            <div className="btn-group">
                              <span className="pager-count num">
                                步骤 {stepPlayerFocused ? activeStepIdx + 1 : activeProblem.steps.length} /{' '}
                                {activeProblem.steps.length}
                              </span>
                              <button
                                type="button"
                                className="btn btn--secondary btn--xs"
                                disabled={!stepPlayerFocused || activeStepIdx <= 0}
                                onClick={() => setActiveStepIdx((i) => Math.max(0, i - 1))}
                              >
                                <ArrowLeft size={13} aria-hidden="true" />
                                <span>上一步</span>
                              </button>
                              <button
                                type="button"
                                className="btn btn--secondary btn--xs"
                                disabled={
                                  stepPlayerFocused && activeStepIdx >= activeProblem.steps.length - 1
                                }
                                onClick={() => {
                                  if (!stepPlayerFocused) {
                                    setStepPlayerFocused(true);
                                    setActiveStepIdx(0);
                                  } else {
                                    setActiveStepIdx((i) =>
                                      Math.min(activeProblem.steps.length - 1, i + 1),
                                    );
                                  }
                                }}
                              >
                                <span>下一步</span>
                                <ArrowRight size={13} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className="btn btn--ghost btn--xs"
                                onClick={() => {
                                  if (stepPlayerFocused && activeStepIdx === 0) {
                                    setStepPlayerFocused(false);
                                  } else {
                                    setStepPlayerFocused(true);
                                    setActiveStepIdx(0);
                                  }
                                }}
                              >
                                <RotateCcw size={13} aria-hidden="true" />
                                <span>{stepPlayerFocused ? '显示全部' : '从头演练'}</span>
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Backward-Fading & Predict-Before-Reveal Bar (Renkl/Atkinson 2003 + Crouch/Mazur 2004) */}
                        <div className="step-fading-bar" role="region" aria-label="逆向渐隐与先预测训练控制">
                          <div className="btn-group">
                            <span style={{ fontWeight: 600, color: 'var(--color-text-2)' }}>逆向渐隐训练：</span>
                            {([0, 1, 2, 3] as FadingLevel[]).map((lvl) => (
                              <button
                                key={lvl}
                                type="button"
                                className={activeFadingRec.level === lvl ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                                aria-pressed={activeFadingRec.level === lvl}
                                onClick={() => handleSetFadingLevel(lvl)}
                              >
                                {FADING_LABELS[lvl]}
                              </button>
                            ))}
                          </div>
                          <div className="btn-group">
                            <button
                              type="button"
                              className={predictBeforeReveal ? 'chip chip--active chip--sm' : 'chip chip--sm'}
                              aria-pressed={predictBeforeReveal}
                              onClick={() => setPredictBeforeReveal((v) => !v)}
                              title="揭晓隐藏步骤前先预测本步采用的核心方程/原理，强化迁移效果"
                            >
                              <HelpCircle size={12} aria-hidden="true" />
                              <span>先预测再揭晓：{predictBeforeReveal ? '开' : '关'}</span>
                            </button>
                            {activeFadingRec.level > 0 && activeFadingRec.level < 3 && (
                              <span className="badge badge--xs num">
                                连胜 {activeFadingRec.streakAtLevel}/2 进阶
                              </span>
                            )}
                          </div>
                        </div>

                        {fadingNotice && (
                          <div className="lab-predict__fb lab-predict__fb--ok" style={{ marginBottom: '10px' }}>
                            <CheckCircle2 size={14} aria-hidden="true" />
                            <span>{fadingNotice}</span>
                          </div>
                        )}

                        <div className="step-stack">
                          {activeProblem.steps
                            .slice(0, studyMode === 'blind' ? Math.max(1, revealedCount) : activeProblem.steps.length)
                            .map((st, idx) => {
                              const totalSteps = activeProblem.steps.length;
                              const fadedCount =
                                activeFadingRec.level === 0
                                  ? 0
                                  : activeFadingRec.level === 1
                                    ? Math.min(1, totalSteps)
                                    : activeFadingRec.level === 2
                                      ? Math.min(2, totalSteps)
                                      : totalSteps;
                              const stepKey = `${activeProblem.id}-s-${idx}`;
                              const isFaded =
                                idx >= totalSteps - fadedCount && !Boolean(revealedStepsMap[stepKey]);
                              const stepTextCombined = `${st.title} ${st.teacherWalkthrough} ${st.marginNote}`;
                              const canonicalPrinciple = detectStepPrinciple(
                                stepTextCombined,
                                activeProblem.chapterId,
                                principleChoices,
                              );
                              const distractors = principleChoices
                                .filter((c) => c.id !== canonicalPrinciple.id)
                                .slice(0, 2);
                              const predictOptions = [canonicalPrinciple, ...distractors].sort((a, b) =>
                                ((a.id.charCodeAt(0) + idx) % 7) - ((b.id.charCodeAt(0) + idx) % 7),
                              );
                              const pickedPredict = stepPredictMap[stepKey];
                              const pickedPrinciple = stepPrincipleMap[stepKey];
                              const targetFormula = extractTargetFormula(st.teacherWalkthrough);

                              const isCurrent = stepPlayerFocused && idx === activeStepIdx;
                              const isFinished = stepPlayerFocused && idx < activeStepIdx;
                              const isFuture = stepPlayerFocused && idx > activeStepIdx;
                              return (
                                <article
                                  key={idx}
                                  className={[
                                    'role-card role-card--guide step-card',
                                    isCurrent ? 'step-card--current' : '',
                                    isFinished ? 'step-card--done' : '',
                                    isFuture ? 'step-card--upcoming' : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' ')}
                                  onClick={() => {
                                    if (stepPlayerFocused) setActiveStepIdx(idx);
                                  }}
                                >
                                  <header className="step-card__head">
                                    <div className="step-card__title-wrap">
                                      <span className="step-index num">{idx + 1}</span>
                                      <strong>
                                        <RichInline text={st.title} />
                                      </strong>
                                    </div>
                                    <span className="badge">
                                      {isFaded
                                        ? '逆向渐隐 · 待你补全'
                                        : st.kind === 'textbook'
                                          ? '教材原话'
                                          : st.kind === 'ppt_priority'
                                            ? 'PPT 核心'
                                            : <RichInline text={st.derivedFromDefinition ?? '严格推导'} />}
                                    </span>
                                  </header>

                                  {isFaded ? (
                                    <div className="step-faded-blank">
                                      {predictBeforeReveal && (
                                        <div className="step-predict-box">
                                          <span className="step-predict-box__q">
                                            先预测：第 {idx + 1} 步应调用哪一核心物理原理 / 方程？
                                          </span>
                                          <div className="step-predict-box__opts">
                                            {predictOptions.map((opt) => {
                                              const isSel = pickedPredict === opt.id;
                                              const isRight = opt.id === canonicalPrinciple.id;
                                              return (
                                                <button
                                                  key={opt.id}
                                                  type="button"
                                                  disabled={Boolean(pickedPredict)}
                                                  className={
                                                    pickedPredict
                                                      ? isRight
                                                        ? 'chip chip--active chip--sm'
                                                        : isSel
                                                          ? 'chip chip--sm'
                                                          : 'chip chip--sm'
                                                      : 'chip chip--sm'
                                                  }
                                                  onClick={() => {
                                                    setStepPredictMap((m) => ({ ...m, [stepKey]: opt.id }));
                                                    recordPredictionOutcome(stepKey, isRight);
                                                  }}
                                                >
                                                  {opt.label}
                                                  {pickedPredict && isRight ? ' ✓' : ''}
                                                  {pickedPredict && isSel && !isRight ? ' ✕' : ''}
                                                </button>
                                              );
                                            })}
                                          </div>
                                          {pickedPredict && (
                                            <span style={{ fontSize: '12px', color: 'var(--color-text-2)' }}>
                                              {pickedPredict === canonicalPrinciple.id
                                                ? '预测命中！现在试着写出本步关键推导式：'
                                                : `提示：本步核心依托「${canonicalPrinciple.label}」，试着据此写出推导式：`}
                                            </span>
                                          )}
                                        </div>
                                      )}

                                      <textarea
                                        className="textarea"
                                        rows={3}
                                        placeholder="在此自行写出本步关键方程或结论，再点击下方按钮对照标准推导…"
                                        value={stepDraftsMap[stepKey] ?? ''}
                                        onChange={(e) =>
                                          setStepDraftsMap((m) => ({ ...m, [stepKey]: e.target.value }))
                                        }
                                      />

                                      <div className="btn-group">
                                        <button
                                          type="button"
                                          className="btn btn--primary btn--xs"
                                          onClick={() => handleIndependentStepSuccess(stepKey)}
                                        >
                                          <CheckCircle2 size={13} aria-hidden="true" />
                                          <span>我已独立推出（揭晓并计 1 次成功）</span>
                                        </button>
                                        <button
                                          type="button"
                                          className="btn btn--secondary btn--xs"
                                          onClick={() =>
                                            setRevealedStepsMap((m) => ({ ...m, [stepKey]: true }))
                                          }
                                        >
                                          <Eye size={13} aria-hidden="true" />
                                          <span>直接揭晓本步对照</span>
                                        </button>
                                        <button
                                          type="button"
                                          className="btn btn--ghost btn--xs"
                                          onClick={() =>
                                            setStepMathOpenMap((m) => ({ ...m, [stepKey]: !m[stepKey] }))
                                          }
                                        >
                                          <Calculator size={13} aria-hidden="true" />
                                          <span>
                                            {stepMathOpenMap[stepKey] ? '收起公式验算' : '公式键盘 / 符号验算'}
                                          </span>
                                        </button>
                                      </div>

                                      {stepMathOpenMap[stepKey] && (
                                        <Suspense
                                          fallback={
                                            <div className="symbolic-box__loading">
                                              正在按需载入本地 MathLive 公式键盘…
                                            </div>
                                          }
                                        >
                                          <SymbolicMathInput
                                            expectedLatex={targetFormula}
                                            expectedHint={
                                              targetFormula
                                                ? '输入等号右侧表达式后点击「符号等价验算」'
                                                : '输入本步推导式辅助草稿排版'
                                            }
                                          />
                                        </Suspense>
                                      )}
                                    </div>
                                  ) : (
                                    <>
                                      <div className="step-card__body">
                                        <RichExamContent markdown={st.teacherWalkthrough} />
                                      </div>
                                      <div className="margin-callout">
                                        <Sparkles size={13} aria-hidden="true" />
                                        <span>
                                          <strong>考场速记：</strong>
                                          <RichInline text={st.marginNote} />
                                        </span>
                                      </div>

                                      {/* Self-Explanation Principle Picker (Atkinson, Renkl & Merrill 2003) */}
                                      <div className="principle-picker" onClick={(e) => e.stopPropagation()}>
                                        <span style={{ fontWeight: 600, color: 'var(--color-text-2)' }}>
                                          自我解释 · 本步依据的核心原理是？
                                        </span>
                                        <select
                                          className="select-input"
                                          aria-label={`第 ${idx + 1} 步依据的原理`}
                                          value={pickedPrinciple ?? ''}
                                          onChange={(e) =>
                                            setStepPrincipleMap((m) => ({ ...m, [stepKey]: e.target.value }))
                                          }
                                        >
                                          <option value="">请选择本步原理以强化迁移…</option>
                                          {principleChoices.map((c) => (
                                            <option key={c.id} value={c.id}>
                                              {c.label}
                                            </option>
                                          ))}
                                        </select>
                                        {pickedPrinciple && (
                                          <span
                                            className={
                                              pickedPrinciple === canonicalPrinciple.id
                                                ? 'badge badge--success badge--xs'
                                                : 'badge badge--warning badge--xs'
                                            }
                                          >
                                            {pickedPrinciple === canonicalPrinciple.id
                                              ? `✓ 原理辨识准确（${canonicalPrinciple.label}）`
                                              : `参考归类：${canonicalPrinciple.label}`}
                                          </span>
                                        )}
                                      </div>

                                      {st.citations.map((c, ci) => (
                                        <VerbatimCitationBlock
                                          key={ci}
                                          citation={c}
                                          onOpenContext={onOpenContext}
                                        />
                                      ))}
                                    </>
                                  )}
                                </article>
                              );
                            })}
                        </div>
                      </section>
                    )}

                    {/* 4. Exam-Ready Model Answer (Success-Soft Card) */}
                    {(studyMode !== 'blind' || showAnswerInBlind || revealedCount >= totalUnits) && (
                      <section className="content-section" aria-label="考场标准满分答案">
                        <div className="role-card role-card--answer">
                          <div className="role-card__meta">
                            <span className="badge badge--success">标准答案 · 考场满分模板</span>
                            <button
                              type="button"
                              className="btn btn--ghost btn--xs"
                              onClick={() => handleCopyBlock('ans', activeProblem.examReadyAnswer)}
                            >
                              {copiedWhich === 'ans' ? <Check size={13} /> : <Copy size={13} />}
                              <span>{copiedWhich === 'ans' ? '已复制答案' : '复制标准答案'}</span>
                            </button>
                          </div>

                          <RichExamContent markdown={activeProblem.examReadyAnswer} />
                        </div>

                        <div className="recap-grid">
                          <div className="recap-item">
                            <span className="recap-item__label">一句话核心</span>
                            <p>
                              <RichInline text={activeProblem.closingRecap.oneSentenceCore} />
                            </p>
                          </div>
                          <div className="recap-item">
                            <span className="recap-item__label">防坑条件</span>
                            <p>
                              <RichInline text={activeProblem.closingRecap.keyConditions} />
                            </p>
                          </div>
                          <div className="recap-item">
                            <span className="recap-item__label">触发情景</span>
                            <p>
                              <RichInline text={activeProblem.closingRecap.whyTriggered} />
                            </p>
                          </div>
                        </div>

                        {activeProblem.annotationBundle.length > 0 && (
                          <div className="bundle-checklist-card">
                            <div className="bundle-checklist-card__head">
                              <div className="badge-row">
                                <span className="badge badge--ink">教材旁批注合集</span>
                                <span className="badge num">
                                  已勾{' '}
                                  {
                                    activeProblem.annotationBundle.filter((b) =>
                                      Boolean(userState.checkedIds[b.id]),
                                    ).length
                                  }
                                  /{activeProblem.annotationBundle.length}
                                </span>
                              </div>
                              <button
                                type="button"
                                className="btn btn--secondary btn--xs"
                                onClick={() => {
                                  const lines = [
                                    `# ${activeProblem.title}（${activeProblem.sourceBadge}）· 教材旁批注合集`,
                                    '',
                                    ...activeProblem.annotationBundle.map(
                                      (b, i) =>
                                        `${i + 1}. [${userState.checkedIds[b.id] ? 'x' : ' '}] [${b.sourceTag}] ${b.note}`,
                                    ),
                                    '',
                                    `- 一句话核心：${activeProblem.closingRecap.oneSentenceCore}`,
                                    `- 防坑条件：${activeProblem.closingRecap.keyConditions}`,
                                    `- 触发情景：${activeProblem.closingRecap.whyTriggered}`,
                                  ];
                                  handleCopyBlock('bundle', lines.join('\n'));
                                }}
                              >
                                {copiedWhich === 'bundle' ? (
                                  <Check size={13} aria-hidden="true" />
                                ) : (
                                  <Copy size={13} aria-hidden="true" />
                                )}
                                <span>{copiedWhich === 'bundle' ? '已复制全套批注' : '复制全套批注'}</span>
                              </button>
                            </div>
                            <div className="bundle-checklist">
                              {activeProblem.annotationBundle.map((b) => {
                                const checked = Boolean(userState.checkedIds[b.id]);
                                return (
                                  <label
                                    key={b.id}
                                    className={checked ? 'check-pill check-pill--checked' : 'check-pill'}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => onToggleChecked(b.id)}
                                    />
                                    <span className="check-pill__box" aria-hidden="true">
                                      {checked && <Check size={12} />}
                                    </span>
                                    <span>
                                      [{b.sourceTag}] <RichInline text={b.note} />
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </section>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      <MobileSheet
        open={mobileRailOpen}
        title={`真题精讲目录（${visibleProblems.length}）`}
        onClose={() => setMobileRailOpen(false)}
      >
        {renderSidebarBody(() => setMobileRailOpen(false))}
      </MobileSheet>
      {toastMsg && <ToastNotice message={toastMsg} />}
    </div>
  );
}
