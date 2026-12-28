import { lazy } from 'react';

export const THREE_LAB_IDS: ReadonlySet<string> = new Set([
  'zpy-euler',
  'zpy-mohr',
  'zpy-combined-loading',
  'zpy-torsion-deflection',
  'zpy-buckling',
  'zpy-compound',
]);

export const LazyThreeScene = lazy(() =>
  import('./ThreeZpyScenes').then((mod) => ({
    default: function ThreeSceneDispatcher({ labId }: { labId: string }) {
      const Comp = mod.THREE_SCENES[labId];
      return Comp ? <Comp /> : null;
    },
  })),
);
