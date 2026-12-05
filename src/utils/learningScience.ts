import { SITE_CONFIG } from '../data/siteConfig';
import type { SrsStateMap } from './srsStore';

export type ConfidenceLevel = 'guess' | 'unsure' | 'sure';

export const CONFIDENCE_META: Record<
  ConfidenceLevel,
  { label: string; shortLabel: string; expectedPct: number; desc: string }
> = {
  guess: { label: '猜的', shortLabel: '猜的', expectedPct: 35, desc: '凭直觉蒙选，需尽快回访巩固' },
  unsure: { label: '有点把握', shortLabel: '有把握', expectedPct: 70, desc: '思路大抵对，但边界/符号未完全笃定' },
  sure: { label: '确定', shortLabel: '确定', expectedPct: 95, desc: '推理与量纲均已核实；若错则属高危盲区' },
};

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ConfidenceLogEntry {
  key: string;
  ts: number;
  isCorrect: boolean;
  confidence: ConfidenceLevel;
  methodPicked?: string;
}

const CONF_LOG_KEY = `${SITE_CONFIG.appId}-confidence-log-v1`;
const FADING_KEY = `${SITE_CONFIG.appId}-fading-v1`;
const PREDICT_LOG_KEY = `${SITE_CONFIG.appId}-predict-log-v1`;
const LAB_NOTE_KEY = `${SITE_CONFIG.appId}-lab-notes-v1`;

