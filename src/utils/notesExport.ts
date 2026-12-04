import { SITE_CONFIG } from '../data/siteConfig';
import type {
  Chapter,
  KnowledgeCard,
  MockQuestion,
  Problem,
  UserAnnotationState,
} from '../types';
import { stripMarkdownPlain } from './markdownPlain';

export interface NotesExportInput {
  chapters: Chapter[];
  cards: KnowledgeCard[];
  problems: Problem[];
  userState: UserAnnotationState;
  wrongQuestions: MockQuestion[];
}

export function buildPersonalNotesMarkdown({
  chapters,
  cards,
  problems,
  userState,
  wrongQuestions,
}: NotesExportInput): { markdown: string; stats: { notes: number; mastered: number; wrongs: number } } {
  const today = new Date().toISOString().slice(0, 10);
  let noteCount = 0;
  let masteredCount = 0;

  const lines: string[] = [
    `# 《${SITE_CONFIG.courseName}》个人备赛笔记与错题汇编`,
    ``,
    `> 导出自「${SITE_CONFIG.brandTitle}」 · 日期：${today}`,
    ``,
  ];

  for (const ch of chapters) {
    const chLabel = ch.num === 8 ? `第 8–9 章 ${ch.title}` : `第 ${ch.num} 章 ${ch.title}`;
    const chCards = cards.filter((c) => c.chapterId === ch.id);
    const chProblems = problems.filter((p) => p.chapterId === ch.id);
    const chWrongs = wrongQuestions.filter((q) => q.chapterId === ch.id);

    const chLines: string[] = [];

    // 1. Personal notes & checked anchors from knowledge cards
    for (const card of chCards) {
      const cardEntries: string[] = [];
      card.anchors.forEach((a, idx) => {
        const key = `${card.id}-a-${idx}`;
        const checked = Boolean(userState.checkedIds[key]);
        const note = (userState.customNotes[key] ?? '').trim();
        if (checked) masteredCount += 1;
        if (note) noteCount += 1;
        if (checked || note) {
          cardEntries.push(
            `- [${checked ? 'x' : ' '}] **${stripMarkdownPlain(a.marginNote)}**（教材 ${a.page}）${
              note ? `\n  - 个人笔记：${note}` : ''
            }`,
          );
        }
      });
      if (cardEntries.length > 0) {
        chLines.push(`### 考点卡：${stripMarkdownPlain(card.title)}`, ...cardEntries, '');
      }
    }

    // 2. Mastered problems & personal problem notes/drafts
    const probEntries: string[] = [];
    for (const p of chProblems) {
      const solved = Boolean(userState.solvedProblems[p.id]);
      const draft = (userState.problemDrafts[p.id] ?? '').trim();
      const annNotes = p.annotationBundle
        .map((b) => ({
          label: b.note,
          checked: Boolean(userState.checkedIds[b.id]),
          custom: (userState.customNotes[b.id] ?? '').trim(),
        }))
        .filter((x) => x.checked || x.custom);

      if (solved) masteredCount += 1;
      annNotes.forEach((x) => {
        if (x.custom) noteCount += 1;
      });
      if (draft) noteCount += 1;

      if (solved || draft || annNotes.length > 0) {
        probEntries.push(`- [${solved ? 'x' : ' '}] **${p.sourceBadge} · ${stripMarkdownPlain(p.title)}**`);
        if (draft) probEntries.push(`  - 作答草稿：${draft}`);
        annNotes.forEach((x) => {
          probEntries.push(
            `  - ${x.checked ? '✓ ' : ''}${stripMarkdownPlain(x.label)}${x.custom ? ` — 笔记：${x.custom}` : ''}`,
          );
        });
      }
    }
    if (probEntries.length > 0) {
      chLines.push(`### 真题精讲记录`, ...probEntries, '');
    }

    // 3. Wrong questions from mock exam bank
    if (chWrongs.length > 0) {
      chLines.push(`### 错题本待消灭（${chWrongs.length} 题）`);
      chWrongs.forEach((q, idx) => {
        const stem = stripMarkdownPlain(q.stemMarkdown).slice(0, 140);
        const ans = q.answerKeys?.join('') || '见解析';
        chLines.push(`${idx + 1}. **[${q.sourceLabel ?? q.id} · ${q.type}]** ${stem}`);
        chLines.push(`   - 参考答案：\`${ans}\``);
        if (q.answerMarkdown) {
          chLines.push(`   - 解析要点：${stripMarkdownPlain(q.answerMarkdown).slice(0, 180)}`);
        }
      });
      chLines.push('');
    }

    if (chLines.length > 0) {
      lines.push(`## ${chLabel}`, '', ...chLines);
    }
  }

  if (noteCount === 0 && masteredCount === 0 && wrongQuestions.length === 0) {
    lines.push(
      `暂无已填写的个人笔记、打卡掌握记录或错题。`,
      ``,
      `提示：在「考点精读」中勾选掌握或填写个人笔记，或在「在线刷题」中记录错题后，再次点击导出即可自动按章汇总。`,
    );
  } else {
    lines.splice(
      3,
      0,
      `- 汇总统计：已打卡/掌握 **${masteredCount}** 项 · 个人笔记 **${noteCount}** 条 · 当前错题 **${wrongQuestions.length}** 题`,
      ``,
    );
  }

  return {
    markdown: lines.join('\n'),
    stats: { notes: noteCount, mastered: masteredCount, wrongs: wrongQuestions.length },
  };
}

