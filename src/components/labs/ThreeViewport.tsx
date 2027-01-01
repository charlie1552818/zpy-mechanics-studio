import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, RotateCw } from 'lucide-react';
import type * as ThreeNS from 'three';

export type ThreeModule = typeof ThreeNS;

export interface ThreeSceneHandle {
  /** Called each animation frame with elapsed time (seconds) and delta time (seconds). */
  onFrame?: (elapsed: number, dt: number) => void;
  /** Optional hook to cleanly release extra scene resources on unmount or rebuild. */
  dispose?: () => void;
}

export interface ThreeViewportProps {
  /** Builder called once Three.js is loaded (and whenever rebuildKey changes). */
  buildScene: (
    THREE: ThreeModule,
    scene: ThreeNS.Scene,
    camera: ThreeNS.PerspectiveCamera,
  ) => ThreeSceneHandle | void;
  /** String key triggering in-place scene rebuild without tearing down WebGLRenderer or resetting camera. */
  rebuildKey?: string;
  /** Height in pixels (default 350). */
  height?: number;
  /** Initial camera position [x, y, z]. */
  cameraPos?: [number, number, number];
  /** Initial OrbitControls target [x, y, z]. */
  cameraTarget?: [number, number, number];
  /** Visual backdrop theme: 'space' for luminous physics/quantum/GR, 'paper' for engineering/math surfaces. */
  backdrop?: 'space' | 'paper';
  /** Start with slow gentle orbital camera rotation. */
  defaultAutoRotate?: boolean;
  /** Short badge caption displayed at top-left of 3D viewport. */
  badge?: string;
  /** Accessible description for screen readers. */
  ariaLabel: string;
}

/** Recursively dispose geometries, materials, and textures attached to a Three.js Object3D tree. */
export function disposeObjectTree(root: ThreeNS.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as ThreeNS.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => disposeSingleMaterial(m));
    } else if (mat) {
      disposeSingleMaterial(mat);
    }
  });
}

function disposeSingleMaterial(mat: ThreeNS.Material): void {
  const rec = mat as unknown as Record<string, unknown>;
  for (const key of ['map', 'alphaMap', 'emissiveMap', 'bumpMap', 'normalMap', 'roughnessMap']) {
    const tex = rec[key] as ThreeNS.Texture | undefined;
    if (tex && typeof tex.dispose === 'function') {
      tex.dispose();
    }
  }
  mat.dispose();
}

/** Remove and dispose only user-built scene children while preserving persistent studio lighting. */
function clearUserSceneChildren(scene: ThreeNS.Scene): void {
  const toRemove = scene.children.filter((child) => !child.userData?.__studioLight);
  for (const child of toRemove) {
    scene.remove(child);
    disposeObjectTree(child);
  }
}

/** Creates a crisp high-DPI canvas billboard text sprite for 3D axes & markers. */
export function makeSpriteLabel(
  THREE: ThreeModule,
  text: string,
  color = '#E8EDF5',
  scale = 0.55,
  bgColor?: string,
): ThreeNS.Sprite {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const fontSpec = '700 34px "Inter", "PingFang SC", "Microsoft YaHei", sans-serif';
  let w = 256;
  const h = 96;
  if (ctx) {
    ctx.font = fontSpec;
    const measured = Math.ceil(ctx.measureText(text).width);
    w = Math.max(256, Math.min(640, measured + 68));
  }
  canvas.width = w;
  canvas.height = h;
  if (ctx) {
    ctx.clearRect(0, 0, w, h);
    if (bgColor) {
      ctx.fillStyle = bgColor;
      ctx.beginPath();
      ctx.roundRect(12, 16, w - 24, h - 32, 14);
      ctx.fill();
    }
    ctx.font = fontSpec;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, w / 2, h / 2 + 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale * (w / 106), scale * 0.9, 1);
  return sprite;
}

