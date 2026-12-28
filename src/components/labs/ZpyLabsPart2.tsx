import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentType, PointerEvent as ReactPointerEvent } from 'react';
import { LabShell } from './LabShell';

export interface LabWidgetProps {
  onJumpToExam?: (problemId: string) => void;
}

const PAL = {
  paper: '#F8F6F1',
  ink: '#1C1B18',
  blue: '#265C8F',
  terra: '#B84A27',
  green: '#2E6F40',
  muted: '#6B655B',
  grid: '#DDD7CB',
  tintBlue: 'rgba(38, 92, 143, 0.14)',
  tintTerra: 'rgba(184, 74, 39, 0.14)',
  tintGreen: 'rgba(46, 111, 64, 0.14)',
  tintMuted: 'rgba(107, 101, 91, 0.12)',
} as const;

function fmt(n: number, digits = 1): string {
  const rounded = Math.abs(n) < 1e-9 ? 0 : n;
  return rounded.toFixed(digits);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/* ============================================================================
 * 1. zpy-shear-moment: 剪力图与弯矩图联动实验室（含「先手绘再对比」模式）
 * ============================================================================ */

interface Point2D {
  x: number;
  y: number;
}

function ShearMomentLab({ onJumpToExam }: LabWidgetProps) {
  const L = 6; // m
  const xm = L / 2; // 3 m

  const [aRatio, setARatio] = useState(0.35);
  const [P, setP] = useState(20);
  const [q, setQ] = useState(4);
  const [M0, setM0] = useState(18);
  const [sketchMode, setSketchMode] = useState(false);
  const [showExactOverlay, setShowExactOverlay] = useState(false);
  const [strokes, setStrokes] = useState<Point2D[][]>([]);
  const drawingRef = useRef(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const a = aRatio * L;

  const handleReset = () => {
    setARatio(0.35);
    setP(20);
    setQ(4);
    setM0(18);
    setSketchMode(false);
    setShowExactOverlay(false);
    setStrokes([]);
  };

  // Exact static equilibrium (downward P, downward q, clockwise M0 > 0 at L/2)
  // Sum M_A = 0 (CCW+): RB*L - P*a - q*L*(L/2) - M0 = 0
  const RB = (P * a) / L + (q * L) / 2 + M0 / L;
  const RA = P + q * L - RB;

  const evalShear = (x: number, side: 'left' | 'right' = 'right'): number => {
    const afterP = side === 'right' ? x >= a - 1e-9 : x > a + 1e-9;
    return RA - q * x - (afterP ? P : 0);
  };

  const evalMoment = (x: number, side: 'left' | 'right' = 'right'): number => {
    const afterP = x > a;
    const afterM0 = side === 'right' ? x >= xm - 1e-9 : x > xm + 1e-9;
    return RA * x - 0.5 * q * x * x - (afterP ? P * (x - a) : 0) + (afterM0 ? M0 : 0);
  };

  // Sample shear and moment curves with crisp jump points
  const beamData = useMemo(() => {
    const sampleXs = new Set<number>([0, L]);
    const steps = 120;
    for (let i = 0; i <= steps; i += 1) {
      sampleXs.add((L * i) / steps);
    }
    sampleXs.add(a);
    sampleXs.add(xm);
    const sorted = Array.from(sampleXs).sort((u, v) => u - v);

    const shearPts: Array<{ x: number; v: number }> = [];
    const momentPts: Array<{ x: number; v: number }> = [];

    for (const x of sorted) {
      if (Math.abs(x - a) < 1e-9 && P > 0) {
        shearPts.push({ x, v: RA - q * x });
        shearPts.push({ x, v: RA - q * x - P });
      } else {
        shearPts.push({ x, v: evalShear(x, 'right') });
      }

      if (Math.abs(x - xm) < 1e-9 && Math.abs(M0) > 1e-9) {
        momentPts.push({ x, v: evalMoment(x, 'left') });
        momentPts.push({ x, v: evalMoment(x, 'right') });
      } else {
        momentPts.push({ x, v: evalMoment(x, 'right') });
      }
    }

    // Find shear-zero crossing (where dM/dx = 0 or F_S changes sign)
    let xZeroShear: number | null = null;
    if (q > 1e-6) {
      const x1 = RA / q;
      const x2 = (RA - P) / q;
      if (x1 > 1e-4 && x1 < a - 1e-4) {
        xZeroShear = x1;
      } else if (x2 > a + 1e-4 && x2 < L - 1e-4) {
        xZeroShear = x2;
      }
    }
    if (xZeroShear === null && P > 1e-6) {
      const fsLeft = RA - q * a;
      const fsRight = fsLeft - P;
      if ((fsLeft >= 0 && fsRight <= 0) || (fsLeft <= 0 && fsRight >= 0)) {
        xZeroShear = a;
      }
    }

    // Global max |M|
    let maxAbsM = 0;
    let mExtremeX = 0;
    let mExtremeVal = 0;
    for (const pt of momentPts) {
      if (Math.abs(pt.v) > maxAbsM) {
        maxAbsM = Math.abs(pt.v);
        mExtremeX = pt.x;
        mExtremeVal = pt.v;
      }
    }

    const maxAbsFS = Math.max(10, ...shearPts.map((pt) => Math.abs(pt.v)));
    const scaleM = Math.max(15, maxAbsM);

    const mAtZeroShear =
      xZeroShear !== null
        ? Math.abs(xZeroShear - xm) < 1e-4
          ? Math.abs(evalMoment(xm, 'right')) >= Math.abs(evalMoment(xm, 'left'))
            ? evalMoment(xm, 'right')
            : evalMoment(xm, 'left')
          : evalMoment(xZeroShear, 'right')
        : null;

    const mJumpLeft = evalMoment(xm, 'left');
    const mJumpRight = evalMoment(xm, 'right');

    return {
      shearPts,
      momentPts,
      maxAbsFS,
      scaleM,
      xZeroShear,
      mAtZeroShear,
      mExtremeX,
      mExtremeVal,
      mJumpLeft,
      mJumpRight,
    };
  }, [RA, RB, P, q, M0, a]);

  // SVG Layout constants
  const W = 640;
  const H = 410;
  const x0 = 66;
  const x1 = 590;
  const spanPx = x1 - x0;
  const mapX = (x: number) => x0 + (x / L) * spanPx;

  const yBeam = 72;
  const yFsZero = 186;
  const fsAmp = 44;
  const mapFsY = (v: number) => yFsZero - (v / beamData.maxAbsFS) * fsAmp;

  const yMTop = 266;
  const yMBot = 386;
  const yMZero = 330;
  const mAmp = 48;
  const mapMY = (v: number) => yMZero - (v / beamData.scaleM) * mAmp;

  const shearPoly = useMemo(() => {
    const pts = beamData.shearPts.map((p) => `${mapX(p.x).toFixed(1)},${mapFsY(p.v).toFixed(1)}`);
    return pts.join(' ');
  }, [beamData]);

  const shearFillPath = useMemo(() => {
    if (beamData.shearPts.length === 0) return '';
    const first = beamData.shearPts[0];
    const last = beamData.shearPts[beamData.shearPts.length - 1];
    const cmds = [`M ${mapX(first.x).toFixed(1)} ${yFsZero}`];
    for (const p of beamData.shearPts) {
      cmds.push(`L ${mapX(p.x).toFixed(1)} ${mapFsY(p.v).toFixed(1)}`);
    }
    cmds.push(`L ${mapX(last.x).toFixed(1)} ${yFsZero} Z`);
    return cmds.join(' ');
  }, [beamData]);

  const momentPoly = useMemo(() => {
    return beamData.momentPts
      .map((p) => `${mapX(p.x).toFixed(1)},${mapMY(p.v).toFixed(1)}`)
      .join(' ');
  }, [beamData]);

  const momentFillPath = useMemo(() => {
    if (beamData.momentPts.length === 0) return '';
    const first = beamData.momentPts[0];
    const last = beamData.momentPts[beamData.momentPts.length - 1];
    const cmds = [`M ${mapX(first.x).toFixed(1)} ${yMZero}`];
    for (const p of beamData.momentPts) {
      cmds.push(`L ${mapX(p.x).toFixed(1)} ${mapMY(p.v).toFixed(1)}`);
    }
    cmds.push(`L ${mapX(last.x).toFixed(1)} ${yMZero} Z`);
    return cmds.join(' ');
  }, [beamData]);

  // Pointer sketching inside the M(x) plot box
  const clientToSvgPoint = (e: ReactPointerEvent<SVGSVGElement>): Point2D | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const sx = ((e.clientX - rect.left) / rect.width) * W;
    const sy = ((e.clientY - rect.top) / rect.height) * H;
    return {
      x: clamp(sx, x0, x1),
      y: clamp(sy, yMTop, yMBot),
    };
  };

  const handlePointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!sketchMode) return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const rawY = ((e.clientY - rect.top) / rect.height) * H;
    if (rawY < yMTop - 8 || rawY > yMBot + 8) return;
    const pt = clientToSvgPoint(e);
    if (!pt) return;
    drawingRef.current = true;
    try {
      svg.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture error
    }
    setStrokes((prev) => [...prev, [pt]]);
  };

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!sketchMode || !drawingRef.current) return;
    const pt = clientToSvgPoint(e);
    if (!pt) return;
    setStrokes((prev) => {
      if (prev.length === 0) return [[pt]];
      const lastStroke = prev[prev.length - 1];
      const prevPt = lastStroke[lastStroke.length - 1];
      const dist = Math.hypot(pt.x - prevPt.x, pt.y - prevPt.y);
      if (dist < 3) return prev;
      const next = prev.slice(0, -1);
      next.push([...lastStroke, pt]);
      return next;
    });
  };

  const handlePointerUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const svg = svgRef.current;
    if (svg) {
      try {
        svg.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if not captured
      }
    }
  };

  // Compute approximate match accuracy when user sketched & compared
  const sketchScore = useMemo(() => {
    if (!showExactOverlay || strokes.length === 0) return null;
    const allPts = strokes.flat();
    if (allPts.length < 4) return null;
    let sumSq = 0;
    for (const pt of allPts) {
      const xBeam = ((pt.x - x0) / spanPx) * L;
      const exactSide: 'left' | 'right' = xBeam < xm ? 'left' : 'right';
      const exactY = mapMY(evalMoment(xBeam, exactSide));
      const err = (pt.y - exactY) / mAmp;
      sumSq += err * err;
    }
    const rmse = Math.sqrt(sumSq / allPts.length);
    const pct = Math.round(clamp((1 - rmse * 0.85) * 100, 0, 100));
    return pct;
  }, [showExactOverlay, strokes, beamData]);

  const showExactCurve = !sketchMode || showExactOverlay;

  const stateSummary = `简支梁 L=${L}m | R_A=${fmt(RA)}kN, R_B=${fmt(RB)}kN | 中点弯矩跃变 ΔM=${M0 >= 0 ? '+' : ''}${fmt(M0)}kN·m | 最大弯矩 |M|_max=${fmt(Math.abs(beamData.mExtremeVal))}kN·m (x=${fmt(beamData.mExtremeX, 2)}m)${
    sketchScore !== null ? ` | 手绘拟合度约 ${sketchScore}%` : ''
  }`;

  return (
    <LabShell
      labId="zpy-shear-moment"
      title="剪力图与弯矩图联动实验室（含先手绘再对比）"
      subtitle="同步调节集中力位置 $a/L$、均布载荷 $q$ 与中点集中力偶 $M_0$，观察 $F_S(x)$ 过零点与 $M(x)$ 突变跃阶；支持先在弯矩区手绘草图再叠加解析解检验。"
      moduleTag="模块 4 · 弯曲内力"
      examProblemId="zpy-w-14-1"
      onJumpToExam={onJumpToExam}
      onReset={handleReset}
      prediction={{
        question:
          '在简支梁中点 $x=L/2$ 处施加一个顺时针集中力偶 $M_0$，该截面处的剪力图 $F_S(x)$ 和弯矩图 $M(x)$ 会发生什么变化？',
        options: [
          '剪力图发生突变 $M_0$，弯矩图连续但出现折点尖角',
          '剪力图无突变，弯矩图向上跃变 $\\Delta M = M_0$ 且突变点两侧斜率平行',
          '剪力图和弯矩图在 $x=L/2$ 处同时发生突变',
          '弯矩极值必定只出现在集中力偶处，与 $F_S(x)=0$ 截面无关',
        ],
        correctIndex: 1,
        explanation:
          '由微分关系 $\\frac{\\mathrm{d}F_S}{\\mathrm{d}x}=-q$ 与 $\\frac{\\mathrm{d}M}{\\mathrm{d}x}=F_S$ 可知：集中力偶不改变剪力连续性，仅使弯矩图跃变 $\\Delta M = M_0$；两侧剪力相等，故弯矩图在突变点左右斜率平行！',
      }}
      experimentPrompt="先观察 $M_0$ 改变时弯矩图跃阶与斜率平行关系；再开启「先手绘再对比」，根据剪力图 $F_S(x)$ 手绘 $M(x)$（可在 $L/2$ 处提笔跳阶），点击叠加比对。"
      stateSummary={stateSummary}
      equations={[
        `$R_A = ${fmt(RA)}\\,\\text{kN},\\quad R_B = ${fmt(RB)}\\,\\text{kN}$`,
        `$\\frac{\\mathrm{d}F_S}{\\mathrm{d}x} = -q = ${fmt(-q)}\\,\\text{kN/m},\\quad \\frac{\\mathrm{d}M}{\\mathrm{d}x} = F_S(x)$`,
        `$\\Delta M_{L/2} = M(3^+) - M(3^-) = ${M0 >= 0 ? '+' : ''}${fmt(M0)}\\,\\text{kN}\\cdot\\text{m}$`,
        beamData.xZeroShear !== null && beamData.mAtZeroShear !== null
          ? `$F_S(${fmt(beamData.xZeroShear, 2)}) = 0 \\implies M_{\\text{极值}} = ${fmt(beamData.mAtZeroShear)}\\,\\text{kN}\\cdot\\text{m}$`
          : `$|M|_{\\max} = ${fmt(Math.abs(beamData.mExtremeVal))}\\,\\text{kN}\\cdot\\text{m}\\;(x=${fmt(beamData.mExtremeX, 2)}\\,\\text{m})$`,
      ]}
      controls={
        <>
          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>集中力位置 a / L</span>
              <span className="lab-slider__val">
                {fmt(aRatio, 2)} (a = {fmt(a, 2)} m)
              </span>
            </div>
            <input
              type="range"
              min={0.15}
              max={0.85}
              step={0.05}
              value={aRatio}
              onChange={(e) => setARatio(Number(e.target.value))}
            />
          </label>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>集中力 P</span>
              <span className="lab-slider__val">{fmt(P, 0)} kN</span>
            </div>
            <input
              type="range"
              min={0}
              max={40}
              step={2}
              value={P}
              onChange={(e) => setP(Number(e.target.value))}
            />
          </label>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>均布载荷 q</span>
              <span className="lab-slider__val">{fmt(q, 1)} kN/m</span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              step={0.5}
              value={q}
              onChange={(e) => setQ(Number(e.target.value))}
            />
          </label>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>中点集中力偶 M₀ (顺时针为正)</span>
              <span className="lab-slider__val">
                {M0 >= 0 ? '+' : ''}
                {fmt(M0, 0)} kN·m
              </span>
            </div>
            <input
              type="range"
              min={-30}
              max={30}
              step={2}
              value={M0}
              onChange={(e) => setM0(Number(e.target.value))}
            />
          </label>

          <div
            style={{
              gridColumn: '1 / -1',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '8px',
              alignItems: 'center',
            }}
          >
            <button
              type="button"
              className={sketchMode ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
              onClick={() => {
                setSketchMode((prev) => {
                  const next = !prev;
                  if (next) {
                    setShowExactOverlay(false);
                  }
                  return next;
                });
              }}
            >
              {sketchMode ? '退出手绘模式' : '先手绘再对比'}
            </button>

            {sketchMode && (
              <>
                <button
                  type="button"
                  className={showExactOverlay ? 'btn btn--accent-outline btn--xs' : 'btn btn--primary btn--xs'}
                  onClick={() => setShowExactOverlay((v) => !v)}
                >
                  {showExactOverlay ? '隐藏标准弯矩图' : '叠加标准弯矩图对比'}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--xs"
                  onClick={() => {
                    setStrokes([]);
                    setShowExactOverlay(false);
                  }}
                >
                  清除手绘草图
                </button>
                <span style={{ fontSize: '12px', color: PAL.muted }}>
                  提示：可在下方 M(x) 区域分段拖动描绘（支持提笔绘制中点突变）
                </span>
              </>
            )}
          </div>
        </>
      }
    >
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        role="img"
        aria-label="简支梁受力图、剪力图与弯矩图三联视图"
        style={{ touchAction: sketchMode ? 'none' : 'auto', cursor: sketchMode ? 'crosshair' : 'default' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <defs>
          <marker id="sm-arrow-blue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill={PAL.blue} />
          </marker>
          <marker id="sm-arrow-terra" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill={PAL.terra} />
          </marker>
          <marker id="sm-arrow-green" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill={PAL.green} />
          </marker>
        </defs>

        <rect x={0} y={0} width={W} height={H} fill={PAL.paper} />

        {/* Vertical alignment guides */}
        <line x1={x0} y1={24} x2={x0} y2={yMBot + 6} stroke={PAL.grid} strokeDasharray="3 3" />
        <line x1={x1} y1={24} x2={x1} y2={yMBot + 6} stroke={PAL.grid} strokeDasharray="3 3" />
        <line x1={mapX(xm)} y1={24} x2={mapX(xm)} y2={yMBot + 6} stroke={PAL.grid} strokeDasharray="4 3" />
        {P > 0 && (
          <line x1={mapX(a)} y1={24} x2={mapX(a)} y2={yMBot + 6} stroke={PAL.grid} strokeDasharray="3 3" />
        )}

        {/* Zero-shear vertical guide linking Fs=0 straight to M(x) */}
        {beamData.xZeroShear !== null && showExactCurve && (
          <line
            x1={mapX(beamData.xZeroShear)}
            y1={yFsZero - fsAmp - 6}
            x2={mapX(beamData.xZeroShear)}
            y2={yMBot}
            stroke={PAL.green}
            strokeWidth={1.3}
            strokeDasharray="4 3"
          />
        )}

        {/* ================= PANEL 1: BEAM FBD ================= */}
        <text x={14} y={24} fontSize={12} fontWeight={700} fill={PAL.ink}>
          ① 受力图 FBD
        </text>
        <text x={590} y={24} fontSize={11} textAnchor="end" fill={PAL.muted}>
          L = 6.0 m
        </text>

        {/* Uniform distributed load q */}
        {q > 0 && (
          <g>
            <line x1={x0} y1={42} x2={x1} y2={42} stroke={PAL.blue} strokeWidth={1.5} />
            {Array.from({ length: 13 }).map((_, idx) => {
              const ux = x0 + (spanPx * idx) / 12;
              return (
                <line
                  key={idx}
                  x1={ux}
                  y1={42}
                  x2={ux}
                  y2={yBeam - 6}
                  stroke={PAL.blue}
                  strokeWidth={1.2}
                  markerEnd="url(#sm-arrow-blue)"
                />
              );
            })}
            <text x={x1 - 4} y={37} fontSize={11} fontWeight={600} textAnchor="end" fill={PAL.blue}>
              q = {fmt(q, 1)} kN/m
            </text>
          </g>
        )}

        {/* Beam bar */}
        <rect x={x0} y={yBeam - 4} width={spanPx} height={8} rx={2} fill={PAL.ink} />

        {/* Pin support at A */}
        <polygon points={`${x0},${yBeam + 4} ${x0 - 9},${yBeam + 18} ${x0 + 9},${yBeam + 18}`} fill="none" stroke={PAL.ink} strokeWidth={1.6} />
        <line x1={x0 - 13} y1={yBeam + 18} x2={x0 + 13} y2={yBeam + 18} stroke={PAL.ink} strokeWidth={1.6} />
        <text x={x0 - 14} y={yBeam + 14} fontSize={11} fontWeight={700} textAnchor="end" fill={PAL.ink}>
          A
        </text>

        {/* Roller support at B */}
        <polygon points={`${x1},${yBeam + 4} ${x1 - 9},${yBeam + 16} ${x1 + 9},${yBeam + 16}`} fill="none" stroke={PAL.ink} strokeWidth={1.6} />
        <circle cx={x1 - 5} cy={yBeam + 19} r={2.5} fill="none" stroke={PAL.ink} strokeWidth={1.4} />
        <circle cx={x1 + 5} cy={yBeam + 19} r={2.5} fill="none" stroke={PAL.ink} strokeWidth={1.4} />
        <line x1={x1 - 13} y1={yBeam + 22} x2={x1 + 13} y2={yBeam + 22} stroke={PAL.ink} strokeWidth={1.6} />
        <text x={x1 + 14} y={yBeam + 14} fontSize={11} fontWeight={700} fill={PAL.ink}>
          B
        </text>

        {/* Reaction arrows */}
        <line
          x1={x0}
          y1={RA >= 0 ? yBeam + 42 : yBeam + 22}
          x2={x0}
          y2={RA >= 0 ? yBeam + 23 : yBeam + 42}
          stroke={PAL.green}
          strokeWidth={2}
          markerEnd="url(#sm-arrow-green)"
        />
        <text x={x0 + 16} y={yBeam + 37} fontSize={11} fontWeight={600} fill={PAL.green}>
          R_A={fmt(RA)}kN
        </text>

        <line
          x1={x1}
          y1={RB >= 0 ? yBeam + 42 : yBeam + 22}
          x2={x1}
          y2={RB >= 0 ? yBeam + 23 : yBeam + 42}
          stroke={PAL.green}
          strokeWidth={2}
          markerEnd="url(#sm-arrow-green)"
        />
        <text x={x1 - 16} y={yBeam + 37} fontSize={11} fontWeight={600} textAnchor="end" fill={PAL.green}>
          R_B={fmt(RB)}kN
        </text>

        {/* Point load P at x=a */}
        {P > 0 && (
          <g>
            <line
              x1={mapX(a)}
              y1={24}
              x2={mapX(a)}
              y2={yBeam - 7}
              stroke={PAL.terra}
              strokeWidth={2.4}
              markerEnd="url(#sm-arrow-terra)"
            />
            <text x={mapX(a)} y={19} fontSize={11} fontWeight={700} textAnchor="middle" fill={PAL.terra}>
              P={fmt(P, 0)}kN (a={fmt(a, 1)}m)
            </text>
          </g>
        )}

        {/* Concentrated couple M0 at L/2 */}
        {Math.abs(M0) > 0 && (
          <g>
            <circle cx={mapX(xm)} cy={yBeam} r={4} fill={PAL.terra} />
            {M0 > 0 ? (
              <path
                d={`M ${mapX(xm) - 16} ${yBeam - 14} A 18 18 0 0 1 ${mapX(xm) + 16} ${yBeam - 14}`}
                fill="none"
                stroke={PAL.terra}
                strokeWidth={2.2}
                markerEnd="url(#sm-arrow-terra)"
              />
            ) : (
              <path
                d={`M ${mapX(xm) + 16} ${yBeam - 14} A 18 18 0 0 0 ${mapX(xm) - 16} ${yBeam - 14}`}
                fill="none"
                stroke={PAL.terra}
                strokeWidth={2.2}
                markerEnd="url(#sm-arrow-terra)"
              />
            )}
            <text x={mapX(xm)} y={yBeam + 22} fontSize={11} fontWeight={700} textAnchor="middle" fill={PAL.terra}>
              M₀={M0 > 0 ? '+' : ''}
              {fmt(M0, 0)}kN·m
            </text>
          </g>
        )}

        {/* ================= PANEL 2: SHEAR FORCE F_S(x) ================= */}
        <line x1={12} y1={122} x2={W - 12} y2={122} stroke={PAL.grid} />
        <text x={14} y={138} fontSize={12} fontWeight={700} fill={PAL.blue}>
          ② 剪力图 F_S(x)
        </text>
        <text x={14} y={152} fontSize={10} fill={PAL.muted}>
          (kN)
        </text>

        <line x1={x0} y1={yFsZero} x2={x1} y2={yFsZero} stroke={PAL.ink} strokeWidth={1.1} />
        <text x={x0 - 8} y={yFsZero + 4} fontSize={10} textAnchor="end" fill={PAL.muted}>
          0
        </text>

        <path d={shearFillPath} fill={PAL.tintBlue} />
        <polyline points={shearPoly} fill="none" stroke={PAL.blue} strokeWidth={2.2} />

        {/* End values for Fs */}
        <circle cx={x0} cy={mapFsY(RA)} r={3} fill={PAL.blue} />
        <text x={x0 - 6} y={mapFsY(RA) - 5} fontSize={10} fontWeight={600} textAnchor="end" fill={PAL.blue}>
          {fmt(RA)}
        </text>
        <circle cx={x1} cy={mapFsY(-RB)} r={3} fill={PAL.blue} />
        <text x={x1 + 6} y={mapFsY(-RB) + 4} fontSize={10} fontWeight={600} fill={PAL.blue}>
          {fmt(-RB)}
        </text>

        {/* Zero-shear marker */}
        {beamData.xZeroShear !== null && (
          <g>
            <circle cx={mapX(beamData.xZeroShear)} cy={yFsZero} r={4.5} fill={PAL.green} stroke={PAL.paper} strokeWidth={1.4} />
            <text
              x={mapX(beamData.xZeroShear) + (beamData.xZeroShear > 4.5 ? -8 : 8)}
              y={yFsZero - 8}
              fontSize={10}
              fontWeight={700}
              textAnchor={beamData.xZeroShear > 4.5 ? 'end' : 'start'}
              fill={PAL.green}
            >
              F_S=0 (x={fmt(beamData.xZeroShear, 2)}m)
            </text>
          </g>
        )}

        {/* ================= PANEL 3: BENDING MOMENT M(x) ================= */}
        <line x1={12} y1={246} x2={W - 12} y2={246} stroke={PAL.grid} />
        <text x={14} y={262} fontSize={12} fontWeight={700} fill={PAL.terra}>
          ③ 弯矩图 M(x)
        </text>
        <text x={14} y={276} fontSize={10} fill={PAL.muted}>
          (kN·m, 上为正)
        </text>

        {/* Sketch box background when sketchMode active */}
        <rect
          x={x0}
          y={yMTop}
          width={spanPx}
          height={yMBot - yMTop}
          fill={sketchMode ? 'rgba(38, 92, 143, 0.04)' : 'transparent'}
          stroke={sketchMode ? PAL.blue : 'transparent'}
          strokeDasharray={sketchMode ? '5 4' : undefined}
          rx={4}
        />

        <line x1={x0} y1={yMZero} x2={x1} y2={yMZero} stroke={PAL.ink} strokeWidth={1.1} />
        <text x={x0 - 8} y={yMZero + 4} fontSize={10} textAnchor="end" fill={PAL.muted}>
          0
        </text>

        {/* Exact M(x) curve (hidden during Sketch First until Compare clicked) */}
        {showExactCurve && (
          <g>
            <path d={momentFillPath} fill={PAL.tintTerra} />
            <polyline points={momentPoly} fill="none" stroke={PAL.terra} strokeWidth={2.4} />

            {/* Annotate jump ΔM = M0 at x = L/2 */}
            {Math.abs(M0) > 0 && (
              <g>
                <circle cx={mapX(xm)} cy={mapMY(beamData.mJumpLeft)} r={3.5} fill={PAL.paper} stroke={PAL.terra} strokeWidth={1.8} />
                <circle cx={mapX(xm)} cy={mapMY(beamData.mJumpRight)} r={3.5} fill={PAL.terra} />
                <line
                  x1={mapX(xm) + 10}
                  y1={mapMY(beamData.mJumpLeft)}
                  x2={mapX(xm) + 10}
                  y2={mapMY(beamData.mJumpRight)}
                  stroke={PAL.terra}
                  strokeWidth={1.5}
                />
                <text
                  x={mapX(xm) + 15}
                  y={(mapMY(beamData.mJumpLeft) + mapMY(beamData.mJumpRight)) / 2 + 4}
                  fontSize={10.5}
                  fontWeight={700}
                  fill={PAL.terra}
                >
                  ΔM={M0 > 0 ? '+' : ''}
                  {fmt(M0, 0)}
                </text>
              </g>
            )}

            {/* Annotate zero-shear extremum on M(x) */}
            {beamData.xZeroShear !== null && beamData.mAtZeroShear !== null && (
              <g>
                <circle
                  cx={mapX(beamData.xZeroShear)}
                  cy={mapMY(beamData.mAtZeroShear)}
                  r={4.5}
                  fill={PAL.green}
                  stroke={PAL.paper}
                  strokeWidth={1.4}
                />
                <text
                  x={mapX(beamData.xZeroShear) + (beamData.xZeroShear > 4.2 ? -8 : 8)}
                  y={mapMY(beamData.mAtZeroShear) + (beamData.mAtZeroShear >= 0 ? -8 : 14)}
                  fontSize={10.5}
                  fontWeight={700}
                  textAnchor={beamData.xZeroShear > 4.2 ? 'end' : 'start'}
                  fill={PAL.green}
                >
                  极值 M={fmt(beamData.mAtZeroShear)}
                </text>
              </g>
            )}
          </g>
        )}

        {/* Prompt hint inside M(x) panel while hidden */}
        {!showExactCurve && strokes.length === 0 && (
          <text
            x={(x0 + x1) / 2}
            y={yMZero - 14}
            fontSize={12}
            fontWeight={600}
            textAnchor="middle"
            fill={PAL.blue}
            style={{ pointerEvents: 'none' }}
          >
            在此按住鼠标/手指手绘你预判的弯矩图 M(x)（注意在 x=3m 处跃变）
          </text>
        )}

        {/* User sketched strokes */}
        {strokes.map((stroke, idx) =>
          stroke.length >= 2 ? (
            <polyline
              key={idx}
              points={stroke.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ')}
              fill="none"
              stroke={PAL.blue}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={showExactOverlay ? '6 3' : undefined}
            />
          ) : null
        )}

        {/* Legend pill when comparing */}
        {sketchMode && showExactOverlay && (
          <g>
            <rect x={x1 - 188} y={yMTop + 4} width={184} height={22} rx={3} fill={PAL.paper} stroke={PAL.grid} />
            <text x={x1 - 96} y={yMTop + 19} fontSize={10.5} fontWeight={700} textAnchor="middle" fill={PAL.ink}>
              蓝虚线:你的手绘 · 红实线:解析解
              {sketchScore !== null ? ` (${sketchScore}%)` : ''}
            </text>
          </g>
        )}

        {/* Bottom axis ticks */}
        {[0, 1.5, 3, 4.5, 6].map((xv) => (
          <text key={xv} x={mapX(xv)} y={H - 6} fontSize={10} textAnchor="middle" fill={PAL.muted}>
            {xv === 3 ? '3m (L/2)' : `${xv}m`}
          </text>
        ))}
      </svg>
    </LabShell>
  );
}

/* ============================================================================
 * 2. zpy-torsion-deflection: 圆轴扭转切应力 & 超静定梁变形协调实验室
 * ============================================================================ */

function TorsionDeflectionLab({ onJumpToExam }: LabWidgetProps) {
  const [mode, setMode] = useState<'torsion' | 'indeterminate'>('torsion');

  // Torsion parameters (D = 100 mm outer diameter)
  const D = 100; // mm
  const [alpha, setAlpha] = useState(0.7);
  const [torque, setTorque] = useState(6); // kN·m

  // Indeterminate propped cantilever parameters
  const [qLoad, setQLoad] = useState(10); // kN/m
  const [spanL, setSpanL] = useState(4); // m
  const [showSuperposition, setShowSuperposition] = useState(true);

  const handleReset = () => {
    setAlpha(0.7);
    setTorque(6);
    setQLoad(10);
    setSpanL(4);
    setShowSuperposition(true);
  };

  // Torsion exact formulas
  const Ip0 = (Math.PI * Math.pow(D, 4)) / 32; // mm^4
  const Wp0 = (Math.PI * Math.pow(D, 3)) / 16; // mm^3
  const retainRatio = 1 - Math.pow(alpha, 4);
  const weightSaveRatio = alpha * alpha;
  const Wp = Wp0 * retainRatio;
  const tauSolidMax = (torque * 1e6) / Wp0; // MPa
  const tauHollowMax = (torque * 1e6) / Wp; // MPa
  const tauHollowInner = alpha * tauHollowMax; // MPa

  // Propped cantilever exact formulas (EI reference = 2000 kN·m^2 for physical mm display)
  const EI = 2000;
  const RB = (3 / 8) * qLoad * spanL;
  const RA = (5 / 8) * qLoad * spanL;
  const MA = (1 / 8) * qLoad * spanL * spanL;
  const deltaBqMm = ((qLoad * Math.pow(spanL, 4)) / (8 * EI)) * 1000; // mm downward
  const deltaBRMm = -((RB * Math.pow(spanL, 3)) / (3 * EI)) * 1000; // mm upward
  const xWmaxRatio = (15 - Math.sqrt(33)) / 16; // ≈ 0.57846
  const xWmax = xWmaxRatio * spanL;
  const wMaxMm =
    ((qLoad * xWmax * xWmax * (spanL - xWmax) * (3 * spanL - 2 * xWmax)) / (48 * EI)) * 1000;

  const W = 640;
  const H = 310;

  // Build torsion efficiency curve paths (right half of torsion SVG)
  const torsionChart = useMemo(() => {
    const cx0 = 376;
    const cx1 = 612;
    const cyTop = 52;
    const cyBot = 258;
    const mapAX = (aVal: number) => cx0 + (aVal / 0.95) * (cx1 - cx0);
    const mapPY = (pct: number) => cyBot - pct * (cyBot - cyTop);

    const keepPts: string[] = [];
    const massPts: string[] = [];
    for (let i = 0; i <= 50; i += 1) {
      const aVal = (0.95 * i) / 50;
      keepPts.push(`${mapAX(aVal).toFixed(1)},${mapPY(1 - Math.pow(aVal, 4)).toFixed(1)}`);
      massPts.push(`${mapAX(aVal).toFixed(1)},${mapPY(1 - aVal * aVal).toFixed(1)}`);
    }
    return { cx0, cx1, cyTop, cyBot, mapAX, mapPY, keepPts: keepPts.join(' '), massPts: massPts.join(' ') };
  }, []);

  // Build propped cantilever deflection curves
  const beamCurves = useMemo(() => {
    const bx0 = 70;
    const bx1 = 580;
    const byZero = 175;
    const bSpan = bx1 - bx0;

    const wqPts: string[] = [];
    const wRPts: string[] = [];
    const wNetPts: string[] = [];

    // Scale so curves look crisp whether superposition is ON or OFF
    const scalePxPerMm = showSuperposition
      ? 92 / Math.max(deltaBqMm, 1e-3)
      : 78 / Math.max(wMaxMm, 1e-3);

    const N = 80;
    for (let i = 0; i <= N; i += 1) {
      const s = i / N;
      const x = s * spanL;
      const px = bx0 + s * bSpan;

      const wq = ((qLoad * x * x * (6 * spanL * spanL - 4 * spanL * x + x * x)) / (24 * EI)) * 1000;
      const wR = -((RB * x * x * (3 * spanL - x)) / (6 * EI)) * 1000;
      const wNet = wq + wR;

      wqPts.push(`${px.toFixed(1)},${(byZero + wq * scalePxPerMm).toFixed(1)}`);
      wRPts.push(`${px.toFixed(1)},${(byZero + wR * scalePxPerMm).toFixed(1)}`);
      wNetPts.push(`${px.toFixed(1)},${(byZero + wNet * scalePxPerMm).toFixed(1)}`);
    }

    return {
      bx0,
      bx1,
      byZero,
      bSpan,
      scalePxPerMm,
      wqPts: wqPts.join(' '),
      wRPts: wRPts.join(' '),
      wNetPts: wNetPts.join(' '),
      pxWmax: bx0 + xWmaxRatio * bSpan,
      pyWmax: byZero + wMaxMm * scalePxPerMm,
      pxInflect: bx0 + 0.25 * bSpan,
    };
  }, [qLoad, spanL, RB, deltaBqMm, wMaxMm, showSuperposition, xWmaxRatio]);

  const stateSummary =
    mode === 'torsion'
      ? `空心圆轴 α=d/D=${fmt(alpha, 2)} | 截面积减轻 ${fmt(weightSaveRatio * 100, 1)}% | 抗扭模量保留 ${fmt(retainRatio * 100, 1)}% | τ_max=${fmt(tauHollowMax, 1)}MPa (实心 ${fmt(tauSolidMax, 1)}MPa)`
      : `超静定梁 q=${fmt(qLoad, 0)}kN/m, L=${fmt(spanL, 1)}m | R_B=(3/8)qL=${fmt(RB, 2)}kN, R_A=${fmt(RA, 2)}kN, M_A=${fmt(MA, 2)}kN·m | δ_Bq=${fmt(deltaBqMm, 2)}mm 与 δ_BR 恰好抵消`;

  const equations =
    mode === 'torsion'
      ? [
          `$\\tau(r) = \\frac{T r}{I_p},\\quad I_p = I_{p0}(1-\\alpha^4) = ${fmt(retainRatio * 100, 1)}\\%\\,I_{p0}$`,
          `$\\text{减重比}\\;\\alpha^2 = ${fmt(weightSaveRatio * 100, 1)}\\%,\\quad \\tau_{\\max} = ${fmt(tauHollowMax, 1)}\\,\\text{MPa}\\;(\\text{实心}\\;${fmt(tauSolidMax, 1)}\\,\\text{MPa})$`,
          `$\\text{内壁切应力}\\;\\tau_{\\min} = \\alpha\\tau_{\\max} = ${fmt(tauHollowInner, 1)}\\,\\text{MPa}$`,
        ]
      : [
          `$\\delta_{B,q} + \\delta_{B,R} = \\frac{qL^4}{8EI} - \\frac{R_B L^3}{3EI} = 0 \\implies R_B = \\frac{3}{8}qL = ${fmt(RB, 2)}\\,\\text{kN}$`,
          `$R_A = \\frac{5}{8}qL = ${fmt(RA, 2)}\\,\\text{kN},\\quad M_A = \\frac{1}{8}qL^2 = ${fmt(MA, 2)}\\,\\text{kN}\\cdot\\text{m}$`,
          `$w(x) = \\frac{q x^2(L-x)(3L-2x)}{48EI},\\quad w_{\\max} \\approx ${fmt(wMaxMm, 2)}\\,\\text{mm}\\;(x = 0.578L)$`,
        ];

  const cxShaft = 116;
  const cyShaft = 162;
  const rOuterPx = 76;
  const rInnerPx = alpha * rOuterPx;
  const tauScalePx = 112 / Math.max(tauHollowMax, 40);

  return (
    <LabShell
      labId="zpy-torsion-deflection"
      title="圆轴扭转切应力与超静定梁变形协调实验室"
      subtitle="在「空心圆轴扭转效率」与「一端固支一端铰支超静定梁叠加法」之间自由切换，打通截面效率与变形协调核心规律。"
      moduleTag="模块 4 · 扭转与超静定梁"
      examProblemId="zpy-w-14-mm"
      onJumpToExam={onJumpToExam}
      onReset={handleReset}
      prediction={{
        question:
          '将外径为 $D$ 的实心圆轴沿轴心掏空至内径 $d = 0.7D$（外径不变），自重减轻了 $49\\%$，其抗扭截面模量 $W_p$（最大承载扭矩）大约还保留多少？',
        options: [
          '与面积同步减少 $49\\%$，仅保留 $51\\%$',
          '几乎不受影响，保留 $95\\%$ 以上',
          '按 $1-\\alpha^4$ 变化，仍保留约 $76\\%$',
          '按 $(1-\\alpha)^2$ 骤降，仅剩约 $9\\%$',
        ],
        correctIndex: 2,
        explanation:
          '扭转切应力 $\\tau(r)=Tr/I_p$ 沿半径线性增大，圆心材料受力极小。掏空 $d=0.7D$ 虽减重 $\\alpha^2=49\\%$，但 $I_p$ 与 $W_p$ 均保留 $1-0.7^4 \\approx 76\\%$；而在超静定梁中，多余支反力 $R_B=\\frac{3}{8}qL$ 完全由变形协调 $\\delta_{B,q}+\\delta_{B,R}=0$ 唯一锁定。',
      }}
      experimentPrompt="先在扭转模式拖动 $\alpha=d/D$ 至 $0.7\sim 0.8$ 感受「减重多、丢强度少」；再切换到超静定梁模式，开关「叠加分解」观察 $\delta_{B,q}$ 与 $\delta_{B,R}$ 在 $B$ 点如何精准归零。"
      stateSummary={stateSummary}
      equations={equations}
      controls={
        <>
          <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              className={mode === 'torsion' ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
              onClick={() => setMode('torsion')}
            >
              模式 A：圆轴扭转切应力 (α = d/D)
            </button>
            <button
              type="button"
              className={mode === 'indeterminate' ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
              onClick={() => setMode('indeterminate')}
            >
              模式 B：超静定梁变形协调 (R_B = 3qL/8)
            </button>
            {mode === 'indeterminate' && (
              <button
                type="button"
                className={showSuperposition ? 'btn btn--accent-outline btn--xs' : 'btn btn--ghost btn--xs'}
                onClick={() => setShowSuperposition((v) => !v)}
              >
                {showSuperposition ? '叠加分解：开启' : '叠加分解：关闭（放大净挠度）'}
              </button>
            )}
          </div>

          {mode === 'torsion' ? (
            <>
              <label className="lab-slider">
                <div className="lab-slider__top">
                  <span>内外径比 α = d / D</span>
                  <span className="lab-slider__val">
                    {fmt(alpha, 2)} ({alpha === 0 ? '实心轴' : '空心轴'})
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.9}
                  step={0.02}
                  value={alpha}
                  onChange={(e) => setAlpha(Number(e.target.value))}
                />
              </label>

              <label className="lab-slider">
                <div className="lab-slider__top">
                  <span>外加扭矩 T (D = 100 mm)</span>
                  <span className="lab-slider__val">{fmt(torque, 1)} kN·m</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={12}
                  step={0.5}
                  value={torque}
                  onChange={(e) => setTorque(Number(e.target.value))}
                />
              </label>
            </>
          ) : (
            <>
              <label className="lab-slider">
                <div className="lab-slider__top">
                  <span>均布载荷 q</span>
                  <span className="lab-slider__val">{fmt(qLoad, 0)} kN/m</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={20}
                  step={1}
                  value={qLoad}
                  onChange={(e) => setQLoad(Number(e.target.value))}
                />
              </label>

              <label className="lab-slider">
                <div className="lab-slider__top">
                  <span>梁跨度 L (参考 EI = 2000 kN·m²)</span>
                  <span className="lab-slider__val">{fmt(spanL, 1)} m</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={7}
                  step={0.5}
                  value={spanL}
                  onChange={(e) => setSpanL(Number(e.target.value))}
                />
              </label>
            </>
          )}
        </>
      }
    >
      {mode === 'torsion' ? (
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="圆轴扭转切应力分布与空心减重效率曲线">
          <defs>
            <marker id="td-arrow-terra" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
              <path d="M 0 1 L 9 5 L 0 9 z" fill={PAL.terra} />
            </marker>
          </defs>
          <rect x={0} y={0} width={W} height={H} fill={PAL.paper} />

          {/* Left Panel: Cross section + Linear tau(r) profile */}
          <text x={18} y={24} fontSize={12} fontWeight={700} fill={PAL.ink}>
            截面与切应力分布 τ(r) = T·r / I_p
          </text>
          <text x={18} y={40} fontSize={10.5} fill={PAL.muted}>
            蓝虚线: 同外径实心轴 · 红实区: 当前空心轴 (I_p0 = {fmt(Ip0 / 1e6, 2)}×10⁶ mm⁴)
          </text>

          {/* Outer circle */}
          <circle cx={cxShaft} cy={cyShaft} r={rOuterPx} fill={PAL.tintBlue} stroke={PAL.ink} strokeWidth={2} />
          {/* Inner hollow cutout */}
          {alpha > 0 && (
            <circle cx={cxShaft} cy={cyShaft} r={rInnerPx} fill={PAL.paper} stroke={PAL.ink} strokeWidth={1.6} strokeDasharray="4 2" />
          )}

          {/* Radial axis upward */}
          <line x1={cxShaft} y1={cyShaft} x2={cxShaft} y2={cyShaft - rOuterPx - 14} stroke={PAL.ink} strokeWidth={1.2} />
          <line x1={cxShaft - rOuterPx - 8} y1={cyShaft} x2={cxShaft + rOuterPx + 14} y2={cyShaft} stroke={PAL.grid} strokeDasharray="3 3" />

          {/* Linear tau(r) diagram plotted horizontally to the right of the vertical radius */}
          {(() => {
            const xAxis = cxShaft + rOuterPx + 22;
            const yCenter = cyShaft;
            const yOuter = cyShaft - rOuterPx;
            const yInner = cyShaft - rInnerPx;
            const wSolid = tauSolidMax * tauScalePx;
            const wHollowOuter = tauHollowMax * tauScalePx;
            const wHollowInner = tauHollowInner * tauScalePx;

            return (
              <g>
                {/* Reference vertical baseline for stress profile */}
                <line x1={xAxis} y1={yCenter} x2={xAxis} y2={yOuter - 10} stroke={PAL.ink} strokeWidth={1.3} />
                <line x1={xAxis} y1={yCenter} x2={xAxis + 124} y2={yCenter} stroke={PAL.grid} />
                <line x1={cxShaft} y1={yOuter} x2={xAxis} y2={yOuter} stroke={PAL.grid} strokeDasharray="3 3" />
                {alpha > 0 && <line x1={cxShaft} y1={yInner} x2={xAxis} y2={yInner} stroke={PAL.grid} strokeDasharray="3 3" />}

                {/* Solid reference triangle (dashed blue) */}
                <polygon
                  points={`${xAxis},${yCenter} ${xAxis},${yOuter} ${xAxis + wSolid},${yOuter}`}
                  fill="none"
                  stroke={PAL.blue}
                  strokeWidth={1.6}
                  strokeDasharray="4 3"
                />

                {/* Hollow (or solid when alpha=0) trapezoid */}
                <polygon
                  points={`${xAxis},${yInner} ${xAxis + wHollowInner},${yInner} ${xAxis + wHollowOuter},${yOuter} ${xAxis},${yOuter}`}
                  fill={PAL.tintTerra}
                  stroke={PAL.terra}
                  strokeWidth={2}
                />

                {/* Shear arrows inside active wall */}
                {[0.25, 0.55, 0.85, 1].map((frac, idx) => {
                  const yPos = yInner + (yOuter - yInner) * frac;
                  const rFrac = alpha + (1 - alpha) * frac;
                  const len = rFrac * wHollowOuter;
                  if (len < 6) return null;
                  return (
                    <line
                      key={idx}
                      x1={xAxis + 1}
                      y1={yPos}
                      x2={xAxis + len - 2}
                      y2={yPos}
                      stroke={PAL.terra}
                      strokeWidth={1.3}
                      markerEnd="url(#td-arrow-terra)"
                    />
                  );
                })}

                <text x={xAxis + wHollowOuter} y={yOuter - 7} fontSize={10.5} fontWeight={700} textAnchor="middle" fill={PAL.terra}>
                  τ_max={fmt(tauHollowMax, 1)}
                </text>
                {alpha > 0.1 && (
                  <text x={xAxis + wHollowInner + 6} y={yInner + 4} fontSize={9.5} fill={PAL.terra}>
                    τ_min={fmt(tauHollowInner, 1)}
                  </text>
                )}
                <text x={xAxis + wSolid} y={yCenter + 14} fontSize={9.5} textAnchor="middle" fill={PAL.blue}>
                  实心:{fmt(tauSolidMax, 1)}MPa
                </text>
              </g>
            );
          })()}

          {/* Diameter callouts */}
          <text x={cxShaft} y={cyShaft + rOuterPx + 22} fontSize={11} fontWeight={600} textAnchor="middle" fill={PAL.ink}>
            外径 D = 100 mm · 内径 d = {fmt(alpha * D, 0)} mm
          </text>

          {/* Divider */}
          <line x1={346} y1={18} x2={346} y2={H - 18} stroke={PAL.grid} />

          {/* Right Panel: Weight vs Strength Retention Chart */}
          <text x={364} y={24} fontSize={12} fontWeight={700} fill={PAL.ink}>
            空心化效率：留重 (1−α²) vs 留强 (1−α⁴)
          </text>

          {/* Grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((p) => (
            <g key={p}>
              <line
                x1={torsionChart.cx0}
                y1={torsionChart.mapPY(p)}
                x2={torsionChart.cx1}
                y2={torsionChart.mapPY(p)}
                stroke={PAL.grid}
                strokeDasharray={p === 0 ? undefined : '3 3'}
              />
              <text x={torsionChart.cx0 - 6} y={torsionChart.mapPY(p) + 4} fontSize={9.5} textAnchor="end" fill={PAL.muted}>
                {Math.round(p * 100)}%
              </text>
            </g>
          ))}
          <line x1={torsionChart.cx0} y1={torsionChart.cyTop} x2={torsionChart.cx0} y2={torsionChart.cyBot} stroke={PAL.ink} strokeWidth={1.2} />
          <line x1={torsionChart.cx0} y1={torsionChart.cyBot} x2={torsionChart.cx1} y2={torsionChart.cyBot} stroke={PAL.ink} strokeWidth={1.2} />

          {/* Curves */}
          <polyline points={torsionChart.keepPts} fill="none" stroke={PAL.green} strokeWidth={2.4} />
          <polyline points={torsionChart.massPts} fill="none" stroke={PAL.blue} strokeWidth={2} strokeDasharray="6 3" />

          {/* Crosshair at current alpha */}
          <line
            x1={torsionChart.mapAX(alpha)}
            y1={torsionChart.cyTop}
            x2={torsionChart.mapAX(alpha)}
            y2={torsionChart.cyBot}
            stroke={PAL.terra}
            strokeDasharray="3 3"
          />
          {/* Efficiency gain bracket */}
          <line
            x1={torsionChart.mapAX(alpha)}
            y1={torsionChart.mapPY(retainRatio)}
            x2={torsionChart.mapAX(alpha)}
            y2={torsionChart.mapPY(1 - weightSaveRatio)}
            stroke={PAL.terra}
            strokeWidth={3}
          />
          <circle cx={torsionChart.mapAX(alpha)} cy={torsionChart.mapPY(retainRatio)} r={4.5} fill={PAL.green} stroke={PAL.paper} strokeWidth={1.4} />
          <circle cx={torsionChart.mapAX(alpha)} cy={torsionChart.mapPY(1 - weightSaveRatio)} r={4.5} fill={PAL.blue} stroke={PAL.paper} strokeWidth={1.4} />

          {/* Labels */}
          <text x={torsionChart.cx1} y={torsionChart.cyTop + 12} fontSize={10.5} fontWeight={700} textAnchor="end" fill={PAL.green}>
            抗扭保留 1−α⁴ = {fmt(retainRatio * 100, 1)}%
          </text>
          <text x={torsionChart.cx1} y={torsionChart.cyTop + 28} fontSize={10.5} fontWeight={600} textAnchor="end" fill={PAL.blue}>
            截面积留存 1−α² = {fmt((1 - weightSaveRatio) * 100, 1)}%
          </text>
          <text x={torsionChart.cx1} y={torsionChart.cyTop + 44} fontSize={10.5} fontWeight={700} textAnchor="end" fill={PAL.terra}>
            效率红利 = +{fmt((weightSaveRatio - Math.pow(alpha, 4)) * 100, 1)}%
          </text>

          {[0, 0.3, 0.6, 0.9].map((av) => (
            <text key={av} x={torsionChart.mapAX(av)} y={torsionChart.cyBot + 16} fontSize={10} textAnchor="middle" fill={PAL.muted}>
              α={av}
            </text>
          ))}
        </svg>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="一次超静定梁叠加法求解多余支反力与挠曲线">
          <defs>
            <marker id="td-arr-b" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 9 5 L 0 9 z" fill={PAL.blue} />
            </marker>
            <marker id="td-arr-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 9 5 L 0 9 z" fill={PAL.green} />
            </marker>
            <marker id="td-arr-t" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
              <path d="M 0 1 L 9 5 L 0 9 z" fill={PAL.terra} />
            </marker>
          </defs>
          <rect x={0} y={0} width={W} height={H} fill={PAL.paper} />

          <text x={18} y={24} fontSize={12} fontWeight={700} fill={PAL.ink}>
            一端固支一端铰支超静定梁（Propped Cantilever）
          </text>
          <text x={622} y={24} fontSize={11} fontWeight={600} textAnchor="end" fill={PAL.green}>
            R_B = (3/8)qL = {fmt(RB, 2)} kN
          </text>

          {/* Top physical beam FBD */}
          {/* Fixed wall at A */}
          <rect x={beamCurves.bx0 - 14} y={40} width={14} height={58} fill={PAL.tintMuted} stroke={PAL.ink} strokeWidth={1.4} />
          {[46, 56, 66, 76, 86].map((hy) => (
            <line key={hy} x1={beamCurves.bx0 - 14} y1={hy + 6} x2={beamCurves.bx0} y2={hy} stroke={PAL.muted} strokeWidth={1} />
          ))}

          {/* Uniform load q */}
          <line x1={beamCurves.bx0} y1={44} x2={beamCurves.bx1} y2={44} stroke={PAL.blue} strokeWidth={1.5} />
          {Array.from({ length: 12 }).map((_, i) => {
            const ux = beamCurves.bx0 + (beamCurves.bSpan * i) / 11;
            return (
              <line key={i} x1={ux} y1={44} x2={ux} y2={64} stroke={PAL.blue} strokeWidth={1.2} markerEnd="url(#td-arr-b)" />
            );
          })}
          <text x={(beamCurves.bx0 + beamCurves.bx1) / 2} y={39} fontSize={11} fontWeight={600} textAnchor="middle" fill={PAL.blue}>
            均布载荷 q = {fmt(qLoad, 0)} kN/m (L = {fmt(spanL, 1)} m)
          </text>

          {/* Beam */}
          <rect x={beamCurves.bx0} y={66} width={beamCurves.bSpan} height={7} fill={PAL.ink} />

          {/* Roller at B */}
          <polygon
            points={`${beamCurves.bx1},73 ${beamCurves.bx1 - 8},85 ${beamCurves.bx1 + 8},85`}
            fill="none"
            stroke={PAL.ink}
            strokeWidth={1.6}
          />
          <line x1={beamCurves.bx1 - 12} y1={89} x2={beamCurves.bx1 + 12} y2={89} stroke={PAL.ink} strokeWidth={1.6} />

          {/* Reaction annotations */}
          <line x1={beamCurves.bx1} y1={110} x2={beamCurves.bx1} y2={92} stroke={PAL.green} strokeWidth={2.2} markerEnd="url(#td-arr-g)" />
          <text x={beamCurves.bx1 - 10} y={108} fontSize={11} fontWeight={700} textAnchor="end" fill={PAL.green}>
            多余约束力 R_B = {fmt(RB, 2)} kN
          </text>
          <text x={beamCurves.bx0 + 6} y={96} fontSize={10.5} fontWeight={600} fill={PAL.ink}>
            R_A = (5/8)qL = {fmt(RA, 2)} kN · M_A = (1/8)qL² = {fmt(MA, 2)} kN·m
          </text>

          {/* Bottom Deflection & Superposition diagram */}
          <line x1={18} y1={120} x2={W - 18} y2={120} stroke={PAL.grid} />
          <text x={18} y={137} fontSize={11.5} fontWeight={700} fill={PAL.ink}>
            {showSuperposition
              ? '叠加分解：w(x) = w_q(x) + w_R(x)（B 端位移精准抵消为 0）'
              : '放大后的精确净挠曲线 w(x)（含拐点与最大挠度）'}
          </text>

          {/* Baseline */}
          <line x1={beamCurves.bx0} y1={beamCurves.byZero} x2={beamCurves.bx1} y2={beamCurves.byZero} stroke={PAL.ink} strokeWidth={1.2} strokeDasharray="4 3" />
          <circle cx={beamCurves.bx0} cy={beamCurves.byZero} r={3.5} fill={PAL.ink} />
          <circle cx={beamCurves.bx1} cy={beamCurves.byZero} r={4} fill={PAL.green} />

          {showSuperposition && (
            <g>
              {/* w_q(x) downward blue dashed */}
              <polyline points={beamCurves.wqPts} fill="none" stroke={PAL.blue} strokeWidth={1.8} strokeDasharray="6 3" />
              {/* w_R(x) upward green dashed */}
              <polyline points={beamCurves.wRPts} fill="none" stroke={PAL.green} strokeWidth={1.8} strokeDasharray="6 3" />

              {/* Cancellation vertical arrows at B */}
              <line
                x1={beamCurves.bx1 + 8}
                y1={beamCurves.byZero}
                x2={beamCurves.bx1 + 8}
                y2={beamCurves.byZero + deltaBqMm * beamCurves.scalePxPerMm - 2}
                stroke={PAL.blue}
                strokeWidth={1.8}
                markerEnd="url(#td-arr-b)"
              />
              <text
                x={beamCurves.bx1 + 14}
                y={beamCurves.byZero + (deltaBqMm * beamCurves.scalePxPerMm) / 2 + 4}
                fontSize={10}
                fontWeight={700}
                fill={PAL.blue}
              >
                +δ_Bq
              </text>

              <line
                x1={beamCurves.bx1 + 8}
                y1={beamCurves.byZero}
                x2={beamCurves.bx1 + 8}
                y2={beamCurves.byZero + deltaBRMm * beamCurves.scalePxPerMm + 2}
                stroke={PAL.green}
                strokeWidth={1.8}
                markerEnd="url(#td-arr-g)"
              />
              <text
                x={beamCurves.bx1 + 14}
                y={beamCurves.byZero + (deltaBRMm * beamCurves.scalePxPerMm) / 2 + 4}
                fontSize={10}
                fontWeight={700}
                fill={PAL.green}
              >
                −δ_BR
              </text>

              <text x={beamCurves.bx0 + 180} y={beamCurves.byZero + 72} fontSize={10.5} fill={PAL.blue}>
                悬臂梁仅受 q：δ_Bq = qL⁴/(8EI) = {fmt(deltaBqMm, 2)} mm ↓
              </text>
              <text x={beamCurves.bx0 + 180} y={beamCurves.byZero - 42} fontSize={10.5} fill={PAL.green}>
                悬臂梁仅受 R_B：δ_BR = −R_BL³/(3EI) = {fmt(Math.abs(deltaBRMm), 2)} mm ↑
              </text>
            </g>
          )}

          {/* Resultant exact deflected curve w(x) */}
          <polyline points={beamCurves.wNetPts} fill="none" stroke={PAL.terra} strokeWidth={2.8} />

          {/* Max deflection marker */}
          <circle cx={beamCurves.pxWmax} cy={beamCurves.pyWmax} r={4.5} fill={PAL.terra} stroke={PAL.paper} strokeWidth={1.4} />
          <line
            x1={beamCurves.pxWmax}
            y1={beamCurves.byZero}
            x2={beamCurves.pxWmax}
            y2={beamCurves.pyWmax - 4}
            stroke={PAL.terra}
            strokeWidth={1.3}
            strokeDasharray="3 2"
          />
          <text
            x={beamCurves.pxWmax}
            y={beamCurves.pyWmax + 16}
            fontSize={10.5}
            fontWeight={700}
            textAnchor="middle"
            fill={PAL.terra}
          >
            w_max = {fmt(wMaxMm, 2)} mm (x = 0.578L)
          </text>

          {!showSuperposition && (
            <g>
              <line
                x1={beamCurves.pxInflect}
                y1={beamCurves.byZero - 14}
                x2={beamCurves.pxInflect}
                y2={beamCurves.byZero + 32}
                stroke={PAL.blue}
                strokeDasharray="3 3"
              />
              <text x={beamCurves.pxInflect + 6} y={beamCurves.byZero - 4} fontSize={10.5} fontWeight={600} fill={PAL.blue}>
                反弯点 M=0 (x = L/4)
              </text>
            </g>
          )}
        </svg>
      )}
    </LabShell>
  );
}

/* ============================================================================
 * 3. zpy-mohr: 2D/3D 莫尔应力圆与 Tresca / von Mises 屈服包络线实验室
 * ============================================================================ */

function MohrCircleLab({ onJumpToExam }: LabWidgetProps) {
  const [sx, setSx] = useState(90);
  const [sy, setSy] = useState(30);
  const [txy, setTxy] = useState(40);
  const [thetaDeg, setThetaDeg] = useState(0);
  const [show3D, setShow3D] = useState(false);
  const [showYield, setShowYield] = useState(false);

  const sigmaY = 160; // Reference yield stress (MPa)

  const handleReset = () => {
    setSx(90);
    setSy(30);
    setTxy(40);
    setThetaDeg(0);
    setShow3D(false);
    setShowYield(false);
  };

  const sAvg = (sx + sy) / 2;
  const halfDiff = (sx - sy) / 2;
  const R = Math.hypot(halfDiff, txy);

  // In-plane principal stresses
  const sA = sAvg + R;
  const sB = sAvg - R;

  // True 3D ordered principal stresses including sigma_z = 0
  const sorted3D = [sA, sB, 0].sort((u, v) => v - u);
  const s1 = sorted3D[0];
  const s2 = sorted3D[1];
  const s3 = sorted3D[2];

  const tauMax2D = R;
  const tauMax3D = (s1 - s3) / 2;
  const hasSameSignTrap = sA * sB > 1e-6;

  // Stress on element rotated CCW by thetaDeg
  const twoTheta = (2 * thetaDeg * Math.PI) / 180;
  const sxp = sAvg + halfDiff * Math.cos(twoTheta) + txy * Math.sin(twoTheta);
  const syp = sAvg - halfDiff * Math.cos(twoTheta) - txy * Math.sin(twoTheta);
  const txyp = -halfDiff * Math.sin(twoTheta) + txy * Math.cos(twoTheta);

  // Principal angle (CCW from x-axis to sigma_a)
  const thetaPDeg = (0.5 * Math.atan2(txy, halfDiff) * 180) / Math.PI;

  // Equivalent stresses (3rd & 4th strength theories)
  const sigmaTresca = s1 - s3;
  const sigmaMises = Math.sqrt(sA * sA - sA * sB + sB * sB);

  const W = 660;
  const H = showYield ? 540 : 300;

  // Mohr circle viewport mapping (right half of top row)
  const mLeft = 290;
  const mRight = 636;
  const mTop = 40;
  const mBot = 266;
  const maxAbsStress = Math.max(120, Math.abs(s1), Math.abs(s3), tauMax3D * 1.25) * 1.18;
  const mCenterX = (mLeft + mRight) / 2;
  const mCenterY = (mTop + mBot) / 2;
  const mScale = Math.min((mRight - mLeft) / (2 * maxAbsStress), (mBot - mTop) / (2 * maxAbsStress));

  const mapSigX = (s: number) => mCenterX + s * mScale;
  // Standard engineering Mohr convention: +tau downward so element CCW theta -> Mohr circle CCW 2*theta!
  const mapTauY = (t: number) => mCenterY + t * mScale;

  // Yield envelope polygon/polyline (bottom row when showYield is true)
  const yieldGeo = useMemo(() => {
    const ycX = 240;
    const ycY = 414;
    const yLim = Math.max(sigmaY * 1.35, Math.abs(sA) * 1.15, Math.abs(sB) * 1.15);
    const yScale = 104 / yLim;
    const mapY1 = (v: number) => ycX + v * yScale;
    const mapY2 = (v: number) => ycY - v * yScale;

    // Tresca hexagon vertices in (sA, sB)
    const trescaPts = [
      [sigmaY, 0],
      [sigmaY, sigmaY],
      [0, sigmaY],
      [-sigmaY, 0],
      [-sigmaY, -sigmaY],
      [0, -sigmaY],
    ]
      .map(([aVal, bVal]) => `${mapY1(aVal).toFixed(1)},${mapY2(bVal).toFixed(1)}`)
      .join(' ');

    // von Mises ellipse: sA = sigmaY*(cos t + sin t / sqrt(3)), sB = sigmaY*(cos t - sin t / sqrt(3))
    const misesPts: string[] = [];
    const invSqrt3 = 1 / Math.sqrt(3);
    for (let i = 0; i <= 96; i += 1) {
      const t = (2 * Math.PI * i) / 96;
      const aVal = sigmaY * (Math.cos(t) + invSqrt3 * Math.sin(t));
      const bVal = sigmaY * (Math.cos(t) - invSqrt3 * Math.sin(t));
      misesPts.push(`${mapY1(aVal).toFixed(1)},${mapY2(bVal).toFixed(1)}`);
    }

    return { ycX, ycY, mapY1, mapY2, trescaPts, misesPts: misesPts.join(' ') };
  }, [sA, sB, sigmaY]);

  const stateSummary = `主应力 σ₁=${fmt(s1)}, σ₂=${fmt(s2)}, σ₃=${fmt(s3)} MPa | τ_max(2D)=${fmt(tauMax2D)} vs τ_max(3D)=${fmt(tauMax3D)} MPa${
    hasSameSignTrap ? ' [警告：面内同号，3D最大切应力更大！]' : ''
  } | σ_Tresca=${fmt(sigmaTresca)}, σ_Mises=${fmt(sigmaMises)} MPa`;

  return (
    <LabShell
      labId="zpy-mohr"
      title="二维 / 三维莫尔应力圆与屈服包络线实验室"
      subtitle="拖动 $\sigma_x, \sigma_y, \tau_{xy}$ 与微元逆时针转角 $\theta$，联动观察微元应力变化、莫尔圆 $2\theta$ 旋转、$\sigma_3=0$ 三圆陷阱及 Tresca / von Mises 屈服准则。"
      moduleTag="模块 5 · 应力状态与强度理论"
      examProblemId="zpy-w-14-mm"
      onJumpToExam={onJumpToExam}
      onReset={handleReset}
      prediction={{
        question:
          '平面应力状态下算得面内两个主应力为 $\\sigma_a = +110\\,\\text{MPa}$、$\\sigma_b = +10\\,\\text{MPa}$（垂直面 $\\sigma_z=0$），该点真实的绝对最大切应力 $\\tau_{\\max}$ 等于多少？',
        options: [
          '$50\\,\\text{MPa}$，等于面内莫尔圆半径 $(\\sigma_a-\\sigma_b)/2$',
          '$55\\,\\text{MPa}$，必须计入 $\\sigma_3=0$ 的三维大圆 $(\\sigma_1-\\sigma_3)/2$',
          '$60\\,\\text{MPa}$，等于面内平均正应力 $(\\sigma_a+\\sigma_b)/2$',
          '$110\\,\\text{MPa}$，等于最大主应力本身',
        ],
        correctIndex: 1,
        explanation:
          '当面内两个主应力同号时，垂直于平面的 $\\sigma_z=0$ 成为最小（或最大）主应力，真实最大切应力出现在空间 $45^\\circ$ 斜面上：$\\tau_{\\max,3\\mathrm{D}} = (110-0)/2 = 55\\,\\text{MPa} > \\tau_{\\max,2\\mathrm{D}}=50\\,\\text{MPa}$！点击「显示三维三圆」即可一眼看穿。',
      }}
      experimentPrompt="拖动转角 $\theta$ 直到 $\tau_{x'y'}=0$ 找到主平面；然后开启「三维莫尔圆」观察同号主应力陷阱，并开启「屈服包络线」比较 Tresca 六边形与 von Mises 椭圆的保守程度。"
      stateSummary={stateSummary}
      equations={[
        `$\\sigma_{x'} = ${fmt(sxp)}\\,\\text{MPa},\\;\\sigma_{y'} = ${fmt(syp)}\\,\\text{MPa},\\;\\tau_{x'y'} = ${fmt(txyp)}\\,\\text{MPa}\\;(\\theta=${thetaDeg}^\\circ \\leftrightarrow 2\\theta=${thetaDeg * 2}^\\circ)$`,
        `$\\sigma_1=${fmt(s1)},\\;\\sigma_2=${fmt(s2)},\\;\\sigma_3=${fmt(s3)}\\,\\text{MPa},\\quad \\theta_p=${fmt(thetaPDeg, 1)}^\\circ$`,
        `$\\tau_{\\max,2\\mathrm{D}} = ${fmt(tauMax2D)}\\,\\text{MPa},\\quad \\tau_{\\max,3\\mathrm{D}} = \\frac{\\sigma_1-\\sigma_3}{2} = ${fmt(tauMax3D)}\\,\\text{MPa}$`,
        `$\\sigma_{r3\\,\\text{(Tresca)}} = ${fmt(sigmaTresca)}\\,\\text{MPa},\\quad \\sigma_{r4\\,\\text{(Mises)}} = ${fmt(sigmaMises)}\\,\\text{MPa}\\;(\\sigma_s=${sigmaY}\\,\\text{MPa})$`,
      ]}
      controls={
        <>
          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>正应力 σ_x</span>
              <span className="lab-slider__val">{sx} MPa</span>
            </div>
            <input type="range" min={-100} max={150} step={5} value={sx} onChange={(e) => setSx(Number(e.target.value))} />
          </label>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>正应力 σ_y</span>
              <span className="lab-slider__val">{sy} MPa</span>
            </div>
            <input type="range" min={-100} max={150} step={5} value={sy} onChange={(e) => setSy(Number(e.target.value))} />
          </label>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>切应力 τ_xy</span>
              <span className="lab-slider__val">{txy} MPa</span>
            </div>
            <input type="range" min={-100} max={100} step={5} value={txy} onChange={(e) => setTxy(Number(e.target.value))} />
          </label>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>微元逆时针转角 θ</span>
              <span className="lab-slider__val">
                {thetaDeg}° (圆心角 2θ = {thetaDeg * 2}°)
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={180}
              step={1}
              value={thetaDeg}
              onChange={(e) => setThetaDeg(Number(e.target.value))}
            />
          </label>

          <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              className={show3D ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
              onClick={() => setShow3D((v) => !v)}
            >
              {show3D ? '三维莫尔圆 (含 σ₃=0)：开' : '显示三维莫尔圆 (揭示 σ₃=0 陷阱)'}
            </button>
            <button
              type="button"
              className={showYield ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
              onClick={() => setShowYield((v) => !v)}
            >
              {showYield ? 'Tresca / von Mises 包络线：开' : '叠加 Tresca / von Mises 屈服包络线'}
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--xs"
              onClick={() => setThetaDeg(Math.round(((thetaPDeg % 180) + 180) % 180))}
            >
              转到主平面 (θ_p)
            </button>
          </div>
        </>
      }
    >
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="同步旋转应力微元、莫尔应力圆与屈服包络线">
        <defs>
          <marker id="mohr-arr-b" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill={PAL.blue} />
          </marker>
          <marker id="mohr-arr-t" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill={PAL.terra} />
          </marker>
          <marker id="mohr-arr-k" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill={PAL.ink} />
          </marker>
        </defs>
        <rect x={0} y={0} width={W} height={H} fill={PAL.paper} />

        {/* ========= LEFT TOP: ROTATED STRESS ELEMENT ========= */}
        <text x={16} y={22} fontSize={12} fontWeight={700} fill={PAL.ink}>
          斜截面微元（逆时针转 θ = {thetaDeg}°）
        </text>

        {/* Reference fixed axes */}
        <line x1={132} y1={154} x2={228} y2={154} stroke={PAL.grid} strokeDasharray="3 3" />
        <line x1={132} y1={154} x2={132} y2={62} stroke={PAL.grid} strokeDasharray="3 3" />
        <text x={232} y={158} fontSize={10} fill={PAL.muted}>
          x
        </text>
        <text x={128} y={56} fontSize={10} fill={PAL.muted}>
          y
        </text>

        {/* Angle arc for theta */}
        {thetaDeg > 0 && thetaDeg < 180 && (
          <path
            d={`M ${132 + 54} 154 A 54 54 0 0 0 ${(132 + 54 * Math.cos((thetaDeg * Math.PI) / 180)).toFixed(1)} ${(154 - 54 * Math.sin((thetaDeg * Math.PI) / 180)).toFixed(1)}`}
            fill="none"
            stroke={PAL.green}
            strokeWidth={1.5}
          />
        )}

        {/* Rotated element group (CCW in SVG is negative angle) */}
        <g transform={`translate(132, 154) rotate(${-thetaDeg})`}>
          <rect x={-32} y={-32} width={64} height={64} fill={PAL.tintBlue} stroke={PAL.ink} strokeWidth={2} />
          {/* Local x' axis */}
          <line x1={0} y1={0} x2={46} y2={0} stroke={PAL.muted} strokeDasharray="2 2" />
          <text x={36} y={-4} fontSize={9.5} fontWeight={700} fill={PAL.ink}>
            x&apos;
          </text>

          {/* Normal stress sigma_x' on right & left faces */}
          {Math.abs(sxp) > 1 && (
            <>
              <line
                x1={sxp >= 0 ? 34 : 34 + clamp(Math.abs(sxp) * 0.28, 12, 36)}
                y1={0}
                x2={sxp >= 0 ? 34 + clamp(Math.abs(sxp) * 0.28, 12, 36) : 34}
                y2={0}
                stroke={PAL.blue}
                strokeWidth={2.2}
                markerEnd="url(#mohr-arr-b)"
              />
              <line
                x1={sxp >= 0 ? -34 : -34 - clamp(Math.abs(sxp) * 0.28, 12, 36)}
                y1={0}
                x2={sxp >= 0 ? -34 - clamp(Math.abs(sxp) * 0.28, 12, 36) : -34}
                y2={0}
                stroke={PAL.blue}
                strokeWidth={2.2}
                markerEnd="url(#mohr-arr-b)"
              />
            </>
          )}

          {/* Normal stress sigma_y' on top & bottom faces */}
          {Math.abs(syp) > 1 && (
            <>
              <line
                x1={0}
                y1={syp >= 0 ? -34 : -34 - clamp(Math.abs(syp) * 0.28, 12, 36)}
                x2={0}
                y2={syp >= 0 ? -34 - clamp(Math.abs(syp) * 0.28, 12, 36) : -34}
                stroke={PAL.blue}
                strokeWidth={2.2}
                markerEnd="url(#mohr-arr-b)"
              />
              <line
                x1={0}
                y1={syp >= 0 ? 34 : 34 + clamp(Math.abs(syp) * 0.28, 12, 36)}
                x2={0}
                y2={syp >= 0 ? 34 + clamp(Math.abs(syp) * 0.28, 12, 36) : 34}
                stroke={PAL.blue}
                strokeWidth={2.2}
                markerEnd="url(#mohr-arr-b)"
              />
            </>
          )}

          {/* Shear stress tau_x'y' on all 4 faces (positive: upward on right face) */}
          {Math.abs(txyp) > 1 && (() => {
            const len = clamp(Math.abs(txyp) * 0.24, 10, 26);
            const sgn = txyp >= 0 ? 1 : -1;
            return (
              <>
                {/* Right face */}
                <line x1={38} y1={sgn * len} x2={38} y2={-sgn * len} stroke={PAL.terra} strokeWidth={1.8} markerEnd="url(#mohr-arr-t)" />
                {/* Left face */}
                <line x1={-38} y1={-sgn * len} x2={-38} y2={sgn * len} stroke={PAL.terra} strokeWidth={1.8} markerEnd="url(#mohr-arr-t)" />
                {/* Top face */}
                <line x1={-sgn * len} y1={-38} x2={sgn * len} y2={-38} stroke={PAL.terra} strokeWidth={1.8} markerEnd="url(#mohr-arr-t)" />
                {/* Bottom face */}
                <line x1={sgn * len} y1={38} x2={-sgn * len} y2={38} stroke={PAL.terra} strokeWidth={1.8} markerEnd="url(#mohr-arr-t)" />
              </>
            );
          })()}
        </g>

        {/* Live stress readout below element */}
        <text x={132} y={248} fontSize={10.5} fontWeight={600} textAnchor="middle" fill={PAL.blue}>
          σ_x&apos; = {fmt(sxp, 1)} · σ_y&apos; = {fmt(syp, 1)} MPa
        </text>
        <text x={132} y={266} fontSize={10.5} fontWeight={700} textAnchor="middle" fill={PAL.terra}>
          τ_x&apos;y&apos; = {fmt(txyp, 1)} MPa {Math.abs(txyp) < 1.5 ? '(已达主平面!)' : ''}
        </text>

        {/* Divider */}
        <line x1={266} y1={16} x2={266} y2={282} stroke={PAL.grid} />

        {/* ========= RIGHT TOP: 2D / 3D MOHR'S CIRCLE ========= */}
        <text x={282} y={22} fontSize={12} fontWeight={700} fill={PAL.ink}>
          {show3D ? '三维莫尔圆（σ₁, σ₂, σ₃ 含 σ_z=0）' : '二维面内莫尔圆（+τ 向下，逆时针转 2θ）'}
        </text>

        {/* Axes */}
        <line x1={mLeft} y1={mCenterY} x2={mRight} y2={mCenterY} stroke={PAL.ink} strokeWidth={1.2} markerEnd="url(#mohr-arr-k)" />
        <line x1={mCenterX} y1={mTop} x2={mCenterX} y2={mBot} stroke={PAL.ink} strokeWidth={1.2} markerEnd="url(#mohr-arr-k)" />
        <text x={mRight - 4} y={mCenterY - 7} fontSize={10.5} fontWeight={700} textAnchor="end" fill={PAL.ink}>
          +σ (MPa)
        </text>
        <text x={mCenterX + 6} y={mBot - 2} fontSize={10} fill={PAL.muted}>
          +τ
        </text>

        {/* 3D extra circles when show3D is ON */}
        {show3D && (
          <g>
            {/* Outer 3D circle spanning (s1, s3) */}
            <circle
              cx={mapSigX((s1 + s3) / 2)}
              cy={mCenterY}
              r={Math.max(1, ((s1 - s3) / 2) * mScale)}
              fill={hasSameSignTrap ? PAL.tintTerra : 'none'}
              stroke={hasSameSignTrap ? PAL.terra : PAL.muted}
              strokeWidth={hasSameSignTrap ? 2.2 : 1.4}
              strokeDasharray={hasSameSignTrap ? '6 3' : '4 3'}
            />
            {/* Inner circle (s1, s2) */}
            <circle
              cx={mapSigX((s1 + s2) / 2)}
              cy={mCenterY}
              r={Math.max(0.5, ((s1 - s2) / 2) * mScale)}
              fill="none"
              stroke={PAL.muted}
              strokeWidth={1.2}
              strokeDasharray="3 3"
            />
            {/* Inner circle (s2, s3) */}
            <circle
              cx={mapSigX((s2 + s3) / 2)}
              cy={mCenterY}
              r={Math.max(0.5, ((s2 - s3) / 2) * mScale)}
              fill="none"
              stroke={PAL.muted}
              strokeWidth={1.2}
              strokeDasharray="3 3"
            />
            {/* Origin mark for sigma_z = 0 */}
            <circle cx={mapSigX(0)} cy={mCenterY} r={4} fill={PAL.ink} />
            <text x={mapSigX(0) + 4} y={mCenterY - 7} fontSize={9.5} fontWeight={700} fill={PAL.ink}>
              σ_z=0
            </text>
          </g>
        )}

        {/* Primary 2D in-plane Mohr circle */}
        <circle
          cx={mapSigX(sAvg)}
          cy={mCenterY}
          r={Math.max(1, R * mScale)}
          fill={PAL.tintBlue}
          stroke={PAL.blue}
          strokeWidth={2.2}
        />

        {/* Reference diameter X-Y (theta = 0) */}
        <line
          x1={mapSigX(sx)}
          y1={mapTauY(txy)}
          x2={mapSigX(sy)}
          y2={mapTauY(-txy)}
          stroke={PAL.muted}
          strokeWidth={1.2}
          strokeDasharray="3 3"
        />
        <circle cx={mapSigX(sx)} cy={mapTauY(txy)} r={3.5} fill={PAL.muted} />
        <text x={mapSigX(sx) + 5} y={mapTauY(txy) + 4} fontSize={9.5} fill={PAL.muted}>
          X₀
        </text>

        {/* Active rotated diameter X'-Y' at 2*theta */}
        <line
          x1={mapSigX(sxp)}
          y1={mapTauY(txyp)}
          x2={mapSigX(syp)}
          y2={mapTauY(-txyp)}
          stroke={PAL.terra}
          strokeWidth={2.2}
        />
        <circle cx={mapSigX(sxp)} cy={mapTauY(txyp)} r={4.8} fill={PAL.terra} stroke={PAL.paper} strokeWidth={1.4} />
        <circle cx={mapSigX(syp)} cy={mapTauY(-txyp)} r={4} fill={PAL.green} stroke={PAL.paper} strokeWidth={1.3} />
        <text x={mapSigX(sxp) + 7} y={mapTauY(txyp) - 5} fontSize={10} fontWeight={700} fill={PAL.terra}>
          X&apos;({fmt(sxp, 0)}, {fmt(txyp, 0)})
        </text>

        {/* Principal stress markers */}
        <circle cx={mapSigX(sA)} cy={mCenterY} r={3.5} fill={PAL.blue} />
        <circle cx={mapSigX(sB)} cy={mCenterY} r={3.5} fill={PAL.blue} />

        {/* 3D trap callout banner */}
        {show3D && hasSameSignTrap && (
          <g>
            <rect x={282} y={266} width={356} height={22} rx={3} fill={PAL.tintTerra} stroke={PAL.terra} />
            <text x={460} y={281} fontSize={10.5} fontWeight={700} textAnchor="middle" fill={PAL.terra}>
              同号主应力陷阱！τ_max(3D) = {fmt(tauMax3D, 1)} MPa &gt; τ_max(2D) = {fmt(tauMax2D, 1)} MPa
            </text>
          </g>
        )}

        {/* ========= OPTIONAL BOTTOM PANEL: TRESCA & VON MISES YIELD ENVELOPES ========= */}
        {showYield && (
          <g>
            <line x1={16} y1={296} x2={W - 16} y2={296} stroke={PAL.grid} />
            <text x={16} y={316} fontSize={12} fontWeight={700} fill={PAL.ink}>
              屈服准则包络线（σ_a–σ_b 平面，参考屈服强度 σ_s = {sigmaY} MPa）
            </text>

            {/* Axes */}
            <line x1={116} y1={yieldGeo.ycY} x2={364} y2={yieldGeo.ycY} stroke={PAL.ink} strokeWidth={1.1} />
            <line x1={yieldGeo.ycX} y1={314} x2={yieldGeo.ycX} y2={522} stroke={PAL.ink} strokeWidth={1.1} />
            <text x={368} y={yieldGeo.ycY + 4} fontSize={10} fontWeight={700} fill={PAL.ink}>
              σ_a
            </text>
            <text x={yieldGeo.ycX + 6} y={322} fontSize={10} fontWeight={700} fill={PAL.ink}>
              σ_b
            </text>

            {/* von Mises ellipse */}
            <polygon points={yieldGeo.misesPts} fill={PAL.tintBlue} stroke={PAL.blue} strokeWidth={2} />
            {/* Tresca hexagon */}
            <polygon points={yieldGeo.trescaPts} fill="none" stroke={PAL.terra} strokeWidth={2} strokeDasharray="5 3" />

            {/* Current stress state (sA, sB) */}
            <line
              x1={yieldGeo.ycX}
              y1={yieldGeo.ycY}
              x2={yieldGeo.mapY1(sA)}
              y2={yieldGeo.mapY2(sB)}
              stroke={PAL.muted}
              strokeDasharray="3 2"
            />
            <circle
              cx={yieldGeo.mapY1(sA)}
              cy={yieldGeo.mapY2(sB)}
              r={5.5}
              fill={sigmaMises > sigmaY ? PAL.terra : PAL.green}
              stroke={PAL.paper}
              strokeWidth={1.6}
            />

            {/* Right-side comparative legend & safety panel */}
            <rect x={398} y={334} width={242} height={176} rx={4} fill="#F2EFE8" stroke={PAL.grid} />
            <text x={412} y={356} fontSize={11.5} fontWeight={700} fill={PAL.ink}>
              当前点 ({fmt(sA, 0)}, {fmt(sB, 0)}) MPa 校核
            </text>

            <line x1={412} y1={374} x2={434} y2={374} stroke={PAL.terra} strokeWidth={2.2} strokeDasharray="5 3" />
            <text x={442} y={378} fontSize={10.5} fontWeight={600} fill={PAL.terra}>
              Tresca 六边形（第三理论，偏安全）
            </text>
            <text x={442} y={394} fontSize={10.5} fill={PAL.ink}>
              σ_r3 = {fmt(sigmaTresca, 1)} MPa ·{' '}
              {sigmaTresca <= sigmaY ? `安全 (n=${fmt(sigmaY / Math.max(sigmaTresca, 0.1), 2)})` : '已屈服！'}
            </text>

            <line x1={412} y1={420} x2={434} y2={420} stroke={PAL.blue} strokeWidth={2.2} />
            <text x={442} y={424} fontSize={10.5} fontWeight={600} fill={PAL.blue}>
              von Mises 椭圆（第四理论，外切）
            </text>
            <text x={442} y={440} fontSize={10.5} fill={PAL.ink}>
              σ_r4 = {fmt(sigmaMises, 1)} MPa ·{' '}
              {sigmaMises <= sigmaY ? `安全 (n=${fmt(sigmaY / Math.max(sigmaMises, 0.1), 2)})` : '已屈服！'}
            </text>

            <text x={412} y={470} fontSize={10} fill={PAL.muted}>
              纯剪时两者相差最大：σ_r3 / σ_r4 = 2/√3 ≈ 1.155
            </text>
            <text x={412} y={490} fontSize={10} fontWeight={600} fill={PAL.green}>
              当前比值 σ_r3 / σ_r4 = {sigmaMises > 1e-3 ? fmt(sigmaTresca / sigmaMises, 3) : '1.000'}
            </text>
          </g>
        )}
      </svg>
    </LabShell>
  );
}

/* ============================================================================
 * 4. zpy-buckling: 欧拉压杆稳定与 σ_cr–λ 临界应力总图实验室
 * ============================================================================ */

type EndConditionKey = 'fixed-fixed' | 'fixed-pinned' | 'pinned-pinned' | 'fixed-free';

interface EndConditionSpec {
  key: EndConditionKey;
  label: string;
  mu: number;
  desc: string;
}

const END_CONDITIONS: EndConditionSpec[] = [
  { key: 'fixed-fixed', label: '两端固支', mu: 0.5, desc: '两拐点间距 0.5l' },
  { key: 'fixed-pinned', label: '一固一铰', mu: 0.7, desc: '拐点距铰端 0.7l' },
  { key: 'pinned-pinned', label: '两端铰支', mu: 1.0, desc: '标准半波正弦' },
  { key: 'fixed-free', label: '悬臂压杆', mu: 2.0, desc: '等效半波 2.0l' },
];

// Normalized eigenmode displacement u(s) in [0, 1] for s in [0, 1] (bottom to top)
function evalBucklingMode(bc: EndConditionKey, s: number): number {
  if (bc === 'pinned-pinned') {
    return Math.sin(Math.PI * s);
  }
  if (bc === 'fixed-fixed') {
    return 0.5 * (1 - Math.cos(2 * Math.PI * s));
  }
  if (bc === 'fixed-free') {
    return 1 - Math.cos((Math.PI / 2) * s);
  }
  // fixed-pinned exact eigenmode: tan(k) = k => k = 4.4934094579
  const k = 4.4934094579;
  const raw = Math.sin(k * s) - k * Math.cos(k * s) + k * (1 - s);
  return raw / 4.6033388;
}

function EulerBucklingLab({ onJumpToExam }: LabWidgetProps) {
  const [bc, setBc] = useState<EndConditionKey>('pinned-pinned');
  const [lambda0, setLambda0] = useState(110);
  const [animating, setAnimating] = useState(true);
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (!animating) return;
    let rafId = 0;
    let start: number | null = null;
    const tick = (ts: number) => {
      if (start === null) start = ts;
      const elapsed = (ts - start) / 1000;
      setPhase(Math.sin(elapsed * 2.4));
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [animating]);

  const handleReset = () => {
    setBc('pinned-pinned');
    setLambda0(110);
    setAnimating(true);
  };

  // Q235 steel parameters with exact continuity across regions
  const E = 200000; // MPa (200 GPa)
  const lambdaP = 100;
  const lambdaS = 60;
  const sigmaS = 235; // MPa
  const sigmaP = (Math.PI * Math.PI * E) / (lambdaP * lambdaP); // ≈ 197.39 MPa
  const bEmp = (sigmaS - sigmaP) / (lambdaP - lambdaS);
  const aEmp = sigmaS + bEmp * lambdaS;

  const evalSigmaCr = (lam: number): number => {
    if (lam >= lambdaP) return (Math.PI * Math.PI * E) / (lam * lam);
    if (lam > lambdaS) return aEmp - bEmp * lam;
    return sigmaS;
  };

  const bcSpec = END_CONDITIONS.find((c) => c.key === bc) ?? END_CONDITIONS[2];
  const lambda = bcSpec.mu * lambda0;
  const sigmaEuler = (Math.PI * Math.PI * E) / (lambda * lambda);
  const sigmaActual = evalSigmaCr(lambda);
  const eulerValid = lambda >= lambdaP;
  const regionLabel =
    lambda >= lambdaP
      ? '大柔度杆（欧拉公式有效）'
      : lambda > lambdaS
        ? '中柔度杆（经验直线区 · 欧拉失效）'
        : '小柔度粗短杆（屈服强度控制 · 欧拉严重失效）';

  const W = 640;
  const H = 310;

  // Buckling column curve points (left panel)
  const colX = 112;
  const colBot = 262;
  const colTop = 58;
  const colH = colBot - colTop;
  const swayAmp = (animating ? phase : 0.85) * 34;

  const colPoints = useMemo(() => {
    const pts: string[] = [];
    for (let i = 0; i <= 50; i += 1) {
      const s = i / 50;
      const y = colBot - s * colH;
      const x = colX + evalBucklingMode(bc, s) * swayAmp;
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(' ');
  }, [bc, swayAmp]);

  // sigma_cr - lambda chart geometry (right panel)
  const chart = useMemo(() => {
    const gx0 = 264;
    const gx1 = 616;
    const gyTop = 44;
    const gyBot = 262;
    const maxLam = Math.max(240, Math.ceil((lambda * 1.1) / 20) * 20);
    const maxSig = 320;
    const mapLX = (l: number) => gx0 + (l / maxLam) * (gx1 - gx0);
    const mapSY = (s: number) => gyBot - (clamp(s, 0, maxSig) / maxSig) * (gyBot - gyTop);

    const actualPts: string[] = [];
    const ghostEulerPts: string[] = [];

    for (let l = 10; l <= maxLam; l += 2) {
      actualPts.push(`${mapLX(l).toFixed(1)},${mapSY(evalSigmaCr(l)).toFixed(1)}`);
      const se = (Math.PI * Math.PI * E) / (l * l);
      if (l < lambdaP && se <= maxSig) {
        ghostEulerPts.push(`${mapLX(l).toFixed(1)},${mapSY(se).toFixed(1)}`);
      }
    }
    // Ensure ghost Euler joins smoothly at lambdaP
    ghostEulerPts.push(`${mapLX(lambdaP).toFixed(1)},${mapSY(sigmaP).toFixed(1)}`);

    return {
      gx0,
      gx1,
      gyTop,
      gyBot,
      maxLam,
      maxSig,
      mapLX,
      mapSY,
      actualPts: actualPts.join(' '),
      ghostEulerPts: ghostEulerPts.join(' '),
    };
  }, [lambda, sigmaP]);

  const stateSummary = `${bcSpec.label} (μ=${bcSpec.mu}) · λ₀=${lambda0} → 有效柔度 λ=${fmt(lambda, 1)} | ${regionLabel} | σ_cr=${fmt(sigmaActual, 1)} MPa${
    !eulerValid ? ` (欧拉误算值 ${fmt(sigmaEuler, 0)} MPa！)` : ''
  }`;

  return (
    <LabShell
      labId="zpy-buckling"
      title="欧拉压杆稳定与临界应力总图实验室"
      subtitle="切换 4 种支承长度因数 $\mu$ 并拖动几何柔度 $\lambda_0 = l/i$，观察压杆屈曲模态与 $\sigma_{\mathrm{cr}}\text{–}\lambda$ 三分区曲线，检验欧拉公式适用条件。"
      moduleTag="模块 5 · 压杆稳定"
      examProblemId="zpy-w-11-mm"
      onJumpToExam={onJumpToExam}
      onReset={handleReset}
      prediction={{
        question:
          '一根 Q235 钢压杆几何柔度 $\\lambda_0 = l/i = 110$。将其从「两端铰支（$\\mu=1.0$）」改为「两端固支（$\\mu=0.5$）」后，临界载荷是否一定变为原来的 $4$ 倍？',
        options: [
          '一定变为 $4$ 倍，因为 $F_{\\mathrm{cr}}=\\pi^2 EI/(\\mu l)^2 \\propto 1/\\mu^2$',
          '不会！改固支后 $\\lambda = 55 < \\lambda_s = 60$，进入强度屈服区，欧拉公式失效',
          '会超过 $4$ 倍，因为两端固支还额外提高了弹性模量 $E$',
          '不会变化，临界应力只与材料屈服强度 $\\sigma_s$ 有关',
        ],
        correctIndex: 1,
        explanation:
          '改为两端固支后柔度降为 $\\lambda = 0.5\\times 110 = 55 < \\lambda_p=100$，欧拉公式给出 $652\\,\\text{MPa}$ 已远超 $\\sigma_s=235\\,\\text{MPa}$！此时压杆属于小柔度粗短杆，实际由材料屈服决定，临界力远不到原来的 $4$ 倍。',
      }}
      experimentPrompt="在 $\lambda_0=110$ 下依次点击 4 种约束按钮，观察工作点如何跨越 $\lambda_p=100$ 和 $\lambda_s=60$ 两条红线，以及红色虚线代表的「误用欧拉公式高估量」。"
      stateSummary={stateSummary}
      equations={[
        `$\\lambda = \\mu\\lambda_0 = ${bcSpec.mu}\\times ${lambda0} = ${fmt(lambda, 1)},\\quad \\lambda_p = \\pi\\sqrt{\\frac{E}{\\sigma_p}} = ${lambdaP},\\;\\lambda_s = ${lambdaS}$`,
        eulerValid
          ? `$\\lambda \\ge \\lambda_p \\implies \\sigma_{\\mathrm{cr}} = \\frac{\\pi^2 E}{\\lambda^2} = ${fmt(sigmaActual, 1)}\\,\\text{MPa}\\;(\\text{欧拉公式适用})$`
          : `$\\lambda < \\lambda_p\\;\\text{欧拉失效！实际}\\;\\sigma_{\\mathrm{cr}} = ${fmt(sigmaActual, 1)}\\,\\text{MPa}\\;(\\text{欧拉误算}\\;${fmt(sigmaEuler, 0)}\\,\\text{MPa})$`,
        `$\\text{相对两端铰支临界力比}\\;\\frac{F_{\\mathrm{cr}}(\\mu)}{F_{\\mathrm{cr}}(1)} = \\frac{\\sigma_{\\mathrm{cr}}(\\mu\\lambda_0)}{\\sigma_{\\mathrm{cr}}(\\lambda_0)} = ${fmt(sigmaActual / evalSigmaCr(lambda0), 2)}$`,
      ]}
      controls={
        <>
          <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            {END_CONDITIONS.map((item) => (
              <button
                key={item.key}
                type="button"
                className={bc === item.key ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
                onClick={() => setBc(item.key)}
              >
                {item.label} (μ={item.mu})
              </button>
            ))}
            <button type="button" className="btn btn--ghost btn--xs" onClick={() => setAnimating((a) => !a)}>
              {animating ? '暂停屈曲模态' : '播放屈曲模态'}
            </button>
          </div>

          <label className="lab-slider" style={{ gridColumn: '1 / -1' }}>
            <div className="lab-slider__top">
              <span>压杆几何柔度 λ₀ = l / i</span>
              <span className="lab-slider__val">
                λ₀ = {lambda0} → 有效柔度 λ = μλ₀ = {fmt(lambda, 1)}
              </span>
            </div>
            <input
              type="range"
              min={20}
              max={160}
              step={2}
              value={lambda0}
              onChange={(e) => setLambda0(Number(e.target.value))}
            />
          </label>
        </>
      }
    >
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="压杆屈曲模态动画与临界应力柔度总图">
        <defs>
          <marker id="buck-arr-t" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill={PAL.terra} />
          </marker>
        </defs>
        <rect x={0} y={0} width={W} height={H} fill={PAL.paper} />

        {/* ========= LEFT PANEL: BUCKLING MODE SHAPE ========= */}
        <text x={16} y={24} fontSize={12} fontWeight={700} fill={PAL.ink}>
          屈曲模态：{bcSpec.label}
        </text>
        <text x={16} y={40} fontSize={10.5} fill={PAL.muted}>
          μ = {bcSpec.mu} ({bcSpec.desc})
        </text>

        {/* Reference undeformed vertical axis */}
        <line x1={colX} y1={colTop} x2={colX} y2={colBot} stroke={PAL.grid} strokeWidth={1.4} strokeDasharray="4 3" />

        {/* Axial compressive force F_cr at top */}
        {(() => {
          const topX = colX + evalBucklingMode(bc, 1) * swayAmp;
          return (
            <g>
              <line x1={topX} y1={colTop - 28} x2={topX} y2={colTop - 4} stroke={PAL.terra} strokeWidth={2.4} markerEnd="url(#buck-arr-t)" />
              <text x={topX + 8} y={colTop - 16} fontSize={11} fontWeight={700} fill={PAL.terra}>
                F_cr
              </text>
            </g>
          );
        })()}

        {/* Deformed column centerline */}
        <polyline points={colPoints} fill="none" stroke={eulerValid ? PAL.blue : PAL.terra} strokeWidth={4} strokeLinecap="round" />

        {/* Inflection points markers */}
        {bc === 'fixed-fixed' &&
          [0.25, 0.75].map((sInf) => (
            <circle
              key={sInf}
              cx={colX + evalBucklingMode(bc, sInf) * swayAmp}
              cy={colBot - sInf * colH}
              r={4}
              fill={PAL.paper}
              stroke={PAL.green}
              strokeWidth={2}
            />
          ))}
        {bc === 'fixed-pinned' && (
          <circle
            cx={colX + evalBucklingMode(bc, 0.301) * swayAmp}
            cy={colBot - 0.301 * colH}
            r={4}
            fill={PAL.paper}
            stroke={PAL.green}
            strokeWidth={2}
          />
        )}

        {/* Bottom support */}
        {bc === 'pinned-pinned' ? (
          <g>
            <polygon points={`${colX},${colBot} ${colX - 10},${colBot + 14} ${colX + 10},${colBot + 14}`} fill="none" stroke={PAL.ink} strokeWidth={1.6} />
            <line x1={colX - 16} y1={colBot + 14} x2={colX + 16} y2={colBot + 14} stroke={PAL.ink} strokeWidth={1.6} />
          </g>
        ) : (
          <g>
            <rect x={colX - 24} y={colBot} width={48} height={12} fill={PAL.tintMuted} stroke={PAL.ink} strokeWidth={1.4} />
          </g>
        )}

        {/* Top support */}
        {bc === 'fixed-fixed' && (
          <rect x={colX - 22} y={colTop - 6} width={44} height={8} fill={PAL.tintMuted} stroke={PAL.ink} strokeWidth={1.3} />
        )}
        {(bc === 'pinned-pinned' || bc === 'fixed-pinned') && (
          <g>
            <circle cx={colX} cy={colTop} r={4.5} fill={PAL.paper} stroke={PAL.ink} strokeWidth={1.8} />
            <line x1={colX - 14} y1={colTop} x2={colX - 6} y2={colTop} stroke={PAL.muted} strokeWidth={1.4} />
            <line x1={colX + 6} y1={colTop} x2={colX + 14} y2={colTop} stroke={PAL.muted} strokeWidth={1.4} />
          </g>
        )}

        {/* Effective length bracket */}
        <line x1={42} y1={colBot} x2={42} y2={colTop} stroke={PAL.muted} strokeWidth={1} />
        <text x={36} y={(colTop + colBot) / 2} fontSize={10.5} textAnchor="end" fill={PAL.muted}>
          l
        </text>
        <text x={112} y={294} fontSize={10.5} fontWeight={600} textAnchor="middle" fill={PAL.green}>
          等效长度 l_eff = {bcSpec.mu}l
        </text>

        {/* Divider */}
        <line x1={212} y1={16} x2={212} y2={H - 16} stroke={PAL.grid} />

        {/* ========= RIGHT PANEL: SIGMA_CR - LAMBDA CHART ========= */}
        <text x={230} y={24} fontSize={12} fontWeight={700} fill={PAL.ink}>
          Q235 压杆临界应力总图 σ_cr(λ)（E = 200 GPa, σ_s = 235 MPa）
        </text>

        {/* Shaded three regions */}
        <rect
          x={chart.gx0}
          y={chart.gyTop}
          width={chart.mapLX(lambdaS) - chart.gx0}
          height={chart.gyBot - chart.gyTop}
          fill={PAL.tintTerra}
        />
        <rect
          x={chart.mapLX(lambdaS)}
          y={chart.gyTop}
          width={chart.mapLX(lambdaP) - chart.mapLX(lambdaS)}
          height={chart.gyBot - chart.gyTop}
          fill="rgba(184, 74, 39, 0.06)"
        />
        <rect
          x={chart.mapLX(lambdaP)}
          y={chart.gyTop}
          width={chart.gx1 - chart.mapLX(lambdaP)}
          height={chart.gyBot - chart.gyTop}
          fill={PAL.tintGreen}
        />

        {/* Zone labels */}
        <text x={(chart.gx0 + chart.mapLX(lambdaS)) / 2} y={chart.gyTop + 15} fontSize={9.5} fontWeight={700} textAnchor="middle" fill={PAL.terra}>
          屈服区
        </text>
        <text x={(chart.mapLX(lambdaS) + chart.mapLX(lambdaP)) / 2} y={chart.gyTop + 15} fontSize={9.5} fontWeight={700} textAnchor="middle" fill={PAL.terra}>
          直线区
        </text>
        <text x={(chart.mapLX(lambdaP) + chart.gx1) / 2} y={chart.gyTop + 15} fontSize={10} fontWeight={700} textAnchor="middle" fill={PAL.green}>
          大柔度欧拉区 (λ ≥ λ_p = 100)
        </text>

        {/* Boundary dashed lines lambda_s and lambda_p */}
        <line x1={chart.mapLX(lambdaS)} y1={chart.gyTop} x2={chart.mapLX(lambdaS)} y2={chart.gyBot} stroke={PAL.terra} strokeDasharray="4 3" />
        <line x1={chart.mapLX(lambdaP)} y1={chart.gyTop} x2={chart.mapLX(lambdaP)} y2={chart.gyBot} stroke={PAL.green} strokeDasharray="4 3" />

        {/* Axes */}
        <line x1={chart.gx0} y1={chart.gyTop} x2={chart.gx0} y2={chart.gyBot} stroke={PAL.ink} strokeWidth={1.3} />
        <line x1={chart.gx0} y1={chart.gyBot} x2={chart.gx1} y2={chart.gyBot} stroke={PAL.ink} strokeWidth={1.3} />

        {/* Y ticks */}
        {[0, 100, 200, 235, 300].map((sv) => (
          <g key={sv}>
            <line x1={chart.gx0 - 4} y1={chart.mapSY(sv)} x2={chart.gx1} y2={chart.mapSY(sv)} stroke={PAL.grid} strokeDasharray="2 3" />
            <text x={chart.gx0 - 7} y={chart.mapSY(sv) + 3.5} fontSize={9.5} textAnchor="end" fill={sv === 235 ? PAL.terra : PAL.muted}>
              {sv}
            </text>
          </g>
        ))}

        {/* X ticks */}
        {[0, 60, 100, 150, 200, 240].filter((lv) => lv <= chart.maxLam).map((lv) => (
          <text key={lv} x={chart.mapLX(lv)} y={chart.gyBot + 15} fontSize={9.5} textAnchor="middle" fill={lv === 100 ? PAL.green : PAL.muted}>
            {lv}
          </text>
        ))}
        <text x={chart.gx1} y={chart.gyBot + 28} fontSize={10} fontWeight={700} textAnchor="end" fill={PAL.ink}>
          有效柔度 λ = μl/i
        </text>

        {/* Ghost Euler continuation for lambda < lambdaP */}
        <polyline points={chart.ghostEulerPts} fill="none" stroke={PAL.terra} strokeWidth={1.4} strokeDasharray="4 3" opacity={0.75} />

        {/* Actual piecewise sigma_cr curve */}
        <polyline points={chart.actualPts} fill="none" stroke={PAL.blue} strokeWidth={2.6} />

        {/* Operating point crosshair */}
        <line
          x1={chart.mapLX(lambda)}
          y1={chart.mapSY(sigmaActual)}
          x2={chart.mapLX(lambda)}
          y2={chart.gyBot}
          stroke={eulerValid ? PAL.green : PAL.terra}
          strokeWidth={1.4}
          strokeDasharray="3 2"
        />
        <line
          x1={chart.gx0}
          y1={chart.mapSY(sigmaActual)}
          x2={chart.mapLX(lambda)}
          y2={chart.mapSY(sigmaActual)}
          stroke={eulerValid ? PAL.green : PAL.terra}
          strokeWidth={1.4}
          strokeDasharray="3 2"
        />

        {/* If Euler invalid, show vertical error line up toward Euler overestimation */}
        {!eulerValid && (
          <line
            x1={chart.mapLX(lambda)}
            y1={chart.mapSY(sigmaActual)}
            x2={chart.mapLX(lambda)}
            y2={chart.mapSY(Math.min(sigmaEuler, chart.maxSig))}
            stroke={PAL.terra}
            strokeWidth={2.2}
            strokeDasharray="2 2"
          />
        )}

        {/* Current operating dot */}
        <circle
          cx={chart.mapLX(lambda)}
          cy={chart.mapSY(sigmaActual)}
          r={5.5}
          fill={eulerValid ? PAL.green : PAL.terra}
          stroke={PAL.paper}
          strokeWidth={1.6}
        />

        {/* Status badge inside chart */}
        <rect
          x={chart.gx1 - 210}
          y={chart.gyTop + 26}
          width={202}
          height={44}
          rx={4}
          fill={PAL.paper}
          stroke={eulerValid ? PAL.green : PAL.terra}
        />
        <text x={chart.gx1 - 200} y={chart.gyTop + 43} fontSize={10.5} fontWeight={700} fill={eulerValid ? PAL.green : PAL.terra}>
          {eulerValid ? '✓ 欧拉公式有效' : '⚠ 欧拉公式失效！'}
        </text>
        <text x={chart.gx1 - 200} y={chart.gyTop + 60} fontSize={10} fill={PAL.ink}>
          λ={fmt(lambda, 1)} · σ_cr={fmt(sigmaActual, 1)} MPa
        </text>
      </svg>
    </LabShell>
  );
}

/* ============================================================================
 * 5. zpy-castigliano: 卡氏定理与图乘法（Vereshchagin）对齐可视化实验室
 * ============================================================================ */

type CastiglianoPreset = 'cantilever-end' | 'cantilever-udl' | 'frame-L';

function CastiglianoGraphLab({ onJumpToExam }: LabWidgetProps) {
  const [preset, setPreset] = useState<CastiglianoPreset>('cantilever-end');
  const [aRatio, setARatio] = useState(0.75);

  const L = 4; // m
  const h = 2; // m (column height for L-frame, h = L/2)
  const P = 10; // kN
  const q = 6; // kN/m
  const EI = 2000; // kN·m^2
  const a = aRatio * L;

  const handleReset = () => {
    setPreset('cantilever-end');
    setARatio(0.75);
  };

  // Exact graph multiplication quantities
  const calc = useMemo(() => {
    if (preset === 'cantilever-end') {
      const mPeak = P * a; // kN·m
      const omega = 0.5 * a * mPeak; // kN·m^2
      const xC = a / 3;
      const yC = L - xC;
      const deltaEI = omega * yC; // kN·m^3
      const deltaMm = (deltaEI / EI) * 1000;
      const coeff = (aRatio * aRatio * (3 - aRatio)) / 6;
      return {
        mPeak,
        omega,
        xC,
        yC,
        omega2: 0,
        yC2: 0,
        deltaEI,
        deltaMm,
        coeff,
        centroidLabel: 'x_C = a/3 (三角形形心)',
      };
    }
    if (preset === 'cantilever-udl') {
      const mPeak = 0.5 * q * a * a;
      const omega = (1 / 3) * a * mPeak; // (1/6) q a^3
      const xC = a / 4;
      const yC = L - xC;
      const deltaEI = omega * yC;
      const deltaMm = (deltaEI / EI) * 1000;
      const coeff = (Math.pow(aRatio, 3) * (4 - aRatio)) / 24;
      return {
        mPeak,
        omega,
        xC,
        yC,
        omega2: 0,
        yC2: 0,
        deltaEI,
        deltaMm,
        coeff,
        centroidLabel: 'x_C = a/4 (二次抛物线尖角形心)',
      };
    }
    // frame-L: column AB (length h=2m) + horizontal beam BC (length L=4m)
    const mPeak = P * a;
    const omegaBeam = 0.5 * a * mPeak;
    const xCBeam = a / 3;
    const yCBeam = L - xCBeam;
    const omegaCol = mPeak * h;
    const yCCol = L;
    const deltaEI = omegaBeam * yCBeam + omegaCol * yCCol;
    const deltaMm = (deltaEI / EI) * 1000;
    const coeff = (aRatio * aRatio * (3 - aRatio)) / 6 + 0.5 * aRatio;
    return {
      mPeak,
      omega: omegaBeam,
      xC: xCBeam,
      yC: yCBeam,
      omega2: omegaCol,
      yC2: yCCol,
      deltaEI,
      deltaMm,
      coeff,
      centroidLabel: '分段图乘：竖柱矩形 + 横梁三角形',
    };
  }, [preset, a, aRatio]);

  const W = 640;
  const H = 376;

  // Plot coordinates for cantilever modes vs unfolded L-frame mode
  const xStart = 76;
  const xEnd = 588;
  const plotW = xEnd - xStart;

  const yBeam = 54;
  const yMpBase = 196;
  const mpMaxH = 82;
  const yMbarBase = 338;
  const mbarMaxH = 80;

  // For frame-L: split [xStart, xEnd] into Column AB (width 1/3) and Beam BC (width 2/3)
  const colSplitX = xStart + plotW / 3;
  const mapCantX = (x: number) => xStart + (x / L) * plotW;
  const mapFrameBeamX = (s: number) => colSplitX + (s / L) * ((plotW * 2) / 3);

  const mpMaxRef = preset === 'cantilever-udl' ? 0.5 * q * L * L : P * L;

  const stateSummary =
    preset === 'frame-L'
      ? `直角刚架 a/L=${fmt(aRatio, 2)} | 竖柱 Ω₁y_C1=${fmt(calc.omega2 * calc.yC2, 1)} + 横梁 Ω₂y_C2=${fmt(calc.omega * calc.yC, 1)} | Δ_C=${fmt(calc.deltaEI, 1)}/EI (${fmt(calc.deltaMm, 2)}mm)`
      : `${preset === 'cantilever-end' ? '悬臂集中力' : '悬臂部分均布载'} a/L=${fmt(aRatio, 2)} | Ω=${fmt(calc.omega, 2)} kN·m² · x_C=${fmt(calc.xC, 2)}m → y_C=${fmt(calc.yC, 2)}m | Δ_B=${fmt(calc.deltaEI, 1)}/EI (${fmt(calc.deltaMm, 2)}mm)`;

  const equations =
    preset === 'cantilever-end'
      ? [
          `$\\Omega = \\frac{1}{2} a (Pa) = ${fmt(calc.omega, 2)}\\,\\text{kN}\\cdot\\text{m}^2,\\quad x_C = \\frac{a}{3} = ${fmt(calc.xC, 2)}\\,\\text{m}$`,
          `$y_C = \\bar{M}(x_C) = L - \\frac{a}{3} = ${fmt(calc.yC, 2)}\\,\\text{m}$`,
          `$\\Delta_B = \\frac{\\Omega y_C}{EI} = \\frac{P a^2(3L-a)}{6EI} = ${fmt(calc.coeff, 4)}\\frac{PL^3}{EI} = ${fmt(calc.deltaMm, 2)}\\,\\text{mm}$`,
        ]
      : preset === 'cantilever-udl'
        ? [
            `$\\Omega = \\frac{1}{3} a \\left(\\frac{1}{2}qa^2\\right) = ${fmt(calc.omega, 2)}\\,\\text{kN}\\cdot\\text{m}^2,\\quad x_C = \\frac{a}{4} = ${fmt(calc.xC, 2)}\\,\\text{m}$`,
            `$y_C = \\bar{M}(x_C) = L - \\frac{a}{4} = ${fmt(calc.yC, 2)}\\,\\text{m}$`,
            `$\\Delta_B = \\frac{\\Omega y_C}{EI} = \\frac{q a^3(4L-a)}{24EI} = ${fmt(calc.coeff, 4)}\\frac{qL^4}{EI} = ${fmt(calc.deltaMm, 2)}\\,\\text{mm}$`,
          ]
        : [
            `$\\text{竖柱段}\\;\\Omega_1 = (Pa)h = ${fmt(calc.omega2, 1)},\\;y_{C1}=L=${L}\\;\\text{；横梁段}\\;\\Omega_2=\\frac{1}{2}Pa^2=${fmt(calc.omega, 1)},\\;y_{C2}=${fmt(calc.yC, 2)}$`,
            `$\\Delta_C = \\frac{\\Omega_1 y_{C1} + \\Omega_2 y_{C2}}{EI} = \\frac{${fmt(calc.deltaEI, 1)}}{EI} = ${fmt(calc.coeff, 4)}\\frac{PL^3}{EI} = ${fmt(calc.deltaMm, 2)}\\,\\text{mm}$`,
          ];

  // Build parabola path for UDL preset
  const udlPath = useMemo(() => {
    const cmds = [`M ${xStart} ${yMpBase}`];
    const N = 40;
    for (let i = 0; i <= N; i += 1) {
      const x = (a * i) / N;
      const mVal = 0.5 * q * (a - x) * (a - x);
      const px = mapCantX(x);
      const py = yMpBase - (mVal / mpMaxRef) * mpMaxH;
      cmds.push(`L ${px.toFixed(1)} ${py.toFixed(1)}`);
    }
    cmds.push(`L ${mapCantX(a).toFixed(1)} ${yMpBase} Z`);
    return cmds.join(' ');
  }, [a, mpMaxRef]);

  return (
    <LabShell
      labId="zpy-castigliano"
      title="卡氏定理与莫尔积分图乘法可视化实验室"
      subtitle="将实际载荷弯矩图 $M_P$（面积 $\Omega$、形心 $x_C$）与单位载荷直线图 $\bar{M}$（形心正下方标高 $y_C$）上下精准对齐，直观读出 $\Delta = \frac{\Omega y_C}{EI}$。"
      moduleTag="模块 6 · 能量法与图乘法"
      examProblemId="zpy-w-12-en"
      onJumpToExam={onJumpToExam}
      onReset={handleReset}
      prediction={{
        question:
          '用图乘法 $\\Delta = \\frac{\\Omega y_C}{EI}$ 计算 $\\int \\frac{M_P(x)\\bar{M}(x)}{EI}\\,\\mathrm{d}x$ 时，对取面积 $\\Omega$ 和取形心标高 $y_C$ 的两个弯矩图有何严格要求？',
        options: [
          '两个弯矩图都必须是三角形或矩形，抛物线不能使用图乘法',
          '取标高 $y_C$ 的图形必须是直线图，而取面积 $\\Omega$ 的图形可为任意曲线图',
          '取面积 $\\Omega$ 的图形必须是直线图，取 $y_C$ 的图形可为二次抛物线',
          '只要把两图面积直接相乘再除以 $EI$ 即可，与形心位置无关',
        ],
        correctIndex: 1,
        explanation:
          '图乘法本质是 $\\int M_P(x)(kx+b)\\,\\mathrm{d}x = (k x_C + b)\\Omega = y_C\\Omega$，要求被取标高 $y_C$ 的图在积分段内严格为一次直线（折线或变 $EI$ 须分段图乘）；曲线图（如均布载二次抛物线，形心 $x_C=a/4$）只能取面积 $\\Omega$！',
      }}
      experimentPrompt="切换「悬臂集中力」「悬臂均布载」「直角刚架」三种经典题型，拖动 $a/L$ 观察形心对齐虚线（$a/3$ vs $a/4$）如何垂直投影到 $\bar{M}$ 直线标高 $y_C$。"
      stateSummary={stateSummary}
      equations={equations}
      controls={
        <>
          <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <button
              type="button"
              className={preset === 'cantilever-end' ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
              onClick={() => setPreset('cantilever-end')}
            >
              悬臂梁集中力 (x_C = a/3)
            </button>
            <button
              type="button"
              className={preset === 'cantilever-udl' ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
              onClick={() => setPreset('cantilever-udl')}
            >
              悬臂均布载 (x_C = a/4)
            </button>
            <button
              type="button"
              className={preset === 'frame-L' ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
              onClick={() => setPreset('frame-L')}
            >
              直角刚架分段图乘 (AB + BC)
            </button>
          </div>

          <label className="lab-slider" style={{ gridColumn: '1 / -1' }}>
            <div className="lab-slider__top">
              <span>载荷作用位置比 a / L (L = 4.0 m)</span>
              <span className="lab-slider__val">
                a/L = {fmt(aRatio, 2)} (a = {fmt(a, 2)} m)
              </span>
            </div>
            <input
              type="range"
              min={0.2}
              max={1.0}
              step={0.05}
              value={aRatio}
              onChange={(e) => setARatio(Number(e.target.value))}
            />
          </label>
        </>
      }
    >
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="图乘法 M_P 面积形心与单位弯矩图 M_bar 标高对齐示意">
        <defs>
          <marker id="cast-arr-t" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill={PAL.terra} />
          </marker>
          <marker id="cast-arr-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill={PAL.green} />
          </marker>
          <marker id="cast-arr-b" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill={PAL.blue} />
          </marker>
        </defs>
        <rect x={0} y={0} width={W} height={H} fill={PAL.paper} />

        {/* ========= TOP STRIP: STRUCTURE & LOAD SCHEMATIC ========= */}
        <text x={14} y={22} fontSize={12} fontWeight={700} fill={PAL.ink}>
          ① 实际受力与单位力状态
        </text>
        <text x={622} y={22} fontSize={11} fontWeight={600} textAnchor="end" fill={PAL.muted}>
          {calc.centroidLabel}
        </text>

        {preset !== 'frame-L' ? (
          <g>
            {/* Fixed wall at A */}
            <rect x={xStart - 12} y={yBeam - 18} width={12} height={36} fill={PAL.tintMuted} stroke={PAL.ink} strokeWidth={1.3} />
            {/* Cantilever beam */}
            <rect x={xStart} y={yBeam - 3} width={plotW} height={6} fill={PAL.ink} />
            <text x={xStart - 18} y={yBeam + 4} fontSize={11} fontWeight={700} textAnchor="end" fill={PAL.ink}>
              A
            </text>
            <text x={xEnd + 10} y={yBeam + 4} fontSize={11} fontWeight={700} fill={PAL.ink}>
              B
            </text>

            {/* Actual Load */}
            {preset === 'cantilever-end' ? (
              <g>
                <line
                  x1={mapCantX(a)}
                  y1={yBeam - 32}
                  x2={mapCantX(a)}
                  y2={yBeam - 6}
                  stroke={PAL.terra}
                  strokeWidth={2.4}
                  markerEnd="url(#cast-arr-t)"
                />
                <text x={mapCantX(a)} y={yBeam - 36} fontSize={11} fontWeight={700} textAnchor="middle" fill={PAL.terra}>
                  P={P}kN (x=a)
                </text>
              </g>
            ) : (
              <g>
                <line x1={xStart} y1={yBeam - 24} x2={mapCantX(a)} y2={yBeam - 24} stroke={PAL.terra} strokeWidth={1.6} />
                {Array.from({ length: 8 }).map((_, i) => {
                  const ux = xStart + ((mapCantX(a) - xStart) * i) / 7;
                  return (
                    <line
                      key={i}
                      x1={ux}
                      y1={yBeam - 24}
                      x2={ux}
                      y2={yBeam - 6}
                      stroke={PAL.terra}
                      strokeWidth={1.2}
                      markerEnd="url(#cast-arr-t)"
                    />
                  );
                })}
                <text x={(xStart + mapCantX(a)) / 2} y={yBeam - 29} fontSize={11} fontWeight={700} textAnchor="middle" fill={PAL.terra}>
                  均布载 q={q}kN/m ([0, a])
                </text>
              </g>
            )}

            {/* Unit load at free end B */}
            <line
              x1={xEnd}
              y1={yBeam + 6}
              x2={xEnd}
              y2={yBeam + 28}
              stroke={PAL.green}
              strokeWidth={2}
              strokeDasharray="3 2"
              markerEnd="url(#cast-arr-g)"
            />
            <text x={xEnd - 6} y={yBeam + 26} fontSize={10.5} fontWeight={700} textAnchor="end" fill={PAL.green}>
              单位力 P̄=1 (求 Δ_B)
            </text>
          </g>
        ) : (
          <g>
            {/* L-frame unfolded representation banner + miniature L-frame icon */}
            <g transform="translate(86, 26)">
              <rect x={-10} y={44} width={20} height={7} fill={PAL.tintMuted} stroke={PAL.ink} strokeWidth={1.2} />
              <line x1={0} y1={44} x2={0} y2={14} stroke={PAL.ink} strokeWidth={3.2} />
              <line x1={0} y1={14} x2={72} y2={14} stroke={PAL.ink} strokeWidth={3.2} />
              <line x1={72 * aRatio} y1={-4} x2={72 * aRatio} y2={11} stroke={PAL.terra} strokeWidth={2} markerEnd="url(#cast-arr-t)" />
              <line x1={72} y1={17} x2={72} y2={34} stroke={PAL.green} strokeWidth={1.8} strokeDasharray="3 2" markerEnd="url(#cast-arr-g)" />
              <text x={-16} y={48} fontSize={10} fontWeight={700} fill={PAL.ink}>
                A
              </text>
              <text x={-12} y={14} fontSize={10} fontWeight={700} fill={PAL.ink}>
                B
              </text>
              <text x={78} y={17} fontSize={10} fontWeight={700} fill={PAL.ink}>
                C
              </text>
            </g>
            <text x={200} y={48} fontSize={11} fontWeight={600} fill={PAL.ink}>
              将直角刚架沿角点 B 展开为两段：左段为竖柱 AB (长 h=2m)，右段为横梁 BC (长 L=4m)
            </text>
            <text x={200} y={66} fontSize={10.5} fill={PAL.green}>
              分段图乘求和：Δ_C = (Ω₁·y_C1 + Ω₂·y_C2) / EI
            </text>
          </g>
        )}

        {/* ========= MIDDLE STRIP: M_P DIAGRAM ========= */}
        <line x1={12} y1={90} x2={W - 12} y2={90} stroke={PAL.grid} />
        <text x={14} y={108} fontSize={12} fontWeight={700} fill={PAL.blue}>
          ② 实际载荷弯矩图 |M_P|（取面积 Ω 与形心 C）
        </text>
        <line x1={xStart} y1={yMpBase} x2={xEnd} y2={yMpBase} stroke={PAL.ink} strokeWidth={1.3} />

        {/* ========= BOTTOM STRIP: UNIT LOAD M_BAR DIAGRAM ========= */}
        <line x1={12} y1={222} x2={W - 12} y2={222} stroke={PAL.grid} />
        <text x={14} y={240} fontSize={12} fontWeight={700} fill={PAL.green}>
          ③ 单位载荷直线弯矩图 |M̄|（在形心正下方读取标高 y_C）
        </text>
        <line x1={xStart} y1={yMbarBase} x2={xEnd} y2={yMbarBase} stroke={PAL.ink} strokeWidth={1.3} />

        {preset !== 'frame-L' ? (
          <g>
            {/* M_P shape */}
            {preset === 'cantilever-end' ? (
              <polygon
                points={`${xStart},${yMpBase} ${xStart},${yMpBase - (calc.mPeak / mpMaxRef) * mpMaxH} ${mapCantX(a)},${yMpBase}`}
                fill={PAL.tintBlue}
                stroke={PAL.blue}
                strokeWidth={2.2}
              />
            ) : (
              <path d={udlPath} fill={PAL.tintBlue} stroke={PAL.blue} strokeWidth={2.2} />
            )}

            {/* Peak M_P label */}
            <text
              x={xStart - 6}
              y={yMpBase - (calc.mPeak / mpMaxRef) * mpMaxH + 4}
              fontSize={10}
              fontWeight={700}
              textAnchor="end"
              fill={PAL.blue}
            >
              {fmt(calc.mPeak, 1)}
            </text>

            {/* Area label inside M_P */}
            <text
              x={mapCantX(calc.xC) + 12}
              y={yMpBase - ((calc.mPeak / mpMaxRef) * mpMaxH) * 0.34}
              fontSize={11}
              fontWeight={700}
              fill={PAL.blue}
            >
              Ω = {fmt(calc.omega, 1)}
            </text>

            {/* Unit M_bar straight line triangle */}
            <polygon
              points={`${xStart},${yMbarBase} ${xStart},${yMbarBase - mbarMaxH} ${xEnd},${yMbarBase}`}
              fill={PAL.tintGreen}
              stroke={PAL.green}
              strokeWidth={2.2}
            />
            <text x={xStart - 6} y={yMbarBase - mbarMaxH + 4} fontSize={10} fontWeight={700} textAnchor="end" fill={PAL.green}>
              L={L}
            </text>

            {/* Vertical alignment projection from Centroid C straight down to y_C! */}
            {(() => {
              const pxC = mapCantX(calc.xC);
              const pyCentroidMp = yMpBase - ((calc.mPeak / mpMaxRef) * mpMaxH) * (preset === 'cantilever-end' ? 0.33 : 0.25);
              const pyYcTop = yMbarBase - (calc.yC / L) * mbarMaxH;
              return (
                <g>
                  <line
                    x1={pxC}
                    y1={pyCentroidMp}
                    x2={pxC}
                    y2={yMbarBase}
                    stroke={PAL.terra}
                    strokeWidth={1.6}
                    strokeDasharray="5 3"
                  />
                  {/* Centroid dot */}
                  <circle cx={pxC} cy={pyCentroidMp} r={5} fill={PAL.terra} stroke={PAL.paper} strokeWidth={1.5} />
                  <text x={pxC} y={yMpBase + 15} fontSize={10.5} fontWeight={700} textAnchor="middle" fill={PAL.terra}>
                    形心 x_C = {fmt(calc.xC, 2)} m
                  </text>

                  {/* Highlighted ordinate segment y_C */}
                  <line x1={pxC} y1={yMbarBase} x2={pxC} y2={pyYcTop} stroke={PAL.terra} strokeWidth={3.4} />
                  <circle cx={pxC} cy={pyYcTop} r={4.5} fill={PAL.terra} stroke={PAL.paper} strokeWidth={1.4} />
                  <text x={pxC + 10} y={(yMbarBase + pyYcTop) / 2 + 4} fontSize={11} fontWeight={700} fill={PAL.terra}>
                    y_C = {fmt(calc.yC, 2)} m
                  </text>
                </g>
              );
            })()}
          </g>
        ) : (
          /* Unfolded L-Frame two-segment graph multiplication */
          <g>
            {/* Segment divider at corner B */}
            <line x1={colSplitX} y1={104} x2={colSplitX} y2={356} stroke={PAL.ink} strokeDasharray="4 3" />
            <text x={(xStart + colSplitX) / 2} y={358} fontSize={10.5} fontWeight={700} textAnchor="middle" fill={PAL.ink}>
              竖柱 AB 段 (h = 2 m)
            </text>
            <text x={(colSplitX + xEnd) / 2} y={358} fontSize={10.5} fontWeight={700} textAnchor="middle" fill={PAL.ink}>
              横梁 BC 段 (L = 4 m)
            </text>

            {/* M_P Column Rectangle */}
            {(() => {
              const hMp = (calc.mPeak / mpMaxRef) * mpMaxH;
              const pxC1 = (xStart + colSplitX) / 2;
              const pxC2 = mapFrameBeamX(calc.xC);
              const pyYc2 = yMbarBase - (calc.yC / L) * mbarMaxH;
              return (
                <g>
                  {/* Column M_P rect */}
                  <rect
                    x={xStart}
                    y={yMpBase - hMp}
                    width={colSplitX - xStart}
                    height={hMp}
                    fill={PAL.tintBlue}
                    stroke={PAL.blue}
                    strokeWidth={2}
                  />
                  <text x={xStart - 6} y={yMpBase - hMp + 4} fontSize={10} fontWeight={700} textAnchor="end" fill={PAL.blue}>
                    {fmt(calc.mPeak, 0)}
                  </text>
                  <text x={pxC1} y={yMpBase - hMp / 2 - 8} fontSize={10} fontWeight={700} textAnchor="middle" fill={PAL.blue}>
                    Ω₁={fmt(calc.omega2, 0)}
                  </text>

                  {/* Beam M_P triangle */}
                  <polygon
                    points={`${colSplitX},${yMpBase} ${colSplitX},${yMpBase - hMp} ${mapFrameBeamX(a)},${yMpBase}`}
                    fill={PAL.tintBlue}
                    stroke={PAL.blue}
                    strokeWidth={2}
                  />
                  <text x={pxC2 + 12} y={yMpBase - hMp * 0.35} fontSize={10} fontWeight={700} fill={PAL.blue}>
                    Ω₂={fmt(calc.omega, 1)}
                  </text>

                  {/* Unit M_bar Column Rectangle (height = L) */}
                  <rect
                    x={xStart}
                    y={yMbarBase - mbarMaxH}
                    width={colSplitX - xStart}
                    height={mbarMaxH}
                    fill={PAL.tintGreen}
                    stroke={PAL.green}
                    strokeWidth={2}
                  />
                  <text x={xStart - 6} y={yMbarBase - mbarMaxH + 4} fontSize={10} fontWeight={700} textAnchor="end" fill={PAL.green}>
                    L={L}
                  </text>

                  {/* Unit M_bar Beam Triangle */}
                  <polygon
                    points={`${colSplitX},${yMbarBase} ${colSplitX},${yMbarBase - mbarMaxH} ${xEnd},${yMbarBase}`}
                    fill={PAL.tintGreen}
                    stroke={PAL.green}
                    strokeWidth={2}
                  />

                  {/* Alignment 1 (Column centroid) */}
                  <line x1={pxC1} y1={yMpBase - hMp / 2} x2={pxC1} y2={yMbarBase} stroke={PAL.terra} strokeWidth={1.5} strokeDasharray="4 3" />
                  <circle cx={pxC1} cy={yMpBase - hMp / 2} r={4.5} fill={PAL.terra} stroke={PAL.paper} strokeWidth={1.3} />
                  <line x1={pxC1} y1={yMbarBase} x2={pxC1} y2={yMbarBase - mbarMaxH} stroke={PAL.terra} strokeWidth={3.2} />
                  <circle cx={pxC1} cy={yMbarBase - mbarMaxH} r={4} fill={PAL.terra} />
                  <text x={pxC1 + 8} y={yMbarBase - mbarMaxH / 2 + 4} fontSize={10.5} fontWeight={700} fill={PAL.terra}>
                    y_C1={L}
                  </text>

                  {/* Alignment 2 (Beam centroid) */}
                  <line x1={pxC2} y1={yMpBase - hMp * 0.33} x2={pxC2} y2={yMbarBase} stroke={PAL.terra} strokeWidth={1.5} strokeDasharray="4 3" />
                  <circle cx={pxC2} cy={yMpBase - hMp * 0.33} r={4.5} fill={PAL.terra} stroke={PAL.paper} strokeWidth={1.3} />
                  <line x1={pxC2} y1={yMbarBase} x2={pxC2} y2={pyYc2} stroke={PAL.terra} strokeWidth={3.2} />
                  <circle cx={pxC2} cy={pyYc2} r={4} fill={PAL.terra} />
                  <text x={pxC2 + 8} y={(yMbarBase + pyYc2) / 2 + 4} fontSize={10.5} fontWeight={700} fill={PAL.terra}>
                    y_C2={fmt(calc.yC, 2)}
                  </text>
                </g>
              );
            })()}
          </g>
        )}

        {/* Live Result Callout Pill */}
        <rect x={436} y={248} width={186} height={46} rx={4} fill="#F2EFE8" stroke={PAL.terra} />
        <text x={529} y={266} fontSize={10.5} fontWeight={700} textAnchor="middle" fill={PAL.terra}>
          Δ = {fmt(calc.deltaEI, 1)} / EI
        </text>
        <text x={529} y={284} fontSize={10} textAnchor="middle" fill={PAL.ink}>
          (EI=2000 时 ≈ {fmt(calc.deltaMm, 2)} mm)
        </text>
      </svg>
    </LabShell>
  );
}

/* ============================================================================
 * 6. zpy-wheatstone: 电阻应变片惠斯通电桥组桥与温度补偿仿真实验室
 * ============================================================================ */

type LoadingMode = 'tension' | 'bending' | 'torsion' | 'combined';
type BridgePreset = 'quarter' | 'half-temp' | 'half-bend' | 'full-bend' | 'full-torsion';

interface GaugeArmInfo {
  id: 'R1' | 'R2' | 'R3' | 'R4';
  active: boolean;
  sign: 1 | -1;
  placement: string;
  strain: number;
}

function WheatstoneBridgeLab({ onJumpToExam }: LabWidgetProps) {
  const [loading, setLoading] = useState<LoadingMode>('combined');
  const [bridge, setBridge] = useState<BridgePreset>('half-bend');
  const [tempDrift, setTempDrift] = useState(true);
  const [baseMicro, setBaseMicro] = useState(200); // με

  const nu = 0.3;
  const epsT = tempDrift ? 120 : 0; // thermal apparent strain (με)

  const handleReset = () => {
    setLoading('combined');
    setBridge('half-bend');
    setTempDrift(true);
    setBaseMicro(200);
  };

  // True physical strain components on specimen
  const epsA = loading === 'tension' ? baseMicro : loading === 'combined' ? 0.6 * baseMicro : 0;
  const epsB = loading === 'bending' || loading === 'combined' ? baseMicro : 0;
  const epsTor = loading === 'torsion' ? baseMicro : 0;

  const bridgeEval = useMemo(() => {
    const epsTop0 = epsA + epsB + epsT;
    const epsBot0 = epsA - epsB + epsT;
    const epsTopP45 = ((1 - nu) / 2) * (epsA + epsB) + epsTor + epsT;
    const epsTopM45 = ((1 - nu) / 2) * (epsA + epsB) - epsTor + epsT;
    const epsBotP45 = ((1 - nu) / 2) * (epsA - epsB) + epsTor + epsT;
    const epsBotM45 = ((1 - nu) / 2) * (epsA - epsB) - epsTor + epsT;

    let arms: GaugeArmInfo[];
    let axialCanceled: boolean;
    let bendCanceled: boolean;
    let tempCanceled: boolean;
    let formulaLatex: string;
    let bridgeTitle: string;

    if (bridge === 'quarter') {
      arms = [
        { id: 'R1', active: true, sign: 1, placement: '上表面 0°', strain: epsTop0 },
        { id: 'R2', active: false, sign: -1, placement: '机内固定', strain: 0 },
        { id: 'R3', active: false, sign: 1, placement: '机内固定', strain: 0 },
        { id: 'R4', active: false, sign: -1, placement: '机内固定', strain: 0 },
      ];
      axialCanceled = false;
      bendCanceled = false;
      tempCanceled = false;
      formulaLatex = '\\varepsilon_{\\text{read}} = \\varepsilon_1 = \\varepsilon_a + \\varepsilon_b + \\varepsilon_T';
      bridgeTitle = '1/4 桥（单工作片）';
    } else if (bridge === 'half-temp') {
      arms = [
        { id: 'R1', active: true, sign: 1, placement: '上表面 0°', strain: epsTop0 },
        { id: 'R2', active: true, sign: -1, placement: '无载补偿块', strain: epsT },
        { id: 'R3', active: false, sign: 1, placement: '机内固定', strain: 0 },
        { id: 'R4', active: false, sign: -1, placement: '机内固定', strain: 0 },
      ];
      axialCanceled = false;
      bendCanceled = false;
      tempCanceled = true;
      formulaLatex = '\\varepsilon_{\\text{read}} = \\varepsilon_1 - \\varepsilon_2 = \\varepsilon_a + \\varepsilon_b';
      bridgeTitle = '半桥温度补偿';
    } else if (bridge === 'half-bend') {
      arms = [
        { id: 'R1', active: true, sign: 1, placement: '上表面 0°', strain: epsTop0 },
        { id: 'R2', active: true, sign: -1, placement: '下表面 0°', strain: epsBot0 },
        { id: 'R3', active: false, sign: 1, placement: '机内固定', strain: 0 },
        { id: 'R4', active: false, sign: -1, placement: '机内固定', strain: 0 },
      ];
      axialCanceled = true;
      bendCanceled = false;
      tempCanceled = true;
      formulaLatex = '\\varepsilon_{\\text{read}} = \\varepsilon_1 - \\varepsilon_2 = 2\\varepsilon_b';
      bridgeTitle = '半桥测弯（消轴消温）';
    } else if (bridge === 'full-bend') {
      arms = [
        { id: 'R1', active: true, sign: 1, placement: '上表面 0°', strain: epsTop0 },
        { id: 'R2', active: true, sign: -1, placement: '下表面 0°', strain: epsBot0 },
        { id: 'R3', active: true, sign: 1, placement: '上表面 0°', strain: epsTop0 },
        { id: 'R4', active: true, sign: -1, placement: '下表面 0°', strain: epsBot0 },
      ];
      axialCanceled = true;
      bendCanceled = false;
      tempCanceled = true;
      formulaLatex = '\\varepsilon_{\\text{read}} = \\varepsilon_1 - \\varepsilon_2 + \\varepsilon_3 - \\varepsilon_4 = 4\\varepsilon_b';
      bridgeTitle = '全桥测弯（4×灵敏度·消轴消温）';
    } else {
      arms = [
        { id: 'R1', active: true, sign: 1, placement: '上 +45°', strain: epsTopP45 },
        { id: 'R2', active: true, sign: -1, placement: '上 −45°', strain: epsTopM45 },
        { id: 'R3', active: true, sign: 1, placement: '下 +45°', strain: epsBotP45 },
        { id: 'R4', active: true, sign: -1, placement: '下 −45°', strain: epsBotM45 },
      ];
      axialCanceled = true;
      bendCanceled = true;
      tempCanceled = true;
      formulaLatex = '\\varepsilon_{\\text{read}} = \\varepsilon_1 - \\varepsilon_2 + \\varepsilon_3 - \\varepsilon_4 = 4\\varepsilon_{\\text{扭}}';
      bridgeTitle = '全桥 ±45° 测扭（消拉消弯消温）';
    }

    const epsRead = arms[0].strain - arms[1].strain + arms[2].strain - arms[3].strain;
    return { arms, epsRead, axialCanceled, bendCanceled, tempCanceled, formulaLatex, bridgeTitle };
  }, [bridge, epsA, epsB, epsTor, epsT]);

  const W = 640;
  const H = 316;

  // Bridge diamond center
  const bx = 486;
  const by = 148;
  const br = 82;

  const stateSummary = `${bridgeEval.bridgeTitle} | 读数 ε_read = ${fmt(bridgeEval.epsRead, 0)} με | 轴向:${
    bridgeEval.axialCanceled ? '已消' : '保留'
  } · 弯曲:${bridgeEval.bendCanceled ? '已消' : '保留'} · 温漂:${bridgeEval.tempCanceled ? '已消' : tempDrift ? '混入误差!' : '无温漂'}`;

  return (
    <LabShell
      labId="zpy-wheatstone"
      title="惠斯通电桥组桥与温度补偿仿真实验室"
      subtitle="选择试件载荷（纯拉 / 纯弯 / 纯扭 / 拉弯组合）与温度漂移 $\Delta T$，切换 5 种经典组桥方案，实时验证 $\varepsilon_{\text{read}} = \varepsilon_1 - \varepsilon_2 + \varepsilon_3 - \varepsilon_4$ 的加减抵消规律。"
      moduleTag="模块 6 · 基础力学实验"
      examProblemId="zpy-w-15-exp"
      onJumpToExam={onJumpToExam}
      onReset={handleReset}
      prediction={{
        question:
          '矩形截面梁同时承受轴向拉力与弯矩，且实验室温度升高 $\\Delta T$。为了**只测出纯弯应变**并自动消除轴向拉应变和温度漂移，应采用哪种组桥？',
        options: [
          '上表面贴 $R_1$，无受力补偿块贴 $R_2$（半桥温度补偿）',
          '上下表面沿 $0^\\circ$ 各贴一片，分别接入相邻桥臂 $R_1, R_2$（半桥测弯）',
          '上下表面沿 $0^\\circ$ 各贴一片，分别接入相对桥臂 $R_1, R_3$',
          '仅在上表面贴一片 $R_1$，其余接仪器内部电阻（1/4 桥）',
        ],
        correctIndex: 1,
        explanation:
          '电桥读数 $\\varepsilon_{\\text{read}}=\\varepsilon_1-\\varepsilon_2+\\varepsilon_3-\\varepsilon_4$：相邻桥臂相减，$(\\varepsilon_a+\\varepsilon_b+\\varepsilon_T)-(\\varepsilon_a-\\varepsilon_b+\\varepsilon_T)=2\\varepsilon_b$，同时抵消轴向应变和温度漂移，灵敏度还提高到 $2$ 倍！若接相对桥臂 $R_1,R_3$ 则会相加反而抵消弯矩。',
      }}
      experimentPrompt="在「拉弯组合 + 温漂开启」状态下，依次对比「1/4 桥」「半桥补偿」「半桥测弯」「全桥测弯」，观察电桥各臂读数如何逐项消除 $\varepsilon_T$ 和 $\varepsilon_a$；再切到「纯扭 + 全桥 ±45° 测扭」。"
      stateSummary={stateSummary}
      equations={[
        `$\\varepsilon_{\\text{read}} = \\varepsilon_1 - \\varepsilon_2 + \\varepsilon_3 - \\varepsilon_4 = ${fmt(bridgeEval.arms[0].strain, 0)} - (${fmt(bridgeEval.arms[1].strain, 0)}) + ${fmt(bridgeEval.arms[2].strain, 0)} - (${fmt(bridgeEval.arms[3].strain, 0)}) = ${fmt(bridgeEval.epsRead, 0)}\\,\\mu\\varepsilon$`,
        `$${bridgeEval.formulaLatex}$`,
        `$\\text{真实激励分量：}\\varepsilon_a=${fmt(epsA, 0)},\\;\\varepsilon_b=${fmt(epsB, 0)},\\;\\varepsilon_{\\text{扭}}=${fmt(epsTor, 0)},\\;\\varepsilon_T=${fmt(epsT, 0)}\\,\\mu\\varepsilon$`,
      ]}
      controls={
        <>
          <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', fontWeight: 600, color: PAL.muted, marginRight: '4px' }}>工况：</span>
            {(
              [
                ['tension', '纯拉'],
                ['bending', '纯弯'],
                ['torsion', '纯扭'],
                ['combined', '拉弯组合'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={loading === k ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
                onClick={() => setLoading(k)}
              >
                {lbl}
              </button>
            ))}
            <button
              type="button"
              className={tempDrift ? 'btn btn--accent-outline btn--xs' : 'btn btn--ghost btn--xs'}
              onClick={() => setTempDrift((v) => !v)}
            >
              {tempDrift ? '温度漂移 ΔT：开启 (+120 με)' : '温度漂移 ΔT：关闭'}
            </button>
          </div>

          <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', fontWeight: 600, color: PAL.muted, marginRight: '4px' }}>组桥：</span>
            {(
              [
                ['quarter', '1/4 桥'],
                ['half-temp', '半桥补偿'],
                ['half-bend', '半桥测弯消温'],
                ['full-bend', '全桥测弯消轴消温'],
                ['full-torsion', '全桥 ±45° 测扭'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={bridge === k ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
                onClick={() => setBridge(k)}
              >
                {lbl}
              </button>
            ))}
          </div>

          <label className="lab-slider" style={{ gridColumn: '1 / -1' }}>
            <div className="lab-slider__top">
              <span>基准载荷应变幅值 ε₀</span>
              <span className="lab-slider__val">{baseMicro} με</span>
            </div>
            <input
              type="range"
              min={100}
              max={400}
              step={20}
              value={baseMicro}
              onChange={(e) => setBaseMicro(Number(e.target.value))}
            />
          </label>
        </>
      }
    >
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="试件应变片贴片方位与惠斯通四臂电桥原理图">
        <defs>
          <marker id="ws-arr-t" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill={PAL.terra} />
          </marker>
          <marker id="ws-arr-b" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill={PAL.blue} />
          </marker>
        </defs>
        <rect x={0} y={0} width={W} height={H} fill={PAL.paper} />

        {/* ========= LEFT PANEL: SPECIMEN & STRAIN GAUGE PLACEMENT ========= */}
        <text x={16} y={24} fontSize={12} fontWeight={700} fill={PAL.ink}>
          试件受力与贴片方案（蓝: +桥臂 · 红: −桥臂）
        </text>

        {/* Specimen bar / shaft */}
        <rect x={70} y={96} width={200} height={68} rx={loading === 'torsion' ? 14 : 3} fill="#EAE4D8" stroke={PAL.ink} strokeWidth={2} />
        {/* Neutral axis */}
        <line x1={62} y1={130} x2={278} y2={130} stroke={PAL.muted} strokeDasharray="5 3" strokeWidth={1} />
        <text x={170} y={134} fontSize={9.5} textAnchor="middle" fill={PAL.muted}>
          中性轴 / 轴线
        </text>

        {/* Loading arrows */}
        {(loading === 'tension' || loading === 'combined') && (
          <g>
            <line x1={66} y1={130} x2={26} y2={130} stroke={PAL.terra} strokeWidth={2.4} markerEnd="url(#ws-arr-t)" />
            <line x1={274} y1={130} x2={314} y2={130} stroke={PAL.terra} strokeWidth={2.4} markerEnd="url(#ws-arr-t)" />
            <text x={32} y={120} fontSize={10} fontWeight={700} fill={PAL.terra}>
              F_N
            </text>
            <text x={294} y={120} fontSize={10} fontWeight={700} fill={PAL.terra}>
              F_N
            </text>
          </g>
        )}

        {(loading === 'bending' || loading === 'combined') && (
          <g>
            {/* Left CCW couple & Right CW couple -> top tension, bottom compression */}
            <path d="M 52 98 A 28 28 0 0 0 52 162" fill="none" stroke={PAL.blue} strokeWidth={2.2} markerEnd="url(#ws-arr-b)" />
            <path d="M 288 98 A 28 28 0 0 1 288 162" fill="none" stroke={PAL.blue} strokeWidth={2.2} markerEnd="url(#ws-arr-b)" />
            <text x={170} y={84} fontSize={10} fontWeight={600} textAnchor="middle" fill={PAL.blue}>
              上表面受拉 (+ε_b) · 下表面受压 (−ε_b)
            </text>
          </g>
        )}

        {loading === 'torsion' && (
          <g>
            <path d="M 54 102 C 36 116, 36 144, 54 158" fill="none" stroke={PAL.terra} strokeWidth={2.2} markerEnd="url(#ws-arr-t)" />
            <path d="M 286 158 C 304 144, 304 116, 286 102" fill="none" stroke={PAL.terra} strokeWidth={2.2} markerEnd="url(#ws-arr-t)" />
            <text x={170} y={84} fontSize={10} fontWeight={600} textAnchor="middle" fill={PAL.terra}>
              纯扭转 T：主应变沿 ±45° 方向 (±ε_扭)
            </text>
          </g>
        )}

        {/* Thermal drift badge */}
        {tempDrift && (
          <g>
            <rect x={16} y={40} width={144} height={22} rx={3} fill={PAL.tintTerra} stroke={PAL.terra} />
            <text x={88} y={55} fontSize={10} fontWeight={700} textAnchor="middle" fill={PAL.terra}>
              🌡 环境温升 ΔT (+120 με)
            </text>
          </g>
        )}

        {/* Strain gauges mounted on specimen */}
        {bridge !== 'full-torsion' ? (
          <g>
            {/* R1 on top 0 deg */}
            <rect x={126} y={99} width={34} height={12} rx={2} fill={PAL.blue} stroke={PAL.paper} strokeWidth={1.2} />
            <text x={143} y={108} fontSize={8.5} fontWeight={700} textAnchor="middle" fill={PAL.paper}>
              R1 0°
            </text>

            {/* R3 on top 0 deg if full-bend */}
            {bridge === 'full-bend' && (
              <>
                <rect x={182} y={99} width={34} height={12} rx={2} fill={PAL.blue} stroke={PAL.paper} strokeWidth={1.2} />
                <text x={199} y={108} fontSize={8.5} fontWeight={700} textAnchor="middle" fill={PAL.paper}>
                  R3 0°
                </text>
              </>
            )}

            {/* R2 on bottom 0 deg if half-bend or full-bend */}
            {(bridge === 'half-bend' || bridge === 'full-bend') && (
              <>
                <rect x={126} y={149} width={34} height={12} rx={2} fill={PAL.terra} stroke={PAL.paper} strokeWidth={1.2} />
                <text x={143} y={158} fontSize={8.5} fontWeight={700} textAnchor="middle" fill={PAL.paper}>
                  R2 0°
                </text>
              </>
            )}

            {/* R4 on bottom 0 deg if full-bend */}
            {bridge === 'full-bend' && (
              <>
                <rect x={182} y={149} width={34} height={12} rx={2} fill={PAL.terra} stroke={PAL.paper} strokeWidth={1.2} />
                <text x={199} y={158} fontSize={8.5} fontWeight={700} textAnchor="middle" fill={PAL.paper}>
                  R4 0°
                </text>
              </>
            )}

            {/* Dummy unloaded compensation block for half-temp */}
            {bridge === 'half-temp' && (
              <g>
                <rect x={100} y={190} width={140} height={36} rx={3} fill="#EAE4D8" stroke={PAL.muted} strokeDasharray="4 2" />
                <rect x={144} y={200} width={52} height={15} rx={2} fill={PAL.terra} />
                <text x={170} y={211} fontSize={8.5} fontWeight={700} textAnchor="middle" fill={PAL.paper}>
                  R2 补偿片
                </text>
                <text x={170} y={240} fontSize={9.5} textAnchor="middle" fill={PAL.muted}>
                  同材料无受力温度补偿块（仅受 ΔT）
                </text>
              </g>
            )}
          </g>
        ) : (
          /* ±45 deg torsion full-bridge gauges */
          <g>
            {/* Top +45 (R1) & -45 (R2) */}
            <g transform="translate(145, 111) rotate(-45)">
              <rect x={-14} y={-5} width={28} height={10} rx={2} fill={PAL.blue} />
            </g>
            <text x={122} y={114} fontSize={9} fontWeight={700} fill={PAL.blue}>
              R1(+45°)
            </text>
            <g transform="translate(195, 111) rotate(45)">
              <rect x={-14} y={-5} width={28} height={10} rx={2} fill={PAL.terra} />
            </g>
            <text x={212} y={114} fontSize={9} fontWeight={700} fill={PAL.terra}>
              R2(−45°)
            </text>

            {/* Bottom +45 (R3) & -45 (R4) */}
            <g transform="translate(145, 149) rotate(-45)">
              <rect x={-14} y={-5} width={28} height={10} rx={2} fill={PAL.blue} />
            </g>
            <text x={122} y={154} fontSize={9} fontWeight={700} fill={PAL.blue}>
              R3(+45°)
            </text>
            <g transform="translate(195, 149) rotate(45)">
              <rect x={-14} y={-5} width={28} height={10} rx={2} fill={PAL.terra} />
            </g>
            <text x={212} y={154} fontSize={9} fontWeight={700} fill={PAL.terra}>
              R4(−45°)
            </text>
          </g>
        )}

        {/* Cancellation status badges at bottom-left */}
        <g transform="translate(16, 256)">
          {(
            [
              { label: '轴向 ε_a', ok: bridgeEval.axialCanceled, okText: '已消除', keepText: '保留/混入' },
              { label: '弯曲 ε_b', ok: bridgeEval.bendCanceled, okText: '已消除', keepText: '保留测量' },
              { label: '温漂 ε_T', ok: bridgeEval.tempCanceled, okText: '自动消除', keepText: tempDrift ? '未消(误差!)' : '未补偿' },
            ] as const
          ).map((badge, i) => {
            const bxPos = i * 106;
            const isWarn = badge.label.includes('温漂') && !badge.ok && tempDrift;
            const strokeCol = isWarn ? PAL.terra : badge.ok ? PAL.green : PAL.blue;
            const fillCol = isWarn ? PAL.tintTerra : badge.ok ? PAL.tintGreen : PAL.tintBlue;
            return (
              <g key={badge.label} transform={`translate(${bxPos}, 0)`}>
                <rect x={0} y={0} width={100} height={42} rx={4} fill={fillCol} stroke={strokeCol} />
                <text x={50} y={16} fontSize={9.5} fontWeight={700} textAnchor="middle" fill={PAL.ink}>
                  {badge.label}
                </text>
                <text x={50} y={33} fontSize={10} fontWeight={700} textAnchor="middle" fill={strokeCol}>
                  {badge.ok ? `✓ ${badge.okText}` : badge.keepText}
                </text>
              </g>
            );
          })}
        </g>

        {/* Divider */}
        <line x1={342} y1={16} x2={342} y2={H - 16} stroke={PAL.grid} />

        {/* ========= RIGHT PANEL: 4-ARM WHEATSTONE BRIDGE SCHEMATIC ========= */}
        <text x={358} y={24} fontSize={12} fontWeight={700} fill={PAL.ink}>
          惠斯通四臂电桥原理图
        </text>

        {/* Bridge diamond wires: Top (bx, by-br), Right (bx+br, by), Bottom (bx, by+br), Left (bx-br, by) */}
        <polygon
          points={`${bx},${by - br} ${bx + br},${by} ${bx},${by + br} ${bx - br},${by}`}
          fill="none"
          stroke={PAL.ink}
          strokeWidth={1.6}
        />

        {/* Excitation U leads top & bottom */}
        <line x1={bx} y1={by - br} x2={bx} y2={by - br - 18} stroke={PAL.ink} strokeWidth={1.6} />
        <line x1={bx} y1={by + br} x2={bx} y2={by + br + 18} stroke={PAL.ink} strokeWidth={1.6} />
        <text x={bx} y={by - br - 22} fontSize={10.5} fontWeight={700} textAnchor="middle" fill={PAL.ink}>
          +U (供桥电压)
        </text>
        <text x={bx} y={by + br + 30} fontSize={10.5} fontWeight={700} textAnchor="middle" fill={PAL.ink}>
          −U (地)
        </text>

        {/* Center meter bridge */}
        <line x1={bx - br} y1={by} x2={bx + br} y2={by} stroke={PAL.muted} strokeWidth={1.4} strokeDasharray="3 2" />
        <rect x={bx - 48} y={by - 18} width={96} height={36} rx={5} fill={PAL.paper} stroke={PAL.ink} strokeWidth={1.8} />
        <text x={bx} y={by - 3} fontSize={9.5} fontWeight={600} textAnchor="middle" fill={PAL.muted}>
          应变仪读数
        </text>
        <text x={bx} y={by + 12} fontSize={12} fontWeight={700} textAnchor="middle" fill={PAL.terra}>
          {fmt(bridgeEval.epsRead, 0)} με
        </text>

        {/* 4 bridge arm boxes: R1 (top-left), R2 (top-right), R3 (bottom-right), R4 (bottom-left) */}
        {(
          [
            { idx: 0, x: bx - br * 0.54, y: by - br * 0.54, signTxt: '+' },
            { idx: 1, x: bx + br * 0.54, y: by - br * 0.54, signTxt: '−' },
            { idx: 2, x: bx + br * 0.54, y: by + br * 0.54, signTxt: '+' },
            { idx: 3, x: bx - br * 0.54, y: by + br * 0.54, signTxt: '−' },
          ] as const
        ).map(({ idx, x, y, signTxt }) => {
          const arm = bridgeEval.arms[idx];
          const color = !arm.active ? PAL.muted : arm.sign > 0 ? PAL.blue : PAL.terra;
          const bg = !arm.active ? PAL.paper : arm.sign > 0 ? '#E4EDF5' : '#F6E6E0';
          return (
            <g key={arm.id}>
              <rect
                x={x - 35}
                y={y - 19}
                width={70}
                height={38}
                rx={4}
                fill={bg}
                stroke={color}
                strokeWidth={arm.active ? 2 : 1.2}
                strokeDasharray={arm.active ? undefined : '3 2'}
              />
              <text x={x} y={y - 4} fontSize={10} fontWeight={700} textAnchor="middle" fill={color}>
                {signTxt} {arm.id} ({arm.active ? `${fmt(arm.strain, 0)}` : '0'})
              </text>
              <text x={x} y={y + 11} fontSize={8.5} textAnchor="middle" fill={PAL.muted}>
                {arm.placement}
              </text>
            </g>
          );
        })}

        {/* Corner bridge nodes */}
        {[
          [bx, by - br],
          [bx + br, by],
          [bx, by + br],
          [bx - br, by],
        ].map(([nx, ny], i) => (
          <circle key={i} cx={nx} cy={ny} r={3.5} fill={PAL.ink} />
        ))}

        {/* Bottom formula reminder */}
        <text x={bx} y={H - 14} fontSize={10.5} fontWeight={700} textAnchor="middle" fill={PAL.ink}>
          ε_read = ε₁ − ε₂ + ε₃ − ε₄
        </text>
      </svg>
    </LabShell>
  );
}

/* ============================================================================
 * 7. zpy-impact-factor: 冲击动荷系数 K_d 与突加载荷陷阱实验室
 * ============================================================================ */

function ImpactFactorLab({ onJumpToExam }: LabWidgetProps) {
  const [h, setH] = useState(20); // mm drop height (0..100)
  const [deltaSt, setDeltaSt] = useState(5); // mm static deflection (1..20)

  const handleReset = () => {
    setH(20);
    setDeltaSt(5);
  };

  const ratio = h / deltaSt;
  const Kd = 1 + Math.sqrt(1 + 2 * ratio);
  const deltaD = Kd * deltaSt;
  const isSuddenLoad = h === 0;

  const W = 640;
  const H = 310;

  // Right chart: Kd vs h/delta_st curve
  const chart = useMemo(() => {
    const gx0 = 362;
    const gx1 = 616;
    const gyTop = 44;
    const gyBot = 258;
    const uMax = Math.max(20, Math.ceil((ratio * 1.18) / 5) * 5);
    const kdMax = Math.max(8, Math.ceil((1 + Math.sqrt(1 + 2 * uMax)) * 1.08));

    const mapUX = (u: number) => gx0 + (u / uMax) * (gx1 - gx0);
    const mapKY = (k: number) => gyBot - (k / kdMax) * (gyBot - gyTop);

    const pts: string[] = [];
    for (let i = 0; i <= 70; i += 1) {
      const u = (uMax * i) / 70;
      const k = 1 + Math.sqrt(1 + 2 * u);
      pts.push(`${mapUX(u).toFixed(1)},${mapKY(k).toFixed(1)}`);
    }

    return { gx0, gx1, gyTop, gyBot, uMax, kdMax, mapUX, mapKY, pts: pts.join(' ') };
  }, [ratio]);

  // Left physical rig geometry
  const beamX0 = 34;
  const beamX1 = 236;
  const beamMidX = (beamX0 + beamX1) / 2;
  const yBeam0 = 166;

  // Visual scaling for drop height & beam deflection
  const hPx = (h / 100) * 86;
  const maxDeflRef = Math.max(deltaD, 35);
  const deflPxPerMm = 72 / maxDeflRef;
  const stPx = deltaSt * deflPxPerMm;
  const dynPx = deltaD * deflPxPerMm;

  const stateSummary = `${
    isSuddenLoad ? '⚡ 突加载荷 h=0！K_d=2.00（绝非 1.00）' : `自由下落 h=${h}mm`
  } · 静挠度 Δ_st=${deltaSt}mm (h/Δ_st=${fmt(ratio, 2)}) | 动荷系数 K_d=${fmt(Kd, 2)} | 最大动挠度 Δ_d=${fmt(deltaD, 1)}mm`;

  return (
    <LabShell
      labId="zpy-impact-factor"
      title="冲击动荷系数 K_d 与突加载荷陷阱实验室"
      subtitle="调节下落高度 $h$（支持一键直达 $h=0$ 突加载荷）与静挠度 $\Delta_{\mathrm{st}}$，同步观察能量守恒推导、静/动变形对比以及 $K_d(h/\Delta_{\mathrm{st}})$ 增长曲线。"
      moduleTag="模块 6 · 动载荷"
      examProblemId="zpy-w-15-nonlin"
      onJumpToExam={onJumpToExam}
      onReset={handleReset}
      prediction={{
        question:
          '将质量为 $m$ 的重物轻轻贴放在未变形弹性梁跨中表面，然后由静止突然松手（下落高度 $h=0$，即**突加载荷**），梁的最大动挠度 $\\Delta_d$ 与静挠度 $\\Delta_{\\mathrm{st}}$ 之比 $K_d$ 等于多少？',
        options: [
          '$K_d = 1$，因为下落高度 $h=0$，没有额外重力势能释放',
          '$K_d = 2$，重物下落至静平衡位置时已获得动能，会继续下冲至 $2\\Delta_{\\mathrm{st}}$',
          '$K_d = \\sqrt{2} \\approx 1.414$',
          '取决于梁的抗弯刚度 $EI$，梁越刚硬则 $K_d$ 越小',
        ],
        correctIndex: 1,
        explanation:
          '由机械能守恒 $mg(0+\\Delta_d)=\\frac{1}{2}k\\Delta_d^2$ 且 $mg=k\\Delta_{\\mathrm{st}}$，消去 $k$ 得 $\\Delta_d=2\\Delta_{\\mathrm{st}}$，即 $K_d=1+\\sqrt{1+2\\cdot 0/\\Delta_{\\mathrm{st}}}=2$！工程减冲的秘诀反而是**增大静变形 $\\Delta_{\\mathrm{st}}$**（加弹簧缓冲），以降低 $K_d$ 与冲击动应力！',
      }}
      experimentPrompt="先点击「一键设为突加载荷 h=0」验证 $K_d=2$ 陷阱；再固定 $h=40\,\text{mm}$，把 $\Delta_{\mathrm{st}}$ 从 $2\,\text{mm}$ 调大到 $15\,\text{mm}$，观察为何「变软反而大幅降低动荷系数 $K_d$ 与冲击力」。"
      stateSummary={stateSummary}
      equations={[
        `$K_d = 1 + \\sqrt{1 + \\frac{2h}{\\Delta_{\\mathrm{st}}}} = 1 + \\sqrt{1 + \\frac{2\\times ${h}}{${deltaSt}}} = ${fmt(Kd, 2)}$`,
        `$\\Delta_d = K_d\\,\\Delta_{\\mathrm{st}} = ${fmt(Kd, 2)}\\times ${deltaSt} = ${fmt(deltaD, 1)}\\,\\text{mm},\\quad \\frac{\\sigma_d}{\\sigma_{\\mathrm{st}}} = K_d = ${fmt(Kd, 2)}$`,
        isSuddenLoad
          ? `$\\text{突加载荷陷阱：}h = 0 \\implies K_d = 1 + \\sqrt{1 + 0} = 2.00\\;(\\text{最大动应力是静载的 }2\\text{ 倍！})$`
          : `$\\text{能量守恒：}mg(h + \\Delta_d) = \\frac{1}{2}k\\Delta_d^2,\\quad \\frac{h}{\\Delta_{\\mathrm{st}}} = ${fmt(ratio, 2)}$`,
      ]}
      controls={
        <>
          <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              className={isSuddenLoad ? 'btn btn--primary btn--xs' : 'btn btn--accent-outline btn--xs'}
              onClick={() => setH(0)}
            >
              ⚡ 一键设为突加载荷 (h = 0 → K_d = 2)
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--xs"
              onClick={() => {
                setH(40);
                setDeltaSt(2);
              }}
            >
              硬梁脆冲 (h=40, Δ_st=2)
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--xs"
              onClick={() => {
                setH(40);
                setDeltaSt(16);
              }}
            >
              加弹簧缓冲 (h=40, Δ_st=16)
            </button>
          </div>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>重物自由下落高度 h</span>
              <span className="lab-slider__val">
                {h} mm {isSuddenLoad ? '(突加载荷!)' : ''}
              </span>
            </div>
            <input type="range" min={0} max={100} step={1} value={h} onChange={(e) => setH(Number(e.target.value))} />
          </label>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>弹性系统静挠度 Δ_st</span>
              <span className="lab-slider__val">{deltaSt} mm</span>
            </div>
            <input
              type="range"
              min={1}
              max={20}
              step={1}
              value={deltaSt}
              onChange={(e) => setDeltaSt(Number(e.target.value))}
            />
          </label>
        </>
      }
    >
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="落锤冲击弹性梁与动荷系数 K_d 曲线图">
        <defs>
          <marker id="imp-arr-k" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill={PAL.ink} />
          </marker>
          <marker id="imp-arr-t" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill={PAL.terra} />
          </marker>
        </defs>
        <rect x={0} y={0} width={W} height={H} fill={PAL.paper} />

        {/* ========= LEFT PANEL: FALLING MASS + ELASTIC BEAM + BAR COMPARE ========= */}
        <text x={16} y={24} fontSize={12} fontWeight={700} fill={PAL.ink}>
          自由落体冲击装置与静/动挠度对比
        </text>

        {/* Falling mass block */}
        {(() => {
          const blockH = 26;
          const blockW = 40;
          const blockBotY = yBeam0 - 4 - hPx;
          const blockTopY = blockBotY - blockH;
          return (
            <g>
              <rect
                x={beamMidX - blockW / 2}
                y={blockTopY}
                width={blockW}
                height={blockH}
                rx={3}
                fill={isSuddenLoad ? PAL.terra : PAL.blue}
                stroke={PAL.ink}
                strokeWidth={1.6}
              />
              <text x={beamMidX} y={blockTopY + 17} fontSize={11} fontWeight={700} textAnchor="middle" fill={PAL.paper}>
                m
              </text>

              {/* Drop height dimension h */}
              {h > 0 ? (
                <g>
                  <line
                    x1={beamMidX}
                    y1={blockBotY + 2}
                    x2={beamMidX}
                    y2={yBeam0 - 8}
                    stroke={PAL.terra}
                    strokeWidth={1.8}
                    strokeDasharray="3 2"
                    markerEnd="url(#imp-arr-t)"
                  />
                  <text x={beamMidX + 26} y={(blockBotY + yBeam0) / 2 + 4} fontSize={10.5} fontWeight={700} fill={PAL.terra}>
                    h = {h} mm
                  </text>
                </g>
              ) : (
                <g>
                  <rect x={beamMidX - 78} y={blockTopY - 30} width={156} height={22} rx={3} fill={PAL.tintTerra} stroke={PAL.terra} />
                  <text x={beamMidX} y={blockTopY - 15} fontSize={10.5} fontWeight={700} textAnchor="middle" fill={PAL.terra}>
                    突加载荷 h=0 → K_d=2.00!
                  </text>
                </g>
              )}
            </g>
          );
        })()}

        {/* Unloaded beam baseline */}
        <line x1={beamX0} y1={yBeam0} x2={beamX1} y2={yBeam0} stroke={PAL.ink} strokeWidth={1.6} strokeDasharray="4 3" />

        {/* Dynamic overshoot shaded zone */}
        <path
          d={`M ${beamX0} ${yBeam0} Q ${beamMidX} ${yBeam0 + 2 * dynPx} ${beamX1} ${yBeam0} Q ${beamMidX} ${yBeam0 + 2 * stPx} ${beamX0} ${yBeam0} Z`}
          fill={PAL.tintTerra}
        />

        {/* Static deflection curve (dashed blue) */}
        <path
          d={`M ${beamX0} ${yBeam0} Q ${beamMidX} ${yBeam0 + 2 * stPx} ${beamX1} ${yBeam0}`}
          fill="none"
          stroke={PAL.blue}
          strokeWidth={2}
          strokeDasharray="5 3"
        />

        {/* Max dynamic deflection curve (solid terracotta) */}
        <path
          d={`M ${beamX0} ${yBeam0} Q ${beamMidX} ${yBeam0 + 2 * dynPx} ${beamX1} ${yBeam0}`}
          fill="none"
          stroke={PAL.terra}
          strokeWidth={2.8}
        />

        {/* Supports */}
        <polygon points={`${beamX0},${yBeam0} ${beamX0 - 8},${yBeam0 + 13} ${beamX0 + 8},${yBeam0 + 13}`} fill="none" stroke={PAL.ink} strokeWidth={1.5} />
        <polygon points={`${beamX1},${yBeam0} ${beamX1 - 8},${yBeam0 + 13} ${beamX1 + 8},${yBeam0 + 13}`} fill="none" stroke={PAL.ink} strokeWidth={1.5} />

        {/* Vertical midspan markers */}
        <circle cx={beamMidX} cy={yBeam0 + stPx} r={3.5} fill={PAL.blue} />
        <circle cx={beamMidX} cy={yBeam0 + dynPx} r={4.2} fill={PAL.terra} />

        {/* Side-by-side Deflection Comparison Bars */}
        <g transform="translate(258, 166)">
          <line x1={-6} y1={0} x2={64} y2={0} stroke={PAL.ink} strokeWidth={1.1} />
          {/* Static bar */}
          <rect x={2} y={0} width={22} height={Math.max(4, stPx)} fill={PAL.blue} opacity={0.85} />
          <text x={13} y={Math.max(4, stPx) + 13} fontSize={9.5} fontWeight={700} textAnchor="middle" fill={PAL.blue}>
            Δ_st
          </text>
          <text x={13} y={Math.max(4, stPx) + 25} fontSize={9} textAnchor="middle" fill={PAL.blue}>
            {deltaSt}
          </text>

          {/* Dynamic bar */}
          <rect x={34} y={0} width={22} height={Math.max(8, dynPx)} fill={PAL.terra} opacity={0.9} />
          <text x={45} y={Math.max(8, dynPx) + 13} fontSize={9.5} fontWeight={700} textAnchor="middle" fill={PAL.terra}>
            Δ_d
          </text>
          <text x={45} y={Math.max(8, dynPx) + 25} fontSize={9} textAnchor="middle" fill={PAL.terra}>
            {fmt(deltaD, 1)}
          </text>
        </g>

        <text x={135} y={292} fontSize={10.5} fontWeight={600} textAnchor="middle" fill={PAL.ink}>
          蓝虚线: 静挠度 Δ_st={deltaSt}mm · 红实线: 动挠度 Δ_d={fmt(deltaD, 1)}mm
        </text>

        {/* Divider */}
        <line x1={332} y1={16} x2={332} y2={H - 16} stroke={PAL.grid} />

        {/* ========= RIGHT PANEL: K_d vs h/Delta_st CURVE ========= */}
        <text x={348} y={24} fontSize={12} fontWeight={700} fill={PAL.ink}>
          动荷系数曲线 K_d = 1 + √(1 + 2h / Δ_st)
        </text>

        {/* Horizontal reference lines K_d = 1 and K_d = 2 */}
        <line x1={chart.gx0} y1={chart.mapKY(1)} x2={chart.gx1} y2={chart.mapKY(1)} stroke={PAL.muted} strokeDasharray="3 3" />
        <text x={chart.gx1} y={chart.mapKY(1) - 4} fontSize={9.5} textAnchor="end" fill={PAL.muted}>
          静载基准 K_d = 1
        </text>

        <line x1={chart.gx0} y1={chart.mapKY(2)} x2={chart.gx1} y2={chart.mapKY(2)} stroke={PAL.green} strokeDasharray="4 3" />
        <text x={chart.gx1} y={chart.mapKY(2) - 4} fontSize={9.5} fontWeight={600} textAnchor="end" fill={PAL.green}>
          突加下限 K_d = 2 (h = 0)
        </text>

        {/* Axes */}
        <line x1={chart.gx0} y1={chart.gyTop} x2={chart.gx0} y2={chart.gyBot} stroke={PAL.ink} strokeWidth={1.3} />
        <line x1={chart.gx0} y1={chart.gyBot} x2={chart.gx1} y2={chart.gyBot} stroke={PAL.ink} strokeWidth={1.3} markerEnd="url(#imp-arr-k)" />

        {/* Y axis ticks */}
        {[1, 2, Math.round(chart.kdMax / 2), chart.kdMax]
          .filter((v, idx, arr) => arr.indexOf(v) === idx && v <= chart.kdMax)
          .map((kv) => (
            <text key={kv} x={chart.gx0 - 7} y={chart.mapKY(kv) + 4} fontSize={9.5} textAnchor="end" fill={kv === 2 ? PAL.green : PAL.muted}>
              {kv}
            </text>
          ))}

        {/* X axis ticks */}
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const uv = Math.round(chart.uMax * f);
          return (
            <text key={f} x={chart.mapUX(uv)} y={chart.gyBot + 15} fontSize={9.5} textAnchor="middle" fill={PAL.muted}>
              {uv}
            </text>
          );
        })}
        <text x={chart.gx1} y={chart.gyBot + 29} fontSize={10} fontWeight={700} textAnchor="end" fill={PAL.ink}>
          高度静挠度比 h / Δ_st
        </text>

        {/* Curve */}
        <polyline points={chart.pts} fill="none" stroke={PAL.blue} strokeWidth={2.5} />

        {/* Special sudden load point (0, 2) */}
        <circle cx={chart.mapUX(0)} cy={chart.mapKY(2)} r={4.5} fill={PAL.green} stroke={PAL.paper} strokeWidth={1.4} />

        {/* Current operating point */}
        <line
          x1={chart.mapUX(ratio)}
          y1={chart.mapKY(Kd)}
          x2={chart.mapUX(ratio)}
          y2={chart.gyBot}
          stroke={PAL.terra}
          strokeDasharray="3 2"
        />
        <line
          x1={chart.gx0}
          y1={chart.mapKY(Kd)}
          x2={chart.mapUX(ratio)}
          y2={chart.mapKY(Kd)}
          stroke={PAL.terra}
          strokeDasharray="3 2"
        />
        <circle cx={chart.mapUX(ratio)} cy={chart.mapKY(Kd)} r={5.5} fill={PAL.terra} stroke={PAL.paper} strokeWidth={1.6} />

        {/* Operating readout pill */}
        <rect x={chart.gx0 + 14} y={chart.gyTop + 4} width={164} height={42} rx={4} fill="#F2EFE8" stroke={PAL.terra} />
        <text x={chart.gx0 + 24} y={chart.gyTop + 21} fontSize={11} fontWeight={700} fill={PAL.terra}>
          当前 K_d = {fmt(Kd, 2)}
        </text>
        <text x={chart.gx0 + 24} y={chart.gyTop + 37} fontSize={9.5} fill={PAL.ink}>
          h/Δ_st = {fmt(ratio, 2)} · 动应力倍率 {fmt(Kd, 2)}×
        </text>
      </svg>
    </LabShell>
  );
}

/* ============================================================================
 * 8. zpy-combined-loading: 弯扭组合变形危险点应力状态与第三/第四强度理论校核
 * ============================================================================ */

function CombinedLoadingLab({ onJumpToExam }: LabWidgetProps) {
  const [M, setM] = useState(1.8); // kN·m
  const [T, setT] = useState(1.6); // kN·m
  const [D, setD] = useState(60); // mm
  const [alpha, setAlpha] = useState(0); // d / D
  const [sigmaAllow, setSigmaAllow] = useState(160); // MPa

  const handleReset = () => {
    setM(1.8);
    setT(1.6);
    setD(60);
    setAlpha(0);
    setSigmaAllow(160);
  };

  const alpha2 = alpha * alpha;
  const alpha4 = alpha2 * alpha2;
  const dInner = alpha * D;
  const Iz = (Math.PI * Math.pow(D, 4) * (1 - alpha4)) / 64; // mm^4
  const Ip = 2 * Iz; // mm^4
  const Wz = Iz / (D / 2); // mm^3
  const Wp = Ip / (D / 2); // mm^3

  // Critical outer-fiber point A (y = D/2, r = D/2)
  const sigma = (M * 1e6) / Wz; // MPa
  const tau = (T * 1e6) / Wp; // MPa
  const Mr3 = Math.sqrt(M * M + T * T);
  const Mr4 = Math.sqrt(M * M + 0.75 * T * T);
  const sigmaR3 = Math.sqrt(sigma * sigma + 4 * tau * tau);
  const sigmaR4 = Math.sqrt(sigma * sigma + 3 * tau * tau);

  const safeR3 = sigmaR3 <= sigmaAllow;
  const safeR4 = sigmaR4 <= sigmaAllow;
  const diffPct = sigmaR4 > 1e-6 ? ((sigmaR3 - sigmaR4) / sigmaR4) * 100 : 0;

  // Mass efficiency of hollow shaft relative to solid shaft of same outer diameter D
  const massSavedPct = alpha2 * 100;
  const modulusRetainedPct = (1 - alpha4) * 100;
  const specificStrengthGain = 1 + alpha2; // (1 - alpha^4) / (1 - alpha^2)

  const W = 640;
  const H = 324;

  // Right-top safety envelope in (sigma, tau) plane
  const env = useMemo(() => {
    const gx0 = 376;
    const gx1 = 618;
    const gyTop = 44;
    const gyBot = 186;
    const sMax = Math.max(sigmaAllow * 1.32, sigma * 1.15, sigmaR3 * 1.08, 120);
    const tMax = Math.max(sigmaAllow * 0.82, tau * 1.25, 80);

    const mapSX = (sv: number) => gx0 + (clamp(sv, 0, sMax) / sMax) * (gx1 - gx0);
    const mapTY = (tv: number) => gyBot - (clamp(tv, 0, tMax) / tMax) * (gyBot - gyTop);

    const vmPts: string[] = [];
    const trPts: string[] = [];
    const steps = 64;
    for (let i = 0; i <= steps; i += 1) {
      const phi = (Math.PI / 2) * (i / steps);
      const sVal = sigmaAllow * Math.cos(phi);
      const tVM = (sigmaAllow / Math.sqrt(3)) * Math.sin(phi);
      const tTR = (sigmaAllow / 2) * Math.sin(phi);
      vmPts.push(`${mapSX(sVal).toFixed(1)},${mapTY(tVM).toFixed(1)}`);
      trPts.push(`${mapSX(sVal).toFixed(1)},${mapTY(tTR).toFixed(1)}`);
    }

    // Closed band polygon between von Mises (outer) and Tresca (inner)
    const bandPoly = [...vmPts, ...[...trPts].reverse()].join(' ');

    return { gx0, gx1, gyTop, gyBot, sMax, tMax, mapSX, mapTY, vmLine: vmPts.join(' '), trLine: trPts.join(' '), bandPoly };
  }, [sigmaAllow, sigma, tau, sigmaR3]);

  // Cross-section geometry (left-top-right)
  const csCx = 258;
  const csCy = 104;
  const rOuterPx = 22 + ((D - 40) / 60) * 18; // 22..40 px
  const rInnerPx = alpha * rOuterPx;

  // Stress comparison bar chart (right-bottom)
  const barX0 = 408;
  const barWMax = 204;
  const barScaleMax = Math.max(sigmaAllow * 1.35, sigmaR3 * 1.12, 100);
  const mapBarW = (val: number) => (clamp(val, 0, barScaleMax) / barScaleMax) * barWMax;
  const allowLineX = barX0 + mapBarW(sigmaAllow);

  const statusText =
    safeR3 && safeR4
      ? '第三与第四强度理论均满足许用条件'
      : !safeR3 && safeR4
        ? '处于第三理论超限且第四理论安全区间，体现最大切应力准则更保守'
        : '第三与第四强度理论均超过许用应力，需要增大直径或降低荷载';

  const stateSummary = `外缘危险点 A：σ=${fmt(sigma, 1)} MPa · τ=${fmt(tau, 1)} MPa | σ_r3=${fmt(sigmaR3, 1)} MPa · σ_r4=${fmt(sigmaR4, 1)} MPa（相差 ${fmt(diffPct, 1)}%）| 许用 [σ]=${sigmaAllow} MPa · ${statusText}`;

  const sArrowLen = clamp((sigma / Math.max(sigmaAllow, 1)) * 26, 8, 28);
  const tArrowLen = clamp((tau / Math.max(sigmaAllow * 0.5, 1)) * 22, 6, 22);

  return (
    <LabShell
      labId="zpy-combined-loading"
      title="弯扭组合变形危险点应力状态与第三/第四强度理论校核"
      subtitle="调节圆轴弯矩 $M$、扭矩 $T$、外径 $D$ 与空心比 $\alpha = d/D$，联动查看外缘危险点 $A$ 应力微元、第三与第四强度理论许用包络线以及空心圆轴减重提效规律。"
      moduleTag="模块 5 · 强度稳定"
      examProblemId="zpy-w-14-mm"
      onJumpToExam={onJumpToExam}
      onReset={handleReset}
      prediction={{
        question:
          '同一实心或空心圆轴同时承受弯矩 $M$ 与扭矩 $T$ 时，在第三强度理论 $\\sigma_{r3} = \\sqrt{\\sigma^2 + 4\\tau^2}$ 与第四强度理论 $\\sigma_{r4} = \\sqrt{\\sigma^2 + 3\\tau^2}$ 的比较中，两者的相对差异在以下哪种工况下达到最大？',
        options: [
          '纯弯曲工况（$T = 0, M > 0$），两者相差 $25\\%$',
          '纯扭转工况（$M = 0, T > 0$），此时 $\\sigma_{r3}/\\sigma_{r4} = 2/\\sqrt{3} \\approx 1.155$，第三理论比第四理论高出约 $15.5\\%$',
          '弯矩与扭矩相等（$M = T$）时相差最大，差值达到 $50\\%$',
          '无论 $M$ 与 $T$ 比值如何，两种强度理论给出的相当应力始终完全相等',
        ],
        correctIndex: 1,
        explanation:
          '当 $T = 0$ 时 $\\sigma_{r3} = \\sigma_{r4} = \\sigma$，两者完全重合；随着切应力占比提高，比值 $\\sigma_{r3}/\\sigma_{r4} = \\sqrt{(\\sigma^2 + 4\\tau^2)/(\\sigma^2 + 3\\tau^2)}$ 单调递增，在纯扭转 $\\sigma = 0$ 时取最大值 $2/\\sqrt{3} \\approx 1.1547$，即第三强度理论最多比第四强度理论偏保守 $15.47\\%$。',
      }}
      experimentPrompt="第一步点击「第三超限 / 第四安全」预设，观察坐标点落入两条包络线之间的保守区间；随后把空心比 $\alpha = d/D$ 从 $0$ 调到 $0.70$，核对材料质量减少 $49\%$ 时截面模量仍保留 $76\%$ 的原因。"
      stateSummary={stateSummary}
      equations={[
        `$W_z = \\frac{\\pi D^3}{32}(1 - \\alpha^4) = ${fmt(Wz / 1000, 2)}\\times 10^3\\,\\text{mm}^3,\\quad \\sigma = \\frac{M}{W_z} = ${fmt(sigma, 1)}\\,\\text{MPa},\\quad \\tau = \\frac{T}{2W_z} = ${fmt(tau, 1)}\\,\\text{MPa}$`,
        `$\\sigma_{r3} = \\sqrt{\\sigma^2 + 4\\tau^2} = \\frac{\\sqrt{M^2 + T^2}}{W_z} = ${fmt(sigmaR3, 1)}\\,\\text{MPa},\\quad \\sigma_{r4} = \\sqrt{\\sigma^2 + 3\\tau^2} = \\frac{\\sqrt{M^2 + 0.75\\,T^2}}{W_z} = ${fmt(sigmaR4, 1)}\\,\\text{MPa}$`,
        `$\\text{空心比 }\\alpha = \\frac{d}{D} = ${fmt(alpha, 2)}\\implies \\text{减重 }\\alpha^2 = ${fmt(massSavedPct, 1)}\\%,\\; \\text{保留模量 }(1 - \\alpha^4) = ${fmt(modulusRetainedPct, 1)}\\%,\\; \\text{单位质量比强度增益 }1 + \\alpha^2 = ${fmt(specificStrengthGain, 2)}\\times$`,
      ]}
      controls={
        <>
          <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn--secondary btn--xs"
              onClick={() => {
                setM(1.6);
                setT(2.6);
                setD(60);
                setAlpha(0);
                setSigmaAllow(140);
              }}
            >
              第三超限 / 第四安全区间
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--xs"
              onClick={() => {
                setM(0);
                setT(2.8);
                setD(60);
                setAlpha(0);
                setSigmaAllow(140);
              }}
            >
              纯扭转最大差值 (+15.5%)
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--xs"
              onClick={() => {
                setM(1.8);
                setT(1.6);
                setD(60);
                setAlpha(0.7);
                setSigmaAllow(160);
              }}
            >
              空心圆轴减重对比 (α=0.70)
            </button>
          </div>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>弯矩 M</span>
              <span className="lab-slider__val">{fmt(M, 1)} kN·m</span>
            </div>
            <input type="range" min={0} max={4} step={0.1} value={M} onChange={(e) => setM(Number(e.target.value))} />
          </label>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>扭矩 T</span>
              <span className="lab-slider__val">{fmt(T, 1)} kN·m</span>
            </div>
            <input type="range" min={0} max={4} step={0.1} value={T} onChange={(e) => setT(Number(e.target.value))} />
          </label>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>圆轴外径 D</span>
              <span className="lab-slider__val">{D} mm</span>
            </div>
            <input type="range" min={40} max={100} step={2} value={D} onChange={(e) => setD(Number(e.target.value))} />
          </label>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>空心比 α = d / D</span>
              <span className="lab-slider__val">
                {fmt(alpha, 2)} (内径 {fmt(dInner, 1)} mm)
              </span>
            </div>
            <input type="range" min={0} max={0.85} step={0.05} value={alpha} onChange={(e) => setAlpha(Number(e.target.value))} />
          </label>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>材料许用应力 [σ]</span>
              <span className="lab-slider__val">{sigmaAllow} MPa</span>
            </div>
            <input
              type="range"
              min={100}
              max={240}
              step={10}
              value={sigmaAllow}
              onChange={(e) => setSigmaAllow(Number(e.target.value))}
            />
          </label>
        </>
      }
    >
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="弯扭组合圆轴危险点应力微元与第三第四强度理论校核图">
        <defs>
          <marker id="cmb-arr-b" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill={PAL.blue} />
          </marker>
          <marker id="cmb-arr-t" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill={PAL.terra} />
          </marker>
          <marker id="cmb-arr-k" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill={PAL.ink} />
          </marker>
        </defs>
        <rect x={0} y={0} width={W} height={H} fill={PAL.paper} />

        {/* ========= LEFT PANEL: 3D SHAFT + CROSS SECTION + ELEMENT A ========= */}
        <text x={14} y={22} fontSize={12} fontWeight={700} fill={PAL.ink}>
          弯扭圆轴三维示意、横截面应力与危险点 A
        </text>

        {/* 3D-style oblique circular/hollow shaft */}
        <g>
          {/* Fixed wall hatching at left */}
          <rect x={16} y={56} width={10} height={88} fill="#E7E2D6" stroke={PAL.ink} strokeWidth={1.3} />
          {[64, 76, 88, 100, 112, 124, 136].map((hy) => (
            <line key={hy} x1={16} y1={hy} x2={26} y2={hy - 7} stroke={PAL.muted} strokeWidth={1} />
          ))}

          {/* Shaft body cylinder */}
          <path
            d={`M 26 ${100 - rOuterPx * 0.72} L 150 ${100 - rOuterPx * 0.72} A ${rOuterPx * 0.34} ${rOuterPx * 0.72} 0 0 1 150 ${100 + rOuterPx * 0.72} L 26 ${100 + rOuterPx * 0.72} Z`}
            fill={PAL.tintBlue}
            stroke={PAL.ink}
            strokeWidth={1.7}
          />
          {/* Right endcap ellipse */}
          <ellipse
            cx={150}
            cy={100}
            rx={rOuterPx * 0.34}
            ry={rOuterPx * 0.72}
            fill="#EAE5DA"
            stroke={PAL.ink}
            strokeWidth={1.6}
          />
          {/* Hollow bore dashed lines + inner endcap ellipse when alpha > 0 */}
          {alpha > 0.01 && (
            <g>
              <line
                x1={26}
                y1={100 - rInnerPx * 0.72}
                x2={150}
                y2={100 - rInnerPx * 0.72}
                stroke={PAL.muted}
                strokeWidth={1.1}
                strokeDasharray="4 3"
              />
              <line
                x1={26}
                y1={100 + rInnerPx * 0.72}
                x2={150}
                y2={100 + rInnerPx * 0.72}
                stroke={PAL.muted}
                strokeWidth={1.1}
                strokeDasharray="4 3"
              />
              <ellipse
                cx={150}
                cy={100}
                rx={rInnerPx * 0.34}
                ry={rInnerPx * 0.72}
                fill={PAL.paper}
                stroke={PAL.ink}
                strokeWidth={1.2}
              />
            </g>
          )}
          {/* Centerline */}
          <line x1={26} y1={100} x2={176} y2={100} stroke={PAL.muted} strokeDasharray="6 3 2 3" strokeWidth={1} />

          {/* Bending moment M curved arrow at right */}
          {M > 0.05 && (
            <g>
              <path
                d={`M 164 ${100 - rOuterPx * 0.78 - 10} Q 186 100 164 ${100 + rOuterPx * 0.78 + 10}`}
                fill="none"
                stroke={PAL.blue}
                strokeWidth={2.2}
                markerEnd="url(#cmb-arr-b)"
              />
              <text x={182} y={76} fontSize={10.5} fontWeight={700} fill={PAL.blue}>
                M={fmt(M, 1)}
              </text>
            </g>
          )}

          {/* Torque T wrap arrow around shaft */}
          {T > 0.05 && (
            <g>
              <path
                d={`M 114 ${100 - rOuterPx * 0.72 - 9} A ${rOuterPx * 0.45} ${rOuterPx * 0.85} 0 1 1 114 ${100 + rOuterPx * 0.72 + 9}`}
                fill="none"
                stroke={PAL.terra}
                strokeWidth={2.1}
                markerEnd="url(#cmb-arr-t)"
              />
              <text x={102} y={100 + rOuterPx * 0.72 + 23} fontSize={10.5} fontWeight={700} fill={PAL.terra}>
                T={fmt(T, 1)}
              </text>
            </g>
          )}

          {/* Critical point A marker on top outer fiber */}
          <circle cx={68} cy={100 - rOuterPx * 0.72} r={4.5} fill={PAL.terra} stroke={PAL.paper} strokeWidth={1.4} />
          <text x={68} y={100 - rOuterPx * 0.72 - 9} fontSize={10.5} fontWeight={700} textAnchor="middle" fill={PAL.terra}>
            危险点 A
          </text>
        </g>

        {/* Cross-section stress overlay (right half of left panel) */}
        <g>
          {/* Outer circle */}
          <circle cx={csCx} cy={csCy} r={rOuterPx} fill={PAL.tintBlue} stroke={PAL.ink} strokeWidth={1.8} />
          {/* Inner hollow circle */}
          {alpha > 0.01 && (
            <circle cx={csCx} cy={csCy} r={rInnerPx} fill={PAL.paper} stroke={PAL.ink} strokeWidth={1.4} />
          )}
          {/* Neutral axis z */}
          <line x1={csCx - rOuterPx - 12} y1={csCy} x2={csCx + rOuterPx + 12} y2={csCy} stroke={PAL.muted} strokeDasharray="3 2" />
          <text x={csCx + rOuterPx + 14} y={csCy + 3} fontSize={9.5} fill={PAL.muted}>
            z
          </text>
          {/* Torsional shear tangential arrows at 4 outer points */}
          {T > 0.05 && (
            <>
              <line
                x1={csCx - 8}
                y1={csCy - rOuterPx - 5}
                x2={csCx + 10}
                y2={csCy - rOuterPx - 5}
                stroke={PAL.terra}
                strokeWidth={1.8}
                markerEnd="url(#cmb-arr-t)"
              />
              <line
                x1={csCx + 8}
                y1={csCy + rOuterPx + 5}
                x2={csCx - 10}
                y2={csCy + rOuterPx + 5}
                stroke={PAL.terra}
                strokeWidth={1.8}
                markerEnd="url(#cmb-arr-t)"
              />
            </>
          )}
          {/* Bending normal stress linear profile at right of section */}
          {M > 0.05 && (() => {
            const px = csCx + rOuterPx + 22;
            const wSig = clamp((sigma / Math.max(sigmaAllow, 1)) * 18, 6, 20);
            return (
              <g>
                <line x1={px} y1={csCy - rOuterPx} x2={px} y2={csCy + rOuterPx} stroke={PAL.ink} strokeWidth={1.1} />
                <polygon
                  points={`${px},${csCy - rOuterPx} ${px + wSig},${csCy - rOuterPx} ${px},${csCy} ${px - wSig},${csCy + rOuterPx} ${px},${csCy + rOuterPx}`}
                  fill={PAL.tintBlue}
                  stroke={PAL.blue}
                  strokeWidth={1.3}
                />
                <text x={px + 2} y={csCy - rOuterPx - 6} fontSize={9} fontWeight={700} fill={PAL.blue}>
                  +σ
                </text>
              </g>
            );
          })()}

          {/* Critical point A on top of cross-section */}
          <circle cx={csCx} cy={csCy - rOuterPx} r={4.2} fill={PAL.terra} stroke={PAL.paper} strokeWidth={1.3} />
          <text x={csCx - 14} y={csCy - rOuterPx - 6} fontSize={10} fontWeight={700} fill={PAL.terra}>
            A
          </text>
          <text x={csCx} y={162} fontSize={9.5} textAnchor="middle" fill={PAL.muted}>
            横截面 (α = {fmt(alpha, 2)})
          </text>
        </g>

        {/* Bottom-left: Stress element at critical point A */}
        <g transform="translate(88, 244)">
          <text x={0} y={-50} fontSize={10.5} fontWeight={700} textAnchor="middle" fill={PAL.ink}>
            危险点 A 平面应力微元
          </text>
          <rect x={-24} y={-24} width={48} height={48} fill="#F2EFE8" stroke={PAL.ink} strokeWidth={1.8} />
          {/* Bending normal stress sigma along x */}
          {sigma > 0.5 && (
            <>
              <line x1={26} y1={0} x2={26 + sArrowLen} y2={0} stroke={PAL.blue} strokeWidth={2.2} markerEnd="url(#cmb-arr-b)" />
              <line x1={-26} y1={0} x2={-26 - sArrowLen} y2={0} stroke={PAL.blue} strokeWidth={2.2} markerEnd="url(#cmb-arr-b)" />
              <text x={28 + sArrowLen} y={-5} fontSize={9.5} fontWeight={700} fill={PAL.blue}>
                σ
              </text>
            </>
          )}
          {/* Torsional shear tau on 4 faces */}
          {tau > 0.5 && (
            <>
              <line x1={30} y1={tArrowLen * 0.7} x2={30} y2={-tArrowLen * 0.7} stroke={PAL.terra} strokeWidth={1.7} markerEnd="url(#cmb-arr-t)" />
              <line x1={-30} y1={-tArrowLen * 0.7} x2={-30} y2={tArrowLen * 0.7} stroke={PAL.terra} strokeWidth={1.7} markerEnd="url(#cmb-arr-t)" />
              <line x1={-tArrowLen * 0.7} y1={-30} x2={tArrowLen * 0.7} y2={-30} stroke={PAL.terra} strokeWidth={1.7} markerEnd="url(#cmb-arr-t)" />
              <line x1={tArrowLen * 0.7} y1={30} x2={-tArrowLen * 0.7} y2={30} stroke={PAL.terra} strokeWidth={1.7} markerEnd="url(#cmb-arr-t)" />
              <text x={0} y={-35} fontSize={9.5} fontWeight={700} textAnchor="middle" fill={PAL.terra}>
                τ = {fmt(tau, 1)}
              </text>
            </>
          )}
          <text x={0} y={50} fontSize={9.5} fontWeight={600} textAnchor="middle" fill={PAL.ink}>
            σ={fmt(sigma, 1)} · τ={fmt(tau, 1)} MPa
          </text>
        </g>

        {/* Bottom-middle: Hollow-shaft mass efficiency card */}
        <g transform="translate(174, 188)">
          <rect x={0} y={0} width={154} height={116} rx={4} fill="#F2EFE8" stroke={PAL.grid} />
          <text x={10} y={18} fontSize={10.5} fontWeight={700} fill={PAL.ink}>
            空心圆轴轻量化效率
          </text>
          <text x={10} y={37} fontSize={9.5} fill={PAL.muted}>
            空心比 α = d / D：
          </text>
          <text x={144} y={37} fontSize={10} fontWeight={700} textAnchor="end" fill={PAL.ink}>
            {fmt(alpha, 2)}
          </text>
          <text x={10} y={56} fontSize={9.5} fill={PAL.muted}>
            截面减重 α²：
          </text>
          <text x={144} y={56} fontSize={10} fontWeight={700} textAnchor="end" fill={PAL.green}>
            −{fmt(massSavedPct, 1)}%
          </text>
          <text x={10} y={75} fontSize={9.5} fill={PAL.muted}>
            模量保留 1−α⁴：
          </text>
          <text x={144} y={75} fontSize={10} fontWeight={700} textAnchor="end" fill={PAL.blue}>
            {fmt(modulusRetainedPct, 1)}%
          </text>
          <line x1={10} y1={85} x2={144} y2={85} stroke={PAL.grid} />
          <text x={10} y={102} fontSize={9.5} fontWeight={700} fill={PAL.terra}>
            比强度增益 1+α²：
          </text>
          <text x={144} y={102} fontSize={11} fontWeight={700} textAnchor="end" fill={PAL.terra}>
            {fmt(specificStrengthGain, 2)}×
          </text>
        </g>

        {/* Vertical divider */}
        <line x1={342} y1={14} x2={342} y2={H - 14} stroke={PAL.grid} />

        {/* ========= RIGHT TOP: (sigma, tau) SAFETY ENVELOPE ========= */}
        <text x={356} y={22} fontSize={12} fontWeight={700} fill={PAL.ink}>
          Tresca 与 von Mises 许用应力包络线
        </text>

        {/* Conservative wedge shading between Tresca and von Mises */}
        <polygon points={env.bandPoly} fill={PAL.tintTerra} />

        {/* Axes */}
        <line x1={env.gx0} y1={env.gyTop} x2={env.gx0} y2={env.gyBot} stroke={PAL.ink} strokeWidth={1.3} />
        <line x1={env.gx0} y1={env.gyBot} x2={env.gx1} y2={env.gyBot} stroke={PAL.ink} strokeWidth={1.3} markerEnd="url(#cmb-arr-k)" />
        <text x={env.gx1} y={env.gyBot + 14} fontSize={9.5} fontWeight={700} textAnchor="end" fill={PAL.ink}>
          正应力 σ (MPa)
        </text>
        <text x={env.gx0 - 4} y={env.gyTop - 6} fontSize={9.5} fontWeight={700} fill={PAL.ink}>
          切应力 τ
        </text>

        {/* Axis reference ticks at [sigma], [sigma]/2, [sigma]/sqrt(3) */}
        <line
          x1={env.mapSX(sigmaAllow)}
          y1={env.gyBot - 4}
          x2={env.mapSX(sigmaAllow)}
          y2={env.gyBot + 4}
          stroke={PAL.ink}
          strokeWidth={1.2}
        />
        <text x={env.mapSX(sigmaAllow)} y={env.gyBot + 14} fontSize={9} textAnchor="middle" fill={PAL.muted}>
          [σ]={sigmaAllow}
        </text>
        <text x={env.gx0 - 5} y={env.mapTY(sigmaAllow / 2) + 3} fontSize={8.5} textAnchor="end" fill={PAL.terra}>
          0.5[σ]
        </text>
        <text x={env.gx0 - 5} y={env.mapTY(sigmaAllow / Math.sqrt(3)) + 3} fontSize={8.5} textAnchor="end" fill={PAL.green}>
          0.58[σ]
        </text>

        {/* Envelope curves */}
        <polyline points={env.vmLine} fill="none" stroke={PAL.green} strokeWidth={2.3} />
        <polyline points={env.trLine} fill="none" stroke={PAL.terra} strokeWidth={2} strokeDasharray="5 3" />

        {/* Operating point ray and dot */}
        <line
          x1={env.gx0}
          y1={env.gyBot}
          x2={env.mapSX(sigma)}
          y2={env.mapTY(tau)}
          stroke={PAL.blue}
          strokeWidth={1.5}
          strokeDasharray="3 2"
        />
        <circle
          cx={env.mapSX(sigma)}
          cy={env.mapTY(tau)}
          r={5.2}
          fill={safeR3 ? PAL.green : safeR4 ? PAL.blue : PAL.terra}
          stroke={PAL.paper}
          strokeWidth={1.6}
        />

        {/* Legend inside envelope panel */}
        <g transform="translate(506, 42)">
          <rect x={0} y={0} width={114} height={42} rx={3} fill={PAL.paper} stroke={PAL.grid} />
          <line x1={8} y1={14} x2={26} y2={14} stroke={PAL.green} strokeWidth={2.2} />
          <text x={32} y={17} fontSize={9} fontWeight={700} fill={PAL.green}>
            第四理论 σ_r4
          </text>
          <line x1={8} y1={30} x2={26} y2={30} stroke={PAL.terra} strokeWidth={2} strokeDasharray="4 2" />
          <text x={32} y={33} fontSize={9} fontWeight={700} fill={PAL.terra}>
            第三理论 σ_r3
          </text>
        </g>

        {/* ========= RIGHT BOTTOM: EQUIVALENT STRESS BAR COMPARISON ========= */}
        <text x={356} y={222} fontSize={11} fontWeight={700} fill={PAL.ink}>
          相当应力实时校核对比（竖线为 [σ] = {sigmaAllow} MPa）
        </text>

        {/* Allowable threshold vertical line */}
        <line x1={allowLineX} y1={232} x2={allowLineX} y2={306} stroke={PAL.ink} strokeWidth={1.5} strokeDasharray="4 2" />

        {/* Bar 1: sigma */}
        <text x={402} y={248} fontSize={9.5} fontWeight={700} textAnchor="end" fill={PAL.blue}>
          弯曲 σ
        </text>
        <rect x={barX0} y={237} width={Math.max(2, mapBarW(sigma))} height={14} fill={PAL.blue} opacity={0.82} />
        <text x={barX0 + Math.max(2, mapBarW(sigma)) + 5} y={248} fontSize={9.5} fontWeight={600} fill={PAL.blue}>
          {fmt(sigma, 1)}
        </text>

        {/* Bar 2: sigma_r4 (von Mises) */}
        <text x={402} y={272} fontSize={9.5} fontWeight={700} textAnchor="end" fill={PAL.green}>
          第四 σ_r4
        </text>
        <rect
          x={barX0}
          y={261}
          width={Math.max(2, mapBarW(sigmaR4))}
          height={14}
          fill={safeR4 ? PAL.green : PAL.terra}
          opacity={0.88}
        />
        <text
          x={barX0 + Math.max(2, mapBarW(sigmaR4)) + 5}
          y={272}
          fontSize={9.5}
          fontWeight={700}
          fill={safeR4 ? PAL.green : PAL.terra}
        >
          {fmt(sigmaR4, 1)} {safeR4 ? '✓' : '超限'}
        </text>

        {/* Bar 3: sigma_r3 (Tresca) */}
        <text x={402} y={296} fontSize={9.5} fontWeight={700} textAnchor="end" fill={PAL.terra}>
          第三 σ_r3
        </text>
        <rect
          x={barX0}
          y={285}
          width={Math.max(2, mapBarW(sigmaR3))}
          height={14}
          fill={PAL.terra}
          opacity={safeR3 ? 0.72 : 0.96}
        />
        <text x={barX0 + Math.max(2, mapBarW(sigmaR3)) + 5} y={296} fontSize={9.5} fontWeight={700} fill={PAL.terra}>
          {fmt(sigmaR3, 1)} {safeR3 ? '✓' : '超限'}
        </text>

        <text x={490} y={317} fontSize={9} textAnchor="middle" fill={PAL.muted}>
          相当弯矩：M_r3 = {fmt(Mr3, 2)} kN·m · M_r4 = {fmt(Mr4, 2)} kN·m
        </text>
      </svg>
    </LabShell>
  );
}

/* ============================================================================
 * Registry export for Modules 4–6
 * ============================================================================ */

export const ZPY_LABS_PART2: Record<string, ComponentType<LabWidgetProps>> = {
  'zpy-shear-moment': ShearMomentLab,
  'zpy-torsion-deflection': TorsionDeflectionLab,
  'zpy-mohr': MohrCircleLab,
  'zpy-combined-loading': CombinedLoadingLab,
  'zpy-buckling': EulerBucklingLab,
  'zpy-castigliano': CastiglianoGraphLab,
  'zpy-wheatstone': WheatstoneBridgeLab,
  'zpy-impact-factor': ImpactFactorLab,
};
