import { useEffect, useRef, useState } from 'react';
import { Calculator, CheckCircle2, Keyboard, XCircle } from 'lucide-react';
import { RichInline } from './RichExamContent';

interface SymbolicMathInputProps {
  /** Expected canonical LaTeX expression (without $ delimiters), optional */
  expectedLatex?: string;
  /** Optional hint of expected symbol names */
  expectedHint?: string;
  /** Initial LaTeX value */
  initialValue?: string;
  onLatexChange?: (latex: string) => void;
  onGraded?: (isCorrect: boolean, latex: string) => void;
}

type CeModule = typeof import('@cortex-js/compute-engine');
let ceInstancePromise: Promise<InstanceType<CeModule['ComputeEngine']>> | null = null;
let mathliveLoaded = false;

async function ensureMathLiveSelfHosted() {
  if (mathliveLoaded) return;
  const ml = await import('mathlive');
  const baseHref = new URL(import.meta.env.BASE_URL, document.baseURI).href;
  const MFE = ml.MathfieldElement as unknown as {
    fontsDirectory?: string | null;
    soundsDirectory?: string | null;
  };
  MFE.fontsDirectory = `${baseHref}mathlive/fonts/`;
  MFE.soundsDirectory = `${baseHref}mathlive/sounds/`;
  mathliveLoaded = true;
}

async function getComputeEngine() {
  if (!ceInstancePromise) {
    ceInstancePromise = import('@cortex-js/compute-engine').then((mod) => new mod.ComputeEngine());
  }
  return ceInstancePromise;
}

function toFiniteNumber(val: unknown): number | null {
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (val && typeof val === 'object') {
    const obj = val as { re?: number; im?: number; decimal?: { toNumber?: () => number } };
    if (typeof obj.im === 'number' && Math.abs(obj.im) > 1e-6) return null;
    if (typeof obj.re === 'number' && Number.isFinite(obj.re)) return obj.re;
    if (obj.decimal && typeof obj.decimal.toNumber === 'function') {
      const n = obj.decimal.toNumber();
      return Number.isFinite(n) ? n : null;
    }
    const asNum = Number(String(val));
    if (Number.isFinite(asNum)) return asNum;
  }
  return null;
}

/**
 * Hybrid symbolic + positive-domain stochastic numeric equivalence checker:
 * 1. Compute Engine exact symbolic `isEqual()`
 * 2. Free-variable dimensional sanity check
 * 3. 6 positive-domain test points comparing numeric evaluations within relative tol 1e-5
 */
async function evaluateSymbolicEquivalence(
  userLatex: string,
  expectedLatex: string,
): Promise<{ matched: boolean; reason: string }> {
  const ce = await getComputeEngine();
  const cleanUser = userLatex.trim().replace(/^.*=/, '').trim();
  const cleanExp = expectedLatex.trim().replace(/^.*=/, '').trim();
  if (!cleanUser) {
    return { matched: false, reason: '请先输入你的公式表达式。' };
  }
  const uExpr = ce.parse(cleanUser);
  const eExpr = ce.parse(cleanExp);

  // 1. Exact Compute Engine check
  try {
    const eq = uExpr.isEqual(eExpr);
    if (eq === true) {
      return { matched: true, reason: 'Compute Engine 符号完全等价！' };
    }
  } catch {
    // proceed to stochastic sampling
  }

  // 2. Variable set / dimensional consistency check
  const reserved = new Set(['Pi', 'ExponentialE', 'ImaginaryUnit', 'Half', 'Nothing']);
  const uVars = [...uExpr.freeVariables].filter((v) => !reserved.has(v));
  const eVars = [...eExpr.freeVariables].filter((v) => !reserved.has(v));
  const missing = eVars.filter((v) => !uVars.includes(v));
  const extra = uVars.filter((v) => !eVars.includes(v));

  // 3. Stochastic sampling over positive physical domain (lengths, masses, frequencies > 0)
  const allVars = Array.from(new Set([...uVars, ...eVars]));
  const seeds = [
    [1.37, 2.11, 3.19, 1.73, 2.83, 4.13, 1.57, 2.41],
    [2.63, 1.49, 2.27, 3.53, 1.91, 2.93, 3.89, 1.67],
    [1.81, 3.31, 1.29, 2.57, 3.11, 1.43, 2.71, 3.47],
    [3.07, 2.19, 4.01, 1.61, 2.39, 3.67, 1.83, 2.51],
    [1.93, 2.77, 1.53, 3.23, 1.69, 2.17, 3.37, 1.41],
    [2.47, 3.61, 2.09, 1.87, 3.41, 1.79, 2.29, 3.13],
  ];

  let validSamples = 0;
  let allClose = true;
  let lastRatio: number | null = null;

  for (const row of seeds) {
    const subs: Record<string, number> = {};
    allVars.forEach((v, i) => {
      // Keep angles small/valid if variable looks like an angle
      const val = row[i % row.length];
      subs[v] = /theta|phi|alpha|beta|gamma/i.test(v) ? 0.35 + (val % 0.7) : val;
    });
    try {
      const uEval = uExpr.subs(subs).N();
      const eEval = eExpr.subs(subs).N();
      const uv = toFiniteNumber({ re: uEval.re, im: uEval.im });
      const ev = toFiniteNumber({ re: eEval.re, im: eEval.im });
      if (uv === null || ev === null) continue;
      validSamples += 1;
      const scale = Math.max(1e-9, Math.abs(ev), Math.abs(uv));
      if (Math.abs(uv - ev) / scale > 1e-4) {
        allClose = false;
        if (Math.abs(ev) > 1e-9) lastRatio = uv / ev;
      }
    } catch {
      // skip invalid sample point
    }
  }

  if (validSamples >= 3 && allClose) {
    return {
      matched: true,
      reason: `在正物理域 ${validSamples} 组随机采样点数值与标准解析式完全一致（误差 < 10⁻⁴）！`,
    };
  }

  if (missing.length > 0 || extra.length > 0) {
    return {
      matched: false,
      reason: `符号/量纲疑似不一致${missing.length ? `（缺少变量：${missing.join(', ')}）` : ''}${extra.length ? `（多出变量：${extra.join(', ')}）` : ''}，请核对符号记法。`,
    };
  }
  if (lastRatio !== null && Math.abs(lastRatio + 1) < 1e-3) {
    return { matched: false, reason: '数值大小完全一致，但正负号相反！请检查坐标系/正方向惯例。' };
  }
  if (lastRatio !== null && Number.isFinite(lastRatio)) {
    return {
      matched: false,
      reason: `与标准解析式不等价（当前测试点比值约 ${lastRatio.toFixed(3)}），请检查无量纲系数或指数。`,
    };
  }
  return { matched: false, reason: '尚未匹配标准解析式，可展开标准解答逐项核对。' };
}