/** Creates a clean 3D parametric surface BufferGeometry with vertex colors. */
export function buildParametricSurface(
  THREE: ThreeModule,
  uSteps: number,
  vSteps: number,
  evalPoint: (u: number, v: number) => { x: number; y: number; z: number; r: number; g: number; b: number },
): ThreeNS.BufferGeometry {
  const numVerts = (uSteps + 1) * (vSteps + 1);
  const positions = new Float32Array(numVerts * 3);
  const colors = new Float32Array(numVerts * 3);
  const indices: number[] = [];

  let ptr = 0;
  for (let iu = 0; iu <= uSteps; iu++) {
    const u = iu / uSteps;
    for (let iv = 0; iv <= vSteps; iv++) {
      const v = iv / vSteps;
      const p = evalPoint(u, v);
      positions[ptr] = p.x;
      positions[ptr + 1] = p.y;
      positions[ptr + 2] = p.z;
      colors[ptr] = p.r;
      colors[ptr + 1] = p.g;
      colors[ptr + 2] = p.b;
      ptr += 3;
    }
  }

  const stride = vSteps + 1;
  for (let iu = 0; iu < uSteps; iu++) {
    for (let iv = 0; iv < vSteps; iv++) {
      const a = iu * stride + iv;
      const b = (iu + 1) * stride + iv;
      const c = (iu + 1) * stride + (iv + 1);
      const d = iu * stride + (iv + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/** Converts HSL (h in [0, 1], s in [0, 1], l in [0, 1]) into RGB tuple in [0, 1]. */
export function hslToRgb01(h: number, s: number, l: number): [number, number, number] {
  const hue = ((h % 1) + 1) % 1;
  if (s === 0) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [hue2rgb(hue + 1 / 3), hue2rgb(hue), hue2rgb(hue - 1 / 3)];
}

/** Viridis-inspired perceptually uniform color-blind-safe colormap t in [0, 1]. */
export function viridisRgb01(t: number): [number, number, number] {
  const x = Math.max(0, Math.min(1, t));
  const stops: Array<[number, number, number]> = [
    [0.18, 0.24, 0.48],
    [0.15, 0.45, 0.56],
    [0.21, 0.65, 0.49],
    [0.64, 0.78, 0.26],
    [0.95, 0.74, 0.18],
  ];
  const scaled = x * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(scaled));
  const f = scaled - idx;
  const a = stops[idx];
  const b = stops[idx + 1];
  return [
    a[0] + (b[0] - a[0]) * f,
    a[1] + (b[1] - a[1]) * f,
    a[2] + (b[2] - a[2]) * f,
  ];
}

/** Adds clean 3D XYZ axes with arrow tips and sprite labels to a scene. */
export function addCoordinateAxes3D(
  THREE: ThreeModule,
  parent: ThreeNS.Object3D,
  length = 2.6,
  labels: [string, string, string] = ['X', 'Y', 'Z'],
  isDark = true,
): void {
  const axisColors = isDark
    ? [0xef6c57, 0x52c48c, 0x5da9e9]
    : [0xb84a27, 0x2e6f40, 0x265c8f];
  const labelHex = isDark ? ['#FF9A8B', '#7CE6B0', '#8CC8FF'] : ['#9B3628', '#225A34', '#1B4974'];
  const dirs = [
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0, 0, 1),
  ];
  dirs.forEach((dir, i) => {
    const arrow = new THREE.ArrowHelper(dir, new THREE.Vector3(0, 0, 0), length, axisColors[i], 0.18, 0.09);
    parent.add(arrow);
    const sp = makeSpriteLabel(THREE, labels[i], labelHex[i], 0.42);
    sp.position.copy(dir.clone().multiplyScalar(length + 0.28));
    parent.add(sp);
  });
}

interface ViewportRuntime {
  THREE: ThreeModule;
  scene: ThreeNS.Scene;
  camera: ThreeNS.PerspectiveCamera;
  renderer: ThreeNS.WebGLRenderer;
}

export function ThreeViewport({
  buildScene,
  rebuildKey = '',
  height = 350,
  cameraPos = [4.2, 3.1, 4.6],
  cameraTarget = [0, 0, 0],
  backdrop = 'space',
  defaultAutoRotate = true,
  badge = '3D WebGL 实时交互',
  ariaLabel,
}: ThreeViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const buildRef = useRef(buildScene);
  buildRef.current = buildScene;
  const rebuildKeyRef = useRef(rebuildKey);
  rebuildKeyRef.current = rebuildKey;

  const runtimeRef = useRef<ViewportRuntime | null>(null);
  const handleRef = useRef<ThreeSceneHandle | void>(undefined);
  const lastBuiltKeyRef = useRef<string | null>(null);
  const simElapsedRef = useRef<number>(0);

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errMsg, setErrMsg] = useState('');
  const [playing, setPlaying] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [autoRotate, setAutoRotate] = useState<boolean>(defaultAutoRotate);
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;
  const resetViewRef = useRef<() => void>(() => undefined);

  // Effect 1: Initialize persistent WebGLRenderer, Camera, OrbitControls & 3-point studio lighting once
  useEffect(() => {
    const host = mountRef.current;
    if (!host) return;
    let cancelled = false;
    let rafId = 0;
    let isVisible = true;
    let renderer: ThreeNS.WebGLRenderer | null = null;
    let scene: ThreeNS.Scene | null = null;
    let controls: {
      update: () => void;
      dispose: () => void;
      autoRotate: boolean;
      autoRotateSpeed: number;
      enableDamping: boolean;
      dampingFactor: number;
      target: ThreeNS.Vector3;
    } | null = null;
    let resizeObs: ResizeObserver | null = null;
    let interObs: IntersectionObserver | null = null;

    runtimeRef.current = null;
    handleRef.current = undefined;
    lastBuiltKeyRef.current = null;
    simElapsedRef.current = 0;
    setStatus('loading');
    setErrMsg('');

    (async () => {
      try {
        const [THREE, orbitMod] = await Promise.all([
          import('three'),
          import('three/examples/jsm/controls/OrbitControls.js'),
        ]);
        if (cancelled || !mountRef.current) return;

        const w = Math.max(280, host.clientWidth || 640);
        const h = height;

        renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: false,
          preserveDrawingBuffer: true,
          powerPreference: 'high-performance',
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h, false);
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = `${h}px`;
        renderer.domElement.style.display = 'block';
        renderer.domElement.style.cursor = 'grab';

        host.innerHTML = '';
        host.appendChild(renderer.domElement);

        scene = new THREE.Scene();
        const isDark = backdrop === 'space';
        scene.background = new THREE.Color(isDark ? 0x101420 : 0xf6f2e8);

        const camera = new THREE.PerspectiveCamera(42, w / h, 0.08, 120);
        camera.position.set(cameraPos[0], cameraPos[1], cameraPos[2]);

        const OrbitControlsCtor = orbitMod.OrbitControls;
        controls = new OrbitControlsCtor(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.07;
        controls.autoRotate = autoRotateRef.current;
        controls.autoRotateSpeed = 0.9;
        controls.target.set(cameraTarget[0], cameraTarget[1], cameraTarget[2]);
        controls.update();

        resetViewRef.current = () => {
          camera.position.set(cameraPos[0], cameraPos[1], cameraPos[2]);
          controls?.target.set(cameraTarget[0], cameraTarget[1], cameraTarget[2]);
          controls?.update();
        };

        // Persistent 3-point studio lighting preserved across in-place rebuilds
        const hemi = new THREE.HemisphereLight(
          isDark ? 0xc8dcff : 0xffffff,
          isDark ? 0x202638 : 0xd8cfc0,
          isDark ? 0.95 : 1.05,
        );
        hemi.userData.__studioLight = true;
        scene.add(hemi);

        const keyLight = new THREE.DirectionalLight(0xffffff, isDark ? 1.35 : 1.1);
        keyLight.position.set(6, 9, 7);
        keyLight.userData.__studioLight = true;
        scene.add(keyLight);

        const rimLight = new THREE.DirectionalLight(isDark ? 0x6ea8fe : 0xd9a05b, 0.6);
        rimLight.position.set(-7, -4, -6);
        rimLight.userData.__studioLight = true;
        scene.add(rimLight);

        runtimeRef.current = { THREE, scene, camera, renderer };
        handleRef.current = buildRef.current(THREE, scene, camera);
        lastBuiltKeyRef.current = rebuildKeyRef.current;

        setStatus('ready');

        resizeObs = new ResizeObserver((entries) => {
          const rect = entries[0]?.contentRect;
          if (!rect || !renderer || rect.width < 40) return;
          const nw = Math.round(rect.width);
          camera.aspect = nw / h;
          camera.updateProjectionMatrix();
          renderer.setSize(nw, h, false);
        });
        resizeObs.observe(host);

        if (typeof IntersectionObserver !== 'undefined') {
          interObs = new IntersectionObserver(
            (entries) => {
              isVisible = Boolean(entries[0]?.isIntersecting);
            },
            { threshold: 0.02 },
          );
          interObs.observe(host);
        }

        let lastTs = performance.now();

        const tick = (now: number) => {
          if (cancelled) return;
          rafId = window.requestAnimationFrame(tick);
          if (!isVisible || !renderer || !scene) return;
          const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
          lastTs = now;
          if (playingRef.current) {
            simElapsedRef.current += dt;
            handleRef.current?.onFrame?.(simElapsedRef.current, dt);
          }
          if (controls) {
            controls.autoRotate = autoRotateRef.current && playingRef.current;
            controls.update();
          }
          renderer.render(scene, camera);
        };
        rafId = window.requestAnimationFrame(tick);
      } catch (err) {
        if (cancelled) return;
        setErrMsg(err instanceof Error ? err.message : 'WebGL 初始化失败');
        setStatus('error');
      }
    })();

    return () => {
      cancelled = true;
      runtimeRef.current = null;
      lastBuiltKeyRef.current = null;
      if (rafId) window.cancelAnimationFrame(rafId);
      resizeObs?.disconnect();
      interObs?.disconnect();
      if (handleRef.current && typeof handleRef.current.dispose === 'function') {
        handleRef.current.dispose();
      }
      handleRef.current = undefined;
      if (scene) {
        disposeObjectTree(scene);
      }
      controls?.dispose();
      if (renderer) {
        renderer.dispose();
        renderer.domElement.remove();
      }
    };
  }, [height, backdrop, cameraPos[0], cameraPos[1], cameraPos[2], cameraTarget[0], cameraTarget[1], cameraTarget[2]]);

  // Effect 2: In-place geometry/material rebuild on slider or mode updates (zero flicker, camera preserved)
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;
    if (lastBuiltKeyRef.current === rebuildKey) return;

    if (handleRef.current && typeof handleRef.current.dispose === 'function') {
      handleRef.current.dispose();
    }
    clearUserSceneChildren(rt.scene);
    handleRef.current = buildRef.current(rt.THREE, rt.scene, rt.camera);
    lastBuiltKeyRef.current = rebuildKey;
    rt.renderer.render(rt.scene, rt.camera);
  }, [rebuildKey]);

  return (
    <div
      className={backdrop === 'space' ? 'three-vp three-vp--space' : 'three-vp three-vp--paper'}
      role="img"
      aria-label={ariaLabel}
    >
      <div className="three-vp__bar">
        <span className="three-vp__badge">{badge}</span>
        <div className="three-vp__actions">
          <button
            type="button"
            className="three-vp__btn"
            onClick={() => setPlaying((p) => !p)}
            title={playing ? '暂停 3D 实时演化' : '继续 3D 实时演化'}
          >
            {playing ? <Pause size={12} aria-hidden="true" /> : <Play size={12} aria-hidden="true" />}
            <span>{playing ? '暂停' : '播放'}</span>
          </button>
          <button
            type="button"
            className={autoRotate ? 'three-vp__btn three-vp__btn--on' : 'three-vp__btn'}
            onClick={() => setAutoRotate((r) => !r)}
            title="切换 3D 镜头自动缓慢环绕"
          >
            <RotateCw size={12} aria-hidden="true" />
            <span>环绕</span>
          </button>
          <button
            type="button"
            className="three-vp__btn"
            onClick={() => resetViewRef.current()}
            title="重置 3D 视角"
          >
            <RotateCcw size={12} aria-hidden="true" />
            <span>重置视角</span>
          </button>
        </div>
      </div>

      <div className="three-vp__canvas" style={{ height: `${height}px` }}>
        <div ref={mountRef} className="three-vp__mount" style={{ width: '100%', height: `${height}px` }} />
        {status === 'loading' && (
          <div className="three-vp__overlay three-vp__loading">正在按需载入本地 Three.js 3D WebGL 场景…</div>
        )}
        {status === 'error' && (
          <div className="three-vp__overlay three-vp__error">当前设备不支持 WebGL 3D 渲染：{errMsg}</div>
        )}
      </div>

      <div className="three-vp__hint">左键拖拽 360° 旋转 · 滚轮缩放 · 右键平移视角</div>
    </div>
  );
}
