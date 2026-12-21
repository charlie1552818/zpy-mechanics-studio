import { SITE_CONFIG } from '../data/siteConfig';
import type { Chapter, MockPracticeState, MockQuestion } from '../types';

export interface ReinforceEntry {
  uid: string;
  role: 'retry' | 'related';
  originId: string;
  originDedupeKey: string;
  repeatIndex?: number;
  repeatTotal?: number;
  tag: string;
  reasons: string[];
  triggerTopics?: string[];
  question: MockQuestion;
}

export interface ReinforceAttemptState {
  selected: string[];
  submitted: boolean;
  rating?: 'mastered' | 'fuzzy' | 'missed';
  note?: string;
  showAns?: boolean;
}

export interface StoredReinforceEntry {
  uid: string;
  role: 'retry' | 'related';
  originId: string;
  originDedupeKey: string;
  repeatIndex?: number;
  repeatTotal?: number;
  tag: string;
  reasons: string[];
  triggerTopics?: string[];
  questionId: string;
}

export interface StoredDeckReinforcement {
  cleared?: boolean;
  seq: number;
  entries: StoredReinforceEntry[];
  attempts: Record<string, ReinforceAttemptState>;
}

export type StoredReinforcementMap = Record<string, StoredDeckReinforcement>;

export const REINF_STORAGE_KEY = `${SITE_CONFIG.appId}-reinf-v2`;

const STOP_WORDS = new Set([
  '题目', '问题', '下列', '关于', '正确', '错误', '其中', '已知', '证明', '求解', '计算',
  '满足', '设有', '设某', '考虑', '一个', '一种', '以下', '上述', '模块', '真题', '模拟',
  '半决赛', '总决赛', '个人赛', '团体赛', '专项', '速测', '自动判分', '原卷', '解答',
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'show', 'prove', 'find', 'let',
]);

function extractKeyTerms(q: MockQuestion): Set<string> {
  const raw = [
    q.searchKeyword ?? '',
    q.sourceLabel ?? '',
    ...(q.textbookRefs ?? []).map((r) => `${r.bookTitle} ${r.topic}`),
    ...(q.anchors ?? []).map((a) => `${a.section}`),
    q.stemMarkdown.slice(0, 320),
  ].join(' ');
  const out = new Set<string>();
  const tokens = raw
    .replace(/\$[^$]*\$/g, ' ')
    .split(/[\s/、，,：:；;·\-—()（）【】《》「」+=*?!？。.\n]+/)
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t) && !/^\d+$/.test(t));
  for (const tk of tokens) {
    if (tk.length <= 24) out.add(tk);
  }
  return out;
}

export function isObjectiveQ(q: MockQuestion): boolean {
  return q.options.length > 0 && Boolean(q.answerKeys && q.answerKeys.length > 0);
}

export interface RelatedCompMatch {
  question: MockQuestion;
  score: number;
  reasons: string[];
}

/**
 * Finds the sharpest same-knowledge-point questions across the full bank using 4 signals:
 * 1) Identical interactive model / diagramType (+42)
 * 2) Shared textbook reference topic or book+page proximity (+36 each, up to 2)
 * 3) Shared verbatim anchor corpusId or section (+32 each, up to 2)
 * 4) Same module chapter (+18) + technical term overlap (+9 each, up to 36)
 */
