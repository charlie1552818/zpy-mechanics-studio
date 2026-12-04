import { SITE_CONFIG } from '../data/siteConfig';
const EXAM_DATE_KEY = `${SITE_CONFIG.appId}-exam-date-v1`;

export function loadExamDate(): string {
  try {
    const val = window.localStorage.getItem(EXAM_DATE_KEY);
    return val && /^\d{4}-\d{2}-\d{2}$/.test(val) ? val : SITE_CONFIG.defaultExamDate;
  } catch {
    return '';
  }
}

export function saveExamDate(dateStr: string): void {
  try {
    if (!dateStr) {
      window.localStorage.removeItem(EXAM_DATE_KEY);
    } else {
      window.localStorage.setItem(EXAM_DATE_KEY, dateStr);
    }
  } catch {
    // ignore storage errors
  }
}

export function getDaysUntilExam(examDate: string, now = new Date()): number | null {
  if (!examDate || !/^\d{4}-\d{2}-\d{2}$/.test(examDate)) return null;
  const [y, m, d] = examDate.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
}

export interface DailyStudyPlan {
  daysLeft: number;
  chaptersPerDay: number;
  setsPerDay: number;
  dueSrsToday: number;
  summary: string;
}

export function computeDailyPlan(
  daysLeft: number,
  weakChaptersCount: number,
  remainingSetsCount: number,
  dueSrsToday: number,
): DailyStudyPlan {
  const effectiveDays = Math.max(1, daysLeft);
  const chaptersPerDay = Math.max(1, Math.ceil(Math.max(1, weakChaptersCount) / effectiveDays));
  const setsPerDay = Math.max(1, Math.ceil(Math.max(1, remainingSetsCount) / effectiveDays));
  const summary =
    daysLeft <= 0
      ? SITE_CONFIG.examSprintTip
      : `每日建议：攻克 ${chaptersPerDay} 章薄弱考点 + 刷 ${setsPerDay} 套真题/测验${dueSrsToday > 0 ? ` + 清空今日 ${dueSrsToday} 道到期错题` : ''}。`;
  return {
    daysLeft,
    chaptersPerDay,
    setsPerDay,
    dueSrsToday,
    summary,
  };
}
