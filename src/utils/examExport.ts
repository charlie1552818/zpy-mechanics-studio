import type { Chapter, MockPracticeState, MockQuestion } from '../types';

export type StandardExamStrategy = 'balanced' | 'highfreq' | 'wrong_unseen';

export interface ReinforceEntry {
  uid: string;
  question: MockQuestion;
  tag: '重1' | '重2' | '重3' | '关';
  sourceQuestionId: string;
  reason: string;
}

export const STRATEGY_META: Record<
  StandardExamStrategy,
  { label: string; desc: string }
> = {
  balanced: {
    label: '均衡全真模考',
    desc: '6 大考纲模块各抽 1 道核心大题，完整还原竞赛覆盖面',
  },
  highfreq: {
    label: '高频难点冲刺',
    desc: '优先抽取真题高频母题、关联深度精讲与核心方法压轴题',
  },
  wrong_unseen: {
    label: '错题与未刷优先',
    desc: '优先扫清错题本、模糊题与尚未做过的新题，精准补盲',
  },
};

function shuffleLocal<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function isHighFreqQuestion(q: MockQuestion): boolean {
  return Boolean(
    q.freq >= 2 ||
      q.relatedProblemId ||
      q.isRealExam ||
      (q.textbookRefs?.length ?? 0) >= 3,
  );
}

/**
 * Build a 6-problem standard competition exam covering all 6 modules.
 */
export function buildStandardExamSet(
  allQuestions: MockQuestion[],
  chapters: Chapter[],
  strategy: StandardExamStrategy,
  practiceState: MockPracticeState,
): MockQuestion[] {
  const picked: MockQuestion[] = [];
  const usedKeys = new Set<string>();

  const scoreQ = (q: MockQuestion): number => {
    let s = Math.random() * 2;
    const rating = practiceState.selfRatings[q.dedupeKey];
    const done = Boolean(
      practiceState.submittedKeys[q.dedupeKey] ||
        practiceState.doneKeys[q.dedupeKey] ||
        rating,
    );
    const isMissed = rating === 'missed' || rating === 'fuzzy';
    if (strategy === 'highfreq') {
      if (q.relatedProblemId) s += 8;
      if (q.freq >= 2) s += 6;
      if (q.isRealExam) s += 4;
      if (q.diagramType) s += 2;
    } else if (strategy === 'wrong_unseen') {
      if (isMissed) s += 12;
      else if (!done) s += 7;
    } else {
      // balanced: slight preference for real exam & unseen
      if (q.isRealExam) s += 3;
      if (!done) s += 2;
    }
    return s;
  };

  for (const ch of chapters) {
    const pool = allQuestions.filter(
      (q) => q.chapterId === ch.id && !usedKeys.has(q.dedupeKey),
    );
    if (pool.length === 0) continue;
    const ranked = [...pool].sort((a, b) => scoreQ(b) - scoreQ(a));
    const chosen = ranked[0];
    if (chosen) {
      picked.push(chosen);
      usedKeys.add(chosen.dedupeKey);
    }
  }

  // Top up to 6 if any chapter had 0 questions
  if (picked.length < 6) {
    const rest = shuffleLocal(
      allQuestions.filter((q) => !usedKeys.has(q.dedupeKey)),
    );
    for (const q of rest) {
      if (picked.length >= 6) break;
      picked.push(q);
      usedKeys.add(q.dedupeKey);
    }
  }
  return picked;
}

/**
 * Build an interleaved mistake reinforcement batch:
 * up to 3 same-topic/same-chapter related questions (`关`) interleaved with
 * 3 retries of the missed question (`重1`, `重2`, `重3`).
 */
export function buildReinforceBatch(
  missedQ: MockQuestion,
  allQuestions: MockQuestion[],
  existingReinforce: ReinforceEntry[],
  chapterTitle: string,
): ReinforceEntry[] {
  // Prevent re-triggering duplicate reinforcement for the exact same missed question
  if (existingReinforce.some((e) => e.sourceQuestionId === missedQ.id)) {
    return [];
  }

  const refBooks = new Set((missedQ.textbookRefs ?? []).map((r) => r.topic));
  const candidates = allQuestions
    .filter((q) => q.id !== missedQ.id && q.dedupeKey !== missedQ.dedupeKey)
    .map((q) => {
      let score = 0;
      if (q.chapterId === missedQ.chapterId) score += 6;
      if (missedQ.diagramType && q.diagramType === missedQ.diagramType) score += 8;
      if ((q.textbookRefs ?? []).some((r) => refBooks.has(r.topic))) score += 5;
      score += Math.random() * 1.5;
      return { q, score };
    })
    .filter((x) => x.score >= 6)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.q);

  const ts = Date.now();
  const batch: ReinforceEntry[] = [];
  const retryTags: Array<'重1' | '重2' | '重3'> = ['重1', '重2', '重3'];

  for (let i = 0; i < 3; i++) {
    if (candidates[i]) {
      batch.push({
        uid: `rf-${missedQ.id}-rel-${i}-${ts}`,
        question: candidates[i],
        tag: '关',
        sourceQuestionId: missedQ.id,
        reason: `同考点关联巩固 · ${chapterTitle}（${candidates[i].sourceLabel ?? candidates[i].id}）`,
      });
    }
    batch.push({
      uid: `rf-${missedQ.id}-ret-${i}-${ts}`,
      question: missedQ,
      tag: retryTags[i],
      sourceQuestionId: missedQ.id,
      reason: `错题第 ${i + 1} 遍交错重练 · ${chapterTitle}（${missedQ.id}）`,
    });
  }

  return batch;
}

