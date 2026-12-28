import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentType, PointerEvent as ReactPointerEvent } from 'react';
import { Pause, Play } from 'lucide-react';
import { LabShell } from './LabShell';

export interface LabWidgetProps {
  onJumpToExam?: (problemId: string) => void;
}

/* ============================================================================
 * Palette & Shared Pure-Math / SVG Primitives
 * Color-blind-safe ink/paper/engineering palette on #F8F6F1
 * ========================================================================== */

const COL = {
  bg: '#F8F6F1',
  ink: '#1C1B18',
  blue: '#265C8F',
  terra: '#B84A27',
  green: '#2E6F40',
  muted: '#6B655B',
  sand: '#E6DFD2',
} as const;

const DEG = Math.PI / 180;

function fmt(v: number, digits = 2): string {
  const clean = Math.abs(v) < 1e-9 ? 0 : v;
  return clean.toFixed(digits);
}

function fmtSigned(v: number, digits = 2): string {
  const clean = Math.abs(v) < 1e-9 ? 0 : v;
  return `${clean >= 0 ? '+' : ''}${clean.toFixed(digits)}`;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** Respect prefers-reduced-motion media query safely */
function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (ev: MediaQueryListEvent) => setReduced(ev.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

/** Self-written 2D classical 4th-order Runge-Kutta step */
function rk4Step2(
  deriv: (y0: number, y1: number) => [number, number],
  y0: number,
  y1: number,
  dt: number,
): [number, number] {
  const [k10, k11] = deriv(y0, y1);
  const [k20, k21] = deriv(y0 + 0.5 * dt * k10, y1 + 0.5 * dt * k11);
  const [k30, k31] = deriv(y0 + 0.5 * dt * k20, y1 + 0.5 * dt * k21);
  const [k40, k41] = deriv(y0 + dt * k30, y1 + dt * k31);
  return [
    y0 + (dt / 6) * (k10 + 2 * k20 + 2 * k30 + k40),
    y1 + (dt / 6) * (k11 + 2 * k21 + 2 * k31 + k41),
  ];
}

interface CoupledEigenResult {
  omega1: number;
  omega2: number;
  u1: [number, number];
  u2: [number, number];
}

/**
 * Exact 2x2 generalized symmetric eigenvalue solver for (K - w^2 M) u = 0
 * with M = diag(1, mRatio), K = [[1 + kC, -kC], [-kC, 1 + kC]].
 * Returns M-orthonormal eigenvectors u1 (in-phase), u2 (out-of-phase).
 */
function solveCoupledEigen2x2(mRatio: number, kC: number): CoupledEigenResult {
  const sM = Math.sqrt(mRatio);
  const a11 = 1 + kC;
  const a22 = (1 + kC) / mRatio;
  const a12 = -kC / sM;

  const avg = 0.5 * (a11 + a22);
  const diff = 0.5 * (a11 - a22);
  const disc = Math.sqrt(diff * diff + a12 * a12);

  const lam1 = Math.max(1e-6, avg - disc);
  const lam2 = Math.max(lam1 + 1e-6, avg + disc);

  // Eigenvector 1 in symmetric coords: (a11 - lam1) v1 + a12 v2 = 0 => v1 = -a12 > 0, v2 = a11 - lam1 >= 0
  let v1x = -a12;
  let v1y = a11 - lam1;
  const n1 = Math.hypot(v1x, v1y) || 1;
  v1x /= n1;
  v1y /= n1;

  // Eigenvector 2 orthogonal in symmetric coords with v2x > 0, v2y < 0
  let v2x = v1y;
  let v2y = -v1x;
  if (v2x < 0) {
    v2x = -v2x;
    v2y = -v2y;
  }

  // Transform back u = M^{-1/2} v (already M-orthonormal since v^T v = 1)
  return {
    omega1: Math.sqrt(lam1),
    omega2: Math.sqrt(lam2),
    u1: [v1x, v1y / sM],
    u2: [v2x, v2y / sM],
  };
}

type Vec3 = readonly [number, number, number];

/** 2.5D orthographic projection for right-handed (X front-left, Y front-right, Z up) */
function projectIso3D(
  v: Vec3,
  cx: number,
  cy: number,
  scale: number,
): { x: number; y: number; depth: number } {
  const az = 36 * DEG;
  const el = 23 * DEG;
  const ca = Math.cos(az);
  const sa = Math.sin(az);
  const ce = Math.cos(el);
  const se = Math.sin(el);

  const u = -v[0] * sa + v[1] * ca;
  const horiz = v[0] * ca + v[1] * sa;
  const w = v[2] * ce - horiz * se;
  const depth = horiz * ce + v[2] * se;
  return {
    x: cx + u * scale,
    y: cy - w * scale,
    depth,
  };
}

/** Crisp vector arrow drawn with polygon head (avoids SVG marker ID collisions) */
function VecArrow({
  x1,
  y1,
  x2,
  y2,
  color,
  strokeWidth = 2.2,
  headLen = 9,
  headWidth = 6,
  dashed = false,
  opacity = 1,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  strokeWidth?: number;
  headLen?: number;
  headWidth?: number;
  dashed?: boolean;
  opacity?: number;
}) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 3) return null;
  const ux = dx / len;
  const uy = dy / len;
  const hl = Math.min(headLen, len * 0.45);
  const hw = headWidth * 0.5;
  const bx = x2 - ux * hl;
  const by = y2 - uy * hl;
  const px = -uy * hw;
  const py = ux * hw;
  const pts = `${x2.toFixed(1)},${y2.toFixed(1)} ${(bx + px).toFixed(1)},${(by + py).toFixed(1)} ${(bx - px).toFixed(1)},${(by - py).toFixed(1)}`;
  return (
    <g opacity={opacity}>
      <line
        x1={x1}
        y1={y1}
        x2={bx}
        y2={by}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeDasharray={dashed ? '5 4' : undefined}
        strokeLinecap="round"
      />
      <polygon points={pts} fill={color} />
    </g>
  );
}

/** Curved moment / angular velocity arrow (angles in math deg: 0=+x, 90=up, CCW positive) */
function CurvedMomentArrow({
  cx,
  cy,
  r,
  startDeg,
  sweepDeg,
  color,
  strokeWidth = 2.2,
}: {
  cx: number;
  cy: number;
  r: number;
  startDeg: number;
  sweepDeg: number;
  color: string;
  strokeWidth?: number;
}) {
  if (Math.abs(sweepDeg) < 6) return null;
  const a0 = startDeg * DEG;
  const a1 = (startDeg + sweepDeg) * DEG;
  const x0 = cx + r * Math.cos(a0);
  const y0 = cy - r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1);
  const y1 = cy - r * Math.sin(a1);
  const largeArc = Math.abs(sweepDeg) > 180 ? 1 : 0;
  // In SVG (y down), CCW math sweep is sweep-flag=0; CW math sweep is sweep-flag=1
  const sweepFlag = sweepDeg > 0 ? 0 : 1;

  // Tangent unit vector at endpoint in SVG coords
  const sgn = sweepDeg > 0 ? 1 : -1;
  const tx = -Math.sin(a1) * sgn;
  const ty = -Math.cos(a1) * sgn;
  const hl = 8;
  const hw = 3.2;
  const bx = x1 - tx * hl;
  const by = y1 - ty * hl;
  const nx = -ty * hw;
  const ny = tx * hw;
  const headPts = `${x1.toFixed(1)},${y1.toFixed(1)} ${(bx + nx).toFixed(1)},${(by + ny).toFixed(1)} ${(bx - nx).toFixed(1)},${(by - ny).toFixed(1)}`;

  return (
    <g>
      <path
        d={`M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${r} ${r} 0 ${largeArc} ${sweepFlag} ${x1.toFixed(1)} ${y1.toFixed(1)}`}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <polygon points={headPts} fill={color} />
    </g>
  );
}

/** Zigzag spring SVG path between two horizontal/general endpoints */
function springPathD(x1: number, y1: number, x2: number, y2: number, coils = 7, amp = 8): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 12) return `M ${x1} ${y1} L ${x2} ${y2}`;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const lead = Math.min(12, len * 0.14);
  const body = len - 2 * lead;
  const segs = coils * 2;
  const pts: string[] = [
    `M ${x1.toFixed(1)} ${y1.toFixed(1)}`,
    `L ${(x1 + ux * lead).toFixed(1)} ${(y1 + uy * lead).toFixed(1)}`,
  ];
  for (let i = 0; i < segs; i += 1) {
    const t = lead + ((i + 0.5) / segs) * body;
    const sign = i % 2 === 0 ? 1 : -1;
    const px = x1 + ux * t + nx * amp * sign;
    const py = y1 + uy * t + ny * amp * sign;
    pts.push(`L ${px.toFixed(1)} ${py.toFixed(1)}`);
  }
  pts.push(`L ${(x2 - ux * lead).toFixed(1)} ${(y2 - uy * lead).toFixed(1)}`);
  pts.push(`L ${x2.toFixed(1)} ${y2.toFixed(1)}`);
  return pts.join(' ');
}

/** Hatching strokes along a horizontal ground line */
function GroundHatch({
  x1,
  x2,
  y,
  step = 10,
  depth = 7,
}: {
  x1: number;
  x2: number;
  y: number;
  step?: number;
  depth?: number;
}) {
  const lines: number[] = [];
  for (let x = x1 + 4; x <= x2; x += step) {
    lines.push(x);
  }
  return (
    <g stroke={COL.muted} strokeWidth={1.2}>
      <line x1={x1} y1={y} x2={x2} y2={y} stroke={COL.ink} strokeWidth={1.6} />
      {lines.map((x) => (
        <line key={x} x1={x} y1={y} x2={x - depth * 0.85} y2={y + depth} />
      ))}
    </g>
  );
}

/* ============================================================================
 * LAB 1: zpy-fbd — Free-Body Diagram & Determinacy Builder (Module 1 静力学)
 * ========================================================================== */

type LeftSupport = 'fixed' | 'pin' | 'roller';
type RightSupport = 'none' | 'roller' | 'pin' | 'cable';

const LEFT_SUPPORT_META: Record<LeftSupport, { label: string; unknowns: number; symbols: string[] }> = {
  fixed: { label: '固定端 (3)', unknowns: 3, symbols: ['F_{Ax}', 'F_{Ay}', 'M_A'] },
  pin: { label: '固定铰 (2)', unknowns: 2, symbols: ['F_{Ax}', 'F_{Ay}'] },
  roller: { label: '活动铰 (1)', unknowns: 1, symbols: ['F_{Ay}'] },
};

const RIGHT_SUPPORT_META: Record<RightSupport, { label: string; unknowns: number; symbols: string[] }> = {
  none: { label: '无支座 (0)', unknowns: 0, symbols: [] },
  roller: { label: '活动铰 (1)', unknowns: 1, symbols: ['F_{By}'] },
  pin: { label: '固定铰 (2)', unknowns: 2, symbols: ['F_{Bx}', 'F_{By}'] },
  cable: { label: '斜拉索 (1)', unknowns: 1, symbols: ['T_B'] },
};

function ZpyFbdLab({ onJumpToExam }: LabWidgetProps) {
  const [leftSup, setLeftSup] = useState<LeftSupport>('pin');
  const [rightSup, setRightSup] = useState<RightSupport>('roller');
  const [loadAngleDeg, setLoadAngleDeg] = useState<number>(60);
  const [loadRatio, setLoadRatio] = useState<number>(0.6);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragging, setDragging] = useState<boolean>(false);

  const L = 4.0; // m
  const F = 10.0; // kN
  const a = loadRatio * L;
  const rad = loadAngleDeg * DEG;
  const Fx = F * Math.cos(rad); // +rightward
  const Fdown = F * Math.sin(rad); // downward magnitude

  const nUnknown = LEFT_SUPPORT_META[leftSup].unknowns + RIGHT_SUPPORT_META[rightSup].unknowns;
  const statusKind: 'det' | 'indet' | 'mech' =
    nUnknown === 3 ? 'det' : nUnknown > 3 ? 'indet' : 'mech';

  const statusLabel =
    statusKind === 'det'
      ? '静定结构（唯一静力解）'
      : statusKind === 'indet'
        ? `${nUnknown - 3} 次超静定（需补充变形协调）`
        : `几何可变机构（缺少 ${3 - nUnknown} 个约束）`;

  const statusColor =
    statusKind === 'det' ? COL.green : statusKind === 'indet' ? COL.blue : COL.terra;

  // Exact reactions for all 4 statically determinate configurations
  const reactions = useMemo(() => {
    const cableAngle = 60 * DEG;
    if (leftSup === 'fixed' && rightSup === 'none') {
      return {
        FAx: -Fx,
        FAy: Fdown,
        MA: Fdown * a, // CCW positive
        FBx: null as number | null,
        FBy: null as number | null,
        TB: null as number | null,
      };
    }
    if (leftSup === 'pin' && rightSup === 'roller') {
      const FBy = (Fdown * a) / L;
      const FAy = Fdown - FBy;
      return { FAx: -Fx, FAy, MA: null, FBx: null, FBy, TB: null };
    }
    if (leftSup === 'pin' && rightSup === 'cable') {
      const TB = (Fdown * a) / (L * Math.sin(cableAngle));
      const FAy = Fdown - TB * Math.sin(cableAngle);
      const FAx = -Fx - TB * Math.cos(cableAngle);
      return { FAx, FAy, MA: null, FBx: null, FBy: null, TB };
    }
    if (leftSup === 'roller' && rightSup === 'pin') {
      const FAy = (Fdown * (L - a)) / L;
      const FBy = Fdown - FAy;
      return { FAx: null, FAy, MA: null, FBx: -Fx, FBy, TB: null };
    }
    return { FAx: null, FAy: null, MA: null, FBx: null, FBy: null, TB: null };
  }, [leftSup, rightSup, Fx, Fdown, a]);

  const xA = 105;
  const xB = 455;
  const yBeam = 148;
  const xLoad = xA + loadRatio * (xB - xA);

  const updateLoadFromClientX = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const svgX = ((clientX - rect.left) / rect.width) * 560;
    const ratio = clamp((svgX - xA) / (xB - xA), 0.15, 0.85);
    setLoadRatio(Math.round(ratio * 20) / 20);
  };

  const handlePointerDown = (e: ReactPointerEvent<SVGCircleElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateLoadFromClientX(e.clientX);
  };

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    updateLoadFromClientX(e.clientX);
  };

  const handlePointerUp = () => setDragging(false);

  const unknownList = [
    ...LEFT_SUPPORT_META[leftSup].symbols,
    ...RIGHT_SUPPORT_META[rightSup].symbols,
  ];

  const equations = useMemo(() => {
    const eq1 = `$n = ${nUnknown}$ vs 平面平衡方程数 $3$（$\\sum F_x=0,\\ \\sum F_y=0,\\ \\sum M_A=0$）`;
    const eq2 = `未知反力集合：$\\{${unknownList.join(',\\ ')}\\}$，外载 $F_x=${fmt(Fx, 1)}\\,\\mathrm{kN},\\ F_y=-${fmt(Fdown, 1)}\\,\\mathrm{kN}$`;
    if (statusKind === 'det') {
      const parts: string[] = [];
      if (reactions.FAx !== null) parts.push(`F_{Ax}=${fmt(reactions.FAx, 2)}`);
      if (reactions.FAy !== null) parts.push(`F_{Ay}=${fmt(reactions.FAy, 2)}`);
      if (reactions.MA !== null) parts.push(`M_A=${fmt(reactions.MA, 2)}\\,\\mathrm{kN\\!\\cdot\\!m}`);
      if (reactions.FBx !== null) parts.push(`F_{Bx}=${fmt(reactions.FBx, 2)}`);
      if (reactions.FBy !== null) parts.push(`F_{By}=${fmt(reactions.FBy, 2)}`);
      if (reactions.TB !== null) parts.push(`T_B=${fmt(reactions.TB, 2)}`);
      return [eq1, eq2, `静定解析解（单位 $\\mathrm{kN}$）：$${parts.join(',\\quad ')}$`];
    }
    if (statusKind === 'indet') {
      return [
        eq1,
        eq2,
        `$n - 3 = ${nUnknown - 3} > 0$：纯刚体静力方程欠定，必须补充 ${nUnknown - 3} 个变形协调方程`,
      ];
    }
    return [
      eq1,
      eq2,
      `$n - 3 = ${nUnknown - 3} < 0$：存在刚体自由度，属于几何可变机构（不可承受一般载荷）`,
    ];
  }, [nUnknown, unknownList, Fx, Fdown, statusKind, reactions]);

  const stateSummary = `${statusLabel}｜未知反力 n = ${nUnknown}（方程数 3）｜外载位于 a = ${fmt(a, 2)} m，倾角 α = ${loadAngleDeg}°`;

  const reset = () => {
    setLeftSup('pin');
    setRightSup('roller');
    setLoadAngleDeg(60);
    setLoadRatio(0.6);
  };

  // Load arrow pointing toward load point (xLoad, yBeam - 7)
  const loadLen = 64;
  const loadStartX = xLoad - loadLen * Math.cos(rad);
  const loadStartY = yBeam - 8 - loadLen * Math.sin(rad);

  return (
    <LabShell
      labId="zpy-fbd"
      title="受力图（FBD）与静定性构造器"
      subtitle="自由组合梁端支座并拖动外载作用点，实时数出未知约束反力 $n$ 与平面静定性"
      moduleTag="模块 1 · 静力学"
      prediction={{
        question:
          '将水平简支梁（左固定铰 + 右活动铰）的左端也改为水平活动铰后，即使外力 $F$ 纯粹竖直向下（$\\alpha = 90^\\circ$），该系统属于？',
        options: [
          '静定结构：因为水平外力为零，2 个方程就能唯一解出 2 个竖向反力',
          '几何可变机构：未知约束仅 $n=2<3$，静定性由约束拓扑决定，微小水平扰动即失稳',
          '1 次超静定结构：两个竖向支座反力互相平行',
          '仅当外载位于跨中时才静定',
        ],
        correctIndex: 1,
        explanation:
          '静定性只取决于约束数目与几何布置，与某一组特殊外载无关。两水平活动铰仅提供 $n=2$ 个竖向约束，少于平面刚体 3 个自由度，属于几何可变机构。',
      }}
      experimentPrompt="依次尝试「左活动铰 + 右活动铰」「左固定端 + 右无支座」「左固定端 + 右固定铰」，再沿梁拖动载荷圆点并调节倾角，观察反力箭头与静定性标签如何联动变化。"
      equations={equations}
      stateSummary={stateSummary}
      examProblemId="zpy-w-14-1"
      onJumpToExam={onJumpToExam}
      onReset={reset}
      controls={
        <>
          <div className="lab-slider">
            <div className="lab-slider__top">
              <span>左端约束 A</span>
              <span className="lab-slider__val">{LEFT_SUPPORT_META[leftSup].unknowns} 个未知量</span>
            </div>
            <div className="btn-group" style={{ flexWrap: 'wrap', gap: 6 }}>
              {(['fixed', 'pin', 'roller'] as LeftSupport[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={leftSup === k ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
                  onClick={() => setLeftSup(k)}
                >
                  {LEFT_SUPPORT_META[k].label}
                </button>
              ))}
            </div>
          </div>

          <div className="lab-slider">
            <div className="lab-slider__top">
              <span>右端约束 B</span>
              <span className="lab-slider__val">{RIGHT_SUPPORT_META[rightSup].unknowns} 个未知量</span>
            </div>
            <div className="btn-group" style={{ flexWrap: 'wrap', gap: 6 }}>
              {(['none', 'roller', 'pin', 'cable'] as RightSupport[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={rightSup === k ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
                  onClick={() => setRightSup(k)}
                >
                  {RIGHT_SUPPORT_META[k].label}
                </button>
              ))}
            </div>
          </div>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>外载倾角 α（与 +x 夹角）</span>
              <span className="lab-slider__val">{loadAngleDeg}°</span>
            </div>
            <input
              type="range"
              min={30}
              max={150}
              step={5}
              value={loadAngleDeg}
              onChange={(e) => setLoadAngleDeg(Number(e.target.value))}
            />
          </label>
        </>
      }
    >
      <svg
        ref={svgRef}
        viewBox="0 0 560 270"
        width={560}
        height={270}
        role="img"
        aria-label="平面梁受力图与支座约束交互图"
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        <rect x={0} y={0} width={560} height={270} fill={COL.bg} />

        {/* Status banner inside diagram */}
        <rect
          x={16}
          y={14}
          width={248}
          height={28}
          rx={4}
          fill={COL.sand}
          stroke={statusColor}
          strokeWidth={1.5}
        />
        <circle cx={30} cy={28} r={5} fill={statusColor} />
        <text x={42} y={32} fontSize={12} fontWeight={700} fill={statusColor}>
          {statusLabel}
        </text>

        <text x={544} y={31} textAnchor="end" fontSize={11} fill={COL.muted} fontFamily="monospace">
          n = {nUnknown} / 方程 = 3 | 拖动蓝点调载荷位置
        </text>

        {/* Left support symbol */}
        {leftSup === 'fixed' && (
          <g>
            <rect x={xA - 18} y={yBeam - 34} width={18} height={68} fill={COL.sand} stroke={COL.ink} strokeWidth={1.6} />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <line
                key={i}
                x1={xA - 18}
                y1={yBeam - 30 + i * 11}
                x2={xA - 28}
                y2={yBeam - 22 + i * 11}
                stroke={COL.muted}
                strokeWidth={1.2}
              />
            ))}
          </g>
        )}
        {leftSup === 'pin' && (
          <g>
            <polygon
              points={`${xA},${yBeam + 6} ${xA - 14},${yBeam + 28} ${xA + 14},${yBeam + 28}`}
              fill={COL.sand}
              stroke={COL.ink}
              strokeWidth={1.6}
            />
            <circle cx={xA} cy={yBeam + 6} r={4} fill={COL.bg} stroke={COL.ink} strokeWidth={1.6} />
            <GroundHatch x1={xA - 20} x2={xA + 20} y={yBeam + 28} />
          </g>
        )}
        {leftSup === 'roller' && (
          <g>
            <polygon
              points={`${xA},${yBeam + 6} ${xA - 12},${yBeam + 22} ${xA + 12},${yBeam + 22}`}
              fill={COL.sand}
              stroke={COL.ink}
              strokeWidth={1.6}
            />
            <circle cx={xA - 7} cy={yBeam + 26} r={3.5} fill={COL.bg} stroke={COL.ink} strokeWidth={1.4} />
            <circle cx={xA + 7} cy={yBeam + 26} r={3.5} fill={COL.bg} stroke={COL.ink} strokeWidth={1.4} />
            <GroundHatch x1={xA - 20} x2={xA + 20} y={yBeam + 30} />
          </g>
        )}

        {/* Right support symbol */}
        {rightSup === 'pin' && (
          <g>
            <polygon
              points={`${xB},${yBeam + 6} ${xB - 14},${yBeam + 28} ${xB + 14},${yBeam + 28}`}
              fill={COL.sand}
              stroke={COL.ink}
              strokeWidth={1.6}
            />
            <circle cx={xB} cy={yBeam + 6} r={4} fill={COL.bg} stroke={COL.ink} strokeWidth={1.6} />
            <GroundHatch x1={xB - 20} x2={xB + 20} y={yBeam + 28} />
          </g>
        )}
        {rightSup === 'roller' && (
          <g>
            <polygon
              points={`${xB},${yBeam + 6} ${xB - 12},${yBeam + 22} ${xB + 12},${yBeam + 22}`}
              fill={COL.sand}
              stroke={COL.ink}
              strokeWidth={1.6}
            />
            <circle cx={xB - 7} cy={yBeam + 26} r={3.5} fill={COL.bg} stroke={COL.ink} strokeWidth={1.4} />
            <circle cx={xB + 7} cy={yBeam + 26} r={3.5} fill={COL.bg} stroke={COL.ink} strokeWidth={1.4} />
            <GroundHatch x1={xB - 20} x2={xB + 20} y={yBeam + 30} />
          </g>
        )}
        {rightSup === 'cable' && (
          <g>
            <line
              x1={xB}
              y1={yBeam - 6}
              x2={xB + 42}
              y2={yBeam - 78}
              stroke={COL.ink}
              strokeWidth={1.8}
              strokeDasharray="4 3"
            />
            <line x1={xB + 28} y1={yBeam - 78} x2={xB + 58} y2={yBeam - 78} stroke={COL.ink} strokeWidth={2} />
            <circle cx={xB} cy={yBeam - 6} r={3.5} fill={COL.bg} stroke={COL.ink} strokeWidth={1.5} />
            <text x={xB + 46} y={yBeam - 52} fontSize={11} fill={COL.muted}>
              60° 拉索
            </text>
          </g>
        )}

        {/* Beam body */}
        <rect
          x={xA}
          y={yBeam - 6}
          width={xB - xA}
          height={12}
          rx={2}
          fill={COL.sand}
          stroke={COL.ink}
          strokeWidth={2}
        />
        <text x={xA + 4} y={yBeam - 11} fontSize={12} fontWeight={700} fill={COL.ink}>
          A
        </text>
        <text x={xB - 12} y={yBeam - 11} fontSize={12} fontWeight={700} fill={COL.ink}>
          B
        </text>

        {/* Dimension line */}
        <line x1={xA} y1={232} x2={xB} y2={232} stroke={COL.muted} strokeWidth={1} strokeDasharray="3 3" />
        <line x1={xA} y1={226} x2={xA} y2={238} stroke={COL.muted} strokeWidth={1.2} />
        <line x1={xLoad} y1={226} x2={xLoad} y2={238} stroke={COL.blue} strokeWidth={1.2} />
        <line x1={xB} y1={226} x2={xB} y2={238} stroke={COL.muted} strokeWidth={1.2} />
        <text x={(xA + xLoad) / 2} y={248} textAnchor="middle" fontSize={11} fill={COL.blue} fontFamily="monospace">
          a = {fmt(a, 2)} m
        </text>
        <text x={(xLoad + xB) / 2} y={248} textAnchor="middle" fontSize={11} fill={COL.muted} fontFamily="monospace">
          L - a = {fmt(L - a, 2)} m
        </text>

        {/* Applied force F + draggable handle */}
        <VecArrow x1={loadStartX} y1={loadStartY} x2={xLoad} y2={yBeam - 8} color={COL.blue} strokeWidth={2.6} />
        <text
          x={loadStartX + (loadAngleDeg < 90 ? -6 : 6)}
          y={loadStartY - 6}
          textAnchor={loadAngleDeg < 90 ? 'end' : 'start'}
          fontSize={12}
          fontWeight={700}
          fill={COL.blue}
        >
          F = 10 kN ({loadAngleDeg}°)
        </text>
        <circle
          cx={xLoad}
          cy={yBeam}
          r={7}
          fill={COL.blue}
          stroke={COL.bg}
          strokeWidth={2}
          style={{ cursor: 'ew-resize' }}
          onPointerDown={handlePointerDown}
        />

        {/* Reaction arrows at A (terracotta) */}
        <VecArrow x1={xA} y1={yBeam + 66} x2={xA} y2={yBeam + 32} color={COL.terra} strokeWidth={2.4} />
        <text x={xA + 7} y={yBeam + 58} fontSize={11.5} fontWeight={700} fill={COL.terra} fontFamily="monospace">
          F_Ay{reactions.FAy !== null ? `=${fmt(reactions.FAy, 1)}` : '=?'}
        </text>

        {(leftSup === 'fixed' || leftSup === 'pin') && (
          <g>
            <VecArrow x1={xA - 62} y1={yBeam} x2={xA - 20} y2={yBeam} color={COL.terra} strokeWidth={2.4} />
            <text x={xA - 64} y={yBeam - 8} textAnchor="start" fontSize={11.5} fontWeight={700} fill={COL.terra} fontFamily="monospace">
              F_Ax{reactions.FAx !== null ? `=${fmt(reactions.FAx, 1)}` : '=?'}
            </text>
          </g>
        )}

        {leftSup === 'fixed' && (
          <g>
            <CurvedMomentArrow cx={xA - 8} cy={yBeam} r={24} startDeg={135} sweepDeg={120} color={COL.terra} strokeWidth={2.4} />
            <text x={xA - 36} y={yBeam - 34} fontSize={11.5} fontWeight={700} fill={COL.terra} fontFamily="monospace">
              M_A{reactions.MA !== null ? `=${fmt(reactions.MA, 1)}` : '=?'}
            </text>
          </g>
        )}

        {/* Reaction arrows at B */}
        {(rightSup === 'roller' || rightSup === 'pin') && (
          <g>
            <VecArrow x1={xB} y1={yBeam + 66} x2={xB} y2={yBeam + 32} color={COL.terra} strokeWidth={2.4} />
            <text x={xB + 8} y={yBeam + 58} fontSize={11.5} fontWeight={700} fill={COL.terra} fontFamily="monospace">
              F_By{reactions.FBy !== null ? `=${fmt(reactions.FBy, 1)}` : '=?'}
            </text>
          </g>
        )}
        {rightSup === 'pin' && (
          <g>
            <VecArrow x1={xB + 58} y1={yBeam} x2={xB + 16} y2={yBeam} color={COL.terra} strokeWidth={2.4} />
            <text x={xB + 14} y={yBeam - 12} fontSize={11.5} fontWeight={700} fill={COL.terra} fontFamily="monospace">
              F_Bx{reactions.FBx !== null ? `=${fmt(reactions.FBx, 1)}` : '=?'}
            </text>
          </g>
        )}
        {rightSup === 'cable' && (
          <g>
            <VecArrow x1={xB} y1={yBeam - 6} x2={xB + 32} y2={yBeam - 61} color={COL.terra} strokeWidth={2.6} />
            <text x={xB + 36} y={yBeam - 30} fontSize={11.5} fontWeight={700} fill={COL.terra} fontFamily="monospace">
              T_B{reactions.TB !== null ? `=${fmt(reactions.TB, 1)}` : '=?'}
            </text>
          </g>
        )}
      </svg>
    </LabShell>
  );
}