export function loadConfidenceLog(): ConfidenceLogEntry[] {
  try {
    const raw = window.localStorage.getItem(CONF_LOG_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function appendConfidenceLog(entry: ConfidenceLogEntry): ConfidenceLogEntry[] {
  const prev = loadConfidenceLog();
  const next = [entry, ...prev].slice(0, 500);
  try {
    window.localStorage.setItem(CONF_LOG_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

/**
 * Confidence-weighted spaced review:
 * - Confident + Wrong ('sure' + false): URGENT — due in 8 hours (0.33d), stage 0, misconception alert
 * - Unsure/Guess + Wrong: due in 1 day, stage 0
 * - Guessed + Correct ('guess' + true): enters/stays at stage 0 (due in 1 day — guessed luck needs retrieval)
 * - Unsure/Sure + Correct: advances SRS stage (1d -> 3d -> 7d -> graduated)
 */
export function applyConfidenceSrsOutcome(
  prev: SrsStateMap,
  dedupeKey: string,
  isCorrect: boolean,
  confidence: ConfidenceLevel,
  now = Date.now(),
): SrsStateMap {
  const existing = prev[dedupeKey];
  if (!isCorrect) {
    const delayMs = confidence === 'sure' ? 8 * 60 * 60 * 1000 : DAY_MS;
    return {
      ...prev,
      [dedupeKey]: {
        stage: 0,
        nextDueAt: now + delayMs,
        lastReviewedAt: now,
        wrongCount: (existing?.wrongCount ?? 0) + (confidence === 'sure' ? 2 : 1),
      },
    };
  }
  if (confidence === 'guess') {
    return {
      ...prev,
      [dedupeKey]: {
        stage: 0,
        nextDueAt: now + DAY_MS,
        lastReviewedAt: now,
        wrongCount: existing?.wrongCount ?? 0,
      },
    };
  }
  if (!existing || existing.stage === 3) {
    return prev;
  }
  const intervals = [1, 3, 7];
  const nextStage = (existing.stage + 1) as 1 | 2 | 3;
  if (nextStage === 3) {
    return {
      ...prev,
      [dedupeKey]: {
        ...existing,
        stage: 3,
        nextDueAt: Number.MAX_SAFE_INTEGER,
        lastReviewedAt: now,
      },
    };
  }
  return {
    ...prev,
    [dedupeKey]: {
      ...existing,
      stage: nextStage,
      nextDueAt: now + intervals[nextStage] * DAY_MS,
      lastReviewedAt: now,
    },
  };
}

export interface CalibrationBucket {
  level: ConfidenceLevel;
  label: string;
  total: number;
  correct: number;
  accuracyPct: number;
  expectedPct: number;
  highConfErrors: number;
}

export function computeCalibrationBuckets(log: ConfidenceLogEntry[]): CalibrationBucket[] {
  const levels: ConfidenceLevel[] = ['guess', 'unsure', 'sure'];
  return levels.map((level) => {
    const rows = log.filter((e) => e.confidence === level);
    const correct = rows.filter((e) => e.isCorrect).length;
    const total = rows.length;
    return {
      level,
      label: CONFIDENCE_META[level].label,
      total,
      correct,
      accuracyPct: total > 0 ? Math.round((correct / total) * 100) : 0,
      expectedPct: CONFIDENCE_META[level].expectedPct,
      highConfErrors: level === 'sure' ? total - correct : 0,
    };
  });
}

/** Backward-fading state per worked problem (Renkl, Atkinson & Merrill 2002/2003) */
export type FadingLevel = 0 | 1 | 2 | 3; // 0: 全展示, 1: 隐藏最后1步, 2: 隐藏后2步, 3: 独立求解

export const FADING_LABELS: Record<FadingLevel, string> = {
  0: '全展示',
  1: '隐藏最后 1 步',
  2: '隐藏后 2 步',
  3: '独立求解',
};

export interface ProblemFadingRecord {
  level: FadingLevel;
  streakAtLevel: number; // auto-advances when streak reaches 2
}

export type FadingStateMap = Record<string, ProblemFadingRecord>;

export function loadFadingState(): FadingStateMap {
  try {
    const raw = window.localStorage.getItem(FADING_KEY);
    return raw ? (JSON.parse(raw) as FadingStateMap) : {};
  } catch {
    return {};
  }
}

export function saveFadingState(map: FadingStateMap): void {
  try {
    window.localStorage.setItem(FADING_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function recordFadingSuccess(prev: FadingStateMap, problemId: string): {
  next: FadingStateMap;
  advanced: boolean;
  newLevel: FadingLevel;
} {
  const cur = prev[problemId] ?? { level: 0 as FadingLevel, streakAtLevel: 0 };
  const nextStreak = cur.streakAtLevel + 1;
  if (nextStreak >= 2 && cur.level < 3) {
    const newLevel = (cur.level + 1) as FadingLevel;
    const next = { ...prev, [problemId]: { level: newLevel, streakAtLevel: 0 } };
    saveFadingState(next);
    return { next, advanced: true, newLevel };
  }
  const next = { ...prev, [problemId]: { level: cur.level, streakAtLevel: nextStreak } };
  saveFadingState(next);
  return { next, advanced: false, newLevel: cur.level };
}

/** Prediction outcome logging (Crouch, Fagen, Callan & Mazur 2004) */
export interface PredictionStats {
  total: number;
  hits: number;
  byId: Record<string, { total: number; hits: number }>;
}

export function loadPredictionStats(): PredictionStats {
  try {
    const raw = window.localStorage.getItem(PREDICT_LOG_KEY);
    if (!raw) return { total: 0, hits: 0, byId: {} };
    return JSON.parse(raw) as PredictionStats;
  } catch {
    return { total: 0, hits: 0, byId: {} };
  }
}

export function recordPredictionOutcome(id: string, hit: boolean): PredictionStats {
  const prev = loadPredictionStats();
  const entry = prev.byId[id] ?? { total: 0, hits: 0 };
  const next: PredictionStats = {
    total: prev.total + 1,
    hits: prev.hits + (hit ? 1 : 0),
    byId: {
      ...prev.byId,
      [id]: { total: entry.total + 1, hits: entry.hits + (hit ? 1 : 0) },
    },
  };
  try {
    window.localStorage.setItem(PREDICT_LOG_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function loadLabExplanation(labId: string): string {
  try {
    const raw = window.localStorage.getItem(LAB_NOTE_KEY);
    if (!raw) return '';
    const map = JSON.parse(raw) as Record<string, string>;
    return map[labId] ?? '';
  } catch {
    return '';
  }
}

export function saveLabExplanation(labId: string, note: string): void {
  try {
    const raw = window.localStorage.getItem(LAB_NOTE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[labId] = note;
    window.localStorage.setItem(LAB_NOTE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}
