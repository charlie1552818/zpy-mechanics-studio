import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Download,
  ExternalLink,
  FileText,
  Printer,
  X,
} from 'lucide-react';
import { SITE_CONFIG } from '../data/siteConfig';
import { ProgressRing } from './UiPrimitives';
import { computeDailyPlan, getDaysUntilExam } from '../utils/examPlanStore';

interface ExamCountdownPopoverProps {
  solvedCount: number;
  totalProblems: number;
  latestRoundAcc: string;
  examDate: string;
  onChangeExamDate: (next: string) => void;
  weakChaptersCount: number;
  weakestChapterLabel: string;
  remainingSetsCount: number;
  dueSrsCount: number;
  onJumpToWeakest: () => void;
  onJumpToProblems: () => void;
  onExportNotesMd: () => void;
  onPrintNotes: () => void;
  onExportBackup: () => void;
}

export function ExamCountdownPopover({
  solvedCount,
  totalProblems,
  latestRoundAcc,
  examDate,
  onChangeExamDate,
  weakChaptersCount,
  weakestChapterLabel,
  remainingSetsCount,
  dueSrsCount,
  onJumpToWeakest,
  onJumpToProblems,
  onExportNotesMd,
  onPrintNotes,
  onExportBackup,
}: ExamCountdownPopoverProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const schedule = SITE_CONFIG.examSchedule;
  const isDefaultProjected = schedule.status === 'projected' && examDate === schedule.examDate;
  const daysLeft = getDaysUntilExam(examDate);
  const plan =
    daysLeft !== null
      ? computeDailyPlan(daysLeft, weakChaptersCount, remainingSetsCount, dueSrsCount)
      : null;

  return (
    <div className="progress-popover-wrap" ref={wrapRef}>
      <button
        type="button"
        className="progress-widget"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
        title={`已掌握真题 ${solvedCount}/${totalProblems} · 最近正确率 ${latestRoundAcc}${
          daysLeft !== null
            ? ` · ${isDefaultProjected ? '预计' : ''}距离考试 ${Math.max(0, daysLeft)} 天（${schedule.examTime}）`
            : ''
        }`}
        aria-label={`学习进度与考试倒计时：已掌握真题 ${solvedCount}/${totalProblems}`}
      >
        <ProgressRing value={solvedCount} max={totalProblems} size={22} />
        <span className="progress-widget__pair num">
          <strong>
            {solvedCount}/{totalProblems}
          </strong>
          <span className="progress-widget__sep" aria-hidden="true">
            ·
          </span>
          {daysLeft !== null ? (
            <span className="progress-widget__acc">
              {daysLeft > 0
                ? `${isDefaultProjected ? '预计 ' : ''}距考 ${daysLeft} 天`
                : daysLeft === 0
                  ? '今日考试'
                  : '考试已过'}
            </span>
          ) : (
            <span className="progress-widget__acc">{latestRoundAcc}</span>
          )}
        </span>
      </button>

      {open && (
        <div className="exam-popover" role="dialog" aria-label="备考进度与考试倒计时计划">
          <div className="exam-popover__head">
            <div className="btn-group">
              <Calendar size={16} aria-hidden="true" />
              <strong>考试倒计时与每日计划</strong>
            </div>
            <button
              type="button"
              className="icon-btn icon-btn--xs"
              aria-label="关闭进度弹窗"
              onClick={() => setOpen(false)}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>

          <div className="exam-schedule-meta">
            <div className="exam-schedule-meta__row">
              <span className={schedule.status === 'official' ? 'badge badge--success badge--xs' : 'badge badge--accent badge--xs'}>
                {schedule.status === 'official' ? '官方已公布' : '预计 · 按往届规律推算'}
              </span>
              <span className="num" style={{ fontSize: '12px', color: 'var(--color-text-2)' }}>
                {schedule.examDate} · {schedule.examTime}
              </span>
            </div>
            <p className="exam-schedule-meta__note">{schedule.statusNote}</p>
            <div className="exam-schedule-meta__foot">
              <a href={schedule.sourceUrl} target="_blank" rel="noreferrer" className="exam-schedule-meta__link">
                <span>核查官网：{schedule.sourceLabel}</span>
                <ExternalLink size={11} aria-hidden="true" />
              </a>
              <span className="num">最近核验：{schedule.lastVerified}</span>
            </div>
          </div>

          <div className="exam-popover__date-row">
            <label htmlFor="exam-date-input" className="exam-popover__label">
              自定义目标日期
            </label>
            <div className="btn-group">
              <input
                id="exam-date-input"
                type="date"
                className="select-input exam-popover__date-input"
                value={examDate}
                onChange={(e) => onChangeExamDate(e.target.value)}
              />
              {examDate && (
                <button
                  type="button"
                  className="btn btn--ghost btn--xs"
                  onClick={() => onChangeExamDate(schedule.examDate)}
                >
                  重置预计
                </button>
              )}
            </div>
          </div>

          {plan ? (
            <div className="exam-popover__plan">
              <div className="exam-popover__countdown num">
                {daysLeft !== null && daysLeft > 0 ? (
                  <>
                    {isDefaultProjected ? '预计距离考试还有 ' : '距离考试还有 '}
                    <strong>{daysLeft}</strong> 天
                  </>
                ) : daysLeft === 0 ? (
                  <strong>今天就是考试日，稳住心态！</strong>
                ) : (
                  <span>已超过设定日期，可随时重设或继续刷题</span>
                )}
              </div>
              <p className="exam-popover__plan-text">{plan.summary}</p>
              <div className="exam-popover__metrics num">
                <span>待补强章节：{weakChaptersCount} 章</span>
                <span>剩余套卷：{remainingSetsCount} 套</span>
                <span>到期错题：{dueSrsCount} 道</span>
              </div>
            </div>
          ) : (
            <p className="exam-popover__hint">
              选定考试日期后，将结合「各章掌握热力图」自动拆解每日复习章数与刷题套卷配额。
            </p>
          )}

          <div className="exam-popover__actions">
            <button
              type="button"
              className="btn btn--primary btn--sm btn--full"
              onClick={() => {
                setOpen(false);
                onJumpToWeakest();
              }}
            >
              <span>去攻克当前最薄弱：{weakestChapterLabel}</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
            <div className="exam-popover__sub-actions">
              <button
                type="button"
                className="btn btn--secondary btn--xs"
                onClick={() => {
                  setOpen(false);
                  onJumpToProblems();
                }}
              >
                真题精讲（{solvedCount}/{totalProblems}）
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--xs"
                onClick={() => {
                  setOpen(false);
                  onExportNotesMd();
                }}
              >
                <FileText size={13} aria-hidden="true" />
                <span>导出笔记 MD</span>
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--xs"
                onClick={() => {
                  setOpen(false);
                  onPrintNotes();
                }}
              >
                <Printer size={13} aria-hidden="true" />
                <span>打印笔记</span>
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--xs"
                onClick={() => {
                  setOpen(false);
                  onExportBackup();
                }}
              >
                <Download size={13} aria-hidden="true" />
                <span>备份进度</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