export function findRelatedCompetitionQuestions(
  missed: MockQuestion,
  allQuestions: MockQuestion[],
  excludeDedupeKeys: Set<string>,
  chapters: Chapter[],
): { topicLabel: string; matches: RelatedCompMatch[] } {
  const missedIsObj = isObjectiveQ(missed);
  const seen = new Set<string>(excludeDedupeKeys);
  seen.add(missed.dedupeKey);

  const missedTopics = new Set((missed.textbookRefs ?? []).map((r) => r.topic.trim().toLowerCase()).filter(Boolean));
  const missedBooks = (missed.textbookRefs ?? []).map((r) => ({
    pdf: r.pdfUrl,
    p1: r.pageNum,
    p2: r.endPageNum ?? r.pageNum,
  }));
  const missedCorpus = new Set((missed.anchors ?? []).map((a) => a.corpusId).filter(Boolean));
  const missedTerms = extractKeyTerms(missed);

  const chObj = chapters.find((c) => c.id === missed.chapterId);
  const chTitle = chObj ? chObj.title.split('（')[0].trim() : missed.chapterId;
  const primaryTopic =
    missed.textbookRefs?.[0]?.topic?.slice(0, 18) ||
    (missed.searchKeyword ? missed.searchKeyword.slice(0, 18) : chTitle);

  const scored: RelatedCompMatch[] = [];
  for (const cand of allQuestions) {
    if (seen.has(cand.dedupeKey)) continue;
    // Match objective misses to objective questions when available so gauntlet stays instant-gradable
    if (missedIsObj && !isObjectiveQ(cand)) continue;

    let score = 0;
    const reasons: string[] = [];

    if (missed.diagramType && cand.diagramType === missed.diagramType) {
      score += 42;
      reasons.push(`同物理/数学模型：${primaryTopic}`);
    }

    let refTopicHits = 0;
    let refPageHits = 0;
    for (const r of cand.textbookRefs ?? []) {
      const tLow = r.topic.trim().toLowerCase();
      if (tLow && missedTopics.has(tLow)) {
        refTopicHits += 1;
      } else if (
        missedBooks.some(
          (mb) => mb.pdf === r.pdfUrl && Math.abs(mb.p1 - r.pageNum) <= 25,
        )
      ) {
        refPageHits += 1;
      }
    }
    if (refTopicHits > 0) {
      score += 36 * Math.min(2, refTopicHits);
      reasons.push(`同教材专题：${cand.textbookRefs?.[0]?.topic?.slice(0, 16) ?? chTitle}`);
    } else if (refPageHits > 0) {
      score += 24 * Math.min(2, refPageHits);
      reasons.push(`同教材相邻章节`);
    }

    let corpusHits = 0;
    for (const a of cand.anchors ?? []) {
      if (a.corpusId && missedCorpus.has(a.corpusId)) corpusHits += 1;
    }
    if (corpusHits > 0) {
      score += 32 * Math.min(2, corpusHits);
      reasons.push(`同考纲定位`);
    }

    if (cand.chapterId === missed.chapterId) {
      score += 18;
      if (reasons.length === 0) reasons.push(`同模块巩固：${chTitle}`);
    }

    const candTerms = extractKeyTerms(cand);
    const sharedTerms: string[] = [];
    for (const tk of candTerms) {
      if (missedTerms.has(tk)) sharedTerms.push(tk);
    }
    if (sharedTerms.length > 0) {
      score += Math.min(36, sharedTerms.length * 9);
      if (reasons.length < 2) {
        reasons.push(`共同关键词：${sharedTerms.slice(0, 2).join(' / ')}`);
      }
    }

    if (score >= 22) {
      scored.push({ question: cand, score, reasons });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const maxRelated = missedIsObj ? 8 : 5;
  return {
    topicLabel: primaryTopic,
    matches: scored.slice(0, maxRelated),
  };
}

export function loadStoredReinforcementMap(): StoredReinforcementMap {
  try {
    const raw = window.localStorage.getItem(REINF_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as StoredReinforcementMap;
  } catch {
    return {};
  }
}

export function saveStoredReinforcementMap(map: StoredReinforcementMap): void {
  try {
    window.localStorage.setItem(REINF_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function serializeReinforceEntries(entries: ReinforceEntry[]): StoredReinforceEntry[] {
  return entries.map((e) => ({
    uid: e.uid,
    role: e.role,
    originId: e.originId,
    originDedupeKey: e.originDedupeKey,
    repeatIndex: e.repeatIndex,
    repeatTotal: e.repeatTotal,
    tag: e.tag,
    reasons: e.reasons,
    triggerTopics: e.triggerTopics,
    questionId: e.question.id,
  }));
}

export function hydrateReinforceEntries(
  stored: StoredReinforceEntry[],
  qById: Map<string, MockQuestion>,
): ReinforceEntry[] {
  const out: ReinforceEntry[] = [];
  for (const item of stored) {
    const q = qById.get(item.questionId);
    if (!q) continue;
    out.push({
      uid: item.uid,
      role: item.role,
      originId: item.originId,
      originDedupeKey: item.originDedupeKey || q.dedupeKey,
      repeatIndex: item.repeatIndex,
      repeatTotal: item.repeatTotal,
      tag: item.tag,
      reasons: Array.isArray(item.reasons) ? item.reasons : [],
      triggerTopics: Array.isArray(item.triggerTopics) ? item.triggerTopics : undefined,
      question: q,
    });
  }
  return out;
}

/**
 * Interleaves pending retries and related gauntlet questions so the exact same
 * question never appears back-to-back whenever other distinct questions remain.
 */
function interleavePendingReinforce(
  pending: ReinforceEntry[],
  prevTailKey?: string,
  prevTailRunLen = 0,
): ReinforceEntry[] {
  if (pending.length <= 1) return pending;

  interface Bucket {
    baseKey: string;
    isRetry: boolean;
    items: ReinforceEntry[];
    lastPlacedAt: number;
    priority: number;
  }

  const map = new Map<string, Bucket>();
  pending.forEach((entry, idx) => {
    const baseKey = entry.question.dedupeKey;
    let b = map.get(baseKey);
    if (!b) {
      b = {
        baseKey,
        isRetry: entry.role === 'retry',
        items: [],
        lastPlacedAt: -1000,
        priority: idx,
      };
      map.set(baseKey, b);
    }
    b.items.push(entry);
    if (entry.role === 'retry') b.isRetry = true;
  });

  for (const b of map.values()) {
    if (b.items.length > 1) {
      b.items.sort((a, c) => (a.repeatIndex ?? 99) - (c.repeatIndex ?? 99));
    }
  }

  const buckets = Array.from(map.values());
  const total = pending.length;
  const out: ReinforceEntry[] = [];
  let lastKey = prevTailKey ?? '';
  let runLen = prevTailRunLen;

  for (let step = 0; step < total; step += 1) {
    const remaining = total - step;
    const nonEmpty = buckets.filter((b) => b.items.length > 0);
    if (nonEmpty.length === 0) break;

    const diffFromLast = nonEmpty.filter((b) => b.baseKey !== lastKey);
    const safeFromTriple = nonEmpty.filter((b) => !(b.baseKey === lastKey && runLen >= 2));
    const pool = diffFromLast.length > 0 ? diffFromLast : safeFromTriple.length > 0 ? safeFromTriple : nonEmpty;

    const dueRetries = pool.filter((b) => {
      if (!b.isRetry) return false;
      const k = b.items.length;
      if (k >= Math.ceil(remaining / 2)) return true;
      const idealGap = Math.max(2, Math.floor(remaining / (k + 1)));
      if (b.lastPlacedAt < 0) {
        const hasRelated = pool.some((x) => !x.isRetry);
        return !hasRelated || step >= Math.min(2, idealGap);
      }
      return step - b.lastPlacedAt >= idealGap;
    });

    let chosen: Bucket;
    if (dueRetries.length > 0) {
      dueRetries.sort((a, b) => b.items.length - a.items.length || a.lastPlacedAt - b.lastPlacedAt);
      chosen = dueRetries[0];
    } else {
      const relPool = pool.filter((b) => !b.isRetry);
      if (relPool.length > 0) {
        relPool.sort((a, b) => a.priority - b.priority);
        chosen = relPool[0];
      } else {
        pool.sort((a, b) => b.items.length - a.items.length || a.lastPlacedAt - b.lastPlacedAt);
        chosen = pool[0];
      }
    }

    const next = chosen.items.shift()!;
    chosen.lastPlacedAt = step;
    out.push(next);
    if (chosen.baseKey === lastKey) {
      runLen += 1;
    } else {
      lastKey = chosen.baseKey;
      runLen = 1;
    }
  }

  return out;
}

/**
 * Appends 3 interleaved retries (or 2 retries on re-miss inside the gauntlet) +
 * matching same-knowledge-point questions while keeping completed slots frozen.
 */
export function appendReinforcementForMisses(opts: {
  missedList: MockQuestion[];
  allQuestions: MockQuestion[];
  chapters: Chapter[];
  baseDeckDedupeKeys: Set<string>;
  existingQueue: ReinforceEntry[];
  attemptMap: Record<string, ReinforceAttemptState>;
  seqStart: number;
  pinnedQueueIndex?: number;
  allowRetrigger?: boolean;
}): {
  nextQueue: ReinforceEntry[];
  nextSeq: number;
  addedRepeats: number;
  addedRelated: number;
  triggerTopics: string[];
} {
  const {
    missedList,
    allQuestions,
    chapters,
    baseDeckDedupeKeys,
    existingQueue,
    attemptMap,
    pinnedQueueIndex,
    allowRetrigger = false,
  } = opts;

  let seq = opts.seqStart;
  if (missedList.length === 0) {
    return {
      nextQueue: existingQueue,
      nextSeq: seq,
      addedRepeats: 0,
      addedRelated: 0,
      triggerTopics: [],
    };
  }

  const frozenCount =
    pinnedQueueIndex !== undefined && pinnedQueueIndex >= 0
      ? Math.min(existingQueue.length, pinnedQueueIndex + 1)
      : 0;

  const frozenPrefix = existingQueue.slice(0, frozenCount);
  const lockedAfter: ReinforceEntry[] = [];
  const pending: ReinforceEntry[] = [];

  for (let i = frozenCount; i < existingQueue.length; i += 1) {
    const entry = existingQueue[i];
    const st = attemptMap[entry.uid];
    if (st?.submitted || st?.rating) {
      lockedAfter.push(entry);
    } else {
      pending.push(entry);
    }
  }
  const locked = [...frozenPrefix, ...lockedAfter];

  const usedRelatedDedupeKeys = new Set<string>(baseDeckDedupeKeys);
  for (const e of existingQueue) {
    usedRelatedDedupeKeys.add(e.question.dedupeKey);
  }

  const newItems: ReinforceEntry[] = [];
  let addedRepeats = 0;
  let addedRelated = 0;
  const topicSet = new Set<string>();

  for (const wrongQ of missedList) {
    const alreadyTriggeredBase = existingQueue.some(
      (e) => e.originDedupeKey === wrongQ.dedupeKey && e.role === 'retry',
    );
    if (alreadyTriggeredBase && !allowRetrigger) {
      continue;
    }

    const { topicLabel, matches } = findRelatedCompetitionQuestions(
      wrongQ,
      allQuestions,
      usedRelatedDedupeKeys,
      chapters,
    );
    if (topicLabel) topicSet.add(topicLabel);

    const repeatCount = allowRetrigger ? 2 : 3;
    const batch: ReinforceEntry[] = [];

    for (let repIdx = 1; repIdx <= repeatCount; repIdx += 1) {
      seq += 1;
      batch.push({
        uid: `rf-retry-${wrongQ.id}-r${repIdx}-${seq}`,
        role: 'retry',
        originId: wrongQ.id,
        originDedupeKey: wrongQ.dedupeKey,
        repeatIndex: repIdx,
        repeatTotal: repeatCount,
        tag: allowRetrigger
          ? `原题再刷 ${repIdx}/${repeatCount}`
          : `原题重刷 ${repIdx}/${repeatCount}`,
        reasons: [
          allowRetrigger
            ? `闯关区再错原题重练 · 第 ${repIdx}/${repeatCount} 遍`
            : `错题原题乱序重做 · 第 ${repIdx}/${repeatCount} 遍`,
        ],
        triggerTopics: topicLabel ? [topicLabel] : [],
        question: wrongQ,
      });
      addedRepeats += 1;
    }

    for (const rel of matches) {
      seq += 1;
      usedRelatedDedupeKeys.add(rel.question.dedupeKey);
      batch.push({
        uid: `rf-rel-${wrongQ.id}-${rel.question.id}-${seq}`,
        role: 'related',
        originId: wrongQ.id,
        originDedupeKey: wrongQ.dedupeKey,
        tag: rel.reasons[0] ?? '同考点关联闯关',
        reasons: rel.reasons,
        triggerTopics: topicLabel ? [topicLabel] : [],
        question: rel.question,
      });
      addedRelated += 1;
    }

    newItems.push(...batch);
  }

  if (newItems.length === 0) {
    return {
      nextQueue: existingQueue,
      nextSeq: seq,
      addedRepeats: 0,
      addedRelated: 0,
      triggerTopics: Array.from(topicSet),
    };
  }

  let prevKey = '';
  let prevRun = 0;
  for (const it of locked) {
    if (it.question.dedupeKey === prevKey) prevRun += 1;
    else {
      prevKey = it.question.dedupeKey;
      prevRun = 1;
    }
  }

  const interleaved = interleavePendingReinforce([...pending, ...newItems], prevKey, prevRun);

  return {
    nextQueue: [...locked, ...interleaved],
    nextSeq: seq,
    addedRepeats,
    addedRelated,
    triggerTopics: Array.from(topicSet),
  };
}

export function isWrongInState(q: MockQuestion, st: MockPracticeState): boolean {
  if (st.selfRatings[q.dedupeKey] === 'missed') return true;
  if (q.answerKeys?.length && st.submittedKeys[q.dedupeKey]) {
    const sel = st.selectedOptions[q.dedupeKey] ?? [];
    if (sel.length > 0 && [...sel].sort().join('') !== [...q.answerKeys].sort().join('')) {
      return true;
    }
  }
  const latest = st.attemptHistory[q.dedupeKey]?.[0];
  return Boolean(latest && (latest.isCorrect === false || latest.selfRating === 'missed'));
}