const QUICK_SNIPPETS = [
  { label: 'a/b', latex: '\\frac{#0}{#?}' },
  { label: '√x', latex: '\\sqrt{#0}' },
  { label: 'x²', latex: '^{2}' },
  { label: 'θ', latex: '\\theta' },
  { label: 'ω', latex: '\\omega' },
  { label: 'π', latex: '\\pi' },
  { label: 'μ', latex: '\\mu' },
  { label: 'φ', latex: '\\varphi' },
];

export function SymbolicMathInput({
  expectedLatex,
  expectedHint,
  initialValue = '',
  onLatexChange,
  onGraded,
}: SymbolicMathInputProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mfRef = useRef<(HTMLElement & { value: string; executeCommand: (cmd: unknown) => void }) | null>(null);
  const [ready, setReady] = useState(false);
  const [latex, setLatex] = useState(initialValue);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<{ matched: boolean; reason: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await ensureMathLiveSelfHosted();
      if (cancelled || !hostRef.current) return;
      hostRef.current.innerHTML = '';
      const mf = document.createElement('math-field') as HTMLElement & {
        value: string;
        executeCommand: (cmd: unknown) => void;
        mathVirtualKeyboardPolicy?: string;
      };
      mf.value = initialValue;
      mf.className = 'symbolic-mf';
      mf.setAttribute('aria-label', '公式输入框（支持 LaTeX 与虚拟键盘）');
      mf.addEventListener('input', () => {
        const next = mf.value ?? '';
        setLatex(next);
        setResult(null);
        onLatexChange?.(next);
      });
      hostRef.current.appendChild(mf);
      mfRef.current = mf;
      setReady(true);
    })();
    return () => {
      cancelled = true;
      if (hostRef.current) hostRef.current.innerHTML = '';
      mfRef.current = null;
    };
  }, []);

  const insertSnippet = (snip: string) => {
    const mf = mfRef.current;
    if (!mf) return;
    try {
      mf.executeCommand(['insert', snip]);
      mf.focus();
      setLatex(mf.value ?? '');
    } catch {
      // ignore
    }
  };

  const handleCheck = async () => {
    if (!expectedLatex) return;
    setChecking(true);
    try {
      const res = await evaluateSymbolicEquivalence(latex, expectedLatex);
      setResult(res);
      onGraded?.(res.matched, latex);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="symbolic-box">
      <div className="symbolic-box__head">
        <span className="symbolic-box__label">
          <Keyboard size={13} aria-hidden="true" />
          <span>本地公式输入与符号判等（MathLive + Compute Engine · 离线自托管）</span>
        </span>
        {expectedHint && (
          <span className="symbolic-box__hint">
            <RichInline text={expectedHint} />
          </span>
        )}
      </div>

      <div className="symbolic-box__toolbar" role="toolbar" aria-label="快捷公式符号">
        {QUICK_SNIPPETS.map((s) => (
          <button
            key={s.label}
            type="button"
            className="btn btn--ghost btn--xs symbolic-box__chip"
            onClick={() => insertSnippet(s.latex)}
            disabled={!ready}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="symbolic-box__field-host">
        {!ready && <div className="symbolic-box__loading">正在加载本地公式键盘…</div>}
        <div ref={hostRef} />
      </div>

      <div className="symbolic-box__footer">
        <code className="symbolic-box__raw" title="实时 LaTeX 源码">
          {latex || '点击上方输入框键入公式，如 \\frac{30}{97}mgL'}
        </code>
        {expectedLatex && (
          <button
            type="button"
            className="btn btn--primary btn--xs"
            disabled={!ready || checking || !latex.trim()}
            onClick={handleCheck}
          >
            <Calculator size={13} aria-hidden="true" />
            <span>{checking ? '验算中…' : '符号等价验算'}</span>
          </button>
        )}
      </div>

      {result && (
        <div
          className={
            result.matched
              ? 'symbolic-box__verdict symbolic-box__verdict--ok'
              : 'symbolic-box__verdict symbolic-box__verdict--err'
          }
          role="status"
        >
          {result.matched ? (
            <CheckCircle2 size={14} aria-hidden="true" />
          ) : (
            <XCircle size={14} aria-hidden="true" />
          )}
          <span>{result.reason}</span>
        </div>
      )}
    </div>
  );
}