export function downloadMarkdownFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function openPrintableNotesWindow(markdown: string): void {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const htmlBody = markdown
    .split('\n')
    .map((line) => {
      if (line.startsWith('# ')) return `<h1>${esc(line.slice(2))}</h1>`;
      if (line.startsWith('## ')) return `<h2>${esc(line.slice(3))}</h2>`;
      if (line.startsWith('### ')) return `<h3>${esc(line.slice(4))}</h3>`;
      if (line.startsWith('> ')) return `<blockquote>${esc(line.slice(2))}</blockquote>`;
      if (!line.trim()) return '';
      const formatted = esc(line)
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/`([^`]+)`/g, '<code>$1</code>');
      return `<p>${formatted}</p>`;
    })
    .join('\n');

  const win = window.open('', '_blank');
  if (!win) return;
  win.document.write(`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>个人复习笔记与错题汇编 · 打印版</title>
<style>
  @page { size: A4 portrait; margin: 14mm; }
  body { font-family: "PingFang SC", "Microsoft YaHei", sans-serif; color: #1B1A17; line-height: 1.65; max-width: 780px; margin: 0 auto; padding: 16px; }
  h1 { font-size: 18pt; border-bottom: 2px solid #1B1A17; padding-bottom: 6px; margin-bottom: 10px; }
  h2 { font-size: 13pt; border-bottom: 1px solid #999; padding-bottom: 3px; margin-top: 18px; page-break-after: avoid; }
  h3 { font-size: 10.5pt; margin-top: 12px; margin-bottom: 4px; }
  p { margin: 4px 0; font-size: 9.5pt; }
  blockquote { margin: 6px 0 12px; padding: 6px 10px; border-left: 3px solid #1B1A17; background: #F5F2EB; font-size: 9pt; }
  code { font-family: Consolas, monospace; background: #EFECE4; padding: 1px 4px; font-size: 9pt; }
  .bar { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 14px; }
  .bar button { padding: 6px 14px; border: 1px solid #1B1A17; background: #1B1A17; color: #fff; cursor: pointer; font-size: 13px; }
  @media print { .bar { display: none; } body { padding: 0; } }
</style>
</head>
<body>
  <div class="bar"><button onclick="window.print()">打印 / 另存为 PDF</button></div>
  ${htmlBody}
</body>
</html>`);
  win.document.close();
}
