import { Suspense, lazy } from 'react';
import type { DiagramType } from '../types';
import { LAB_META_BY_ID } from './labs/labCatalog';

interface DiagramRendererProps {
  type?: DiagramType;
  onJumpToExam?: (problemId: string) => void;
  [key: string]: unknown;
}

const LazyZpyPart1 = lazy(() =>
  import('./labs/ZpyLabsPart1').then((mod) => ({
    default: function ZpyPart1Switch({
      labId,
      onJumpToExam,
    }: {
      labId: string;
      onJumpToExam?: (problemId: string) => void;
    }) {
      const Comp = mod.ZPY_LABS_PART1[labId];
      return Comp ? <Comp onJumpToExam={onJumpToExam} /> : null;
    },
  })),
);

const LazyZpyPart2 = lazy(() =>
  import('./labs/ZpyLabsPart2').then((mod) => ({
    default: function ZpyPart2Switch({
      labId,
      onJumpToExam,
    }: {
      labId: string;
      onJumpToExam?: (problemId: string) => void;
    }) {
      const Comp = mod.ZPY_LABS_PART2[labId];
      return Comp ? <Comp onJumpToExam={onJumpToExam} /> : null;
    },
  })),
);

export function DiagramRenderer({ type, onJumpToExam }: DiagramRendererProps) {
  if (!type) return null;
  const meta = LAB_META_BY_ID[type];
  if (!meta) return null;

  return (
    <Suspense
      fallback={
        <div className="lab-card" role="status">
          <div className="symbolic-box__loading">
            正在按需加载交互实验台「{meta.title}」…
          </div>
        </div>
      }
    >
      {meta.part === 1 ? (
        <LazyZpyPart1 labId={meta.id} onJumpToExam={onJumpToExam} />
      ) : (
        <LazyZpyPart2 labId={meta.id} onJumpToExam={onJumpToExam} />
      )}
    </Suspense>
  );
}

export const InteractiveDiagram = DiagramRenderer;