/* ============================================================================
 * LAB 2: zpy-truss — Truss Zero-Force-Member Finder & Section Cut (Module 1)
 * ========================================================================== */

type JointId = 'A' | 'B' | 'C' | 'D' | 'E';

interface TrussMember {
  id: string;
  u: JointId;
  v: JointId;
}

const TRUSS_JOINTS: Record<JointId, { x: number; y: number; mx: number; my: number }> = {
  A: { x: 80, y: 210, mx: 0, my: 0 },
  B: { x: 260, y: 210, mx: 3, my: 0 },
  E: { x: 440, y: 210, mx: 6, my: 0 },
  C: { x: 260, y: 78, mx: 3, my: 2 },
  D: { x: 440, y: 78, mx: 6, my: 2 },
};

const TRUSS_MEMBERS: TrussMember[] = [
  { id: 'AB', u: 'A', v: 'B' },
  { id: 'BE', u: 'B', v: 'E' },
  { id: 'AC', u: 'A', v: 'C' },
  { id: 'BC', u: 'B', v: 'C' },
  { id: 'CE', u: 'C', v: 'E' },
  { id: 'CD', u: 'C', v: 'D' },
  { id: 'DE', u: 'D', v: 'E' },
];

function ZpyTrussLab({ onJumpToExam }: LabWidgetProps) {
  const [selectedJoint, setSelectedJoint] = useState<JointId | null>(null);
  const [revealedZero, setRevealedZero] = useState<Record<string, boolean>>({});
  const [cutX, setCutX] = useState<number>(4.5); // m along [0.5, 5.5]
  const [loadQ, setLoadQ] = useState<number>(0); // horizontal load at D (kN)

  const P = 12; // downward load at C (kN)
  const L = 3; // bay width (m)
  const H = 2; // truss height (m)
  const sinT = H / Math.hypot(L, H);

  // Exact static solution for the 7-member Pratt/triangular truss
  const forces = useMemo(() => {
    const FEy = P / 2 + (loadQ * H) / (2 * L);
    const FAy = P - FEy;
    const FAx = -loadQ;
    const FCD = loadQ;
    const FDE = 0;
    const FBC = 0;
    const FAB = (P * L) / (2 * H) + loadQ / 2;
    const FBE = FAB;
    const FAC = -FAy / sinT;
    const FCE = -FEy / sinT;
    const map: Record<string, number> = {
      AB: FAB,
      BE: FBE,
      AC: FAC,
      BC: FBC,
      CE: FCE,
      CD: FCD,
      DE: FDE,
    };
    return { FAx, FAy, FEy, map };
  }, [loadQ, sinT]);

  const handleJointClick = (jid: JointId) => {
    setSelectedJoint(jid);
    if (jid === 'B') {
      setRevealedZero((prev) => ({ ...prev, BC: true }));
    } else if (jid === 'D') {
      if (Math.abs(loadQ) < 1e-6) {
        setRevealedZero((prev) => ({ ...prev, CD: true, DE: true }));
      } else {
        setRevealedZero((prev) => ({ ...prev, DE: true }));
      }
    }
  };

  const jointDiagnostic = useMemo(() => {
    if (!selectedJoint) {
      return '点击节点 A–E 逐一判别零杆（提示：重点排查无外载的 B 与 D）';
    }
    if (selectedJoint === 'B') {
      return '节点 B：三杆（AB、BE 共线 + BC 垂直）且无外载 → 规则「三杆两共线无载荷」⇒ 竖杆 BC 为零杆（F_BC = 0）！';
    }
    if (selectedJoint === 'D') {
      return Math.abs(loadQ) < 1e-6
        ? '节点 D：二杆（CD、DE 不共线）且无外载 → 规则「二杆不共线无载荷」⇒ CD、DE 均为零杆（F_CD = F_DE = 0）！'
        : `节点 D：存在水平外载 Q = ${loadQ} kN，故 CD 承担拉力 F_CD = +${loadQ} kN；竖直方向无外载 ⇒ 竖杆 DE 仍为零杆！`;
    }
    if (selectedJoint === 'C') {
      return '节点 C：作用有竖向载荷 P = 12 kN，不满足「无载荷」条件，不能直接判别零杆。';
    }
    if (selectedJoint === 'A') {
      return `节点 A：固定铰支座存在反力 F_Ax = ${fmt(forces.FAx, 1)} kN、F_Ay = ${fmt(forces.FAy, 1)} kN，非无载节点。`;
    }
    return `节点 E：活动铰支座存在竖向反力 F_Ey = ${fmt(forces.FEy, 1)} kN，非无载节点。`;
  }, [selectedJoint, loadQ, forces]);

  const inRightBay = cutX > 3.0;
  const svgCutX = 80 + (cutX / 6) * 360;

  const equations = useMemo(() => {
    if (inRightBay) {
      return [
        `右跨截面 $x_{\\mathrm{cut}} = ${fmt(cutX, 1)}\\,\\mathrm{m}$ 截断 $CD,\\ CE,\\ BE$ 三杆`,
        `取右侧隔离体对 $E$ 点取矩（$CE, BE$ 过 $E$ 点）：$\\sum M_E = 0 \\implies F_{CD}\\cdot H - Q\\cdot H = 0 \\implies F_{CD} = ${fmtSigned(forces.map.CD, 1)}\\,\\mathrm{kN}$`,
        `对 $C$ 点取矩：$\\sum M_C = 0 \\implies F_{BE} = \\dfrac{F_{Ey}\\,L}{H} = ${fmtSigned(forces.map.BE, 2)}\\,\\mathrm{kN}$`,
      ];
    }
    return [
      `左跨截面 $x_{\\mathrm{cut}} = ${fmt(cutX, 1)}\\,\\mathrm{m}$ 截断斜杆 $AC$ 与下弦 $AB$`,
      `取左侧隔离体对 $C$ 点取矩：$\\sum M_C = 0 \\implies F_{AB}\\cdot H = F_{Ay}\\,L - F_{Ax}\\,H \\implies F_{AB} = ${fmtSigned(forces.map.AB, 2)}\\,\\mathrm{kN}$`,
      `当前右跨上弦杆内力 $F_{CD} = ${fmtSigned(forces.map.CD, 1)}\\,\\mathrm{kN}$（向右拖过 $x_{\\mathrm{cut}}>3\\,\\mathrm{m}$ 直接剖切 $CD$）`,
    ];
  }, [inRightBay, cutX, forces]);

  const stateSummary = `${jointDiagnostic}｜截面 x_cut = ${fmt(cutX, 1)} m，F_CD = ${fmtSigned(forces.map.CD, 1)} kN`;

  const reset = () => {
    setSelectedJoint(null);
    setRevealedZero({});
    setCutX(4.5);
    setLoadQ(0);
  };

  return (
    <LabShell
      labId="zpy-truss"
      title="桁架零杆判别与截面法剖切仪"
      subtitle={"点击节点 $A\\text{–}E$ 揭晓零杆法则，拖动剖切线 $x_{\\mathrm{cut}}$ 用矩心避开多余未知力直算 $F_{CD}$"}
      moduleTag="模块 1 · 静力学"
      prediction={{
        question:
          '当仅在节点 $C$ 施加竖直向下外载 $P=12\\,\\mathrm{kN}$（$D$ 点无外载 $Q=0$）时，这 7 根桁架杆中共有几根零杆？',
        options: [
          '0 根，因为所有杆件连成一个整体都会分担载荷',
          '1 根，只有中间竖杆 $BC$ 是零杆',
          '3 根：$BC$（三杆两共线无载荷）以及 $CD, DE$（二杆不共线无载荷）',
          '2 根：仅 $CD, DE$ 为零杆，$BC$ 承受压力 $P$',
        ],
        correctIndex: 2,
        explanation:
          '节点 $B$ 无外载且 $AB, BE$ 共线，故第三杆 $BC$ 必为零杆；节点 $D$ 无外载且仅汇交不共线的 $CD, DE$ 两杆，故两杆均为零杆，共 3 根零杆。',
      }}
      experimentPrompt="先在 Q = 0 时依次点击节点 B 与 D 验证两类零杆法则；随后拖动 Q > 0 并在右跨移动剖切线 x_cut，观察截面法对 E 点取矩如何一步求出 F_CD。"
      equations={equations}
      stateSummary={stateSummary}
      examProblemId="zpy-w-14-1"
      onJumpToExam={onJumpToExam}
      onReset={reset}
      controls={
        <>
          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>截面法剖切位置 x_cut</span>
              <span className="lab-slider__val">{fmt(cutX, 1)} m</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={5.5}
              step={0.1}
              value={cutX}
              onChange={(e) => setCutX(Number(e.target.value))}
            />
          </label>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>节点 D 水平风载 Q（检验零杆失效）</span>
              <span className="lab-slider__val">{loadQ} kN</span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              step={2}
              value={loadQ}
              onChange={(e) => setLoadQ(Number(e.target.value))}
            />
          </label>

          <div className="lab-slider">
            <div className="lab-slider__top">
              <span>点击画布节点或快捷检视</span>
              <span className="lab-slider__val">{selectedJoint ? `当前：节点 ${selectedJoint}` : '未选节点'}</span>
            </div>
            <div className="btn-group" style={{ gap: 6, flexWrap: 'wrap' }}>
              {(['A', 'B', 'C', 'D', 'E'] as JointId[]).map((jid) => (
                <button
                  key={jid}
                  type="button"
                  className={selectedJoint === jid ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
                  onClick={() => handleJointClick(jid)}
                >
                  节点 {jid}
                </button>
              ))}
            </div>
          </div>
        </>
      }
    >
      <svg viewBox="0 0 560 270" width={560} height={270} role="img" aria-label="7杆平面桁架零杆判别与截面法示意图">
        <rect x={0} y={0} width={560} height={270} fill={COL.bg} />

        {/* Legend */}
        <g fontSize={11} fill={COL.muted}>
          <rect x={16} y={12} width={12} height={4} fill={COL.green} />
          <text x={32} y={18}>已识别零杆 (F=0)</text>
          <rect x={136} y={12} width={12} height={4} fill={COL.blue} />
          <text x={152} y={18}>受拉杆 (+)</text>
          <rect x={222} y={12} width={12} height={4} fill={COL.terra} />
          <text x={238} y={18}>受压杆 (-)</text>
        </g>

        {/* Supports at A (pin) and E (roller) */}
        <g>
          <polygon points="80,210 66,232 94,232" fill={COL.sand} stroke={COL.ink} strokeWidth={1.6} />
          <GroundHatch x1={58} x2={102} y={232} />
          <polygon points="440,210 428,228 452,228" fill={COL.sand} stroke={COL.ink} strokeWidth={1.6} />
          <circle cx={433} cy={232} r={3.5} fill={COL.bg} stroke={COL.ink} strokeWidth={1.3} />
          <circle cx={447} cy={232} r={3.5} fill={COL.bg} stroke={COL.ink} strokeWidth={1.3} />
          <GroundHatch x1={418} x2={462} y={236} />
        </g>

        {/* Truss members */}
        {TRUSS_MEMBERS.map((m) => {
          const p1 = TRUSS_JOINTS[m.u];
          const p2 = TRUSS_JOINTS[m.v];
          const fVal = forces.map[m.id] ?? 0;
          const isZero = Math.abs(fVal) < 1e-6;
          const isRevZero = isZero && Boolean(revealedZero[m.id]);

          // Check if cut line intersects member horizontally
          const xMin = Math.min(p1.x, p2.x);
          const xMax = Math.max(p1.x, p2.x);
          const isCut = svgCutX > xMin + 2 && svgCutX < xMax - 2;

          let stroke: string = COL.ink;
          if (isRevZero) stroke = COL.green;
          else if (isCut && !isZero) stroke = fVal > 0 ? COL.blue : COL.terra;

          const mx = (p1.x + p2.x) / 2;
          const my = (p1.y + p2.y) / 2;

          return (
            <g key={m.id}>
              <line
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={stroke}
                strokeWidth={isCut ? 4 : isRevZero ? 3 : 2.6}
                strokeDasharray={isRevZero ? '6 4' : undefined}
              />
              {(isRevZero || isCut) && (
                <g>
                  <rect
                    x={mx - 31}
                    y={my - 10}
                    width={62}
                    height={18}
                    rx={3}
                    fill={COL.bg}
                    stroke={stroke}
                    strokeWidth={1}
                  />
                  <text
                    x={mx}
                    y={my + 3}
                    textAnchor="middle"
                    fontSize={10.5}
                    fontWeight={700}
                    fill={stroke}
                    fontFamily="monospace"
                  >
                    {isRevZero ? `${m.id}=0` : `${m.id}:${fmtSigned(fVal, 1)}`}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* External loads P at C and optional Q at D */}
        <VecArrow x1={260} y1={24} x2={260} y2={68} color={COL.terra} strokeWidth={2.6} />
        <text x={270} y={42} fontSize={12} fontWeight={700} fill={COL.terra}>
          P = 12 kN
        </text>
        {loadQ > 0 && (
          <g>
            <VecArrow x1={452} y1={78} x2={516} y2={78} color={COL.blue} strokeWidth={2.6} />
            <text x={456} y={66} fontSize={12} fontWeight={700} fill={COL.blue}>
              Q = {loadQ} kN
            </text>
          </g>
        )}

        {/* Section Cut dashed line */}
        <line
          x1={svgCutX}
          y1={42}
          x2={svgCutX}
          y2={250}
          stroke={COL.terra}
          strokeWidth={2}
          strokeDasharray="7 5"
        />
        <rect x={svgCutX - 38} y={248} width={76} height={18} rx={3} fill={COL.terra} />
        <text x={svgCutX} y={260} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={COL.bg} fontFamily="monospace">
          截面 x={fmt(cutX, 1)}m
        </text>

        {/* Moment pivot ring highlight */}
        <circle
          cx={inRightBay ? TRUSS_JOINTS.E.x : TRUSS_JOINTS.C.x}
          cy={inRightBay ? TRUSS_JOINTS.E.y : TRUSS_JOINTS.C.y}
          r={14}
          fill="none"
          stroke={COL.blue}
          strokeWidth={1.6}
          strokeDasharray="3 3"
        />
        <text
          x={inRightBay ? TRUSS_JOINTS.E.x + 18 : TRUSS_JOINTS.C.x + 18}
          y={inRightBay ? TRUSS_JOINTS.E.y - 10 : TRUSS_JOINTS.C.y - 10}
          fontSize={10.5}
          fontWeight={700}
          fill={COL.blue}
        >
          {inRightBay ? '矩心 E (求 F_CD)' : '矩心 C (求 F_AB)'}
        </text>

        {/* Clickable joints A..E */}
        {(['A', 'B', 'C', 'D', 'E'] as JointId[]).map((jid) => {
          const pt = TRUSS_JOINTS[jid];
          const active = selectedJoint === jid;
          return (
            <g
              key={jid}
              style={{ cursor: 'pointer' }}
              onClick={() => handleJointClick(jid)}
            >
              <circle
                cx={pt.x}
                cy={pt.y}
                r={active ? 11 : 9}
                fill={active ? COL.blue : COL.bg}
                stroke={active ? COL.blue : COL.ink}
                strokeWidth={2}
              />
              <text
                x={pt.x}
                y={pt.y + 4}
                textAnchor="middle"
                fontSize={11.5}
                fontWeight={700}
                fill={active ? COL.bg : COL.ink}
              >
                {jid}
              </text>
            </g>
          );
        })}
      </svg>
    </LabShell>
  );
}

/* ============================================================================
 * LAB 3: zpy-friction — Friction Cone & Self-Locking Explorer (Module 1)
 * ========================================================================== */

type FrictionPreset = 'block' | 'wedge' | 'screw';

const FRICTION_PRESET_LABEL: Record<FrictionPreset, string> = {
  block: '水平物块推压',
  wedge: '对称斜楔自锁',
  screw: '螺旋千斤顶螺纹',
};

function ZpyFrictionLab({ onJumpToExam }: LabWidgetProps) {
  const [preset, setPreset] = useState<FrictionPreset>('block');
  const [mu, setMu] = useState<number>(0.35);
  const [alphaDeg, setAlphaDeg] = useState<number>(15);

  const phiRad = Math.atan(mu);
  const phiDeg = phiRad / DEG;
  const alphaRad = alphaDeg * DEG;
  const isLocked = alphaDeg <= phiDeg + 1e-6;

  const stateColor = isLocked ? COL.green : COL.terra;
  const statusText = isLocked
    ? '自锁：无论推力多大都不滑动'
    : '即将/已经滑动（突破摩擦锥）';

  const tanAlpha = Math.tan(alphaRad);

  const equations = useMemo(() => {
    const geomDesc =
      preset === 'block'
        ? '推力偏角 $\\alpha$'
        : preset === 'wedge'
          ? '斜楔半顶角 $\\alpha$'
          : '螺纹升角 $\\alpha$';
    return [
      `摩擦角 $\\varphi = \\arctan\\mu_s = \\arctan(${fmt(mu, 2)}) = ${fmt(phiDeg, 1)}^\\circ$`,
      `${geomDesc}：$\\tan\\alpha = ${fmt(tanAlpha, 3)} ${isLocked ? '\\le' : '>'} \\mu_s = ${fmt(mu, 2)}$`,
      isLocked
        ? `自锁判据满足：$\\alpha = ${alphaDeg}^\\circ \\le \\varphi = ${fmt(phiDeg, 1)}^\\circ \\implies$ 合力落入摩擦锥内`
        : `失锁滑移：$\\alpha = ${alphaDeg}^\\circ > \\varphi = ${fmt(phiDeg, 1)}^\\circ \\implies F_{\\mathrm{t}} > \\mu_s F_N$`,
    ];
  }, [preset, mu, phiDeg, tanAlpha, isLocked, alphaDeg]);

  const stateSummary = `${FRICTION_PRESET_LABEL[preset]}｜${statusText}｜α = ${alphaDeg}° ${isLocked ? '≤' : '>'} φ = ${fmt(phiDeg, 1)}° (μ_s = ${fmt(mu, 2)})`;

  const reset = () => {
    setPreset('block');
    setMu(0.35);
    setAlphaDeg(15);
  };

  // Cone visualization center on right half of SVG (always clear and uniform)
  const coneX = 418;
  const coneY = 205;
  const coneH = 135;
  const coneHalfW = Math.min(115, coneH * Math.tan(phiRad));

  const vecLen = 128;
  const forceTipX = coneX + vecLen * Math.sin(alphaRad);
  const forceTipY = coneY - vecLen * Math.cos(alphaRad);

  return (
    <LabShell
      labId="zpy-friction"
      title="摩擦锥与自锁条件探索器"
      subtitle={"统一剖析物块推压、斜楔与螺旋千斤顶的几何自锁判据 $\\alpha \\le \\varphi = \\arctan\\mu_s$"}
      moduleTag="模块 1 · 静力学"
      prediction={{
        question:
          '用与法线成 $\\alpha$ 角的斜向下推力 $F$ 压推水平面上的轻物块。当 $\\alpha < \\varphi = \\arctan\\mu_s$ 时，将推力 $F$ 猛增到 10 倍，物块会怎样？',
        options: [
          '推力超过某一门槛后最终仍会被推动',
          '依然绝对静止（自锁），因为正压力与切向推力同比例放大，$F$ 项从不等式中消去',
          '仅当摩擦系数 $\\mu_s > 1$ 时才会出现自锁',
        ],
        correctIndex: 1,
        explanation:
          '切向推力 $F\\sin\\alpha$ 与最大静摩擦力 $\\mu_s F\\cos\\alpha$ 均正比于 $F$，自锁条件 $\\tan\\alpha \\le \\mu_s$ 与 $F$ 大小无关，是纯粹几何条件。',
      }}
      experimentPrompt="拖动施力/几何角 α 跨过摩擦角 φ，观察右侧摩擦锥着色与左侧结构状态如何瞬间在「绿色自锁」与「赤陶滑移」间切换，再切换三种工程机构对比。"
      equations={equations}
      stateSummary={stateSummary}
      examProblemId="zpy-w-14-1"
      onJumpToExam={onJumpToExam}
      onReset={reset}
      controls={
        <>
          <div className="lab-slider">
            <div className="lab-slider__top">
              <span>工程模型预设</span>
              <span className="lab-slider__val">{FRICTION_PRESET_LABEL[preset]}</span>
            </div>
            <div className="btn-group" style={{ gap: 6, flexWrap: 'wrap' }}>
              {(['block', 'wedge', 'screw'] as FrictionPreset[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  className={preset === p ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
                  onClick={() => setPreset(p)}
                >
                  {FRICTION_PRESET_LABEL[p]}
                </button>
              ))}
            </div>
          </div>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>静摩擦系数 μ_s</span>
              <span className="lab-slider__val">{fmt(mu, 2)} (φ={fmt(phiDeg, 1)}°)</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={0.8}
              step={0.02}
              value={mu}
              onChange={(e) => setMu(Number(e.target.value))}
            />
          </label>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>{preset === 'block' ? '推力偏角 α' : preset === 'wedge' ? '斜楔半角 α' : '螺纹升角 α'}</span>
              <span className="lab-slider__val">{alphaDeg}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={60}
              step={1}
              value={alphaDeg}
              onChange={(e) => setAlphaDeg(Number(e.target.value))}
            />
          </label>
        </>
      }
    >
      <svg viewBox="0 0 560 270" width={560} height={270} role="img" aria-label="摩擦锥与自锁状态可视化">
        <rect x={0} y={0} width={560} height={270} fill={COL.bg} />

        {/* Status badge */}
        <rect
          x={16}
          y={12}
          width={255}
          height={28}
          rx={4}
          fill={isLocked ? 'rgba(46,111,64,0.12)' : 'rgba(184,74,39,0.12)'}
          stroke={stateColor}
          strokeWidth={1.6}
        />
        <circle cx={30} cy={26} r={5} fill={stateColor} />
        <text x={42} y={30} fontSize={12} fontWeight={700} fill={stateColor}>
          {statusText}
        </text>

        {/* Left panel: Physical model */}
        {preset === 'block' && (
          <g>
            <GroundHatch x1={26} x2={266} y={205} />
            <rect
              x={110}
              y={153}
              width={78}
              height={52}
              rx={3}
              fill={COL.sand}
              stroke={COL.ink}
              strokeWidth={2}
            />
            <text x={149} y={183} textAnchor="middle" fontSize={12} fontWeight={700} fill={COL.ink}>
              物块 m
            </text>
            {/* Normal dashed */}
            <line x1={149} y1={68} x2={149} y2={205} stroke={COL.muted} strokeDasharray="4 4" strokeWidth={1.2} />
            {/* Pushing force F at angle alpha from vertical */}
            <VecArrow
              x1={149 - 78 * Math.sin(alphaRad)}
              y1={153 - 78 * Math.cos(alphaRad)}
              x2={149}
              y2={153}
              color={stateColor}
              strokeWidth={2.8}
            />
            <text
              x={149 - 78 * Math.sin(alphaRad) - 6}
              y={153 - 78 * Math.cos(alphaRad) - 5}
              textAnchor="end"
              fontSize={12}
              fontWeight={700}
              fill={stateColor}
            >
              推力 F (α={alphaDeg}°)
            </text>
            {/* Slide tendency arrow if unlocked */}
            {!isLocked && (
              <g>
                <VecArrow x1={194} y1={179} x2={244} y2={179} color={COL.terra} strokeWidth={2.4} dashed />
                <text x={200} y={169} fontSize={11} fontWeight={700} fill={COL.terra}>
                  向右滑移
                </text>
              </g>
            )}
          </g>
        )}

        {preset === 'wedge' && (
          <g>
            {/* Left and right slot walls */}
            <rect x={44} y={76} width={30} height={140} fill={COL.sand} stroke={COL.ink} strokeWidth={1.6} />
            <rect x={218} y={76} width={30} height={140} fill={COL.sand} stroke={COL.ink} strokeWidth={1.6} />
            {/* Symmetric wedge with half-angle alpha */}
            {(() => {
              const tipY = 210;
              const hW = 108;
              const halfTop = clamp(hW * Math.tan(alphaRad), 14, 70);
              const cxW = 146;
              return (
                <g>
                  <polygon
                    points={`${cxW},${tipY} ${cxW - halfTop},${tipY - hW} ${cxW + halfTop},${tipY - hW}`}
                    fill={isLocked ? 'rgba(46,111,64,0.16)' : 'rgba(184,74,39,0.16)'}
                    stroke={stateColor}
                    strokeWidth={2.2}
                  />
                  <line x1={cxW} y1={88} x2={cxW} y2={220} stroke={COL.muted} strokeDasharray="4 4" />
                  <text x={cxW} y={136} textAnchor="middle" fontSize={11.5} fontWeight={700} fill={COL.ink}>
                    半角 α={alphaDeg}°
                  </text>
                  {!isLocked && (
                    <VecArrow x1={cxW} y1={98} x2={cxW} y2={60} color={COL.terra} strokeWidth={2.6} />
                  )}
                  <text x={cxW} y={234} textAnchor="middle" fontSize={11} fill={stateColor} fontWeight={700}>
                    {isLocked ? '撤去锤击后楔块自锁卡紧' : '楔块被两侧挤压弹退！'}
                  </text>
                </g>
              );
            })()}
          </g>
        )}

        {preset === 'screw' && (
          <g>
            {/* Unwrapped thread inclined plane */}
            {(() => {
              const bx = 46;
              const by = 208;
              const baseLen = 195;
              const rise = clamp(baseLen * Math.tan(alphaRad), 8, 128);
              const nx = -Math.sin(alphaRad);
              const ny = -Math.cos(alphaRad);
              const midX = bx + baseLen * 0.55;
              const midY = by - rise * 0.55;
              return (
                <g>
                  <polygon
                    points={`${bx},${by} ${bx + baseLen},${by} ${bx + baseLen},${by - rise}`}
                    fill={COL.sand}
                    stroke={COL.ink}
                    strokeWidth={1.8}
                  />
                  {/* Slider nut block */}
                  <g transform={`translate(${midX.toFixed(1)}, ${midY.toFixed(1)}) rotate(${-alphaDeg})`}>
                    <rect x={-20} y={-26} width={40} height={26} rx={2} fill={COL.bg} stroke={stateColor} strokeWidth={2} />
                    <text x={0} y={-9} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={COL.ink}>
                      螺母
                    </text>
                  </g>
                  {/* Vertical axial load W */}
                  <VecArrow x1={midX + nx * 14} y1={midY + ny * 14 - 46} x2={midX + nx * 14} y2={midY + ny * 14 - 8} color={COL.blue} strokeWidth={2.5} />
                  <text x={midX + nx * 14 + 8} y={midY + ny * 14 - 32} fontSize={11.5} fontWeight={700} fill={COL.blue}>
                    轴载 W
                  </text>
                  <text x={bx + 42} y={by - 6} fontSize={11} fill={COL.ink} fontWeight={700}>
                    升角 α={alphaDeg}°
                  </text>
                  <text x={144} y={234} textAnchor="middle" fontSize={11} fill={stateColor} fontWeight={700}>
                    {isLocked ? '松手后螺纹自锁，重物不倒转' : '升角过大，螺母在 W 下倒转滑落！'}
                  </text>
                </g>
              );
            })()}
          </g>
        )}

        {/* Divider */}
        <line x1={288} y1={18} x2={288} y2={252} stroke={COL.sand} strokeWidth={1.5} />

        {/* Right panel: Friction Cone Geometry */}
        <text x={418} y={28} textAnchor="middle" fontSize={12} fontWeight={700} fill={COL.ink}>
          接触点摩擦锥（半顶角 φ = {fmt(phiDeg, 1)}°）
        </text>

        {/* Friction cone shaded triangle */}
        <polygon
          points={`${coneX},${coneY} ${coneX - coneHalfW},${coneY - coneH} ${coneX + coneHalfW},${coneY - coneH}`}
          fill={isLocked ? 'rgba(46,111,64,0.16)' : 'rgba(230,223,210,0.65)'}
          stroke={COL.green}
          strokeWidth={1.6}
          strokeDasharray="5 3"
        />
        {/* Cone top ellipse for 3D visual cue */}
        <ellipse
          cx={coneX}
          cy={coneY - coneH}
          rx={coneHalfW}
          ry={10}
          fill="rgba(46,111,64,0.10)"
          stroke={COL.green}
          strokeWidth={1.4}
        />

        {/* Normal line */}
        <line x1={coneX} y1={coneY + 12} x2={coneX} y2={coneY - coneH - 18} stroke={COL.muted} strokeDasharray="4 3" strokeWidth={1.3} />
        <text x={coneX - 4} y={coneY - coneH - 22} textAnchor="end" fontSize={11} fill={COL.muted}>
          法线 n
        </text>

        {/* Contact plane */}
        <GroundHatch x1={314} x2={530} y={coneY} />

        {/* Applied/Required Reaction Line of Action */}
        <VecArrow x1={coneX} y1={coneY} x2={forceTipX} y2={forceTipY} color={stateColor} strokeWidth={3} />
        <circle cx={coneX} cy={coneY} r={4} fill={COL.ink} />

        {/* Angle arc labels */}
        <text x={coneX - coneHalfW - 4} y={coneY - coneH + 14} textAnchor="end" fontSize={11} fontWeight={700} fill={COL.green}>
          -φ
        </text>
        <text x={coneX + coneHalfW + 4} y={coneY - coneH + 14} fontSize={11} fontWeight={700} fill={COL.green}>
          +φ
        </text>
        <text
          x={forceTipX + 6}
          y={forceTipY + 4}
          fontSize={11.5}
          fontWeight={700}
          fill={stateColor}
        >
          R (α={alphaDeg}°)
        </text>

        <text x={418} y={248} textAnchor="middle" fontSize={11} fill={COL.muted} fontFamily="monospace">
          tan α = {fmt(tanAlpha, 3)} {isLocked ? '≤' : '>'} μ_s = {fmt(mu, 2)}
        </text>
      </svg>
    </LabShell>
  );
}

/* ============================================================================
 * LAB 4: zpy-compound — Compound-Motion & Coriolis Animator (Module 2 运动学)
 * ========================================================================== */

function ZpyCompoundLab({ onJumpToExam }: LabWidgetProps) {
  const prefersReduced = usePrefersReducedMotion();
  const [omega, setOmega] = useState<number>(1.6); // rad/s
  const [vr, setVr] = useState<number>(1.2); // m/s
  const [ar, setAr] = useState<number>(0.4); // m/s^2
  const [frame, setFrame] = useState<'ground' | 'rotating'>('ground');
  const [playing, setPlaying] = useState<boolean>(() => !prefersReduced);
  const [simTime, setSimTime] = useState<number>(0.75);

  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setSimTime((t) => (t + dt) % 120);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [playing]);

  // Smooth periodic pass along the slotted rod r in [0.45, 1.75] m while preserving exact sign of v_r
  const rMin = 0.45;
  const rMax = 1.75;
  const rSpan = rMax - rMin;
  const rawPhase = ((simTime * Math.abs(vr)) % rSpan) / rSpan;
  const rPos =
    Math.abs(vr) < 1e-4 ? 1.1 : vr > 0 ? rMin + rawPhase * rSpan : rMax - rawPhase * rSpan;
  const theta = 0.35 + omega * simTime;

  // Frame-adjusted display angle of rod
  const dispTheta = frame === 'ground' ? theta : 0;
  const erX = Math.cos(dispTheta);
  const erY = Math.sin(dispTheta);
  const etX = -Math.sin(dispTheta);
  const etY = Math.cos(dispTheta);

  // Exact velocity & acceleration components in polar basis (e_r, e_theta)
  const ve = omega * rPos;
  const vaMag = Math.hypot(vr, ve);
  const aeRad = -(omega * omega) * rPos; // centripetal inward
  const aCor = 2 * omega * vr; // along +e_theta
  const aaRad = aeRad + ar;
  const aaTan = aCor;
  const aaMag = Math.hypot(aaRad, aaTan);

  // Build absolute spiral trail in ground frame (past 1.2s of the current pass)
  const trailPath = useMemo(() => {
    const cx = 165;
    const cy = 148;
    const pxPerM = 66;
    const pts: string[] = [];
    const steps = 42;
    const passElapsed = Math.abs(vr) < 1e-4 ? 0 : (rawPhase * rSpan) / Math.abs(vr);
    const lookback = Math.min(passElapsed, 1.4);
    for (let i = 0; i <= steps; i += 1) {
      const dtBack = lookback * (1 - i / steps);
      const tSample = simTime - dtBack;
      const rSample = clamp(rPos - vr * dtBack, rMin, rMax);
      const thSample = frame === 'ground' ? 0.35 + omega * tSample : 0;
      const sx = cx + rSample * Math.cos(thSample) * pxPerM;
      const sy = cy - rSample * Math.sin(thSample) * pxPerM;
      pts.push(`${i === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`);
    }
    return pts.join(' ');
  }, [simTime, rPos, vr, omega, frame, rawPhase, rSpan]);

  const equations = useMemo(() => {
    return [
      `速度合成：$\\mathbf{v}_a = \\mathbf{v}_e + \\mathbf{v}_r$，其中 $v_e = \\omega r = ${fmt(ve, 2)}\\,\\mathrm{m/s},\\ v_r = ${fmt(vr, 2)}\\,\\mathrm{m/s},\\ |\\mathbf{v}_a| = ${fmt(vaMag, 2)}\\,\\mathrm{m/s}$`,
      `科氏加速度：$\\mathbf{a}_C = 2\\boldsymbol{\\omega}\\times\\mathbf{v}_r \\implies a_C = 2\\omega v_r = ${fmtSigned(aCor, 2)}\\,\\mathrm{m/s^2}$`,
      `加速度合成：$a_e = -\\omega^2 r = ${fmt(aeRad, 2)},\\ a_r = ${fmtSigned(ar, 2)},\\ |\\mathbf{a}_a| = ${fmt(aaMag, 2)}\\,\\mathrm{m/s^2}$`,
    ];
  }, [ve, vr, vaMag, aCor, aeRad, ar, aaMag]);

  const stateSummary = `${frame === 'ground' ? '定系视角（螺旋绝对轨迹）' : '动系视角（沿槽直线相对运动）'}｜r = ${fmt(rPos, 2)} m｜a_C = 2ωv_r = ${fmtSigned(aCor, 2)} m/s²`;

  const reset = () => {
    setOmega(1.6);
    setVr(1.2);
    setAr(0.4);
    setFrame('ground');
    setSimTime(0.75);
    setPlaying(!prefersReduced);
  };

  // Left panel: rod & velocity vectors
  const cx = 165;
  const cy = 148;
  const pxPerM = 66;
  const rodLen = 132;
  const mx = cx + rPos * erX * pxPerM;
  const my = cy - rPos * erY * pxPerM;
  const vScale = 22;
  const vrEndX = mx + vr * erX * vScale;
  const vrEndY = my - vr * erY * vScale;
  const veEndX = mx + ve * etX * vScale;
  const veEndY = my - ve * etY * vScale;
  const vaEndX = mx + (vr * erX + ve * etX) * vScale;
  const vaEndY = my - (vr * erY + ve * etY) * vScale;

  // Right panel: magnified acceleration decomposition at M
  const acx = 438;
  const acy = 148;
  const maxA = Math.max(4.5, Math.abs(aeRad), Math.abs(aCor), Math.abs(ar), aaMag);
  const aScale = 76 / maxA;

  return (
    <LabShell
      labId="zpy-compound"
      title="点的合成运动与科氏加速度演示仪"
      subtitle={"转动槽杆上径向滑块联动，实时对比定系/动系轨迹并分解 $\\mathbf{v}_a$ 与 $\\mathbf{a}_C = 2\\boldsymbol{\\omega}\\times\\mathbf{v}_r$"}
      moduleTag="模块 2 · 运动学"
      prediction={{
        question:
          '槽杆以恒定角速度 $\\omega > 0$ 逆时针转动，滑块沿槽杆以恒定相对速度 $v_r > 0$ 向外滑出（$a_r = 0$）。此时滑块的绝对加速度是否仅剩牵连向心加速度 $\\mathbf{a}_e$？',
        options: [
          '是，因为 $\\omega$ 与 $v_r$ 都保持恒定',
          '否，还存在垂直于槽杆、沿 $\\boldsymbol{\\omega}\\times\\mathbf{v}_r$ 方向的科氏加速度 $\\mathbf{a}_C = 2\\boldsymbol{\\omega}\\times\\mathbf{v}_r$',
          '否，科氏加速度沿杆向外，大小等于 $\\omega v_r$',
        ],
        correctIndex: 1,
        explanation:
          '滑块向外移动使牵连速度 $\\omega r$ 增大，同时相对速度 $\\mathbf{v}_r$ 的方向随杆转动，两项效应各贡献一个 $\\boldsymbol{\\omega}\\times\\mathbf{v}_r$，合为 $\\mathbf{a}_C = 2\\boldsymbol{\\omega}\\times\\mathbf{v}_r$。',
      }}
      experimentPrompt="尝试把 v_r 从正调到负（向外滑改为向内滑），观察右图赤陶色科氏加速度箭头 a_C 如何瞬间反向；再切换「定系/动系」对比绝对螺旋与相对直线。"
      equations={equations}
      stateSummary={stateSummary}
      examProblemId="zpy-w-15-1"
      onJumpToExam={onJumpToExam}
      onReset={reset}
      controls={
        <>
          <div className="lab-slider">
            <div className="lab-slider__top">
              <span>参考系视角与动画</span>
              <span className="lab-slider__val">{playing ? '运行中' : '已暂停'}</span>
            </div>
            <div className="btn-group" style={{ gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={frame === 'ground' ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
                onClick={() => setFrame('ground')}
              >
                定参考系
              </button>
              <button
                type="button"
                className={frame === 'rotating' ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
                onClick={() => setFrame('rotating')}
              >
                转动动系
              </button>
              <button
                type="button"
                className="btn btn--secondary btn--xs"
                onClick={() => setPlaying((p) => !p)}
              >
                {playing ? <Pause size={12} aria-hidden="true" /> : <Play size={12} aria-hidden="true" />}
                <span>{playing ? '暂停' : '播放'}</span>
              </button>
            </div>
          </div>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>牵连角速度 ω</span>
              <span className="lab-slider__val">{fmtSigned(omega, 1)} rad/s</span>
            </div>
            <input
              type="range"
              min={-3.0}
              max={3.0}
              step={0.2}
              value={omega}
              onChange={(e) => setOmega(Number(e.target.value))}
            />
          </label>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>相对速度 v_r（沿槽向外为正）</span>
              <span className="lab-slider__val">{fmtSigned(vr, 1)} m/s</span>
            </div>
            <input
              type="range"
              min={-2.0}
              max={2.0}
              step={0.1}
              value={vr}
              onChange={(e) => setVr(Number(e.target.value))}
            />
          </label>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>相对加速度 a_r</span>
              <span className="lab-slider__val">{fmtSigned(ar, 1)} m/s²</span>
            </div>
            <input
              type="range"
              min={-1.5}
              max={1.5}
              step={0.1}
              value={ar}
              onChange={(e) => setAr(Number(e.target.value))}
            />
          </label>
        </>
      }
    >
      <svg viewBox="0 0 560 280" width={560} height={280} role="img" aria-label="转动槽杆滑块合成运动与科氏加速度矢量图">
        <rect x={0} y={0} width={560} height={280} fill={COL.bg} />

        {/* Left Zone: Slotted Rod + Velocity Composition */}
        <text x={16} y={22} fontSize={11.5} fontWeight={700} fill={COL.ink}>
          {frame === 'ground' ? '定系：速度合成 (v_a = v_e + v_r)' : '动系：随杆冻结（滑块仅沿槽直线滑动）'}
        </text>

        {/* Reference circle */}
        <circle cx={cx} cy={cy} r={rPos * pxPerM} fill="none" stroke={COL.sand} strokeWidth={1.3} strokeDasharray="4 4" />

        {/* Spiral or straight trail */}
        <path d={trailPath} fill="none" stroke={COL.blue} strokeWidth={1.6} strokeOpacity={0.5} strokeDasharray="4 3" />

        {/* Slotted rod */}
        <g transform={`translate(${cx}, ${cy}) rotate(${(-dispTheta / DEG).toFixed(2)})`}>
          <rect x={-16} y={-9} width={rodLen + 16} height={18} rx={6} fill={COL.sand} stroke={COL.ink} strokeWidth={1.8} />
          <line x1={16} y1={0} x2={rodLen - 8} y2={0} stroke={COL.bg} strokeWidth={5} strokeLinecap="round" />
        </g>

        {/* Pivot O and omega arc */}
        <circle cx={cx} cy={cy} r={5} fill={COL.ink} />
        <text x={cx - 16} y={cy + 16} fontSize={11} fontWeight={700} fill={COL.ink}>
          O
        </text>
        {Math.abs(omega) > 0.05 && (
          <CurvedMomentArrow
            cx={cx}
            cy={cy}
            r={28}
            startDeg={dispTheta / DEG + 25}
            sweepDeg={omega > 0 ? 55 : -55}
            color={COL.blue}
            strokeWidth={2}
          />
        )}

        {/* Slider M */}
        <circle cx={mx} cy={my} r={6.5} fill={COL.ink} stroke={COL.bg} strokeWidth={2} />

        {/* Velocity arrows at M */}
        <VecArrow x1={mx} y1={my} x2={vrEndX} y2={vrEndY} color={COL.green} strokeWidth={2.4} />
        {frame === 'ground' && (
          <>
            <VecArrow x1={mx} y1={my} x2={veEndX} y2={veEndY} color={COL.blue} strokeWidth={2.4} />
            <line x1={vrEndX} y1={vrEndY} x2={vaEndX} y2={vaEndY} stroke={COL.muted} strokeDasharray="3 3" strokeWidth={1} />
            <line x1={veEndX} y1={veEndY} x2={vaEndX} y2={vaEndY} stroke={COL.muted} strokeDasharray="3 3" strokeWidth={1} />
            <VecArrow x1={mx} y1={my} x2={vaEndX} y2={vaEndY} color={COL.ink} strokeWidth={2.6} />
          </>
        )}

        {/* Left compact legend */}
        <g fontSize={10.5} fontWeight={700}>
          <text x={16} y={266} fill={COL.green}>v_r={fmt(vr, 1)}</text>
          <text x={82} y={266} fill={COL.blue}>v_e={fmt(ve, 1)}</text>
          <text x={148} y={266} fill={COL.ink}>v_a={fmt(vaMag, 1)} m/s</text>
        </g>

        {/* Panel separator */}
        <line x1={322} y1={14} x2={322} y2={266} stroke={COL.sand} strokeWidth={1.6} />

        {/* Right Zone: Acceleration Decomposition at M */}
        <text x={336} y={22} fontSize={11.5} fontWeight={700} fill={COL.ink}>
          滑块 M 处加速度分解（同步杆向）
        </text>
        <text x={336} y={38} fontSize={10.5} fill={COL.terra} fontWeight={700}>
          突出显示科氏项 a_C = 2ω×v_r
        </text>

        {/* Guide rod axes at acx, acy */}
        <line
          x1={acx - 90 * erX}
          y1={acy + 90 * erY}
          x2={acx + 90 * erX}
          y2={acy - 90 * erY}
          stroke={COL.sand}
          strokeWidth={1.5}
          strokeDasharray="4 4"
        />
        <line
          x1={acx - 90 * etX}
          y1={acy + 90 * etY}
          x2={acx + 90 * etX}
          y2={acy - 90 * etY}
          stroke={COL.sand}
          strokeWidth={1.5}
          strokeDasharray="4 4"
        />

        {/* a_e (inward centripetal, blue) */}
        <VecArrow
          x1={acx}
          y1={acy}
          x2={acx + aeRad * erX * aScale}
          y2={acy - aeRad * erY * aScale}
          color={COL.blue}
          strokeWidth={2.3}
        />
        {/* a_r (along rod, green) */}
        <VecArrow
          x1={acx}
          y1={acy}
          x2={acx + ar * erX * aScale}
          y2={acy - ar * erY * aScale}
          color={COL.green}
          strokeWidth={2.3}
        />
        {/* a_C (CORIOLIS, prominent terracotta!) */}
        <VecArrow
          x1={acx}
          y1={acy}
          x2={acx + aCor * etX * aScale}
          y2={acy - aCor * etY * aScale}
          color={COL.terra}
          strokeWidth={3.6}
          headLen={11}
          headWidth={8}
        />
        {/* Resultant a_a (ink dashed) */}
        <VecArrow
          x1={acx}
          y1={acy}
          x2={acx + (aaRad * erX + aaTan * etX) * aScale}
          y2={acy - (aaRad * erY + aaTan * etY) * aScale}
          color={COL.ink}
          strokeWidth={2}
          dashed
        />
        <circle cx={acx} cy={acy} r={4.5} fill={COL.ink} />

        {/* Right legend */}
        <g fontSize={10.5} fontWeight={700} fontFamily="monospace">
          <text x={336} y={248} fill={COL.terra}>a_C = {fmtSigned(aCor, 2)}</text>
          <text x={450} y={248} fill={COL.blue}>a_e = {fmt(aeRad, 2)}</text>
          <text x={336} y={266} fill={COL.green}>a_r = {fmtSigned(ar, 2)}</text>
          <text x={450} y={266} fill={COL.ink}>|a_a| = {fmt(aaMag, 2)}</text>
        </g>
      </svg>
    </LabShell>
  );
}

/* ============================================================================
 * LAB 5: zpy-ic — Instantaneous-Center & Rolling Centrode (Module 2 运动学)
 * ========================================================================== */

function ZpyIcLab({ onJumpToExam }: LabWidgetProps) {
  const [mode, setMode] = useState<'general' | 'rolling'>('general');
  // General mode angles (deg, math convention: 0 = +x, + = up-right, - = down-right)
  const [angA, setAngA] = useState<number>(-35);
  const [angB, setAngB] = useState<number>(35);
  // Rolling mode params
  const [rollPhiDeg, setRollPhiDeg] = useState<number>(135);
  const [rollOmega, setRollOmega] = useState<number>(2.0);

  // General mode geometry: A=(195,188), B=(365,188) in SVG; math coords origin at A
  const axSvg = 195;
  const aySvg = 188;
  const bxSvg = 365;
  const bySvg = 188;
  const abPx = bxSvg - axSvg; // 170 px (represent 1.7 m)

  const icData = useMemo(() => {
    const aR = angA * DEG;
    const bR = angB * DEG;
    // Perpendicular directions to vA and vB in math coords (y up)
    const pAx = -Math.sin(aR);
    const pAy = Math.cos(aR);
    const pBx = -Math.sin(bR);
    const pBy = Math.cos(bR);

    // Solve A + s*pA = B + t*pB where A=(0,0), B=(abPx, 0)
    // s*pAx - t*pBx = abPx, s*pAy - t*pBy = 0
    const det = -pAx * pBy + pAy * pBx;
    if (Math.abs(det) < 0.04) {
      return { parallel: true as const };
    }
    const s = (-abPx * pBy) / det;
    const pxMath = s * pAx;
    const pyMath = s * pAy;
    const pxSvg = axSvg + pxMath;
    const pySvg = aySvg - pyMath;

    // Fix |vA| = 2.0 m/s along (cos aR, sin aR)
    const rPAx = -pxMath / 100;
    const rPAy = -pyMath / 100;
    const rPA = Math.hypot(rPAx, rPAy);
    // (omega k) x rPA = omega * (-rPAy, rPAx) should align with (cos aR, sin aR)
    const crossAlign = -rPAy * Math.cos(aR) + rPAx * Math.sin(aR);
    const omegaSigned = (crossAlign >= 0 ? 1 : -1) * (2.0 / Math.max(0.15, rPA));
    const rPB = Math.hypot((abPx - pxMath) / 100, -pyMath / 100);
    const vBMag = Math.abs(omegaSigned) * rPB;

    return {
      parallel: false as const,
      pxMath,
      pyMath,
      pxSvg,
      pySvg,
      rPA,
      rPB,
      omegaSigned,
      vBMag,
    };
  }, [angA, angB, abPx]);

  // Rolling disk geometry: R = 48 px (= 0.5 m)
  const Rpx = 48;
  const Rm = 0.5;
  const groundY = 216;
  const xStart = 96;
  const rollPhi = rollPhiDeg * DEG;
  const cxRoll = xStart + Rpx * rollPhi;
  const cyRoll = groundY - Rpx;
  // Rim point M starts at contact point (xStart, groundY) when phi = 0
  // Clockwise rolling => M = (cx - R sin phi, cy + R cos phi) in SVG coords!
  const mxRoll = cxRoll - Rpx * Math.sin(rollPhi);
  const myRoll = cyRoll + Rpx * Math.cos(rollPhi);

  const cycloidPath = useMemo(() => {
    const pts: string[] = [];
    for (let deg = 0; deg <= 360; deg += 4) {
      const p = deg * DEG;
      const x = xStart + Rpx * (p - Math.sin(p));
      const y = groundY - Rpx * (1 - Math.cos(p));
      pts.push(`${deg === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    return pts.join(' ');
  }, []);

  const aP = rollOmega * rollOmega * Rm;
  const vC = rollOmega * Rm;
  const vM = 2 * vC * Math.abs(Math.sin(rollPhi / 2));

  const equations = useMemo(() => {
    if (mode === 'general') {
      if (icData.parallel) {
        return [
          `$\\mathbf{v}_A \\parallel \\mathbf{v}_B$（夹角差 $\\approx 0^\\circ$）$\\implies$ 瞬心 $P \\to \\infty$`,
          `此时刚体作瞬时平动：$\\omega = 0$，刚体上各点速度完全相等`,
        ];
      }
      return [
        `过 $A, B$ 作速度垂线交于速度瞬心 $P$：$r_{PA} = ${fmt(icData.rPA, 2)}\\,\\mathrm{m},\\ r_{PB} = ${fmt(icData.rPB, 2)}\\,\\mathrm{m}$`,
        `瞬时角速度 $\\omega = ${fmtSigned(icData.omegaSigned, 2)}\\,\\mathrm{rad/s}$，$v_B = |\\omega| r_{PB} = ${fmt(icData.vBMag, 2)}\\,\\mathrm{m/s}$`,
        `速度场公式：$\\mathbf{v}_i = \\boldsymbol{\\omega}\\times\\mathbf{r}_{Pi}$（刚体各点速度垂直并正比于到 $P$ 距离）`,
      ];
    }
    return [
      `纯滚动无滑条件：接触点 $P$ 为速度瞬心，$\\mathbf{v}_P = \\mathbf{0}$，$v_C = \\omega R = ${fmt(vC, 2)}\\,\\mathrm{m/s}$`,
      `易错核心：速度瞬心并非加速度瞬心！$a_P = \\omega^2 R = ${fmt(aP, 2)}\\,\\mathrm{m/s^2}$（竖直向上指向圆心 $C$）`,
      `摆线轮缘点 $M$（$\\varphi=${rollPhiDeg}^\\circ$）：$v_M = 2\\omega R|\\sin(\\varphi/2)| = ${fmt(vM, 2)}\\,\\mathrm{m/s}$`,
    ];
  }, [mode, icData, vC, aP, rollPhiDeg, vM]);

  const stateSummary =
    mode === 'general'
      ? icData.parallel
        ? '一般平面运动｜v_A ∥ v_B，瞬心在无穷远处（瞬时平动 ω = 0）'
        : `一般平面运动｜垂线交得瞬心 P｜ω = ${fmtSigned(icData.omegaSigned, 2)} rad/s，r_PA = ${fmt(icData.rPA, 2)} m`
      : `纯滚动瞬心迹｜φ = ${rollPhiDeg}°｜接触点 v_P = 0，但向上加速度 a_P = ω²R = ${fmt(aP, 2)} m/s² ≠ 0`;

  const reset = () => {
    setMode('general');
    setAngA(-35);
    setAngB(35);
    setRollPhiDeg(135);
    setRollOmega(2.0);
  };

  // Sample 5 body points for velocity field in general mode
  const laminaPts = [
    { label: 'A', x: axSvg, y: aySvg },
    { label: 'B', x: bxSvg, y: bySvg },
    { label: 'C', x: 280, y: 122 },
    { label: 'D', x: 235, y: 162 },
    { label: 'E', x: 325, y: 162 },
  ];

  return (
    <LabShell
      labId="zpy-ic"
      title="速度瞬心（IC）与纯滚动瞬心迹构造器"
      subtitle={"垂线作图定位一般平面运动瞬心 $P$，并切换纯滚动模式直击「$v_P = 0$ 而 $a_P = \\omega^2 R \\ne 0$」"}
      moduleTag="模块 2 · 运动学"
      prediction={{
        question:
          '均质圆盘沿水平地面匀速纯滚动（$\\omega = \\text{const}$），与地面接触的速度瞬心 $P$ 处，速度 $\\mathbf{v}_P$ 与加速度 $\\mathbf{a}_P$ 为？',
        options: [
          '$\\mathbf{v}_P = \\mathbf{0}$，且 $\\mathbf{a}_P = \\mathbf{0}$',
          '$\\mathbf{v}_P = \\mathbf{0}$，但 $\\mathbf{a}_P = \\omega^2 R$ 竖直向上指向圆心 $C$',
          '$\\mathbf{v}_P = \\omega R$ 向右，$\\mathbf{a}_P = \\mathbf{0}$',
        ],
        correctIndex: 1,
        explanation:
          '纯滚动仅要求接触点瞬时速度为零，但下一瞬间该轮缘质点立刻沿摆线尖点竖直向上脱离地面，故存在指向圆心的向心加速度 $a_P = \\omega^2 R$。',
      }}
      experimentPrompt="在「一般运动」中调平 α_A 与 α_B 观察瞬心趋向无穷远（瞬时平动）；再切换「纯滚动」，拖动滚转角 φ 观察定/动瞬心迹、摆线及 P 点竖直向上的加速度箭头。"
      equations={equations}
      stateSummary={stateSummary}
      examProblemId="zpy-w-15-1"
      onJumpToExam={onJumpToExam}
      onReset={reset}
      controls={
        <>
          <div className="lab-slider">
            <div className="lab-slider__top">
              <span>运动模式切换</span>
              <span className="lab-slider__val">{mode === 'general' ? '一般平面运动' : '纯滚动瞬心迹'}</span>
            </div>
            <div className="btn-group" style={{ gap: 6 }}>
              <button
                type="button"
                className={mode === 'general' ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
                onClick={() => setMode('general')}
              >
                一般平面运动
              </button>
              <button
                type="button"
                className={mode === 'rolling' ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
                onClick={() => setMode('rolling')}
              >
                纯滚动瞬心迹
              </button>
            </div>
          </div>

          {mode === 'general' ? (
            <>
              <label className="lab-slider">
                <div className="lab-slider__top">
                  <span>A 点速度倾角 α_A</span>
                  <span className="lab-slider__val">{angA}°</span>
                </div>
                <input
                  type="range"
                  min={-65}
                  max={25}
                  step={5}
                  value={angA}
                  onChange={(e) => setAngA(Number(e.target.value))}
                />
              </label>

              <label className="lab-slider">
                <div className="lab-slider__top">
                  <span>B 点速度倾角 α_B</span>
                  <span className="lab-slider__val">{angB}°</span>
                </div>
                <input
                  type="range"
                  min={-25}
                  max={65}
                  step={5}
                  value={angB}
                  onChange={(e) => setAngB(Number(e.target.value))}
                />
              </label>
            </>
          ) : (
            <>
              <label className="lab-slider">
                <div className="lab-slider__top">
                  <span>滚转角 φ</span>
                  <span className="lab-slider__val">{rollPhiDeg}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={360}
                  step={5}
                  value={rollPhiDeg}
                  onChange={(e) => setRollPhiDeg(Number(e.target.value))}
                />
              </label>

              <label className="lab-slider">
                <div className="lab-slider__top">
                  <span>圆盘角速度 ω</span>
                  <span className="lab-slider__val">{fmt(rollOmega, 1)} rad/s</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={3.0}
                  step={0.1}
                  value={rollOmega}
                  onChange={(e) => setRollOmega(Number(e.target.value))}
                />
              </label>
            </>
          )}
        </>
      }
    >
      <svg viewBox="0 0 560 280" width={560} height={280} role="img" aria-label="速度瞬心与纯滚动瞬心迹交互图">
        <rect x={0} y={0} width={560} height={280} fill={COL.bg} />

        {mode === 'general' ? (
          <g>
            {/* Rigid triangular lamina */}
            <polygon
              points={`${axSvg},${aySvg} ${bxSvg},${bySvg} 280,122`}
              fill={COL.sand}
              stroke={COL.ink}
              strokeWidth={2}
            />

            {/* Perpendicular dashed construction lines */}
            {!icData.parallel ? (
              <>
                <line
                  x1={axSvg}
                  y1={aySvg}
                  x2={clamp(icData.pxSvg, 16, 544)}
                  y2={clamp(icData.pySvg, 16, 264)}
                  stroke={COL.muted}
                  strokeDasharray="5 4"
                  strokeWidth={1.5}
                />
                <line
                  x1={bxSvg}
                  y1={bySvg}
                  x2={clamp(icData.pxSvg, 16, 544)}
                  y2={clamp(icData.pySvg, 16, 264)}
                  stroke={COL.muted}
                  strokeDasharray="5 4"
                  strokeWidth={1.5}
                />

                {/* IC point P (if inside viewport) */}
                {icData.pxSvg >= 18 && icData.pxSvg <= 542 && icData.pySvg >= 18 && icData.pySvg <= 262 ? (
                  <g>
                    <circle cx={icData.pxSvg} cy={icData.pySvg} r={7} fill={COL.green} stroke={COL.bg} strokeWidth={2} />
                    <text
                      x={icData.pxSvg + 11}
                      y={icData.pySvg + 4}
                      fontSize={12}
                      fontWeight={700}
                      fill={COL.green}
                    >
                      瞬心 P (v_P = 0)
                    </text>
                  </g>
                ) : (
                  <text x={280} y={24} textAnchor="middle" fontSize={11.5} fontWeight={700} fill={COL.green}>
                    瞬心 P 位于视野外 ({Math.round(icData.pxSvg)}, {Math.round(icData.pySvg)})
                  </text>
                )}

                {/* Whole-body velocity field arrows */}
                {laminaPts.map((pt) => {
                  const rx = (pt.x - icData.pxSvg) / 100;
                  const ry = -(pt.y - icData.pySvg) / 100; // math y up
                  const vx = -icData.omegaSigned * ry;
                  const vy = icData.omegaSigned * rx;
                  const scale = 24;
                  const isMain = pt.label === 'A' || pt.label === 'B';
                  return (
                    <g key={pt.label}>
                      <circle cx={pt.x} cy={pt.y} r={isMain ? 4.5 : 3} fill={isMain ? COL.ink : COL.blue} />
                      <VecArrow
                        x1={pt.x}
                        y1={pt.y}
                        x2={pt.x + vx * scale}
                        y2={pt.y - vy * scale}
                        color={isMain ? COL.blue : COL.terra}
                        strokeWidth={isMain ? 2.6 : 1.9}
                      />
                      {isMain && (
                        <text x={pt.x - 14} y={pt.y + 16} fontSize={12} fontWeight={700} fill={COL.ink}>
                          {pt.label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </>
            ) : (
              <g>
                <text x={280} y={32} textAnchor="middle" fontSize={13} fontWeight={700} fill={COL.terra}>
                  两速度平行 → 瞬心 P 趋于无穷远（瞬时平动）
                </text>
                {laminaPts.map((pt) => {
                  const vx = Math.cos(angA * DEG) * 46;
                  const vy = -Math.sin(angA * DEG) * 46;
                  return (
                    <g key={pt.label}>
                      <circle cx={pt.x} cy={pt.y} r={3.5} fill={COL.ink} />
                      <VecArrow x1={pt.x} y1={pt.y} x2={pt.x + vx} y2={pt.y + vy} color={COL.blue} strokeWidth={2.2} />
                    </g>
                  );
                })}
              </g>
            )}
          </g>
        ) : (
          <g>
            {/* Space centrode (ground line) */}
            <GroundHatch x1={32} x2={528} y={groundY} />
            <line x1={60} y1={groundY} x2={500} y2={groundY} stroke={COL.green} strokeWidth={3.5} />
            <text x={496} y={groundY + 26} textAnchor="end" fontSize={11} fontWeight={700} fill={COL.green}>
              定瞬心迹（地面直线）
            </text>

            {/* Full cycloid trace */}
            <path d={cycloidPath} fill="none" stroke={COL.blue} strokeWidth={1.8} strokeDasharray="5 3" />
            <text x={248} y={108} textAnchor="middle" fontSize={11} fontWeight={700} fill={COL.blue}>
              轮缘点 M 摆线轨迹
            </text>

            {/* Rolling disk (Body centrode = rim) */}
            <circle
              cx={cxRoll}
              cy={cyRoll}
              r={Rpx}
              fill="rgba(230,223,210,0.58)"
              stroke={COL.blue}
              strokeWidth={2.5}
            />
            {/* Spokes */}
            <line x1={cxRoll} y1={cyRoll} x2={mxRoll} y2={myRoll} stroke={COL.ink} strokeWidth={1.8} />
            <line
              x1={cxRoll}
              y1={cyRoll}
              x2={cxRoll}
              y2={groundY}
              stroke={COL.muted}
              strokeDasharray="3 3"
              strokeWidth={1.2}
            />

            {/* Velocity distribution along vertical diameter P -> C -> Q */}
            <VecArrow x1={cxRoll} y1={cyRoll} x2={cxRoll + vC * 26} y2={cyRoll} color={COL.blue} strokeWidth={2.2} />
            <VecArrow
              x1={cxRoll}
              y1={cyRoll - Rpx}
              x2={cxRoll + vC * 52}
              y2={cyRoll - Rpx}
              color={COL.blue}
              strokeWidth={2.2}
            />
            <line
              x1={cxRoll}
              y1={groundY}
              x2={cxRoll + vC * 52}
              y2={cyRoll - Rpx}
              stroke={COL.blue}
              strokeOpacity={0.45}
              strokeDasharray="3 3"
            />
            <text x={cxRoll + vC * 52 + 6} y={cyRoll - Rpx + 4} fontSize={10.5} fontWeight={700} fill={COL.blue}>
              2ωR
            </text>

            {/* Rim point M and its velocity perpendicular to PM */}
            <line x1={cxRoll} y1={groundY} x2={mxRoll} y2={myRoll} stroke={COL.green} strokeDasharray="3 3" strokeWidth={1.3} />
            <circle cx={mxRoll} cy={myRoll} r={5} fill={COL.blue} stroke={COL.bg} strokeWidth={1.6} />
            {(() => {
              // Vector PM in math coords: dx = mxRoll - cxRoll, dy = groundY - myRoll
              // Clockwise omega (-k) x (dx, dy) = (dy, -dx) in math coords => SVG (dy, dx)
              const dx = (mxRoll - cxRoll) / Rpx;
              const dy = (groundY - myRoll) / Rpx;
              const vScale = vC * 26;
              return (
                <VecArrow
                  x1={mxRoll}
                  y1={myRoll}
                  x2={mxRoll + dy * vScale}
                  y2={myRoll + dx * vScale}
                  color={COL.ink}
                  strokeWidth={2.2}
                />
              );
            })()}

            {/* Contact IC P: v_P = 0 (green) AND upward a_P = w^2 R (terracotta!) */}
            <circle cx={cxRoll} cy={groundY} r={6} fill={COL.green} stroke={COL.bg} strokeWidth={1.8} />
            <VecArrow
              x1={cxRoll}
              y1={groundY}
              x2={cxRoll}
              y2={groundY - clamp(aP * 14, 24, 68)}
              color={COL.terra}
              strokeWidth={3.2}
              headLen={10}
              headWidth={7}
            />
            <text x={cxRoll - 10} y={groundY - 14} textAnchor="end" fontSize={11.5} fontWeight={700} fill={COL.terra}>
              a_P = ω²R ↑
            </text>
            <text x={cxRoll} y={groundY + 18} textAnchor="middle" fontSize={11} fontWeight={700} fill={COL.green}>
              P (v_P=0)
            </text>

            {/* Legend top left */}
            <text x={18} y={24} fontSize={11.5} fontWeight={700} fill={COL.blue}>
              动瞬心迹：蓝色圆盘轮缘（滚转无滑时逐点与地面相切）
            </text>
          </g>
        )}
      </svg>
    </LabShell>
  );
}

/* ============================================================================
 * LAB 6: zpy-euler — 3D Euler Angles & Precessing Gyroscope (Module 2 运动学)
 * ========================================================================== */

function ZpyEulerLab({ onJumpToExam }: LabWidgetProps) {
  const prefersReduced = usePrefersReducedMotion();
  const [psiDeg, setPsiDeg] = useState<number>(42);
  const [thetaDeg, setThetaDeg] = useState<number>(32);
  const [phiDeg, setPhiDeg] = useState<number>(45);
  const [playing, setPlaying] = useState<boolean>(false);
  const [withNutationRate, setWithNutationRate] = useState<boolean>(false);

  // Precession, nutation & spin rates used both for animation and omega decomposition display
  const psiDot = 1.0; // rad/s
  const thetaDot = withNutationRate ? 0.8 : 0.0; // rad/s
  const phiDot = 3.2; // rad/s

  useEffect(() => {
    if (!playing || prefersReduced) return;
    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setPsiDeg((p) => (p + (psiDot / DEG) * dt) % 360);
      setPhiDeg((p) => (p + (phiDot / DEG) * dt) % 360);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [playing, prefersReduced]);

  const psi = psiDeg * DEG;
  const theta = thetaDeg * DEG;
  const phi = phiDeg * DEG;

  // Exact Z-X-Z Euler basis vectors in fixed (X, Y, Z)
  const geom = useMemo(() => {
    const cPsi = Math.cos(psi);
    const sPsi = Math.sin(psi);
    const cTh = Math.cos(theta);
    const sTh = Math.sin(theta);
    const cPh = Math.cos(phi);
    const sPh = Math.sin(phi);

    // Nodal line unit vector n = e1'
    const nVec: Vec3 = [cPsi, sPsi, 0];
    // Intermediate e2'' = cos(th)(-sin psi, cos psi, 0) + sin(th)(0,0,1)
    const e2pp: Vec3 = [-cTh * sPsi, cTh * cPsi, sTh];
    // Body z axis = e3''
    const zBody: Vec3 = [sTh * sPsi, -sTh * cPsi, cTh];
    // Body x & y axes
    const xBody: Vec3 = [
      cPh * nVec[0] + sPh * e2pp[0],
      cPh * nVec[1] + sPh * e2pp[1],
      cPh * nVec[2] + sPh * e2pp[2],
    ];
    const yBody: Vec3 = [
      -sPh * nVec[0] + cPh * e2pp[0],
      -sPh * nVec[1] + cPh * e2pp[1],
      -sPh * nVec[2] + cPh * e2pp[2],
    ];

    // Kinematic Euler equations (components of omega in body frame)
    const wx = psiDot * sTh * sPh + thetaDot * cPh;
    const wy = psiDot * sTh * cPh - thetaDot * sPh;
    const wz = psiDot * cTh + phiDot;
    const wMag = Math.hypot(wx, wy, wz);

    // Total angular velocity vector in fixed frame: psiDot * Z + thetaDot * n + phiDot * zBody
    const wFixed: Vec3 = [
      thetaDot * nVec[0] + phiDot * zBody[0],
      thetaDot * nVec[1] + phiDot * zBody[1],
      psiDot + phiDot * zBody[2],
    ];

    return { nVec, xBody, yBody, zBody, wx, wy, wz, wMag, wFixed };
  }, [psi, theta, phi, thetaDot]);

  const cx = 205;
  const cy = 182;
  const scale = 92;

  const P = (v: Vec3) => projectIso3D(v, cx, cy, scale);
  const O = P([0, 0, 0]);
  const Xend = P([1.32, 0, 0]);
  const Yend = P([0, 1.32, 0]);
  const Zend = P([0, 0, 1.42]);
  const Nend = P([geom.nVec[0] * 1.18, geom.nVec[1] * 1.18, 0]);

  const topH = 1.05;
  const topC: Vec3 = [geom.zBody[0] * topH, geom.zBody[1] * topH, geom.zBody[2] * topH];
  const topCProj = P(topC);
  const zTip = P([geom.zBody[0] * 1.4, geom.zBody[1] * 1.4, geom.zBody[2] * 1.4]);
  const xTip = P([
    topC[0] + geom.xBody[0] * 0.56,
    topC[1] + geom.xBody[1] * 0.56,
    topC[2] + geom.xBody[2] * 0.56,
  ]);
  const yTip = P([
    topC[0] + geom.yBody[0] * 0.56,
    topC[1] + geom.yBody[1] * 0.56,
    topC[2] + geom.yBody[2] * 0.56,
  ]);

  // Equatorial reference circle in XY plane
  const eqPath = useMemo(() => {
    const pts: string[] = [];
    for (let i = 0; i <= 48; i += 1) {
      const a = (i / 48) * Math.PI * 2;
      const q = projectIso3D([Math.cos(a) * 1.05, Math.sin(a) * 1.05, 0], cx, cy, scale);
      pts.push(`${i === 0 ? 'M' : 'L'} ${q.x.toFixed(1)} ${q.y.toFixed(1)}`);
    }
    return pts.join(' ');
  }, []);

  // Precession cone circle at z = topH cos(theta)
  const precCircle = useMemo(() => {
    const r = topH * Math.sin(theta);
    const z = topH * Math.cos(theta);
    if (r < 0.04) return '';
    const pts: string[] = [];
    for (let i = 0; i <= 40; i += 1) {
      const a = (i / 40) * Math.PI * 2;
      const q = projectIso3D([r * Math.cos(a), r * Math.sin(a), z], cx, cy, scale);
      pts.push(`${i === 0 ? 'M' : 'L'} ${q.x.toFixed(1)} ${q.y.toFixed(1)}`);
    }
    return pts.join(' ');
  }, [theta]);

  // Rotor disk polygon around topC perpendicular to zBody
  const rotorPath = useMemo(() => {
    const rDisk = 0.44;
    const pts: string[] = [];
    for (let i = 0; i <= 36; i += 1) {
      const a = (i / 36) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const v: Vec3 = [
        topC[0] + rDisk * (ca * geom.xBody[0] + sa * geom.yBody[0]),
        topC[1] + rDisk * (ca * geom.xBody[1] + sa * geom.yBody[1]),
        topC[2] + rDisk * (ca * geom.xBody[2] + sa * geom.yBody[2]),
      ];
      const q = projectIso3D(v, cx, cy, scale);
      pts.push(`${i === 0 ? 'M' : 'L'} ${q.x.toFixed(1)} ${q.y.toFixed(1)}`);
    }
    return `${pts.join(' ')} Z`;
  }, [topC, geom.xBody, geom.yBody]);

  // Spoke on rotor to visualize spin phi
  const spokeEnd = P([
    topC[0] + 0.44 * geom.xBody[0],
    topC[1] + 0.44 * geom.xBody[1],
    topC[2] + 0.44 * geom.xBody[2],
  ]);

  // Omega vector arrows scaled neatly
  const wScale = 0.28;
  const wPsiEnd = P([0, 0, psiDot * wScale * 2.2]);
  const wThetaEnd = P([
    geom.nVec[0] * thetaDot * wScale * 2.2,
    geom.nVec[1] * thetaDot * wScale * 2.2,
    0,
  ]);
  const wPhiEnd = P([
    geom.zBody[0] * phiDot * wScale,
    geom.zBody[1] * phiDot * wScale,
    geom.zBody[2] * phiDot * wScale,
  ]);
  const wTotEnd = P([
    geom.wFixed[0] * wScale,
    geom.wFixed[1] * wScale,
    geom.wFixed[2] * wScale,
  ]);

  const gimbalLock = thetaDeg < 5;

  const equations = useMemo(() => {
    return [
      `角速度欧拉分解：$\\boldsymbol{\\omega} = \\dot{\\psi}\\hat{\\mathbf{Z}} + \\dot{\\theta}\\hat{\\mathbf{n}} + \\dot{\\phi}\\hat{\\mathbf{z}}$（$\\dot{\\psi}=${psiDot},\\ \\dot{\\theta}=${fmt(thetaDot, 1)},\\ \\dot{\\phi}=${phiDot}\\,\\mathrm{rad/s}$）`,
      `体轴投影：$\\omega_x = ${fmt(geom.wx, 2)},\\ \\omega_y = ${fmt(geom.wy, 2)},\\ \\omega_z = \\dot{\\psi}\\cos\\theta + \\dot{\\phi} = ${fmt(geom.wz, 2)}\\,\\mathrm{rad/s}$`,
      gimbalLock
        ? `万向节死锁警示：$\\theta \\approx 0^\\circ$ 时 $\\hat{\\mathbf{Z}} \\parallel \\hat{\\mathbf{z}}$，$\\psi$ 与 $\\phi$ 退化为同一绕轴转动！`
        : `总角速率 $|\\boldsymbol{\\omega}| = ${fmt(geom.wMag, 2)}\\,\\mathrm{rad/s}$，欧拉角 $(\\psi,\\theta,\\phi)=(${Math.round(psiDeg)}^\\circ,\\ ${thetaDeg}^\\circ,\\ ${Math.round(phiDeg)}^\\circ)$`,
    ];
  }, [geom, gimbalLock, psiDeg, thetaDeg, phiDeg, thetaDot]);

  const stateSummary = `欧拉角 ψ=${Math.round(psiDeg)}°, θ=${thetaDeg}°, φ=${Math.round(phiDeg)}°｜体轴角速度 (ω_x, ω_y, ω_z) = (${fmt(geom.wx, 2)}, ${fmt(geom.wy, 2)}, ${fmt(geom.wz, 2)}) rad/s${gimbalLock ? '｜接近万向节死锁！' : ''}`;

  const reset = () => {
    setPsiDeg(42);
    setThetaDeg(32);
    setPhiDeg(45);
    setPlaying(false);
    setWithNutationRate(false);
  };

  return (
    <LabShell
      labId="zpy-euler"
      title="三维欧拉角 (ψ, θ, φ) 与进动陀螺投影仪"
      subtitle="2.5D 正交投影联动展示定系 $(X,Y,Z)$、节线 $ON$、体轴 $(x,y,z)$ 与规则进动角速度分解"
      moduleTag="模块 2 · 运动学"
      prediction={{
        question:
          '对称陀螺作规则进动（$\\dot{\\psi} \\ne 0,\\ \\dot{\\phi} \\ne 0,\\ \\theta = \\text{const} \\ne 0$）时，瞬时总角速度 $\\boldsymbol{\\omega}$ 指向哪里？',
        options: [
          '严格沿陀螺对称轴 $\\hat{\\mathbf{z}}$',
          '严格沿空间竖直定轴 $\\hat{\\mathbf{Z}}$',
          '位于 $\\hat{\\mathbf{Z}}$ 与 $\\hat{\\mathbf{z}}$ 张成的平面内，偏向两者之间',
        ],
        correctIndex: 2,
        explanation:
          '总角速度 $\\boldsymbol{\\omega} = \\dot{\\psi}\\hat{\\mathbf{Z}} + \\dot{\\phi}\\hat{\\mathbf{z}}$ 是进动矢量与自转矢量的矢量和，必落在两者张成的进动子午面内。',
      }}
      experimentPrompt="依次拖动进动角 ψ、章动角 θ、自转角 φ 观察节线 ON 与体轴 (x,y,z) 联动；把 θ 调至 0° 体验万向节死锁，再点击「播放进动」观察赤陶色总角速度 ω 的圆锥扫掠。"
      equations={equations}
      stateSummary={stateSummary}
      examProblemId="zpy-w-14-6"
      onJumpToExam={onJumpToExam}
      onReset={reset}
      controls={
        <>
          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>进动角 ψ (绕 Z 轴)</span>
              <span className="lab-slider__val">{Math.round(psiDeg)}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={360}
              step={3}
              value={Math.round(psiDeg)}
              onChange={(e) => setPsiDeg(Number(e.target.value))}
            />
          </label>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>章动角 θ (绕节线 ON)</span>
              <span className="lab-slider__val">{thetaDeg}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={75}
              step={1}
              value={thetaDeg}
              onChange={(e) => setThetaDeg(Number(e.target.value))}
            />
          </label>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>自转角 φ (绕体轴 z)</span>
              <span className="lab-slider__val">{Math.round(phiDeg)}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={360}
              step={3}
              value={Math.round(phiDeg)}
              onChange={(e) => setPhiDeg(Number(e.target.value))}
            />
          </label>

          <div className="lab-slider">
            <div className="lab-slider__top">
              <span>规则进动动画与章动速率</span>
              <span className="lab-slider__val">{playing ? '进动中' : '静态调节'}</span>
            </div>
            <div className="btn-group" style={{ gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={playing ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
                disabled={prefersReduced}
                onClick={() => setPlaying((p) => !p)}
              >
                {playing ? <Pause size={12} aria-hidden="true" /> : <Play size={12} aria-hidden="true" />}
                <span>{prefersReduced ? '减弱动态' : playing ? '暂停进动' : '播放进动'}</span>
              </button>
              <button
                type="button"
                className={withNutationRate ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
                onClick={() => setWithNutationRate((v) => !v)}
              >
                {withNutationRate ? '章动 θ̇=0.8' : '章动 θ̇=0'}
              </button>
            </div>
          </div>
        </>
      }
    >
      <svg viewBox="0 0 560 290" width={560} height={290} role="img" aria-label="三维欧拉角与进动陀螺2.5D投影图">
        <rect x={0} y={0} width={560} height={290} fill={COL.bg} />

        {/* Equatorial reference ellipse & precession cone circle */}
        <path d={eqPath} fill="rgba(230,223,210,0.28)" stroke={COL.sand} strokeWidth={1.4} />
        {precCircle && (
          <path d={precCircle} fill="none" stroke={COL.muted} strokeDasharray="4 4" strokeWidth={1.2} />
        )}

        {/* Fixed frame axes X, Y, Z */}
        <VecArrow x1={O.x} y1={O.y} x2={Xend.x} y2={Xend.y} color={COL.muted} strokeWidth={1.6} />
        <VecArrow x1={O.x} y1={O.y} x2={Yend.x} y2={Yend.y} color={COL.muted} strokeWidth={1.6} />
        <VecArrow x1={O.x} y1={O.y} x2={Zend.x} y2={Zend.y} color={COL.muted} strokeWidth={1.8} />
        <text x={Xend.x - 10} y={Xend.y + 12} fontSize={11.5} fontWeight={700} fill={COL.muted}>X</text>
        <text x={Yend.x + 6} y={Yend.y + 10} fontSize={11.5} fontWeight={700} fill={COL.muted}>Y</text>
        <text x={Zend.x - 12} y={Zend.y - 4} fontSize={12} fontWeight={700} fill={COL.muted}>Z</text>

        {/* Nodal line ON in Forest Green */}
        <VecArrow x1={O.x} y1={O.y} x2={Nend.x} y2={Nend.y} color={COL.green} strokeWidth={2.4} />
        <text x={Nend.x + 5} y={Nend.y + 4} fontSize={11.5} fontWeight={700} fill={COL.green}>
          节线 N
        </text>

        {/* Gyroscope cone spindle O -> rotor */}
        <line x1={O.x} y1={O.y} x2={topCProj.x} y2={topCProj.y} stroke={COL.ink} strokeWidth={2.6} />
        <path d={rotorPath} fill="rgba(38,92,143,0.16)" stroke={COL.blue} strokeWidth={2} />
        <line x1={topCProj.x} y1={topCProj.y} x2={spokeEnd.x} y2={spokeEnd.y} stroke={COL.terra} strokeWidth={2.4} />

        {/* Body frame axes (x, y, z) */}
        <VecArrow x1={topCProj.x} y1={topCProj.y} x2={xTip.x} y2={xTip.y} color={COL.blue} strokeWidth={1.7} />
        <VecArrow x1={topCProj.x} y1={topCProj.y} x2={yTip.x} y2={yTip.y} color={COL.blue} strokeWidth={1.7} />
        <VecArrow x1={topCProj.x} y1={topCProj.y} x2={zTip.x} y2={zTip.y} color={COL.blue} strokeWidth={2.4} />
        <text x={xTip.x + 4} y={xTip.y + 3} fontSize={11} fontWeight={700} fill={COL.blue}>x</text>
        <text x={yTip.x + 4} y={yTip.y + 3} fontSize={11} fontWeight={700} fill={COL.blue}>y</text>
        <text x={zTip.x + 5} y={zTip.y - 4} fontSize={12} fontWeight={700} fill={COL.blue}>z</text>

        {/* Omega decomposition arrows from pivot O */}
        <VecArrow x1={O.x} y1={O.y} x2={wPsiEnd.x} y2={wPsiEnd.y} color={COL.ink} strokeWidth={2.2} />
        {thetaDot > 0 && (
          <VecArrow x1={O.x} y1={O.y} x2={wThetaEnd.x} y2={wThetaEnd.y} color={COL.green} strokeWidth={2.6} />
        )}
        <VecArrow x1={O.x} y1={O.y} x2={wPhiEnd.x} y2={wPhiEnd.y} color={COL.blue} strokeWidth={2.2} dashed />
        <VecArrow x1={O.x} y1={O.y} x2={wTotEnd.x} y2={wTotEnd.y} color={COL.terra} strokeWidth={3.2} headLen={10} />
        <text x={wTotEnd.x + 6} y={wTotEnd.y - 3} fontSize={12} fontWeight={700} fill={COL.terra}>
          ω 总角速度
        </text>
        <circle cx={O.x} cy={O.y} r={4.5} fill={COL.ink} />

        {/* Right Telemetry Card */}
        <rect x={378} y={18} width={166} height={252} rx={5} fill={COL.sand} fillOpacity={0.55} stroke={COL.sand} strokeWidth={1.5} />
        <text x={392} y={40} fontSize={12} fontWeight={700} fill={COL.ink}>
          欧拉运动学实时读数
        </text>
        <line x1={390} y1={49} x2={532} y2={49} stroke={COL.muted} strokeOpacity={0.35} />

        <g fontSize={11.5} fontFamily="monospace" fill={COL.ink}>
          <text x={392} y={70}>ψ = {Math.round(psiDeg)}° (进动)</text>
          <text x={392} y={90}>θ = {thetaDeg}° (章动)</text>
          <text x={392} y={110}>φ = {Math.round(phiDeg)}° (自转)</text>
        </g>

        <line x1={390} y1={124} x2={532} y2={124} stroke={COL.muted} strokeOpacity={0.35} />
        <text x={392} y={144} fontSize={11.5} fontWeight={700} fill={COL.blue}>
          体轴分量 (rad/s)
        </text>
        <g fontSize={11.5} fontFamily="monospace" fill={COL.ink}>
          <text x={392} y={166}>ω_x = {fmtSigned(geom.wx, 2)}</text>
          <text x={392} y={186}>ω_y = {fmtSigned(geom.wy, 2)}</text>
          <text x={392} y={206}>ω_z = {fmtSigned(geom.wz, 2)}</text>
          <text x={392} y={228} fill={COL.terra} fontWeight={700}>
            |ω| = {fmt(geom.wMag, 2)}
          </text>
        </g>

        {gimbalLock && (
          <g>
            <rect x={388} y={240} width={146} height={22} rx={3} fill={COL.terra} />
            <text x={461} y={255} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={COL.bg}>
              θ≈0° 万向节死锁！
            </text>
          </g>
        )}
      </svg>
    </LabShell>
  );
}

/* ============================================================================
 * LAB 7: zpy-phase — Bead on Rotating Hoop Phase Portrait & Bifurcation (M3)
 * ========================================================================== */

function ZpyPhaseLab({ onJumpToExam }: LabWidgetProps) {
  const [gamma, setGamma] = useState<number>(1.4); // Omega / omega_0
  const [theta0Deg, setTheta0Deg] = useState<number>(35);

  const g2 = gamma * gamma;
  const superCrit = gamma > 1.0 + 1e-6;
  const thetaStarRad = superCrit ? Math.acos(1 / g2) : 0;
  const thetaStarDeg = thetaStarRad / DEG;

  const Ueff = (th: number) => -Math.cos(th) - 0.5 * g2 * Math.sin(th) * Math.sin(th);

  // Phase portrait plot box on right side of 560x285 SVG
  const px0 = 212;
  const pw = 330;
  const py0 = 22;
  const ph = 232;
  const pMidX = px0 + pw / 2;
  const pMidY = py0 + ph / 2;
  const thMaxPlot = Math.PI;
  const tdMaxPlot = 2.6;

  const toPlotX = (th: number) => pMidX + (th / thMaxPlot) * (pw / 2);
  const toPlotY = (td: number) => pMidY - (td / tdMaxPlot) * (ph / 2);

  // Analytic energy contours + exact separatrix
  const { contourPaths, sepPaths } = useMemo(() => {
    const uMin = superCrit ? Ueff(thetaStarRad) : -1;
    const uZero = -1;
    const uTop = 1;
    const energies: number[] = superCrit
      ? [
          uMin + 0.25 * (uZero - uMin),
          uMin + 0.65 * (uZero - uMin),
          uZero + 0.25 * (uTop - uZero),
          uZero + 0.65 * (uTop - uZero),
          uTop + 0.35,
        ]
      : [-0.75, -0.35, 0.1, 0.6, 1.25];

    const buildLevelPaths = (E: number): string[] => {
      const paths: string[] = [];
      const nSeg = 180;
      for (const sign of [1, -1] as const) {
        let cur: string[] = [];
        for (let i = 0; i <= nSeg; i += 1) {
          const th = -Math.PI + (2 * Math.PI * i) / nSeg;
          const rad = 2 * (E - (-Math.cos(th) - 0.5 * g2 * Math.sin(th) * Math.sin(th)));
          if (rad >= 0) {
            const td = sign * Math.sqrt(rad);
            if (Math.abs(td) <= tdMaxPlot) {
              const x = pMidX + (th / thMaxPlot) * (pw / 2);
              const y = pMidY - (td / tdMaxPlot) * (ph / 2);
              cur.push(`${cur.length === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
            } else if (cur.length > 1) {
              paths.push(cur.join(' '));
              cur = [];
            }
          } else if (cur.length > 1) {
            paths.push(cur.join(' '));
            cur = [];
          }
        }
        if (cur.length > 1) paths.push(cur.join(' '));
      }
      return paths;
    };

    const cPaths: string[] = [];
    for (const E of energies) {
      cPaths.push(...buildLevelPaths(E));
    }

    const sPaths: string[] = [];
    if (superCrit) {
      // Exact homoclinic separatrix passing through saddle (0, 0) at E = -1
      const thLoopMax = 2 * Math.acos(1 / gamma);
      for (const side of [-1, 1] as const) {
        const pts: string[] = [];
        const steps = 64;
        for (let i = 0; i <= steps; i += 1) {
          const th = side * (thLoopMax * i) / steps;
          const inner = Math.max(0, g2 * Math.cos(th / 2) ** 2 - 1);
          const td = 2 * Math.abs(Math.sin(th / 2)) * Math.sqrt(inner);
          const x = pMidX + (th / thMaxPlot) * (pw / 2);
          const y = pMidY - (td / tdMaxPlot) * (ph / 2);
          pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
        }
        for (let i = steps; i >= 0; i -= 1) {
          const th = side * (thLoopMax * i) / steps;
          const inner = Math.max(0, g2 * Math.cos(th / 2) ** 2 - 1);
          const td = -2 * Math.abs(Math.sin(th / 2)) * Math.sqrt(inner);
          const x = pMidX + (th / thMaxPlot) * (pw / 2);
          const y = pMidY - (td / tdMaxPlot) * (ph / 2);
          pts.push(`L ${x.toFixed(1)} ${y.toFixed(1)}`);
        }
        sPaths.push(pts.join(' '));
      }
    }

    return { contourPaths: cPaths, sepPaths: sPaths };
  }, [gamma, g2, superCrit, thetaStarRad]);

  // Live RK4 integration of theta'' = sin(theta) * (gamma^2 cos(theta) - 1) from (theta0, 0)
  const rk4Result = useMemo(() => {
    const th0 = theta0Deg * DEG;
    const initTd = Math.abs(th0) < 1e-4 ? 0.08 : 0; // tiny nudge if starting exactly at equilibrium 0
    const deriv = (th: number, td: number): [number, number] => [
      td,
      Math.sin(th) * (g2 * Math.cos(th) - 1),
    ];

    const pts: Array<{ th: number; td: number }> = [{ th: th0, td: initTd }];
    let y0 = th0;
    let y1 = initTd;
    const dt = 0.04;
    for (let i = 0; i < 240; i += 1) {
      [y0, y1] = rk4Step2(deriv, y0, y1, dt);
      // Wrap angle into [-pi, pi] if circulating over the top
      if (y0 > Math.PI) y0 -= 2 * Math.PI;
      if (y0 < -Math.PI) y0 += 2 * Math.PI;
      pts.push({ th: y0, td: y1 });
    }

    // Break SVG path on wrap jumps
    const segs: string[] = [];
    let cur: string[] = [];
    for (let i = 0; i < pts.length; i += 1) {
      const p = pts[i];
      if (i > 0 && Math.abs(p.th - pts[i - 1].th) > 2.0) {
        if (cur.length > 1) segs.push(cur.join(' '));
        cur = [];
      }
      const x = pMidX + (p.th / thMaxPlot) * (pw / 2);
      const y = pMidY - (clamp(p.td, -tdMaxPlot, tdMaxPlot) / tdMaxPlot) * (ph / 2);
      cur.push(`${cur.length === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    if (cur.length > 1) segs.push(cur.join(' '));

    const E0 = 0.5 * initTd * initTd + (-Math.cos(th0) - 0.5 * g2 * Math.sin(th0) ** 2);
    return { segs, E0, pts };
  }, [theta0Deg, g2]);

  const regime =
    gamma < 0.99
      ? '亚临界单阱（θ=0 稳定中心）'
      : gamma <= 1.01
        ? '超临界叉式分岔临界点（Ω = ω₀）'
        : `超临界双阱（θ=0 失稳为鞍点，双稳态 θ* = ±${fmt(thetaStarDeg, 1)}°）`;

  const equations = useMemo(() => {
    return [
      `无量纲运动方程：$\\dfrac{\\mathrm{d}^2\\theta}{\\mathrm{d}\\tau^2} = \\sin\\theta\\left(\\gamma^2\\cos\\theta - 1\\right)$，$\\gamma = \\dfrac{\\Omega}{\\omega_0} = ${fmt(gamma, 2)}$`,
      `有效势与雅可比能量：$U_{\\mathrm{eff}}(\\theta) = -\\cos\\theta - \\tfrac{1}{2}\\gamma^2\\sin^2\\theta$，当前轨线 $E_0 = ${fmt(rk4Result.E0, 3)}$`,
      superCrit
        ? `分岔平衡点：$\\theta = 0$（不稳定鞍点），$\\theta_* = \\pm\\arccos(\\gamma^{-2}) = \\pm${fmt(thetaStarDeg, 1)}^\\circ$（稳定中心）`
        : `亚临界单稳态：仅 $\\theta = 0$ 为稳定平衡点（小振动频率 $\\omega_{\\mathrm{eff}} = \\omega_0\\sqrt{1-\\gamma^2} = ${fmt(Math.sqrt(Math.max(0, 1 - g2)), 2)}\\,\\omega_0$）`,
    ];
  }, [gamma, rk4Result.E0, superCrit, thetaStarDeg, g2]);

  const stateSummary = `${regime}｜初始角 θ₀ = ${theta0Deg}°｜RK4 轨线能量 E₀ = ${fmt(rk4Result.E0, 3)}`;

  const reset = () => {
    setGamma(1.4);
    setTheta0Deg(35);
  };

  // Left rotating hoop geometry
  const hoopCx = 96;
  const hoopCy = 148;
  const hoopR = 64;
  const th0Rad = theta0Deg * DEG;
  const beadX = hoopCx + hoopR * Math.sin(th0Rad);
  const beadY = hoopCy + hoopR * Math.cos(th0Rad);

  return (
    <LabShell
      labId="zpy-phase"
      title="旋转圆环小珠相图与超临界叉式分岔"
      subtitle={"调节无量纲转速 $\\Omega/\\omega_0$ 跨过分岔点 $1$，实时 RK4 积分相轨线 $(\\theta, \\dot{\\theta})$ 并呈现同宿分界线"}
      moduleTag="模块 3 · 动力学"
      prediction={{
        question:
          '光滑竖直圆环绕竖直直径以角速度 $\\Omega$ 匀速转动，当 $\\Omega$ 超过 $\\omega_0 = \\sqrt{g/R}$ 后，环底 $\\theta=0$ 会发生什么？',
        options: [
          '$\\theta=0$ 仍保持稳定平衡，小珠仅在环底振荡得更快',
          '$\\theta=0$ 失稳变为鞍点，并在两侧对称分岔出两个新稳定中心 $\\theta_* = \\pm\\arccos(\\omega_0^2/\\Omega^2)$',
          '小珠立即停在赤道位置 $\\theta = \\pm 90^\\circ$',
        ],
        correctIndex: 1,
        explanation:
          '有效势二阶导 $U_{\\mathrm{eff}}^{\\prime\\prime}(0) = 1 - (\\Omega/\\omega_0)^2$ 在 $\\Omega = \\omega_0$ 处变号：底部由极小变极大（鞍点），同时在 $\\cos\\theta_* = (\\omega_0/\\Omega)^2$ 处诞生一对对称稳定极小值。',
      }}
      experimentPrompt="先将 Ω/ω₀ 从 0.6 缓推过 1.0 到 1.8，观察原点从绿色实心点变为赤陶空心鞍点并裂出「8 字形」红色分界线；再调整 θ₀ 跨越分界线，比较单阱局域振荡与双阱大摆动。"
      equations={equations}
      stateSummary={stateSummary}
      examProblemId="zpy-w-14-2"
      onJumpToExam={onJumpToExam}
      onReset={reset}
      controls={
        <>
          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>转速比 Ω / ω₀（分岔点 = 1.00）</span>
              <span className="lab-slider__val">{fmt(gamma, 2)}</span>
            </div>
            <input
              type="range"
              min={0.3}
              max={2.2}
              step={0.05}
              value={gamma}
              onChange={(e) => setGamma(Number(e.target.value))}
            />
          </label>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>初始释放角 θ₀</span>
              <span className="lab-slider__val">{theta0Deg}°</span>
            </div>
            <input
              type="range"
              min={-150}
              max={150}
              step={5}
              value={theta0Deg}
              onChange={(e) => setTheta0Deg(Number(e.target.value))}
            />
          </label>

          <div className="lab-slider">
            <div className="lab-slider__top">
              <span>典型分岔状态快捷预设</span>
              <span className="lab-slider__val">{superCrit ? '超临界' : '亚临界'}</span>
            </div>
            <div className="btn-group" style={{ gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn--secondary btn--xs" onClick={() => setGamma(0.7)}>
                亚临界 0.7
              </button>
              <button type="button" className="btn btn--secondary btn--xs" onClick={() => setGamma(1.0)}>
                临界 1.0
              </button>
              <button type="button" className="btn btn--secondary btn--xs" onClick={() => setGamma(1.6)}>
                超临界 1.6
              </button>
            </div>
          </div>
        </>
      }
    >
      <svg viewBox="0 0 560 285" width={560} height={285} role="img" aria-label="旋转圆环小珠物理图与相平面分岔图">
        <rect x={0} y={0} width={560} height={285} fill={COL.bg} />

        {/* Left: Physical Rotating Hoop */}
        <text x={96} y={24} textAnchor="middle" fontSize={11.5} fontWeight={700} fill={COL.ink}>
          旋转圆环 (Ω/ω₀={fmt(gamma, 2)})
        </text>
        {/* Vertical spin axis */}
        <line x1={hoopCx} y1={42} x2={hoopCx} y2={244} stroke={COL.muted} strokeDasharray="5 4" strokeWidth={1.4} />
        <CurvedMomentArrow cx={hoopCx} cy={54} r={16} startDeg={200} sweepDeg={140} color={COL.blue} strokeWidth={1.8} />
        <text x={hoopCx + 22} y={56} fontSize={11} fontWeight={700} fill={COL.blue}>Ω</text>

        {/* Hoop circle */}
        <circle cx={hoopCx} cy={hoopCy} r={hoopR} fill="none" stroke={COL.ink} strokeWidth={2.5} />

        {/* Equilibrium markers on hoop */}
        <circle
          cx={hoopCx}
          cy={hoopCy + hoopR}
          r={5}
          fill={superCrit ? COL.bg : COL.green}
          stroke={superCrit ? COL.terra : COL.green}
          strokeWidth={2}
        />
        {superCrit && (
          <>
            <circle
              cx={hoopCx + hoopR * Math.sin(thetaStarRad)}
              cy={hoopCy + hoopR * Math.cos(thetaStarRad)}
              r={5.5}
              fill={COL.green}
            />
            <circle
              cx={hoopCx - hoopR * Math.sin(thetaStarRad)}
              cy={hoopCy + hoopR * Math.cos(thetaStarRad)}
              r={5.5}
              fill={COL.green}
            />
          </>
        )}

        {/* Bead at initial angle theta0 */}
        <line x1={hoopCx} y1={hoopCy} x2={beadX} y2={beadY} stroke={COL.blue} strokeDasharray="3 3" strokeWidth={1.3} />
        <circle cx={beadX} cy={beadY} r={7} fill={COL.blue} stroke={COL.bg} strokeWidth={2} />
        <text x={96} y={266} textAnchor="middle" fontSize={10.5} fill={COL.muted}>
          ● 稳定中心　○ 不稳定鞍点
        </text>

        {/* Right: Phase Portrait (theta, theta_dot) */}
        <rect x={px0} y={py0} width={pw} height={ph} fill="#FBF9F4" stroke={COL.ink} strokeWidth={1.4} />
        {/* Axes */}
        <line x1={px0} y1={pMidY} x2={px0 + pw} y2={pMidY} stroke={COL.muted} strokeWidth={1} />
        <line x1={pMidX} y1={py0} x2={pMidX} y2={py0 + ph} stroke={COL.muted} strokeWidth={1} />

        {/* Energy contours */}
        {contourPaths.map((d, idx) => (
          <path key={idx} d={d} fill="none" stroke={COL.muted} strokeOpacity={0.34} strokeWidth={1.1} />
        ))}

        {/* Separatrix when supercritical */}
        {sepPaths.map((d, idx) => (
          <path key={idx} d={d} fill="none" stroke={COL.terra} strokeWidth={2} strokeDasharray="5 3" />
        ))}

        {/* Live RK4 Trajectory */}
        {rk4Result.segs.map((d, idx) => (
          <path key={idx} d={d} fill="none" stroke={COL.blue} strokeWidth={2.5} />
        ))}
        {/* Phase-flow direction arrowhead along RK4 trajectory */}
        {rk4Result.pts.length > 26 && (
          <VecArrow
            x1={toPlotX(rk4Result.pts[22].th)}
            y1={toPlotY(clamp(rk4Result.pts[22].td, -tdMaxPlot, tdMaxPlot))}
            x2={toPlotX(rk4Result.pts[26].th)}
            y2={toPlotY(clamp(rk4Result.pts[26].td, -tdMaxPlot, tdMaxPlot))}
            color={COL.blue}
            strokeWidth={2.4}
            headLen={9}
          />
        )}

        {/* Initial point marker */}
        <circle cx={toPlotX(theta0Deg * DEG)} cy={pMidY} r={5.5} fill={COL.blue} stroke={COL.bg} strokeWidth={1.8} />

        {/* Equilibria dots on phase portrait */}
        {/* Origin (0,0) */}
        <circle
          cx={pMidX}
          cy={pMidY}
          r={5.5}
          fill={superCrit ? COL.bg : COL.green}
          stroke={superCrit ? COL.terra : COL.green}
          strokeWidth={2.2}
        />
        {/* +-pi unstable saddles */}
        <circle cx={px0} cy={pMidY} r={4.5} fill={COL.bg} stroke={COL.terra} strokeWidth={2} />
        <circle cx={px0 + pw} cy={pMidY} r={4.5} fill={COL.bg} stroke={COL.terra} strokeWidth={2} />
        {/* Symmetric bifurcated centers */}
        {superCrit && (
          <>
            <circle cx={toPlotX(thetaStarRad)} cy={pMidY} r={5.5} fill={COL.green} stroke={COL.bg} strokeWidth={1.5} />
            <circle cx={toPlotX(-thetaStarRad)} cy={pMidY} r={5.5} fill={COL.green} stroke={COL.bg} strokeWidth={1.5} />
          </>
        )}

        {/* Phase axis labels */}
        <text x={px0 + pw - 6} y={pMidY - 6} textAnchor="end" fontSize={11} fontWeight={700} fill={COL.ink}>θ</text>
        <text x={pMidX + 6} y={py0 + 14} fontSize={11} fontWeight={700} fill={COL.ink}>θ̇ / ω₀</text>
        <text x={px0 + 4} y={py0 + ph + 15} fontSize={10.5} fill={COL.muted}>-π</text>
        <text x={pMidX} y={py0 + ph + 15} textAnchor="middle" fontSize={10.5} fill={COL.muted}>0</text>
        <text x={px0 + pw - 4} y={py0 + ph + 15} textAnchor="end" fontSize={10.5} fill={COL.muted}>+π</text>
        {superCrit && (
          <text x={px0 + pw - 8} y={py0 + 15} textAnchor="end" fontSize={10.5} fontWeight={700} fill={COL.terra}>
            虚线：同宿分界线 (E=-1)
          </text>
        )}
      </svg>
    </LabShell>
  );
}

/* ============================================================================
 * LAB 8: zpy-modes — 2-DOF Coupled Oscillator Normal-Mode Explorer (Module 3)
 * ========================================================================== */

type ModePreset = 'mode1' | 'mode2' | 'beat';

const MODE_PRESET_LABEL: Record<ModePreset, string> = {
  mode1: '一阶同相模态',
  mode2: '二阶反相模态',
  beat: '拍振叠加 (拉 m₁)',
};

function ZpyModesLab({ onJumpToExam }: LabWidgetProps) {
  const prefersReduced = usePrefersReducedMotion();
  const [mRatio, setMRatio] = useState<number>(1.0); // m2 / m1
  const [kC, setKC] = useState<number>(0.25); // kc / k
  const [preset, setPreset] = useState<ModePreset>('beat');
  const [playing, setPlaying] = useState<boolean>(() => !prefersReduced);
  const [simTime, setSimTime] = useState<number>(2.4);

  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setSimTime((t) => t + dt * 2.2);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [playing]);

  const eig = useMemo(() => solveCoupledEigen2x2(mRatio, kC), [mRatio, kC]);

  // Modal weights (c1, c2) so x(t) = c1 u1 cos(w1 t) + c2 u2 cos(w2 t)
  const { c1, c2 } = useMemo(() => {
    if (preset === 'mode1') {
      const norm = Math.max(Math.abs(eig.u1[0]), Math.abs(eig.u1[1])) || 1;
      return { c1: 1 / norm, c2: 0 };
    }
    if (preset === 'mode2') {
      const norm = Math.max(Math.abs(eig.u2[0]), Math.abs(eig.u2[1])) || 1;
      return { c1: 0, c2: 1 / norm };
    }
    // beat: initial displacement x(0) = [1, 0], M = diag(1, mRatio) => c_j = u_j^T M [1,0]^T = u_j[0]
    return { c1: eig.u1[0], c2: eig.u2[0] };
  }, [preset, eig]);

  const evalX = (t: number): [number, number] => {
    const a1 = c1 * Math.cos(eig.omega1 * t);
    const a2 = c2 * Math.cos(eig.omega2 * t);
    return [a1 * eig.u1[0] + a2 * eig.u2[0], a1 * eig.u1[1] + a2 * eig.u2[1]];
  };

  const [x1Now, x2Now] = evalX(simTime);

  // Waveform window of 24 dimensionless time units ending slightly ahead of simTime
  const tWin = 24;
  const tStart = Math.max(0, simTime - tWin * 0.72);
  const { path1, path2, cursorX } = useMemo(() => {
    const gx0 = 36;
    const gw = 504;
    const gyMid = 205;
    const gyAmp = 42;
    const steps = 160;
    const p1: string[] = [];
    const p2: string[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const frac = i / steps;
      const t = tStart + frac * tWin;
      const a1 = c1 * Math.cos(eig.omega1 * t);
      const a2 = c2 * Math.cos(eig.omega2 * t);
      const v1 = a1 * eig.u1[0] + a2 * eig.u2[0];
      const v2 = a1 * eig.u1[1] + a2 * eig.u2[1];
      const px = gx0 + frac * gw;
      p1.push(`${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${(gyMid - v1 * gyAmp).toFixed(1)}`);
      p2.push(`${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${(gyMid - v2 * gyAmp).toFixed(1)}`);
    }
    const cxCursor = gx0 + clamp((simTime - tStart) / tWin, 0, 1) * gw;
    return { path1: p1.join(' '), path2: p2.join(' '), cursorX: cxCursor };
  }, [tStart, simTime, c1, c2, eig]);

  const mode1Ratio = eig.u1[1] / (eig.u1[0] || 1);
  const mode2Ratio = eig.u2[1] / (eig.u2[0] || 1);
  const beatFreq = eig.omega2 - eig.omega1;

  const equations = useMemo(() => {
    return [
      `广义特征值 $\\det(K - \\omega^2 M) = 0 \\implies \\omega_1 = ${fmt(eig.omega1, 3)}\\,\\omega_0,\\quad \\omega_2 = ${fmt(eig.omega2, 3)}\\,\\omega_0$`,
      `模态振型比：$\\mathbf{u}^{(1)} \\propto (1,\\ ${fmtSigned(mode1Ratio, 2)})^T$（同相），$\\mathbf{u}^{(2)} \\propto (1,\\ ${fmtSigned(mode2Ratio, 2)})^T$（反相）`,
      preset === 'beat'
        ? `拍振叠加：$\\omega_{\\mathrm{beat}} = \\omega_2 - \\omega_1 = ${fmt(beatFreq, 3)}\\,\\omega_0$，$x_1=${fmtSigned(x1Now, 2)},\\ x_2=${fmtSigned(x2Now, 2)}$`
        : `单模态简谐运动：当前仅激发 ${preset === 'mode1' ? '$\\omega_1$' : '$\\omega_2$'}，$x_1=${fmtSigned(x1Now, 2)},\\ x_2=${fmtSigned(x2Now, 2)}$`,
    ];
  }, [eig, mode1Ratio, mode2Ratio, preset, beatFreq, x1Now, x2Now]);

  const stateSummary = `${MODE_PRESET_LABEL[preset]}｜ω₁ = ${fmt(eig.omega1, 3)}ω₀，ω₂ = ${fmt(eig.omega2, 3)}ω₀｜拍频 Δω = ${fmt(beatFreq, 3)}ω₀`;

  const reset = () => {
    setMRatio(1.0);
    setKC(0.25);
    setPreset('beat');
    setSimTime(2.4);
    setPlaying(!prefersReduced);
  };

  // Mechanical drawing coordinates
  const wallL = 44;
  const wallR = 516;
  const trackY = 98;
  const eq1X = 196;
  const eq2X = 364;
  const dispPx = 36;
  const w1 = 44;
  const w2 = clamp(34 + 10 * mRatio, 36, 56);
  const b1X = eq1X + x1Now * dispPx;
  const b2X = eq2X + x2Now * dispPx;
  const midStress = Math.abs(x2Now - x1Now);

  return (
    <LabShell
      labId="zpy-modes"
      title="两自由度耦合振子与简正模态探索器"
      subtitle={"实时求解 $(K - \\omega^2 M)\\mathbf{u} = \\mathbf{0}$ 的精确特征频率与振型，动态呈现同相、反相与拍振"}
      moduleTag="模块 3 · 动力学"
      prediction={{
        question:
          '两等质量滑块（$m_1=m_2=m$）由两端弹簧 $k$ 与中间弱耦合弹簧 $k_c \\ll k$ 连接。若只将 $m_1$ 拉开一定距离后静止释放，接下来会出现什么现象？',
        options: [
          '$m_1$ 一直独自往复振动，$m_2$ 仅做极微弱抖动',
          '两滑块立刻同步进入同相单一频率 $\\omega_1$ 振动',
          '激发等权同相与反相模态叠加，产生拍振，振动能量在 $m_1$ 与 $m_2$ 间周期性几乎完全交换',
        ],
        correctIndex: 2,
        explanation:
          '初态 $(1,0)^T = \\frac{1}{2}(1,1)^T + \\frac{1}{2}(1,-1)^T$ 是两个简正模态的等幅叠加；当 $k_c \\ll k$ 时 $\\omega_1$ 与 $\\omega_2$ 很接近，两余弦之和化为慢包络调制的拍振。',
      }}
      experimentPrompt="在「拍振叠加」下把耦合刚度 k_c/k 调小至 0.10，观察下方波形中蓝/绿两曲线如何交替归零完成能量交接；再调偏质量比 m₂/m₁ 观察能量交接为何不再完全。"
      equations={equations}
      stateSummary={stateSummary}
      examProblemId="zpy-w-14-2"
      onJumpToExam={onJumpToExam}
      onReset={reset}
      controls={
        <>
          <div className="lab-slider">
            <div className="lab-slider__top">
              <span>初态模态与播放控制</span>
              <span className="lab-slider__val">{playing ? '运行中' : '已暂停'}</span>
            </div>
            <div className="btn-group" style={{ gap: 6, flexWrap: 'wrap' }}>
              {(['mode1', 'mode2', 'beat'] as ModePreset[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  className={preset === p ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
                  onClick={() => {
                    setPreset(p);
                    setSimTime(0);
                  }}
                >
                  {MODE_PRESET_LABEL[p]}
                </button>
              ))}
              <button type="button" className="btn btn--secondary btn--xs" onClick={() => setPlaying((v) => !v)}>
                {playing ? <Pause size={12} aria-hidden="true" /> : <Play size={12} aria-hidden="true" />}
              </button>
            </div>
          </div>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>质量比 m₂ / m₁</span>
              <span className="lab-slider__val">{fmt(mRatio, 1)}</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.5}
              step={0.1}
              value={mRatio}
              onChange={(e) => setMRatio(Number(e.target.value))}
            />
          </label>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>耦合刚度比 k_c / k</span>
              <span className="lab-slider__val">{fmt(kC, 2)}</span>
            </div>
            <input
              type="range"
              min={0.05}
              max={2.0}
              step={0.05}
              value={kC}
              onChange={(e) => setKC(Number(e.target.value))}
            />
          </label>
        </>
      }
    >
      <svg viewBox="0 0 560 285" width={560} height={285} role="img" aria-label="两自由度耦合弹簧振子与实时位移波形图">
        <rect x={0} y={0} width={560} height={285} fill={COL.bg} />

        {/* Top mechanical stage */}
        <rect x={28} y={34} width={16} height={74} fill={COL.sand} stroke={COL.ink} strokeWidth={1.6} />
        <rect x={wallR} y={34} width={16} height={74} fill={COL.sand} stroke={COL.ink} strokeWidth={1.6} />
        <GroundHatch x1={28} x2={532} y={trackY + 8} />

        {/* Equilibrium vertical guide ticks */}
        <line x1={eq1X} y1={32} x2={eq1X} y2={trackY + 8} stroke={COL.muted} strokeDasharray="3 3" strokeWidth={1} />
        <line x1={eq2X} y1={32} x2={eq2X} y2={trackY + 8} stroke={COL.muted} strokeDasharray="3 3" strokeWidth={1} />
        <text x={eq1X} y={24} textAnchor="middle" fontSize={10.5} fill={COL.muted}>x₁=0</text>
        <text x={eq2X} y={24} textAnchor="middle" fontSize={10.5} fill={COL.muted}>x₂=0</text>

        {/* Three springs */}
        <path d={springPathD(wallL, 74, b1X - w1 / 2, 74, 7, 8)} fill="none" stroke={COL.ink} strokeWidth={1.9} />
        <path
          d={springPathD(b1X + w1 / 2, 74, b2X - w2 / 2, 74, 7, 8)}
          fill="none"
          stroke={midStress > 0.35 ? COL.terra : COL.muted}
          strokeWidth={midStress > 0.35 ? 2.5 : 1.9}
        />
        <path d={springPathD(b2X + w2 / 2, 74, wallR, 74, 7, 8)} fill="none" stroke={COL.ink} strokeWidth={1.9} />

        <text x={(b1X + b2X) / 2} y={54} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={COL.terra}>
          k_c={fmt(kC, 2)}k
        </text>

        {/* Mass m1 (blue) & Mass m2 (green) */}
        <rect
          x={b1X - w1 / 2}
          y={48}
          width={w1}
          height={54}
          rx={4}
          fill={COL.blue}
          fillOpacity={0.18}
          stroke={COL.blue}
          strokeWidth={2.2}
        />
        <text x={b1X} y={79} textAnchor="middle" fontSize={12} fontWeight={700} fill={COL.blue}>
          m₁
        </text>

        <rect
          x={b2X - w2 / 2}
          y={48}
          width={w2}
          height={54}
          rx={4}
          fill={COL.green}
          fillOpacity={0.18}
          stroke={COL.green}
          strokeWidth={2.2}
        />
        <text x={b2X} y={79} textAnchor="middle" fontSize={12} fontWeight={700} fill={COL.green}>
          m₂={fmt(mRatio, 1)}
        </text>

        {/* Bottom Waveform Chart */}
        <rect x={36} y={146} width={504} height={118} fill="#FBF9F4" stroke={COL.sand} strokeWidth={1.4} />
        <line x1={36} y1={205} x2={540} y2={205} stroke={COL.muted} strokeDasharray="3 3" strokeWidth={1} />
        <path d={path1} fill="none" stroke={COL.blue} strokeWidth={2.2} />
        <path d={path2} fill="none" stroke={COL.green} strokeWidth={2.2} />
        <line x1={cursorX} y1={146} x2={cursorX} y2={264} stroke={COL.terra} strokeWidth={1.6} strokeDasharray="4 3" />

        <g fontSize={11} fontWeight={700}>
          <text x={44} y={161} fill={COL.blue}>— x₁(t)</text>
          <text x={106} y={161} fill={COL.green}>— x₂(t)</text>
          <text x={532} y={161} textAnchor="end" fill={COL.ink} fontFamily="monospace">
            ω₁={fmt(eig.omega1, 2)}ω₀ | ω₂={fmt(eig.omega2, 2)}ω₀
          </text>
        </g>
        <text x={288} y={278} textAnchor="middle" fontSize={10.5} fill={COL.muted}>
          时间轴 ω₀t（红色虚线指示当前时刻）
        </text>
      </svg>
    </LabShell>
  );
}

/* ============================================================================
 * LAB 9: zpy-impact — Rigid-Body Impact & Center of Percussion (Module 3)
 * ========================================================================== */

function ZpyImpactLab({ onJumpToExam }: LabWidgetProps) {
  const [xi, setXi] = useState<number>(0.4); // d / L in [0.1, 1.0]
  const [restitution, setRestitution] = useState<number>(0.7); // e in [0, 1]

  // Uniform pivoted rod: m = 1, L = 1, J_O = 1/3; striker mass m_b = 0.25 m, v_0 = 4 m/s
  const mbRatio = 0.25;
  const v0 = 4.0;
  // Exact impulse transmitted to the rod: I = (1 + e) m_b v_0 / (1 + 3 (m_b/m) xi^2)
  const impulse = ((1 + restitution) * mbRatio * v0) / (1 + 3 * mbRatio * xi * xi);
  const omega = 3 * impulse * xi; // J_O = 1/3 => omega = I d / J_O = 3 I xi
  const vC = 0.5 * omega; // (3/2) I xi
  // Horizontal impact impulse exerted BY rod ON pivot O: I_O = I * (1 - 3d / 2L)
  const ioRatio = 1 - 1.5 * xi;
  const pivotImpulse = impulse * ioRatio;
  const atCop = Math.abs(xi - 2 / 3) < 0.022;

  const equations = useMemo(() => {
    return [
      `动量矩与冲量定理：$J_O\\omega = I d \\implies \\omega = \\dfrac{3 I d}{m L^2} = ${fmt(omega, 2)}\\,\\mathrm{rad/s}$，$v_C = \\omega\\dfrac{L}{2} = ${fmt(vC, 2)}\\,\\mathrm{m/s}$`,
      `支座 $O$ 水平反冲量：$I_O = I\\left(1 - \\dfrac{3d}{2L}\\right) = ${fmtSigned(ioRatio, 3)}\\,I = ${fmtSigned(pivotImpulse, 3)}\\,\\mathrm{N\\!\\cdot\\!s}$`,
      `打击中心（令 $I_O = 0$）：$l_p = \\dfrac{J_O}{m y_C} = \\dfrac{2}{3}L \\approx 0.667\\,L$（当前 $e=${fmt(restitution, 2)}$ 仅缩放 $I=${fmt(impulse, 2)}$，不改变 $l_p$）`,
    ];
  }, [omega, vC, ioRatio, pivotImpulse, restitution, impulse]);

  const stateSummary = atCop
    ? `命中打击中心 l_p = 2L/3！支座冲量 I_O ≈ 0（零震手甜点）｜e = ${fmt(restitution, 2)}，ω = ${fmt(omega, 2)} rad/s`
    : `打击点 d/L = ${fmt(xi, 2)}｜支座冲量 I_O/I = ${fmtSigned(ioRatio, 2)}（${ioRatio > 0 ? '支座受正向冲击' : '支座受反向冲击'}）｜v_C = ${fmt(vC, 2)} m/s`;

  const reset = () => {
    setXi(0.4);
    setRestitution(0.7);
  };

  // Left rod diagram geometry
  const rodX = 148;
  const pivotY = 44;
  const rodPx = 196;
  const yC = pivotY + rodPx * 0.5;
  const yCop = pivotY + rodPx * (2 / 3);
  const yHit = pivotY + rodPx * xi;

  // Right chart geometry: I_O / I vs d/L in [0, 1]
  const cx0 = 338;
  const cw = 196;
  const cy0 = 42;
  const ch = 186;
  const chartX = (u: number) => cx0 + u * cw;
  const chartY = (r: number) => cy0 + ((1.1 - r) / 1.8) * ch; // r in [-0.7, 1.1]
  const zeroY = chartY(0);

  return (
    <LabShell
      labId="zpy-impact"
      title="刚体碰撞与打击中心（Center of Percussion）沙盒"
      subtitle={"调节打击高度 $d/L$ 与恢复系数 $e$，定位令支座瞬时水平反冲量 $I_O = 0$ 的「甜点」$l_p = \\frac{2}{3}L$"}
      moduleTag="模块 3 · 动力学"
      prediction={{
        question:
          '一端光滑铰接于 $O$ 的均质细杆（长 $L$）受水平瞬时冲量 $I$ 打击，要使铰链 $O$ 处水平碰撞反冲量 $I_O = 0$，打击点应在？',
        options: [
          '质心处 $d = \\frac{1}{2}L$',
          '打击中心 $d = \\frac{2}{3}L$（质心下方），且该位置与恢复系数 $e$ 无关',
          '杆的底端 $d = L$，并随恢复系数 $e$ 增大而上移',
        ],
        correctIndex: 1,
        explanation:
          '由动量与动量矩冲量定理得 $I_O = I(1 - \\frac{3d}{2L})$，令 $I_O=0$ 解得 $l_p = J_O/(m y_C) = \\frac{2}{3}L$，完全取决于质量分布几何而与 $e$ 及 $I$ 大小无关。',
      }}
      experimentPrompt="先把 d/L 从 0.1 缓慢拖向 1.0，观察顶部支座冲量箭头 I_O 如何先变短、在 0.67 处消失并在下方反向；再拖动恢复系数 e，验证零点位置纹丝不动。"
      equations={equations}
      stateSummary={stateSummary}
      examProblemId="zpy-w-13-1"
      onJumpToExam={onJumpToExam}
      onReset={reset}
      controls={
        <>
          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>打击点位置 d / L</span>
              <span className="lab-slider__val">{fmt(xi, 2)} L</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={1.0}
              step={0.01}
              value={xi}
              onChange={(e) => setXi(Number(e.target.value))}
            />
          </label>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>碰撞恢复系数 e</span>
              <span className="lab-slider__val">{fmt(restitution, 2)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={restitution}
              onChange={(e) => setRestitution(Number(e.target.value))}
            />
          </label>

          <div className="lab-slider">
            <div className="lab-slider__top">
              <span>甜点快速定位</span>
              <span className="lab-slider__val">{atCop ? '已在打击中心' : '非打击中心'}</span>
            </div>
            <button
              type="button"
              className={atCop ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
              onClick={() => setXi(0.67)}
            >
              直达打击中心 l_p = 2L/3
            </button>
          </div>
        </>
      }
    >
      <svg viewBox="0 0 560 280" width={560} height={280} role="img" aria-label="铰接均质细杆碰撞与打击中心示意图">
        <rect x={0} y={0} width={560} height={280} fill={COL.bg} />

        {/* Top support bracket at O */}
        <GroundHatch x1={rodX - 28} x2={rodX + 28} y={pivotY - 18} />
        <polygon
          points={`${rodX},${pivotY} ${rodX - 11},${pivotY - 18} ${rodX + 11},${pivotY - 18}`}
          fill={COL.sand}
          stroke={COL.ink}
          strokeWidth={1.6}
        />

        {/* Uniform rod */}
        <rect
          x={rodX - 8}
          y={pivotY}
          width={16}
          height={rodPx}
          rx={4}
          fill={COL.sand}
          stroke={COL.ink}
          strokeWidth={2}
        />

        {/* Center of mass C and Center of Percussion l_p = 2L/3 guide */}
        <circle cx={rodX} cy={yC} r={4} fill={COL.ink} />
        <text x={rodX - 15} y={yC + 4} textAnchor="end" fontSize={11} fontWeight={700} fill={COL.ink}>
          C (L/2)
        </text>

        <line x1={rodX - 36} y1={yCop} x2={rodX + 64} y2={yCop} stroke={COL.green} strokeDasharray="4 3" strokeWidth={1.6} />
        <circle cx={rodX} cy={yCop} r={4.5} fill={COL.green} />
        <text x={rodX + 68} y={yCop + 4} fontSize={10.5} fontWeight={700} fill={COL.green}>
          打击中心 2L/3
        </text>

        {/* Incoming striker impulse I */}
        <VecArrow
          x1={rodX - 86}
          y1={yHit}
          x2={rodX - 11}
          y2={yHit}
          color={COL.blue}
          strokeWidth={3.2}
          headLen={10}
        />
        <circle cx={rodX - 96} cy={yHit} r={8} fill={COL.blue} fillOpacity={0.2} stroke={COL.blue} strokeWidth={1.8} />
        <text x={rodX - 54} y={yHit - 10} textAnchor="middle" fontSize={11.5} fontWeight={700} fill={COL.blue}>
          I = {fmt(impulse, 2)}
        </text>

        {/* Post-impact v_C arrow and curved omega */}
        <VecArrow
          x1={rodX + 10}
          y1={yC}
          x2={rodX + 14 + clamp(vC * 24, 10, 74)}
          y2={yC}
          color={COL.ink}
          strokeWidth={2.2}
        />
        <text x={rodX + 18 + clamp(vC * 24, 10, 74)} y={yC + 4} fontSize={11} fontWeight={700} fill={COL.ink}>
          v_C
        </text>
        <CurvedMomentArrow cx={rodX} cy={pivotY + rodPx + 6} r={24} startDeg={250} sweepDeg={48} color={COL.blue} strokeWidth={2} />
        <text x={rodX + 26} y={pivotY + rodPx + 22} fontSize={11} fontWeight={700} fill={COL.blue}>
          ω={fmt(omega, 1)}
        </text>

        {/* Pivot O impulse arrow I_O (or sweet-spot green badge) */}
        <circle cx={rodX} cy={pivotY} r={5} fill={atCop ? COL.green : COL.ink} stroke={COL.bg} strokeWidth={1.5} />
        <text x={rodX - 16} y={pivotY + 4} textAnchor="end" fontSize={11.5} fontWeight={700} fill={COL.ink}>
          O
        </text>
        {atCop ? (
          <g>
            <rect x={rodX + 14} y={pivotY - 12} width={112} height={22} rx={4} fill={COL.green} />
            <text x={rodX + 70} y={pivotY + 3} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={COL.bg}>
              I_O = 0 零反冲！
            </text>
          </g>
        ) : (
          <g>
            <VecArrow
              x1={rodX + (pivotImpulse > 0 ? 8 : -8)}
              y1={pivotY}
              x2={rodX + clamp(pivotImpulse * 64, -76, 76)}
              y2={pivotY}
              color={COL.terra}
              strokeWidth={3.2}
            />
            <text
              x={pivotImpulse > 0 ? rodX + 16 : rodX - 16}
              y={pivotY - 10}
              textAnchor={pivotImpulse > 0 ? 'start' : 'end'}
              fontSize={11}
              fontWeight={700}
              fill={COL.terra}
            >
              I_O={fmtSigned(pivotImpulse, 2)}
            </text>
          </g>
        )}

        {/* Right: I_O / I vs d/L linear plot */}
        <rect x={cx0} y={cy0} width={cw} height={ch} fill="#FBF9F4" stroke={COL.ink} strokeWidth={1.3} />
        <text x={cx0 + cw / 2} y={28} textAnchor="middle" fontSize={11.5} fontWeight={700} fill={COL.ink}>
          支座冲量比 I_O / I = 1 − 3d/(2L)
        </text>
        {/* Zero line */}
        <line x1={cx0} y1={zeroY} x2={cx0 + cw} y2={zeroY} stroke={COL.muted} strokeDasharray="4 3" strokeWidth={1.2} />
        <text x={cx0 - 4} y={zeroY + 4} textAnchor="end" fontSize={10} fill={COL.muted}>0</text>
        <text x={cx0 - 4} y={chartY(1) + 4} textAnchor="end" fontSize={10} fill={COL.muted}>+1</text>
        <text x={cx0 - 4} y={chartY(-0.5) + 4} textAnchor="end" fontSize={10} fill={COL.muted}>-0.5</text>

        {/* Theoretical line */}
        <line
          x1={chartX(0)}
          y1={chartY(1)}
          x2={chartX(1)}
          y2={chartY(-0.5)}
          stroke={COL.blue}
          strokeWidth={2.4}
        />

        {/* COP crossing */}
        <circle cx={chartX(2 / 3)} cy={zeroY} r={5} fill={COL.green} stroke={COL.bg} strokeWidth={1.5} />
        <text x={chartX(2 / 3)} y={zeroY - 9} textAnchor="middle" fontSize={10} fontWeight={700} fill={COL.green}>
          2/3
        </text>

        {/* Operating point */}
        <line
          x1={chartX(xi)}
          y1={zeroY}
          x2={chartX(xi)}
          y2={chartY(ioRatio)}
          stroke={atCop ? COL.green : COL.terra}
          strokeWidth={2}
        />
        <circle
          cx={chartX(xi)}
          cy={chartY(ioRatio)}
          r={5.5}
          fill={atCop ? COL.green : COL.terra}
          stroke={COL.bg}
          strokeWidth={1.8}
        />

        <text x={cx0} y={cy0 + ch + 16} fontSize={10.5} fill={COL.muted}>0</text>
        <text x={cx0 + cw / 2} y={cy0 + ch + 16} textAnchor="middle" fontSize={10.5} fill={COL.ink}>d / L</text>
        <text x={cx0 + cw} y={cy0 + ch + 16} textAnchor="end" fontSize={10.5} fill={COL.muted}>1.0</text>
      </svg>
    </LabShell>
  );
}

/* ============================================================================
 * LAB 10: zpy-virtual — Virtual-Displacement & Virtual-Work Visualizer (M3)
 * ========================================================================== */

function ZpyVirtualLab({ onJumpToExam }: LabWidgetProps) {
  const [phiDeg, setPhiDeg] = useState<number>(45); // base configuration angle
  const [dPhiDeg, setDPhiDeg] = useState<number>(8); // virtual increment in [-12, +12] deg
  const [mRatio, setMRatio] = useState<number>(0.5); // applied torque M / (mgL)

  const phi = phiDeg * DEG;
  const dPhi = dPhiDeg * DEG;
  const phiNew = clamp(phi + dPhi, 10 * DEG, 84 * DEG);

  // Equal 2-bar linkage OA = AB = L; total weight mg acts at system COM y_C = (L/2) sin(phi)
  // Linearized virtual displacement: delta y_C = (L/2) cos(phi) delta phi
  const dYcNorm = 0.5 * Math.cos(phi) * dPhi; // delta y_C / L
  const wTorque = mRatio * dPhi; // (M * delta phi) / (mgL)
  const wGrav = -dYcNorm; // (-mg * delta y_C) / (mgL)
  const wNet = wTorque + wGrav;
  const mEq = 0.5 * Math.cos(phi);
  const isBalanced = Math.abs(mRatio - mEq) < 0.015;

  const equations = useMemo(() => {
    return [
      `相容虚位移：$\\delta y_C = \\frac{L}{2}\\cos\\varphi\\,\\delta\\varphi = ${fmtSigned(dYcNorm, 4)}\\,L$，$\\delta x_B = -2L\\sin\\varphi\\,\\delta\\varphi$`,
      `理想约束虚功：$\\delta W_{\\text{约束}} = \\mathbf{F}_O\\cdot\\delta\\mathbf{r}_O + \\mathbf{N}_B\\cdot\\delta\\mathbf{r}_B + \\delta W_{\\text{内铰 }A} \\equiv 0$`,
      `主动力虚功：$\\delta W = M\\delta\\varphi - mg\\delta y_C = (${fmtSigned(wTorque, 4)} ${wGrav >= 0 ? '+' : ''}${fmt(wGrav, 4)})\\,mgL = ${fmtSigned(wNet, 4)}\\,mgL$（平衡需 $M_{\\mathrm{eq}}=${fmt(mEq, 3)}\\,mgL$）`,
    ];
  }, [dYcNorm, wTorque, wGrav, wNet, mEq]);

  const stateSummary = isBalanced
    ? `静力平衡达成！M ≈ M_eq = ${fmt(mEq, 3)} mgL，任意虚位移 δφ = ${fmtSigned(dPhiDeg, 0)}° 下 δW ≈ 0`
    : `δφ = ${fmtSigned(dPhiDeg, 0)}°｜δW = ${fmtSigned(wNet, 4)} mgL ≠ 0（M = ${fmt(mRatio, 2)} vs 平衡值 M_eq = ${fmt(mEq, 3)} mgL）｜理想约束虚功恒为 0`;

  const reset = () => {
    setPhiDeg(45);
    setDPhiDeg(8);
    setMRatio(0.5);
  };

  // Mechanism SVG coordinates
  const ox = 86;
  const oy = 210;
  const Lpx = 132;

  // Original configuration (dashed)
  const ax0 = ox + Lpx * Math.cos(phi);
  const ay0 = oy - Lpx * Math.sin(phi);
  const bx0 = ox + 2 * Lpx * Math.cos(phi);
  const by0 = oy;
  const cx0 = ox + Lpx * Math.cos(phi);
  const cy0 = oy - 0.5 * Lpx * Math.sin(phi);

  // Virtually displaced configuration (solid)
  const ax1 = ox + Lpx * Math.cos(phiNew);
  const ay1 = oy - Lpx * Math.sin(phiNew);
  const bx1 = ox + 2 * Lpx * Math.cos(phiNew);
  const by1 = oy;
  const cx1 = ox + Lpx * Math.cos(phiNew);
  const cy1 = oy - 0.5 * Lpx * Math.sin(phiNew);

  // Right virtual-work bar chart
  const barBaseX = 468;
  const barScale = 340; // px per unit of mgL

  return (
    <LabShell
      labId="zpy-virtual"
      title="虚位移与虚功原理可视化器"
      subtitle={"对铰接双杆滑块机构施加相容虚位移 $\\delta\\varphi$，直观核验理想约束 $\\delta W_{\\text{约束}}=0$ 与 $\\delta W = M\\delta\\varphi - mg\\delta y_C$"}
      moduleTag="模块 3 · 分析力学"
      prediction={{
        question:
          '用虚功原理求光滑铰接双杆机构（$O$ 固定铰、$B$ 光滑水平滑块）的平衡力矩 $M$ 时，滑块支持力 $\\mathbf{N}_B$ 和中间铰链 $A$ 的内力需要计入 $\\delta W$ 吗？',
        options: [
          '需要，必须先拆杆求出 $\\mathbf{N}_B$ 再代回虚功方程',
          '均不需要：$\\mathbf{N}_B \\perp \\delta\\mathbf{r}_B$ 且铰链 $A$ 处成对内力虚功抵消，理想约束总虚功恒为零',
          '支持力 $\\mathbf{N}_B$ 不做虚功，但铰链 $A$ 会移动故内力必须计入',
        ],
        correctIndex: 1,
        explanation:
          '虚位移必须与约束相容：滑块只能水平滑动故 $\\mathbf{N}_B\\cdot\\delta\\mathbf{r}_B=0$，固定铰 $O$ 无位移，铰链 $A$ 两杆受力等大反向且共用同一 $\\delta\\mathbf{r}_A$，故所有理想约束力总虚功恒为零。',
      }}
      experimentPrompt="左右拖动虚位移 δφ（-12° 到 +12°），观察滑块 B 的虚位移 δr_B 始终严格垂直于绿色支持力 N_B；再点击「调至平衡力矩 M_eq」验证无论 δφ 取何值，右侧净虚功 δW 均归零。"
      equations={equations}
      stateSummary={stateSummary}
      examProblemId="zpy-w-15-1"
      onJumpToExam={onJumpToExam}
      onReset={reset}
      controls={
        <>
          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>虚位移增量 δφ</span>
              <span className="lab-slider__val">{fmtSigned(dPhiDeg, 0)}°</span>
            </div>
            <input
              type="range"
              min={-12}
              max={12}
              step={1}
              value={dPhiDeg}
              onChange={(e) => setDPhiDeg(Number(e.target.value))}
            />
          </label>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>驱动力矩比 M / (mgL)</span>
              <span className="lab-slider__val">{fmt(mRatio, 2)} (平衡 {fmt(mEq, 3)})</span>
            </div>
            <input
              type="range"
              min={0}
              max={0.7}
              step={0.01}
              value={mRatio}
              onChange={(e) => setMRatio(Number(e.target.value))}
            />
          </label>

          <label className="lab-slider">
            <div className="lab-slider__top">
              <span>机构位形角 φ</span>
              <span className="lab-slider__val">{phiDeg}°</span>
            </div>
            <input
              type="range"
              min={20}
              max={70}
              step={5}
              value={phiDeg}
              onChange={(e) => setPhiDeg(Number(e.target.value))}
            />
          </label>

          <div className="lab-slider">
            <div className="lab-slider__top">
              <span>一键验证平衡条件 δW = 0</span>
              <span className="lab-slider__val">{isBalanced ? '已平衡' : '未平衡'}</span>
            </div>
            <button
              type="button"
              className={isBalanced ? 'btn btn--primary btn--xs' : 'btn btn--secondary btn--xs'}
              onClick={() => setMRatio(Number(mEq.toFixed(3)))}
            >
              调至平衡力矩 M_eq = ½mgL cos φ
            </button>
          </div>
        </>
      }
    >
      <svg viewBox="0 0 560 285" width={560} height={285} role="img" aria-label="铰接双杆滑块机构虚位移与虚功分解图">
        <rect x={0} y={0} width={560} height={285} fill={COL.bg} />

        {/* Horizontal smooth track */}
        <GroundHatch x1={48} x2={376} y={oy + 10} />

        {/* Fixed pin at O */}
        <polygon points={`${ox},${oy} ${ox - 10},${oy + 10} ${ox + 10},${oy + 10}`} fill={COL.sand} stroke={COL.ink} strokeWidth={1.5} />

        {/* Original configuration (dashed warm gray) */}
        <line x1={ox} y1={oy} x2={ax0} y2={ay0} stroke={COL.muted} strokeWidth={2.2} strokeDasharray="6 4" />
        <line x1={ax0} y1={ay0} x2={bx0} y2={by0} stroke={COL.muted} strokeWidth={2.2} strokeDasharray="6 4" />
        <rect
          x={bx0 - 14}
          y={by0 - 10}
          width={28}
          height={20}
          rx={2}
          fill="none"
          stroke={COL.muted}
          strokeDasharray="4 3"
          strokeWidth={1.4}
        />

        {/* Virtually displaced configuration (solid ink) */}
        <line x1={ox} y1={oy} x2={ax1} y2={ay1} stroke={COL.ink} strokeWidth={3} strokeLinecap="round" />
        <line x1={ax1} y1={ay1} x2={bx1} y2={by1} stroke={COL.ink} strokeWidth={3} strokeLinecap="round" />
        <rect
          x={bx1 - 14}
          y={by1 - 10}
          width={28}
          height={20}
          rx={2}
          fill={COL.sand}
          stroke={COL.ink}
          strokeWidth={1.8}
        />

        {/* Joints O, A, B and System COM C */}
        <circle cx={ox} cy={oy} r={4.5} fill={COL.ink} />
        <circle cx={ax0} cy={ay0} r={3.5} fill={COL.muted} />
        <circle cx={ax1} cy={ay1} r={4.5} fill={COL.ink} />
        <circle cx={cx0} cy={cy0} r={4} fill={COL.terra} />

        {/* Compatible virtual displacement arrows delta r_A, delta r_B, delta r_C (blue) */}
        {Math.abs(dPhiDeg) >= 1 && (
          <>
            <VecArrow x1={ax0} y1={ay0} x2={ax1} y2={ay1} color={COL.blue} strokeWidth={2.4} />
            <text x={(ax0 + ax1) / 2 - 12} y={Math.min(ay0, ay1) - 10} fontSize={11} fontWeight={700} fill={COL.blue}>
              δr_A
            </text>

            <VecArrow x1={bx0} y1={by0 - 14} x2={bx1} y2={by1 - 14} color={COL.blue} strokeWidth={2.4} />
            <text x={(bx0 + bx1) / 2} y={by0 - 22} textAnchor="middle" fontSize={11} fontWeight={700} fill={COL.blue}>
              δr_B
            </text>

            <VecArrow x1={cx0} y1={cy0} x2={cx1} y2={cy1} color={COL.blue} strokeWidth={2} />
          </>
        )}

        {/* Active torque M at O (terracotta) and gravity mg at C (terracotta) */}
        <CurvedMomentArrow cx={ox} cy={oy} r={28} startDeg={10} sweepDeg={72} color={COL.terra} strokeWidth={2.6} />
        <text x={ox + 26} y={oy - 28} fontSize={11.5} fontWeight={700} fill={COL.terra}>
          M
        </text>
        <VecArrow x1={cx0} y1={cy0} x2={cx0} y2={cy0 + 52} color={COL.terra} strokeWidth={2.5} />
        <text x={cx0 + 8} y={cy0 + 44} fontSize={11.5} fontWeight={700} fill={COL.terra}>
          mg (C)
        </text>

        {/* Ideal constraint forces N_B & F_O tagged δW_约束 = 0 in Forest Green */}
        <VecArrow x1={bx0} y1={by0 + 44} x2={bx0} y2={by0 + 11} color={COL.green} strokeWidth={2.5} />
        {/* Right-angle sign between N_B and delta r_B */}
        <rect x={bx0 - 8} y={by0 + 2} width={8} height={8} fill="none" stroke={COL.green} strokeWidth={1.3} />
        <rect x={bx0 - 50} y={by0 + 44} width={104} height={20} rx={3} fill="rgba(46,111,64,0.12)" stroke={COL.green} strokeWidth={1.2} />
        <text x={bx0 + 2} y={by0 + 58} textAnchor="middle" fontSize={10} fontWeight={700} fill={COL.green}>
          N_B ⊥ δr_B ⇒ δW=0
        </text>

        <VecArrow x1={ox - 34} y1={oy + 30} x2={ox - 6} y2={oy + 6} color={COL.green} strokeWidth={2.1} />
        <text x={ox - 66} y={oy + 46} fontSize={10} fontWeight={700} fill={COL.green}>
          F_O (δW_约束=0)
        </text>

        {/* Labels */}
        <text x={ox - 12} y={oy - 6} fontSize={11.5} fontWeight={700} fill={COL.ink}>O</text>
        <text x={ax1 + 8} y={ay1 - 4} fontSize={11.5} fontWeight={700} fill={COL.ink}>A</text>
        <text x={bx1 + 18} y={by1 + 4} fontSize={11.5} fontWeight={700} fill={COL.ink}>B</text>

        <text x={16} y={24} fontSize={11} fill={COL.muted}>
          虚线：原位形 (φ={phiDeg}°)　实线：虚位形 (φ+δφ)
        </text>

        {/* Right Virtual-Work Balance Meter */}
        <rect x={392} y={22} width={154} height={238} rx={5} fill="#FBF9F4" stroke={COL.sand} strokeWidth={1.5} />
        <text x={469} y={44} textAnchor="middle" fontSize={11.5} fontWeight={700} fill={COL.ink}>
          实时虚功核算 (/mgL)
        </text>
        <line x1={barBaseX} y1={56} x2={barBaseX} y2={212} stroke={COL.muted} strokeDasharray="3 3" strokeWidth={1.2} />

        {/* Bar 1: M delta phi */}
        <text x={402} y={76} fontSize={10.5} fontWeight={700} fill={COL.blue}>M·δφ</text>
        <rect
          x={wTorque >= 0 ? barBaseX : barBaseX + clamp(wTorque * barScale, -62, 0)}
          y={82}
          width={Math.min(64, Math.abs(wTorque * barScale))}
          height={16}
          rx={2}
          fill={COL.blue}
        />
        <text x={469} y={111} textAnchor="middle" fontSize={10.5} fontFamily="monospace" fill={COL.blue}>
          {fmtSigned(wTorque, 4)}
        </text>

        {/* Bar 2: -mg delta y_C */}
        <text x={402} y={132} fontSize={10.5} fontWeight={700} fill={COL.terra}>-mg·δy_C</text>
        <rect
          x={wGrav >= 0 ? barBaseX : barBaseX + clamp(wGrav * barScale, -62, 0)}
          y={138}
          width={Math.min(64, Math.abs(wGrav * barScale))}
          height={16}
          rx={2}
          fill={COL.terra}
        />
        <text x={469} y={167} textAnchor="middle" fontSize={10.5} fontFamily="monospace" fill={COL.terra}>
          {fmtSigned(wGrav, 4)}
        </text>

        {/* Bar 3: Net delta W */}
        <text x={402} y={188} fontSize={10.5} fontWeight={700} fill={isBalanced ? COL.green : COL.ink}>净虚功 δW</text>
        <rect
          x={wNet >= 0 ? barBaseX : barBaseX + clamp(wNet * barScale, -62, 0)}
          y={194}
          width={Math.max(2, Math.min(64, Math.abs(wNet * barScale)))}
          height={16}
          rx={2}
          fill={isBalanced ? COL.green : COL.ink}
        />
        <text x={469} y={226} textAnchor="middle" fontSize={11} fontWeight={700} fontFamily="monospace" fill={isBalanced ? COL.green : COL.ink}>
          δW = {fmtSigned(wNet, 4)}
        </text>
        <text x={469} y={248} textAnchor="middle" fontSize={10} fontWeight={700} fill={COL.green}>
          理想约束 δW_约束 ≡ 0
        </text>
      </svg>
    </LabShell>
  );
}

/* ============================================================================
 * Registry Export: Exact 10 ZPY Modules 1-3 Interactive Labs
 * ========================================================================== */

export const ZPY_LABS_PART1: Record<string, ComponentType<LabWidgetProps>> = {
  'zpy-fbd': ZpyFbdLab,
  'zpy-truss': ZpyTrussLab,
  'zpy-friction': ZpyFrictionLab,
  'zpy-compound': ZpyCompoundLab,
  'zpy-ic': ZpyIcLab,
  'zpy-euler': ZpyEulerLab,
  'zpy-phase': ZpyPhaseLab,
  'zpy-modes': ZpyModesLab,
  'zpy-impact': ZpyImpactLab,
  'zpy-virtual': ZpyVirtualLab,
};