export function downloadMarkdownFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildWrongBookMarkdown(
  siteTitle: string,
  wrongQuestions: MockQuestion[],
  practiceState: MockPracticeState,
): string {
  const today = new Date().toISOString().slice(0, 10);
  const lines: string[] = [
    `# ${siteTitle} · 错题本导出（共 ${wrongQuestions.length} 题）`,
    `> 导出日期：${today} · 含题干、参考解析、个人演草记录与精确教材页码`,
    '',
  ];
  wrongQuestions.forEach((q, idx) => {
    const draft = practiceState.selfNotes[q.dedupeKey]?.trim();
    lines.push(`## 第 ${idx + 1} 题 · [${q.id}] ${q.sourceLabel ?? ''}`);
    lines.push('');
    lines.push(q.stemMarkdown);
    if (q.options.length > 0) {
      lines.push('');
      q.options.forEach((o) => lines.push(`- **${o.key}.** ${o.text}`));
    }
    if (draft) {
      lines.push('');
      lines.push(`> **我的演草/错因记录**：${draft}`);
    }
    lines.push('');
    lines.push('### 参考解答与解析');
    lines.push(q.answerMarkdown);
    if ((q.textbookRefs?.length ?? 0) > 0) {
      lines.push('');
      lines.push('**对应核心教材精读：**');
      q.textbookRefs!.forEach((r) => {
        const end = r.endPageNum && r.endPageNum >= r.pageNum ? r.endPageNum : r.pageNum;
        lines.push(`- ${r.bookTitle} · ${r.topic}（P.${r.pageNum}–${end} / ${r.totalPages}）`);
      });
    }
    lines.push('');
    lines.push('---');
    lines.push('');
  });
  return lines.join('\n');
}

export function buildStandardExamMarkdown(
  siteTitle: string,
  examNo: number,
  strategyLabel: string,
  durationLabel: string,
  totalPts: number,
  questions: MockQuestion[],
  includeAnswers = true,
): string {
  const today = new Date().toISOString().slice(0, 10);
  const ptsEach = questions.length > 0 ? Math.round(totalPts / questions.length) : 20;
  const lines: string[] = [
    `# ${siteTitle} · 全真考场标准模拟卷 #${examNo}`,
    `> 策略：${strategyLabel} ｜ 建议时长：${durationLabel} ｜ 满分：${totalPts} 分 ｜ 生成日期：${today}`,
    '',
    '---',
    '',
    '## 一、试题卷',
    '',
  ];
  questions.forEach((q, idx) => {
    lines.push(`### 第 ${idx + 1} 题（约 ${ptsEach} 分 · 来源：${q.sourceLabel ?? q.id}）`);
    lines.push('');
    lines.push(q.stemMarkdown);
    if (q.options.length > 0) {
      lines.push('');
      q.options.forEach((o) => lines.push(`- **${o.key}.** ${o.text}`));
    }
    lines.push('');
  });

  if (includeAnswers) {
    lines.push('---');
    lines.push('');
    lines.push('## 二、参考解答与对应教材页码');
    lines.push('');
    questions.forEach((q, idx) => {
      lines.push(`### 第 ${idx + 1} 题解析（${q.id}）`);
      lines.push('');
      lines.push(q.answerMarkdown);
      if ((q.textbookRefs?.length ?? 0) > 0) {
        lines.push('');
        lines.push('**对应教材精读区间：**');
        q.textbookRefs!.forEach((r) => {
          const end = r.endPageNum && r.endPageNum >= r.pageNum ? r.endPageNum : r.pageNum;
          lines.push(`- ${r.bookTitle} · ${r.topic}（P.${r.pageNum}–${end}）`);
        });
      }
      lines.push('');
    });
  }

  return lines.join('\n');
}

export function buildAiTutorPrompt(
  siteTitle: string,
  q: MockQuestion,
  userDraft?: string,
): string {
  const refs = (q.textbookRefs ?? [])
    .map((r) => {
      const end = r.endPageNum && r.endPageNum >= r.pageNum ? r.endPageNum : r.pageNum;
      return `${r.bookTitle}「${r.topic}」(P.${r.pageNum}–${end})`;
    })
    .join('；');

  const lines = [
    `我正在备考「${siteTitle}」，请以竞赛阅卷教授的水准为我精讲下面这道题（编号 ${q.id}，来源：${q.sourceLabel ?? '真题库'}）：`,
    '',
    '【题目原文】',
    q.stemMarkdown,
  ];
  if (q.options.length > 0) {
    lines.push('', '【选项】');
    q.options.forEach((o) => lines.push(`${o.key}. ${o.text}`));
  }
  if (refs) {
    lines.push('', `【对应教材出处】${refs}`);
  }
  if (userDraft && userDraft.trim()) {
    lines.push('', '【我目前的思路 / 卡壳点】', userDraft.trim());
  }
  lines.push(
    '',
    '请按以下结构解答（所有数学公式使用 LaTeX）：',
    '1. 审题切入点与最优物理建模方法（说明为何不选容易算错的绕路方法）；',
    '2. 严谨逐行推导过程与量纲/极限情形自检；',
    '3. 考场最容易踩坑的 2–3 个扣分点与速记口诀；',
    '4. 给出 1 种替代解法（或几何/对称性验算思路）用于考场快速交叉验证。',
  );
  return lines.join('\n');
}
