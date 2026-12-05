import { useEffect, useRef, useState } from 'react';
import type { PdfClipSlice } from '../types';
import { loadPdfDoc } from './PdfSlideCanvas';

interface SingleSliceCanvasProps {
  pdfUrl: string;
  slice: PdfClipSlice;
  zoom: number;
  isFirst: boolean;
}

function SingleSliceCanvas({ pdfUrl, slice, zoom, isFirst }: SingleSliceCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errMsg, setErrMsg] = useState('');
  const [retryNonce, setRetryNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let activeTask: { cancel: () => void; promise: Promise<void> } | null = null;
    setStatus('loading');
    setErrMsg('');

    (async () => {
      try {
        const doc = await loadPdfDoc(pdfUrl);
        if (cancelled) return;
        const safePage = Math.max(1, Math.min(doc.numPages, slice.page));
        const page = await doc.getPage(safePage);
        if (cancelled) return;

        const canvas = canvasRef.current;
        const host = hostRef.current;
        if (!canvas || !host) return;

        const baseVp = page.getViewport({ scale: 1 });
        const x0 = Math.max(0, Math.min(0.95, slice.x0 ?? 0.04));
        const x1 = Math.max(x0 + 0.1, Math.min(1, slice.x1 ?? 0.96));
        const y0 = Math.max(0, Math.min(0.98, slice.y0));
        const y1 = Math.max(y0 + 0.015, Math.min(1, slice.y1));

        const cropX = x0 * baseVp.width;
        const cropY = y0 * baseVp.height;
        const cropW = (x1 - x0) * baseVp.width;
        const cropH = (y1 - y0) * baseVp.height;

        const availW = Math.max(320, host.clientWidth - 4);
        // Keep textbook print crisp and comfortably proportioned (never overly huge on short crops)
        const baseFit = Math.min(2.05, availW / cropW);
        const cssScale = Math.max(0.65, baseFit * zoom);

        const rawDpr = Math.min(window.devicePixelRatio || 1, 2);
        const maxSide = 4400;
        const estW = cropW * cssScale * rawDpr;
        const estH = cropH * cssScale * rawDpr;
        const capFactor = Math.min(1, maxSide / Math.max(estW, estH, 1));
        const renderScale = cssScale * rawDpr * capFactor;

        const pxW = Math.max(1, Math.ceil(cropW * renderScale));
        const pxH = Math.max(1, Math.ceil(cropH * renderScale));
        canvas.width = pxW;
        canvas.height = pxH;
        canvas.style.width = `${Math.max(1, Math.floor(cropW * cssScale))}px`;
        canvas.style.height = `${Math.max(1, Math.floor(cropH * cssScale))}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, pxW, pxH);

        const viewport = page.getViewport({ scale: renderScale });
        const task = page.render({
          canvasContext: ctx,
          viewport,
          transform: [1, 0, 0, 1, -cropX * renderScale, -cropY * renderScale],
          canvas,
        });
        activeTask = task;
        await task.promise;
        if (!cancelled) {
          setStatus('ready');
        }
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : '原书区域渲染失败';
        if (msg.toLowerCase().includes('cancel')) return;
        if (/Bad (?:begin|end) offset/i.test(msg) && retryNonce === 0) {
          try {
            await loadPdfDoc(pdfUrl, true);
          } catch {
            // fallback triggers retry below
          }
          if (!cancelled) setRetryNonce(1);
          return;
        }
        setErrMsg(msg);
        setStatus('error');
      }
    })();

    return () => {
      cancelled = true;
      if (activeTask) {
        try {
          activeTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [pdfUrl, slice.page, slice.y0, slice.y1, slice.x0, slice.x1, zoom, retryNonce]);

  return (
    <div ref={hostRef} className="pdf-region-slice">
      {!isFirst && (
        <div className="pdf-region-slice__divider num" aria-hidden="true">
          <span>续 · 原书第 {slice.page} 页</span>
        </div>
      )}
      {status === 'loading' && (
        <div className="pdf-region-skeleton" role="status" aria-busy="true">
          <div className="skeleton-line" style={{ width: '58%' }} />
          <div className="skeleton-line" style={{ width: '88%' }} />
          <div className="skeleton-line" style={{ width: '72%' }} />
          <span className="pdf-skeleton__label num">正在高清渲染原书第 {slice.page} 页…</span>
        </div>
      )}
      {status === 'error' && (
        <div className="state-panel state-panel--error" role="alert">
          <p>原书第 {slice.page} 页渲染失败（{errMsg}）。</p>
          <button
            type="button"
            className="btn btn--quiet btn--sm"
            onClick={() => setRetryNonce((n) => n + 1)}
          >
            重试渲染
          </button>
        </div>
      )}
      <canvas
        ref={canvasRef}
        aria-label={`原书第 ${slice.page} 页题面高清切片`}
        className={
          status === 'ready'
            ? 'pdf-region-clip__canvas'
            : 'pdf-region-clip__canvas pdf-region-clip__canvas--loading'
        }
      />
    </div>
  );
}

export function prefetchPdfPage(pdfUrl: string, pageNum: number): void {
  void loadPdfDoc(pdfUrl)
    .then((doc) => doc.getPage(Math.max(1, Math.min(doc.numPages, pageNum))))
    .catch(() => undefined);
}

interface PdfRegionClipProps {
  pdfUrl: string;
  clips: PdfClipSlice[];
  zoom?: number;
  initialMaxSlices?: number;
}

export function PdfRegionClip({
  pdfUrl,
  clips,
  zoom = 1,
  initialMaxSlices = 4,
}: PdfRegionClipProps) {
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setExpanded(false);
  }, [pdfUrl, clips]);

  const visibleSlices = expanded ? clips : clips.slice(0, initialMaxSlices);
  const hiddenCount = Math.max(0, clips.length - visibleSlices.length);

  return (
    <div className={zoom > 1 ? 'pdf-region-clip pdf-region-clip--zoomed' : 'pdf-region-clip'}>
      {visibleSlices.map((sl, idx) => (
        <SingleSliceCanvas
          key={`${pdfUrl}-${sl.page}-${sl.y0}-${sl.y1}-${idx}`}
          pdfUrl={pdfUrl}
          slice={sl}
          zoom={zoom}
          isFirst={idx === 0}
        />
      ))}
      {hiddenCount > 0 && (
        <div className="pdf-region-clip__more">
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => setExpanded(true)}
          >
            展开剩余 {hiddenCount} 页原书内容（共 {clips.length} 页）
          </button>
        </div>
      )}
    </div>
  );
}
