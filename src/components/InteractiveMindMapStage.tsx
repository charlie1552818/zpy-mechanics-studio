import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import katex from 'katex';
import {
  Download,
  Hand,
  Maximize2,
  Minimize2,
  MousePointerClick,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface MindMapNodeTarget {
  cardId?: string;
  chapterId?: string;
  label: string;
}

interface Props {
  src: string;
  alt: string;
  downloadName: string;
  title: string;
  subtitle?: string;
  onSelectNode?: (target: MindMapNodeTarget) => void;
}

interface ParsedSvg {
  w: number;
  h: number;
  inner: string;
}

interface ViewBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface CanvasSize {
  w: number;
  h: number;
}

const MIN_SCALE = 0.6;
const MAX_SCALE = 8.0;

const svgCache = new Map<string, ParsedSvg>();

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

function decodeXmlAttr(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function escapeHtmlPlain(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderMindmapMixedLatex(src: string): string {
  const re = /\$([^$\n]+)\$/g;
  let out = '';
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    if (m.index > last) out += escapeHtmlPlain(src.slice(last, m.index));
    try {
      out += katex.renderToString(m[1].trim(), {
        displayMode: false,
        throwOnError: false,
        strict: 'ignore',
        minRuleThickness: 0.08,
      });
    } catch {
      out += escapeHtmlPlain(m[1]);
    }
    last = m.index + m[0].length;
  }
  if (last < src.length) out += escapeHtmlPlain(src.slice(last));
  return out;
}

function parseSvgMarkup(raw: string): ParsedSvg | null {
  const openMatch = raw.match(/<svg\b[^>]*>/i);
  const closeIdx = raw.lastIndexOf('</svg>');
  if (!openMatch || closeIdx === -1) return null;

  const openTag = openMatch[0];
  let inner = raw.slice(openMatch.index! + openTag.length, closeIdx);

  let w = 1137.6;
  let h = 720;
  const vbMatch = openTag.match(/viewBox=['"]([^'"]+)['"]/i);
  if (vbMatch) {
    const nums = vbMatch[1]
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (nums.length === 4 && nums[2] > 0 && nums[3] > 0) {
      w = nums[2];
      h = nums[3];
    }
  }

  // Replace viewport-relative background rect with fixed artboard bounds so panning never shifts a 100% rect
  inner = inner.replace(
    /<rect\s+width=['"]100%['"]\s+height=['"]100%['"]([^>]*?)\/>/i,
    `<rect x='0' y='0' width='${w}' height='${h}'$1/>`,
  );

  // Upgrade <text ... data-latex="..."> nodes to crisp inline KaTeX foreignObject
  inner = inner.replace(
    /<text([^>]*?)data-latex="([^"]+)"([^>]*?)>[^<]*<\/text>/g,
    (full, pre, latexAttr, post) => {
      const attrs = `${pre} ${post}`;
      const xM = attrs.match(/\bx=['"]([^'"]+)['"]/);
      const yM = attrs.match(/\by=['"]([^'"]+)['"]/);
      if (!xM || !yM) return full;
      const x = parseFloat(xM[1]);
      const y = parseFloat(yM[1]);
      const fsM = attrs.match(/\bfont-size=['"]([^'"]+)['"]/);
      const fs = fsM ? parseFloat(fsM[1]) : 12.8;
      const fillM = attrs.match(/\bfill=['"]([^'"]+)['"]/);
      const fill = fillM ? fillM[1] : '#1E1B18';
      const cardM = attrs.match(/\bdata-card-id=['"]([^'"]+)['"]/);
      const chM = attrs.match(/\bdata-chapter-id=['"]([^'"]+)['"]/);
      const lblM = attrs.match(/\bdata-node-label=['"]([^'"]+)['"]/);
      const extraData =
        (cardM ? ` data-card-id="${cardM[1]}"` : '') +
        (chM ? ` data-chapter-id="${chM[1]}"` : '') +
        (lblM ? ` data-node-label="${lblM[1]}"` : '');
      const hasLink = Boolean(cardM || chM);
      const html = renderMindmapMixedLatex(decodeXmlAttr(latexAttr));
      const foY = (y - fs * 1.48).toFixed(1);
      const foH = Math.max(30, Math.round(fs * 2.4));
      return `<foreignObject x="${x}" y="${foY}" width="620" height="${foH}"${extraData} style="overflow:visible;pointer-events:${hasLink ? 'auto;cursor:pointer;' : 'none;'}"><div xmlns="http://www.w3.org/1999/xhtml" class="mindmap-katex-node" style="font-size:${fs}px;color:${fill};">${html}</div></foreignObject>`;
    },
  );

  return { w, h, inner };
}

/**
 * Compute a centered full-bleed viewBox matching the canvas aspect ratio at scale = 1.0.
 * When zoomed in (>100%), the vector artwork fills 100% of the canvas width & height with zero letterboxing!
 */
function computeFitViewBox(base: ParsedSvg, canvas: CanvasSize): ViewBox {
  if (canvas.w <= 10 || canvas.h <= 10) {
    return { x: 0, y: 0, w: base.w, h: base.h };
  }
  const unitsPerPx = Math.max(base.w / canvas.w, base.h / canvas.h);
  const vbW = canvas.w * unitsPerPx;
  const vbH = canvas.h * unitsPerPx;
  return {
    x: (base.w - vbW) / 2,
    y: (base.h - vbH) / 2,
    w: vbW,
    h: vbH,
  };
}

/**
 * Memoized inner SVG layer so 60fps viewBox pan/zoom NEVER triggers React innerHTML diffing or re-parsing.
 */
const SvgArtworkLayer = memo(function SvgArtworkLayer({ inner }: { inner: string }) {
  const html = useMemo(() => ({ __html: inner }), [inner]);
  return <g dangerouslySetInnerHTML={html} />;
});

export function InteractiveMindMapStage({
  src,
  alt,
  downloadName,
  title,
  subtitle,
  onSelectNode,
}: Props) {
  const [svgData, setSvgData] = useState<ParsedSvg | null>(() => svgCache.get(src) ?? null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [canvasSize, setCanvasSize] = useState<CanvasSize>({ w: 0, h: 0 });
  const [vb, setVb] = useState<ViewBox>(() => {
    const cached = svgCache.get(src);
    return cached ? { x: 0, y: 0, w: cached.w, h: cached.h } : { x: 0, y: 0, w: 1137.6, h: 720 };
  });
  const [isDragging, setIsDragging] = useState(false);
  const [wheelZoomEnabled, setWheelZoomEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const vbRef = useRef<ViewBox>(vb);
  vbRef.current = vb;
  const svgDataRef = useRef<ParsedSvg | null>(svgData);
  svgDataRef.current = svgData;
  const canvasSizeRef = useRef<CanvasSize>(canvasSize);
  canvasSizeRef.current = canvasSize;

  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    movedPx: number;
    origVb: ViewBox;
    unitsPerPxX: number;
    unitsPerPxY: number;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    movedPx: 0,
    origVb: { x: 0, y: 0, w: 1137.6, h: 720 },
    unitsPerPxX: 1,
    unitsPerPxY: 1,
  });

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{
    dist: number;
    origVb: ViewBox;
    midSvgX: number;
    midSvgY: number;
  } | null>(null);

  // Measure canvas pixel box (updates on normal <-> fullscreen switch and window resize)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const updateSize = (w: number, h: number) => {
      if (w <= 10 || h <= 10) return;
      const prev = canvasSizeRef.current;
      if (Math.abs(prev.w - w) < 1 && Math.abs(prev.h - h) < 1) return;
      const nextCanvas = { w, h };
      canvasSizeRef.current = nextCanvas;
      setCanvasSize(nextCanvas);

      const base = svgDataRef.current;
      if (!base) return;

      // Preserve current center & zoom scale when switching normal <-> fullscreen or resizing window
      if (prev.w > 10 && prev.h > 10) {
        const oldFit = computeFitViewBox(base, prev);
        const cur = vbRef.current;
        const curScale = oldFit.w / cur.w;
        const cx = cur.x + cur.w / 2;
        const cy = cur.y + cur.h / 2;
        const newFit = computeFitViewBox(base, nextCanvas);
        if (Math.abs(curScale - 1) < 0.03) {
          setVb(newFit);
        } else {
          const newW = newFit.w / curScale;
          const newH = newFit.h / curScale;
          setVb({ x: cx - newW / 2, y: cy - newH / 2, w: newW, h: newH });
        }
      } else {
        setVb(computeFitViewBox(base, nextCanvas));
      }
    };

    const rect = el.getBoundingClientRect();
    updateSize(rect.width, rect.height);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        updateSize(entry.contentRect.width, entry.contentRect.height);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [isFullscreen]);

  // Fetch inline SVG markup so browser renders native crisp vectors at EVERY zoom level!
  useEffect(() => {
    const cached = svgCache.get(src);
    if (cached) {
      setSvgData(cached);
      setVb(computeFitViewBox(cached, canvasSizeRef.current));
      setLoadError(null);
      return;
    }

    let cancelled = false;
    setLoadError(null);
    fetch(src)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((text) => {
        if (cancelled) return;
        const parsed = parseSvgMarkup(text);
        if (!parsed) throw new Error('Invalid SVG markup');
        svgCache.set(src, parsed);
        setSvgData(parsed);
        setVb(computeFitViewBox(parsed, canvasSizeRef.current));
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : '加载矢量图失败');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [src]);

  // ESC exits fullscreen & locks body scroll
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [isFullscreen]);

  const fitVb = useMemo(
    () => (svgData ? computeFitViewBox(svgData, canvasSize) : { x: 0, y: 0, w: 1137.6, h: 720 }),
    [svgData, canvasSize],
  );
  const scale = svgData && vb.w > 0 ? fitVb.w / vb.w : 1;

  const clientToSvg = useCallback((clientX: number, clientY: number) => {
    const svgEl = svgRef.current;
    if (!svgEl) return null;
    const ctm = svgEl.getScreenCTM();
    if (!ctm) return null;
    const pt = svgEl.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const mapped = pt.matrixTransform(ctm.inverse());
    return { x: mapped.x, y: mapped.y };
  }, []);

  const resetView = useCallback(() => {
    const base = svgDataRef.current;
    if (!base) return;
    setVb(computeFitViewBox(base, canvasSizeRef.current));
  }, []);

  const zoomAtPoint = useCallback(
    (nextScaleRaw: number, clientX?: number, clientY?: number) => {
      const base = svgDataRef.current;
      if (!base) return;
      const fit = computeFitViewBox(base, canvasSizeRef.current);
      const nextScale = clamp(nextScaleRaw, MIN_SCALE, MAX_SCALE);
      const newW = fit.w / nextScale;
      const newH = fit.h / nextScale;

      if (Math.abs(nextScale - 1) < 0.02 && clientX === undefined) {
        setVb(fit);
        return;
      }

      const cur = vbRef.current;
      let focusX = cur.x + cur.w / 2;
      let focusY = cur.y + cur.h / 2;

      if (clientX !== undefined && clientY !== undefined) {
        const mapped = clientToSvg(clientX, clientY);
        if (mapped) {
          focusX = mapped.x;
          focusY = mapped.y;
        }
      }

      const fx = (focusX - cur.x) / cur.w;
      const fy = (focusY - cur.y) / cur.h;
      setVb({
        x: focusX - fx * newW,
        y: focusY - fy * newH,
        w: newW,
        h: newH,
      });
    },
    [clientToSvg],
  );

  // Non-passive wheel listener for smooth pointer-anchored native viewBox zooming
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      if (!wheelZoomEnabled && !e.ctrlKey && !e.metaKey && !isFullscreen) {
        return;
      }
      const base = svgDataRef.current;
      if (!base) return;
      e.preventDefault();
      const fit = computeFitViewBox(base, canvasSizeRef.current);
      const curScale = fit.w / vbRef.current.w;
      const factor = Math.exp(-e.deltaY * 0.0018);
      const nextScale = clamp(curScale * factor, MIN_SCALE, MAX_SCALE);
      zoomAtPoint(nextScale, e.clientX, e.clientY);
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [wheelZoomEnabled, isFullscreen, zoomAtPoint]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const svgEl = svgRef.current;
    if (!svgEl) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.max(Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), 1);
      const mid = clientToSvg((pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
      const cur = vbRef.current;
      pinchRef.current = {
        dist,
        origVb: { ...cur },
        midSvgX: mid ? mid.x : cur.x + cur.w / 2,
        midSvgY: mid ? mid.y : cur.y + cur.h / 2,
      };
      dragRef.current.active = false;
      setIsDragging(false);
      return;
    }

    const rect = svgEl.getBoundingClientRect();
    const cur = vbRef.current;
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      movedPx: 0,
      origVb: { ...cur },
      unitsPerPxX: rect.width > 0 ? cur.w / rect.width : 1,
      unitsPerPxY: rect.height > 0 ? cur.h / rect.height : 1,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (pointersRef.current.size === 2 && pinchRef.current && svgDataRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.max(Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), 1);
      const ratio = dist / pinchRef.current.dist;
      const base = svgDataRef.current;
      const fit = computeFitViewBox(base, canvasSizeRef.current);
      const origScale = fit.w / pinchRef.current.origVb.w;
      const nextScale = clamp(origScale * ratio, MIN_SCALE, MAX_SCALE);
      const newW = fit.w / nextScale;
      const newH = fit.h / nextScale;
      const { origVb, midSvgX, midSvgY } = pinchRef.current;
      const fx = (midSvgX - origVb.x) / origVb.w;
      const fy = (midSvgY - origVb.y) / origVb.h;
      setVb({
        x: midSvgX - fx * newW,
        y: midSvgY - fy * newH,
        w: newW,
        h: newH,
      });
      return;
    }

    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    const rawDx = e.clientX - dragRef.current.startX;
    const rawDy = e.clientY - dragRef.current.startY;
    dragRef.current.movedPx = Math.max(dragRef.current.movedPx, Math.hypot(rawDx, rawDy));
    const dxSvg = rawDx * dragRef.current.unitsPerPxX;
    const dySvg = rawDy * dragRef.current.unitsPerPxY;
    setVb({
      ...dragRef.current.origVb,
      x: dragRef.current.origVb.x - dxSvg,
      y: dragRef.current.origVb.y - dySvg,
    });
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const wasTap =
      e.type === 'pointerup' &&
      dragRef.current.active &&
      dragRef.current.pointerId === e.pointerId &&
      dragRef.current.movedPx < 6;
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    if (dragRef.current.pointerId === e.pointerId) {
      dragRef.current.active = false;
      setIsDragging(false);
    }
    if (wasTap && onSelectNode) {
      const hitEl = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-card-id],[data-chapter-id]');
      if (hitEl) {
        const cardId = hitEl.getAttribute('data-card-id') || undefined;
        const chapterId = hitEl.getAttribute('data-chapter-id') || undefined;
        const label = hitEl.getAttribute('data-node-label') || hitEl.textContent?.trim() || '知识点';
        if (cardId || chapterId) {
          setIsFullscreen(false);
          onSelectNode({ cardId, chapterId, label });
        }
      }
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (scale > 1.35) {
      resetView();
    } else {
      zoomAtPoint(2.5, e.clientX, e.clientY);
    }
  };

  const floatingToolbar = (
    <div
      className="mm-floating-toolbar"
      role="toolbar"
      aria-label="思维导图矢量缩放与画布控制"
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <div className="mm-toolbar__group">
        <button
          type="button"
          className="icon-btn icon-btn--sm"
          onClick={() => zoomAtPoint(scale / 1.25)}
          aria-label="缩小导图"
          title="缩小"
        >
          <ZoomOut size={15} aria-hidden="true" />
        </button>

        <input
          type="range"
          className="mm-slider"
          min={60}
          max={800}
          step={10}
          value={Math.round(scale * 100)}
          aria-label="无损矢量缩放比例滑块"
          onChange={(e) => zoomAtPoint(Number(e.target.value) / 100)}
        />

        <span className="mm-zoom-readout num">{Math.round(scale * 100)}%</span>

        <button
          type="button"
          className="icon-btn icon-btn--sm"
          onClick={() => zoomAtPoint(scale * 1.25)}
          aria-label="放大导图"
          title="放大"
        >
          <ZoomIn size={15} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="btn btn--ghost btn--xs"
          onClick={resetView}
          title="重置为 100% 完整视图"
        >
          <RotateCcw size={13} aria-hidden="true" />
          <span>复位</span>
        </button>
      </div>

      <span className="mm-toolbar__divider" aria-hidden="true" />

      <div className="mm-toolbar__group">
        {!isFullscreen && (
          <button
            type="button"
            className={wheelZoomEnabled ? 'chip chip--active chip--sm' : 'chip chip--sm'}
            aria-pressed={wheelZoomEnabled}
            onClick={() => setWheelZoomEnabled((v) => !v)}
            title="开启后鼠标在导图区域滚轮即可实时矢量重绘放大；关闭则恢复滚动网页（Ctrl+滚轮仍可缩放）"
          >
            <MousePointerClick size={13} aria-hidden="true" />
            <span>{wheelZoomEnabled ? '滚轮缩放：开' : '滚轮缩放：关'}</span>
          </button>
        )}

        <button
          type="button"
          className="btn btn--primary btn--xs"
          onClick={() => setIsFullscreen((v) => !v)}
        >
          {isFullscreen ? (
            <>
              <Minimize2 size={13} aria-hidden="true" />
              <span>退出全屏</span>
            </>
          ) : (
            <>
              <Maximize2 size={13} aria-hidden="true" />
              <span>全屏</span>
            </>
          )}
        </button>

        <a
          className="icon-btn icon-btn--sm"
          href={src}
          download={downloadName}
          aria-label="下载矢量 SVG 文件"
          title="下载矢量 SVG"
        >
          <Download size={15} aria-hidden="true" />
        </a>
      </div>
    </div>
  );

  const canvas = (
    <div
      ref={stageRef}
      className={`mm-canvas ${isDragging ? 'mm-canvas--dragging' : ''} ${isFullscreen ? 'mm-canvas--fullscreen' : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      onDoubleClick={handleDoubleClick}
      role="application"
      aria-label={`${title} 原生矢量画布：支持无限清晰滚轮缩放、拖拽平移与双击放大`}
    >
      {!isFullscreen && floatingToolbar}

      {loadError ? (
        <div className="state-panel state-panel--error">矢量导图加载失败：{loadError}</div>
      ) : !svgData ? (
        <div className="mm-loading-skeleton" role="status" aria-busy="true">
          <div className="skeleton-line" style={{ width: '40%' }} />
          <div className="skeleton-line" style={{ width: '68%' }} />
        </div>
      ) : (
        <svg
          ref={svgRef}
          className="mm-inline-svg"
          xmlns="http://www.w3.org/2000/svg"
          viewBox={`${vb.x.toFixed(2)} ${vb.y.toFixed(2)} ${vb.w.toFixed(2)} ${vb.h.toFixed(2)}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={alt}
        >
          <SvgArtworkLayer inner={svgData.inner} />
        </svg>
      )}

      <div className="mm-hud-hint" aria-hidden="true">
        <Hand size={12} />
        <span>
          {wheelZoomEnabled || isFullscreen
            ? '原生 SVG 矢量渲染（60%–800% 无损清晰）· 点击节点直达考点卡 · 滚轮缩放 · 拖拽平移'
            : '原生 SVG 矢量渲染 · 点击节点直达考点卡 · 拖拽平移 · Ctrl+滚轮缩放'}
        </span>
      </div>
    </div>
  );

  if (isFullscreen) {
    return (
      <div className="mm-fullscreen-overlay" role="dialog" aria-modal="true" aria-label={`全屏查看：${title}`}>
        <div className="mm-fullscreen-header">
          <div className="mm-fullscreen-title-group">
            <strong className="mm-fullscreen-title">{title}</strong>
            {subtitle && <span className="mm-fullscreen-sub">{subtitle}</span>}
          </div>
          {floatingToolbar}
        </div>
        {canvas}
      </div>
    );
  }

  return <div className="mm-shell">{canvas}</div>;
}
