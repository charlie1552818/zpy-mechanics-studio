import { useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowUpRight, CheckCircle2, HelpCircle, Lock, RotateCcw, Sparkles, Unlock } from 'lucide-react';
import { RichInline } from '../RichExamContent';
import { loadLabExplanation, recordPredictionOutcome, saveLabExplanation } from '../../utils/learningScience';

export interface LabPrediction {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface LabShellProps {
  labId: string;
  title: string;
  subtitle: string;
  moduleTag: string;
  prediction: LabPrediction;
  /** Guiding open experiment question (PhET-style) */
  experimentPrompt: string;
  /** Live KaTeX equation strings updated dynamically as parameters change */
  equations: string[];
  /** Accessible physical state description read by screen readers and shown as status pill */
  stateSummary: string;
  /** Optional preset exam problem ID to jump to */
  examProblemId?: string;
  examLinkLabel?: string;
  onJumpToExam?: (problemId: string) => void;
  onReset?: () => void;
  /** Slider / toggle control row */
  controls: ReactNode;
  /** SVG or Canvas interactive diagram */
  children: ReactNode;
}

export function LabShell({
  labId,
  title,
  subtitle,
  moduleTag,
  prediction,
  experimentPrompt,
  equations,
  stateSummary,
  examProblemId,
  examLinkLabel,
  onJumpToExam,
  onReset,
  controls,
  children,
}: LabShellProps) {
  const [picked, setPicked] = useState<number | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [explainNote, setExplainNote] = useState(() => loadLabExplanation(labId));

  const handlePredict = (idx: number) => {
    if (picked !== null) return;
    setPicked(idx);
    setUnlocked(true);
    recordPredictionOutcome(labId, idx === prediction.correctIndex);
  };

  const handleSkip = () => {
    setUnlocked(true);
  };

  const isHit = picked === prediction.correctIndex;

  return (
    <section className="lab-card" aria-label={`交互实验：${title}`}>
      <header className="lab-card__head">
        <div className="lab-card__titles">
          <div className="badge-row">
            <span className="badge badge--accent badge--xs">{moduleTag}</span>
            <span className="badge badge--xs">先预测 → 拖拽实验 → 解释差异</span>
          </div>
          <h4 className="lab-card__title">
            <RichInline text={title} />
          </h4>
          <p className="lab-card__sub">
            <RichInline text={subtitle} />
          </p>
        </div>
        <div className="btn-group">
          {onReset && unlocked && (
            <button type="button" className="btn btn--ghost btn--xs" onClick={onReset} title="重置实验参数">
              <RotateCcw size={13} aria-hidden="true" />
              <span>重置</span>
            </button>
          )}
          {examProblemId && onJumpToExam && (
            <button
              type="button"
              className="btn btn--secondary btn--xs"
              onClick={() => onJumpToExam(examProblemId)}
            >
              <span>{examLinkLabel ?? '直达对应真题'}</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      {/* Phase 1: Predict-Before-Manipulate Gate (Crouch & Mazur, AJP 2004) */}
      <div className={unlocked ? 'lab-predict lab-predict--done' : 'lab-predict'}>
        <div className="lab-predict__head">
          <span className="lab-predict__tag">
            {unlocked ? <Unlock size={13} aria-hidden="true" /> : <Lock size={13} aria-hidden="true" />}
            <span>{unlocked ? '预测已记录 · 交互已解锁' : '步骤 1 / 先作预测再解锁实验'}</span>
          </span>
          {!unlocked && (
            <button type="button" className="btn btn--ghost btn--xs" onClick={handleSkip}>
              已熟悉 · 直接探索
            </button>
          )}
        </div>
        <p className="lab-predict__q">
          <HelpCircle size={14} aria-hidden="true" style={{ flexShrink: 0, marginTop: '3px' }} />
          <span>
            <RichInline text={prediction.question} />
          </span>
        </p>
        <div className="lab-predict__opts" role="radiogroup" aria-label="实验预测选项">
          {prediction.options.map((opt, idx) => {
            const chosen = picked === idx;
            const correct = idx === prediction.correctIndex;
            const cls = [
              'lab-predict__opt',
              picked !== null && correct ? 'lab-predict__opt--correct' : '',
              chosen && !correct ? 'lab-predict__opt--wrong' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <button
                key={idx}
                type="button"
                className={cls}
                disabled={picked !== null}
                onClick={() => handlePredict(idx)}
              >
                <span className="lab-predict__key">{String.fromCharCode(65 + idx)}</span>
                <span>
                  <RichInline text={opt} />
                </span>
              </button>
            );
          })}
        </div>
        {picked !== null && (
          <div className={isHit ? 'lab-predict__fb lab-predict__fb--ok' : 'lab-predict__fb lab-predict__fb--miss'}>
            <CheckCircle2 size={14} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>
              <strong>{isHit ? '预测命中！' : '出现认知反差（正是实验最有价值的地方）：'}</strong>{' '}
              <RichInline text={prediction.explanation} />
            </span>
          </div>
        )}
      </div>

      {/* Phase 2: Manipulate + Live Dual-Coding KaTeX Panel */}
      <div className={unlocked ? 'lab-stage' : 'lab-stage lab-stage--locked'}>
        <div className="lab-stage__prompt">
          <Sparkles size={13} aria-hidden="true" />
          <span>
            <strong>探索任务：</strong>
            <RichInline text={experimentPrompt} />
          </span>
        </div>

        <div className="lab-stage__canvas-wrap" role="region" aria-label={stateSummary}>
          {children}
          {!unlocked && (
            <div className="lab-stage__veil" aria-hidden="true">
              <span>请先在上方选出你的预测，再拖动参数验证</span>
            </div>
          )}
        </div>

        <div className="lab-stage__state" aria-live="polite">
          <span className="lab-stage__state-dot" aria-hidden="true" />
          <span>
            <RichInline text={stateSummary} />
          </span>
        </div>

        <div className="lab-controls">{controls}</div>

        {equations.length > 0 && (
          <div className="lab-eq-panel" aria-label="实时联动方程">
            {equations.map((eq, i) => (
              <div key={i} className="lab-eq-panel__line">
                <RichInline text={eq} />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Phase 3: 1-Sentence Self-Explanation Box */}
      {unlocked && (
        <div className="lab-explain">
          <label htmlFor={`lab-note-${labId}`} className="lab-explain__label">
            一句话解释（记录你观察到的规律，或与原预测的差异）：
          </label>
          <input
            id={`lab-note-${labId}`}
            type="text"
            className="lab-explain__input"
            placeholder="例如：合力落入摩擦锥内时无论推力多大都自锁，说明自锁是纯粹几何条件…"
            value={explainNote}
            onChange={(e) => {
              setExplainNote(e.target.value);
              saveLabExplanation(labId, e.target.value);
            }}
          />
        </div>
      )}
    </section>
  );
}
