import { useCallback, useEffect, useRef, useState } from 'react';
import type { ComponentType } from 'react';
import type * as ThreeNS from 'three';
import {
  ThreeViewport,
  addCoordinateAxes3D,
  makeSpriteLabel,
} from './ThreeViewport';
import type { ThreeModule } from './ThreeViewport';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function fmt(v: number, digits = 2): string {
  if (!Number.isFinite(v)) return '∞';
  return (Math.abs(v) < 1e-9 ? 0 : v).toFixed(digits);
}

const DEG2RAD = Math.PI / 180;

/* ============================================================================
 * 1. zpy-euler — 3D Concentric Euler Gimbal Rings, Rotor & Gimbal Lock
 * ========================================================================== */
function EulerGimbal3DScene() {
  const [psiDeg, setPsiDeg] = useState(38);
  const [thetaDeg, setThetaDeg] = useState(32);
  const [phiDeg, setPhiDeg] = useState(45);
  const [liveMotion, setLiveMotion] = useState(true);

  const paramsRef = useRef({ psiDeg, thetaDeg, phiDeg, liveMotion });
  paramsRef.current = { psiDeg, thetaDeg, phiDeg, liveMotion };
  const syncRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    syncRef.current?.();
  }, [psiDeg, thetaDeg, phiDeg, liveMotion]);

  const isLocked = thetaDeg <= 6;
  const sinTheta = Math.sin(thetaDeg * DEG2RAD);

  const buildScene = useCallback((THREE: ThreeModule, scene: ThreeNS.Scene) => {
    // Subtle inertial XYZ frame mapped right-handedly: X -> +X, Y -> -Z, Z -> +Y
    addCoordinateAxes3D(THREE, scene, 2.75, ['X', 'Z 进动轴', 'Y'], true);

    // Fixed pedestal & outer yoke holding vertical Z-axis pivots
    const standGroup = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x2d3748,
      roughness: 0.42,
      metalness: 0.78,
    });
    const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.65, 0.22, 48), steelMat);
    baseDisc.position.set(0, -2.52, 0);
    standGroup.add(baseDisc);

    const baseRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.55, 0.04, 12, 64),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.3, metalness: 0.85 }),
    );
    baseRim.rotation.x = Math.PI / 2;
    baseRim.position.set(0, -2.42, 0);
    standGroup.add(baseRim);

    const postBottom = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.44, 24), steelMat);
    postBottom.position.set(0, -2.26, 0);
    standGroup.add(postBottom);

    // Half-arch C-frame yoke rising behind the outer gimbal to hold top pivot
    const yokeCurvePts: ThreeNS.Vector3[] = [];
    for (let i = 0; i <= 40; i++) {
      const a = -Math.PI / 2 + (i / 40) * Math.PI;
      yokeCurvePts.push(new THREE.Vector3(0, 2.38 * Math.sin(a), -2.46 * Math.cos(a)));
    }
    const yokeGeo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(yokeCurvePts),
      44,
      0.068,
      14,
      false,
    );
    standGroup.add(new THREE.Mesh(yokeGeo, steelMat));

    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.24, 24), steelMat);
    topCap.position.set(0, 2.32, 0);
    standGroup.add(topCap);
    scene.add(standGroup);

    // === True nested Group hierarchy: precessionGroup (psi) -> nutationGroup (theta) -> spinGroup (phi) ===
    const precessionGroup = new THREE.Group();
    scene.add(precessionGroup);

    const outerRingMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      roughness: 0.28,
      metalness: 0.65,
      emissive: 0x0f2d5e,
      emissiveIntensity: 0.4,
    });
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.064, 20, 84), outerRingMat);
    precessionGroup.add(outerRing);

    // Gimbal lock crimson warning halo around outer ring
    const lockHaloMat = new THREE.MeshBasicMaterial({
      color: 0xff4d4f,
      transparent: true,
      opacity: 0.0,
    });
    const lockHalo = new THREE.Mesh(new THREE.TorusGeometry(2.22, 0.032, 12, 84), lockHaloMat);
    precessionGroup.add(lockHalo);

    const pinMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.25,
      metalness: 0.9,
    });
    // Vertical precession axle pins
    for (const sy of [-1, 1]) {
      const vPin = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.28, 16), pinMat);
      vPin.position.set(0, sy * 2.16, 0);
      precessionGroup.add(vPin);
    }
    // Horizontal node-line trunnions connecting outer ring (2.05) to middle ring (1.58)
    for (const sx of [-1, 1]) {
      const hPin = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.48, 16), pinMat);
      hPin.rotation.z = Math.PI / 2;
      hPin.position.set(sx * 1.815, 0, 0);
      precessionGroup.add(hPin);
    }

    // Middle theta-gimbal Group (child of precessionGroup, rotates about local X line of nodes)
    const nutationGroup = new THREE.Group();
    precessionGroup.add(nutationGroup);

    const middleRingMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.28,
      metalness: 0.72,
      emissive: 0x452605,
      emissiveIntensity: 0.35,
    });
    const middleRing = new THREE.Mesh(new THREE.TorusGeometry(1.58, 0.056, 18, 76), middleRingMat);
    nutationGroup.add(middleRing);

    // Rotor spin shaft along local Y (body symmetry axis e_3)
    const axleMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.22,
      metalness: 0.88,
      emissive: 0x1e293b,
      emissiveIntensity: 0.2,
    });
    const rotorAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 3.16, 20), axleMat);
    nutationGroup.add(rotorAxle);

    // Inner phi-rotor Group (child of nutationGroup, rotates about local Y = e_3)
    const spinGroup = new THREE.Group();
    nutationGroup.add(spinGroup);

    const rotorDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.06, 1.06, 0.2, 48),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.35,
        metalness: 0.78,
      }),
    );
    spinGroup.add(rotorDisc);

    const rotorRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.06, 0.072, 16, 64),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.26,
        metalness: 0.82,
        emissive: 0x0c4a6e,
        emissiveIntensity: 0.35,
      }),
    );
    rotorRim.rotation.x = Math.PI / 2;
    spinGroup.add(rotorRim);

    const rotorHub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.36, 24),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.85 }),
    );
    spinGroup.add(rotorHub);

    // 6 high-contrast radial spoke stripes on top & bottom of rotor disc so spin angle phi is unmistakable
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const isIndexSpoke = i === 0;
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.23, isIndexSpoke ? 0.11 : 0.055),
        new THREE.MeshStandardMaterial({
          color: isIndexSpoke ? 0xff5a5f : i % 2 === 0 ? 0xe2e8f0 : 0x64748b,
          emissive: isIndexSpoke ? 0x991b1b : 0x000000,
          emissiveIntensity: isIndexSpoke ? 0.55 : 0,
          roughness: 0.3,
          metalness: 0.5,
        }),
      );
      spoke.position.set(0.46 * Math.cos(ang), 0, 0.46 * Math.sin(ang));
      spoke.rotation.y = -ang;
      spinGroup.add(spoke);
    }

    // Angular velocity component arrows & total omega arrow in world space
    const origin = new THREE.Vector3(0, 0, 0);
    const arrowPsi = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), origin, 2.55, 0x60a5fa, 0.22, 0.11);
    const arrowNode = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), origin, 2.45, 0xfbbf24, 0.22, 0.11);
    const arrowSpin = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), origin, 2.65, 0x34d399, 0.24, 0.11);
    const arrowOmega = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), origin, 2.9, 0xff6b6b, 0.26, 0.13);
    scene.add(arrowPsi, arrowNode, arrowSpin, arrowOmega);

    const lblPsi = makeSpriteLabel(THREE, 'ψ̇ k', '#93C5FD', 0.42);
    const lblNode = makeSpriteLabel(THREE, 'θ̇ e_N 节线', '#FDE68A', 0.4);
    const lblSpin = makeSpriteLabel(THREE, 'φ̇ e_3', '#6EE7B7', 0.42);
    const lblOmega = makeSpriteLabel(THREE, 'ω 合角速度', '#FCA5A5', 0.44);
    scene.add(lblPsi, lblNode, lblSpin, lblOmega);

    let animPsi = paramsRef.current.psiDeg * DEG2RAD;
    let animPhi = paramsRef.current.phiDeg * DEG2RAD;

    const applyAngles = (psiRad: number, thetaRad: number, phiRad: number, pulse: number) => {
      precessionGroup.rotation.y = psiRad;
      nutationGroup.rotation.x = thetaRad;
      spinGroup.rotation.y = phiRad;

      const lockFactor = clamp((8 - (thetaRad / DEG2RAD)) / 8, 0, 1);
      if (lockFactor > 0.01) {
        outerRingMat.color.setHex(0xff4d4f);
        outerRingMat.emissive.setHex(0xb91c1c);
        outerRingMat.emissiveIntensity = 0.45 + 0.5 * lockFactor + 0.2 * pulse;
        axleMat.color.setHex(0xff7875);
        axleMat.emissive.setHex(0x991b1b);
        axleMat.emissiveIntensity = 0.55 * lockFactor;
        lockHaloMat.opacity = (0.45 + 0.35 * pulse) * lockFactor;
      } else {
        outerRingMat.color.setHex(0x3b82f6);
        outerRingMat.emissive.setHex(0x0f2d5e);
        outerRingMat.emissiveIntensity = 0.4;
        axleMat.color.setHex(0xe2e8f0);
        axleMat.emissive.setHex(0x1e293b);
        axleMat.emissiveIntensity = 0.2;
        lockHaloMat.opacity = 0;
      }

      // Compute exact right-handed unit vectors in Three.js world space
      const kVec = new THREE.Vector3(0, 1, 0);
      const eN = new THREE.Vector3(Math.cos(psiRad), 0, -Math.sin(psiRad)).normalize();
      const e3 = new THREE.Vector3(
        Math.sin(psiRad) * Math.sin(thetaRad),
        Math.cos(thetaRad),
        Math.cos(psiRad) * Math.sin(thetaRad),
      ).normalize();

      const wPsi = 0.9;
      const wTheta = 0.48;
      const wPhi = 1.55;
      const omegaVec = new THREE.Vector3()
        .addScaledVector(kVec, wPsi)
        .addScaledVector(eN, wTheta)
        .addScaledVector(e3, wPhi);
      const omegaDir = omegaVec.clone().normalize();

      arrowPsi.setDirection(kVec);
      arrowPsi.setLength(2.45, 0.22, 0.11);
      lblPsi.position.set(0.35, 2.7, 0);

      arrowNode.setDirection(eN);
      arrowNode.setLength(2.38, 0.2, 0.1);
      lblNode.position.copy(eN).multiplyScalar(2.74);

      arrowSpin.setDirection(e3);
      arrowSpin.setLength(2.58, 0.22, 0.11);
      arrowSpin.setColor(lockFactor > 0.25 ? 0xff6b6b : 0x34d399);
      lblSpin.position.copy(e3).multiplyScalar(2.92).add(new THREE.Vector3(0.25, 0.08, 0));

      arrowOmega.setDirection(omegaDir);
      arrowOmega.setLength(2.85, 0.25, 0.12);
      lblOmega.position.copy(omegaDir).multiplyScalar(3.18);
    };

    syncRef.current = () => {
      const p = paramsRef.current;
      if (!p.liveMotion) {
        animPsi = p.psiDeg * DEG2RAD;
        animPhi = p.phiDeg * DEG2RAD;
      }
      applyAngles(animPsi, p.thetaDeg * DEG2RAD, animPhi, 0.5);
    };
    syncRef.current();

    return {
      onFrame: (elapsed: number, dt: number) => {
        const p = paramsRef.current;
        if (p.liveMotion) {
          animPsi += 0.68 * dt;
          animPhi += 3.1 * dt;
        } else {
          animPsi = p.psiDeg * DEG2RAD;
          animPhi = p.phiDeg * DEG2RAD;
        }
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 6.0);
        applyAngles(animPsi, p.thetaDeg * DEG2RAD, animPhi, pulse);
      },
      dispose: () => {
        syncRef.current = null;
      },
    };
  }, []);

  return (
    <div className="three-lab-block">
      <ThreeViewport
        buildScene={buildScene}
        rebuildKey="zpy-euler-v1"
        height={365}
        cameraPos={[4.6, 3.1, 5.1]}
        backdrop="space"
        defaultAutoRotate={false}
        badge={
          isLocked
            ? `3D 欧拉万向节 · 奇异锁死警示 · θ = ${thetaDeg}° · sinθ = ${fmt(sinTheta, 3)}`
            : `3D 欧拉三环万向节 · θ = ${thetaDeg}° · sinθ = ${fmt(sinTheta, 2)}`
        }
        ariaLabel="三维同心欧拉万向节环与高速自转陀螺转子交互模型"
      />
      <div className="three-lab-controls">
        <div className="three-pill-row">
          <button
            type="button"
            className={liveMotion ? 'three-pill three-pill--active' : 'three-pill'}
            onClick={() => setLiveMotion(true)}
          >
            自由进动实时演化
          </button>
          <button
            type="button"
            className={!liveMotion ? 'three-pill three-pill--active' : 'three-pill'}
            onClick={() => setLiveMotion(false)}
          >
            手动精确调角
          </button>
          <button
            type="button"
            className={isLocked ? 'three-pill three-pill--active' : 'three-pill'}
            onClick={() => setThetaDeg(0)}
          >
            直击万向节锁 θ = 0°
          </button>
          <button
            type="button"
            className="three-pill"
            onClick={() => {
              setPsiDeg(38);
              setThetaDeg(32);
              setPhiDeg(45);
              setLiveMotion(true);
            }}
          >
            恢复典型章动姿态
          </button>
        </div>

        <label className="three-slider">
          <span>
            进动角 ψ = <strong>{psiDeg}°</strong>
          </span>
          <input
            type="range"
            min={0}
            max={360}
            step={1}
            value={psiDeg}
            onChange={(e) => {
              setLiveMotion(false);
              setPsiDeg(parseInt(e.target.value, 10));
            }}
          />
        </label>
        <label className="three-slider">
          <span>
            章动角 θ = <strong>{thetaDeg}°</strong>
          </span>
          <input
            type="range"
            min={0}
            max={90}
            step={1}
            value={thetaDeg}
            onChange={(e) => setThetaDeg(parseInt(e.target.value, 10))}
          />
        </label>
        <label className="three-slider">
          <span>
            自转角 φ = <strong>{phiDeg}°</strong>
          </span>
          <input
            type="range"
            min={0}
            max={360}
            step={1}
            value={phiDeg}
            onChange={(e) => {
              setLiveMotion(false);
              setPhiDeg(parseInt(e.target.value, 10));
            }}
          />
        </label>

        <span className="three-metric num">
          {isLocked
            ? '万向节锁状态：外环轴 k 与自转轴 e_3 共线，旋转自由度退化'
            : `雅可比行列式因子 sinθ = ${fmt(sinTheta, 3)} · 三轴线性独立`}
        </span>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. zpy-mohr — 3D Principal Stress Space: von Mises Cylinder & Tresca Prism
 * ========================================================================== */
function MohrYield3DScene() {
  const [s1, setS1] = useState(0.56);
  const [s2, setS2] = useState(0.0);
  const [s3, setS3] = useState(-0.5);
  const [showPiPlane, setShowPiPlane] = useState(true);

  const paramsRef = useRef({ s1, s2, s3, showPiPlane });
  paramsRef.current = { s1, s2, s3, showPiPlane };
  const syncRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    syncRef.current?.();
  }, [s1, s2, s3, showPiPlane]);

  const sigmaTresca = Math.max(Math.abs(s1 - s2), Math.abs(s2 - s3), Math.abs(s3 - s1));
  const sigmaVM = Math.sqrt(0.5 * ((s1 - s2) ** 2 + (s2 - s3) ** 2 + (s3 - s1) ** 2));
  const sigmaMean = (s1 + s2 + s3) / 3;

  const statusText =
    sigmaVM > 1.0
      ? 'Tresca 与 von Mises 均达屈服'
      : sigmaTresca > 1.0
        ? 'Tresca 已屈服 · 处于 von Mises 弹性区'
        : '处于双理论安全弹性区';

  const buildScene = useCallback((THREE: ThreeModule, scene: ThreeNS.Scene) => {
    const SCALE = 1.65;
    const R_VM = Math.sqrt(2 / 3) * SCALE;
    const CYL_H = 5.2;

    // Principal stress axes sigma_1, sigma_2, sigma_3
    addCoordinateAxes3D(THREE, scene, 2.7, ['σ₁', 'σ₂', 'σ₃'], true);

    // Orthonormal basis along hydrostatic axis (1,1,1)/sqrt(3)
    const eh = new THREE.Vector3(1, 1, 1).normalize();
    const u1 = new THREE.Vector3(2, -1, -1).normalize();
    const u2 = new THREE.Vector3(0, 1, -1).normalize();
    const qHydro = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), eh);

    // Hydrostatic axis rod sigma_1 = sigma_2 = sigma_3
    const hydroPts = [eh.clone().multiplyScalar(-2.9), eh.clone().multiplyScalar(2.9)];
    const hydroLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(hydroPts),
      new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.78 }),
    );
    scene.add(hydroLine);
    const hydroLbl = makeSpriteLabel(THREE, '静水压轴 σ₁=σ₂=σ₃', '#BAE6FD', 0.42);
    hydroLbl.position.copy(eh).multiplyScalar(3.15);
    scene.add(hydroLbl);

    // Translucent glowing von Mises Circular Cylinder
    const vmCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(R_VM, R_VM, CYL_H, 64, 1, true),
      new THREE.MeshPhongMaterial({
        color: 0x38bdf8,
        emissive: 0x0c4a6e,
        emissiveIntensity: 0.42,
        transparent: true,
        opacity: 0.21,
        side: THREE.DoubleSide,
        shininess: 90,
        depthWrite: false,
      }),
    );
    vmCyl.quaternion.copy(qHydro);
    scene.add(vmCyl);

    // Meridian ribs & end rings for von Mises cylinder
    const vmWirePts: ThreeNS.Vector3[] = [];
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const radial = new THREE.Vector3()
        .addScaledVector(u1, R_VM * Math.cos(ang))
        .addScaledVector(u2, R_VM * Math.sin(ang));
      vmWirePts.push(radial.clone().addScaledVector(eh, -CYL_H * 0.5));
      vmWirePts.push(radial.clone().addScaledVector(eh, CYL_H * 0.5));
    }
    scene.add(
      new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(vmWirePts),
        new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.24 }),
      ),
    );
    for (const hPos of [-CYL_H * 0.5, CYL_H * 0.5]) {
      const ringPts: ThreeNS.Vector3[] = [];
      for (let i = 0; i <= 72; i++) {
        const ang = (i / 72) * Math.PI * 2;
        ringPts.push(
          new THREE.Vector3()
            .addScaledVector(eh, hPos)
            .addScaledVector(u1, R_VM * Math.cos(ang))
            .addScaledVector(u2, R_VM * Math.sin(ang)),
        );
      }
      scene.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(ringPts),
          new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.5 }),
        ),
      );
    }

    // Inscribed Golden Tresca Hexagonal Prism (exact 6 corners at k * 60 deg in u1-u2 plane)
    const hexDirs = Array.from({ length: 6 }, (_, k) => {
      const ang = (k * Math.PI) / 3;
      return new THREE.Vector3()
        .addScaledVector(u1, R_VM * Math.cos(ang))
        .addScaledVector(u2, R_VM * Math.sin(ang));
    });

    const trescaEdgePts: ThreeNS.Vector3[] = [];
    for (let k = 0; k < 6; k++) {
      const a = hexDirs[k];
      const b = hexDirs[(k + 1) % 6];
      // Longitudinal golden ridge
      trescaEdgePts.push(a.clone().addScaledVector(eh, -CYL_H * 0.5));
      trescaEdgePts.push(a.clone().addScaledVector(eh, CYL_H * 0.5));
      // Hexagonal cross-section loops at -H/2, -H/4, +H/4, +H/2
      for (const hPos of [-CYL_H * 0.5, -CYL_H * 0.25, CYL_H * 0.25, CYL_H * 0.5]) {
        trescaEdgePts.push(a.clone().addScaledVector(eh, hPos));
        trescaEdgePts.push(b.clone().addScaledVector(eh, hPos));
      }
    }
    scene.add(
      new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(trescaEdgePts),
        new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.85 }),
      ),
    );

    // Subtle translucent Tresca faces built directly from exact hexagonal vertices
    const prismVerts: number[] = [];
    const prismIndices: number[] = [];
    for (let k = 0; k < 6; k++) {
      const pBot = hexDirs[k].clone().addScaledVector(eh, -CYL_H * 0.5);
      const pTop = hexDirs[k].clone().addScaledVector(eh, CYL_H * 0.5);
      prismVerts.push(pBot.x, pBot.y, pBot.z, pTop.x, pTop.y, pTop.z);
      const i0 = k * 2;
      const i1 = ((k + 1) % 6) * 2;
      prismIndices.push(i0, i1, i0 + 1, i1, i1 + 1, i0 + 1);
    }
    const prismGeo = new THREE.BufferGeometry();
    prismGeo.setAttribute('position', new THREE.Float32BufferAttribute(prismVerts, 3));
    prismGeo.setIndex(prismIndices);
    prismGeo.computeVertexNormals();
    scene.add(
      new THREE.Mesh(
        prismGeo,
        new THREE.MeshPhongMaterial({
          color: 0xf59e0b,
          transparent: true,
          opacity: 0.08,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      ),
    );

    // Highlightable pi-plane (sigma_1 + sigma_2 + sigma_3 = 0) group
    const piPlaneGroup = new THREE.Group();
    const piDisc = new THREE.Mesh(
      new THREE.CircleGeometry(R_VM * 1.42, 64),
      new THREE.MeshBasicMaterial({
        color: 0x1e293b,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const qPi = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), eh);
    piDisc.quaternion.copy(qPi);
    piPlaneGroup.add(piDisc);

    // Crisp luminous TubeGeometry circle (von Mises on pi-plane) & hexagon (Tresca on pi-plane)
    const vmPiPts: ThreeNS.Vector3[] = [];
    for (let i = 0; i <= 72; i++) {
      const ang = (i / 72) * Math.PI * 2;
      vmPiPts.push(
        new THREE.Vector3()
          .addScaledVector(u1, R_VM * Math.cos(ang))
          .addScaledVector(u2, R_VM * Math.sin(ang)),
      );
    }
    const vmPiTube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(vmPiPts, true), 80, 0.024, 10, true),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    piPlaneGroup.add(vmPiTube);

    for (let k = 0; k < 6; k++) {
      const segCurve = new THREE.LineCurve3(hexDirs[k], hexDirs[(k + 1) % 6]);
      const segTube = new THREE.Mesh(
        new THREE.TubeGeometry(segCurve, 4, 0.025, 8, false),
        new THREE.MeshBasicMaterial({ color: 0xfcd34d }),
      );
      piPlaneGroup.add(segTube);
    }

    // 3 projected axes inside pi-plane at 0, 120, 240 deg
    const piAxisPts: ThreeNS.Vector3[] = [];
    for (let k = 0; k < 3; k++) {
      const ang = (k * 2 * Math.PI) / 3;
      const dir = new THREE.Vector3()
        .addScaledVector(u1, Math.cos(ang))
        .addScaledVector(u2, Math.sin(ang));
      piAxisPts.push(dir.clone().multiplyScalar(-R_VM * 1.25));
      piAxisPts.push(dir.clone().multiplyScalar(R_VM * 1.25));
    }
    piPlaneGroup.add(
      new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(piAxisPts),
        new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.4 }),
      ),
    );
    const piLbl = makeSpriteLabel(THREE, 'π 平面 · σ₁+σ₂+σ₃=0', '#FDE68A', 0.42);
    piLbl.position.copy(u2).multiplyScalar(R_VM * 1.56);
    piPlaneGroup.add(piLbl);
    scene.add(piPlaneGroup);

    // Dynamic stress state vector P, hydrostatic component, deviatoric radial vector & drop line
    const ptMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x16a34a,
      emissiveIntensity: 0.7,
      roughness: 0.25,
    });
    const ptMesh = new THREE.Mesh(new THREE.SphereGeometry(0.115, 24, 18), ptMat);
    scene.add(ptMesh);

    const piDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xf472b6 }),
    );
    scene.add(piDot);

    const origin = new THREE.Vector3(0, 0, 0);
    const vecPArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), origin, 1, 0xf8fafc, 0.18, 0.09);
    const vecHydroArrow = new THREE.ArrowHelper(eh, origin, 0.5, 0x38bdf8, 0.18, 0.09);
    const vecDevArrow = new THREE.ArrowHelper(u1, origin, 0.5, 0xf472b6, 0.19, 0.095);
    const vecPiDevArrow = new THREE.ArrowHelper(u1, origin, 0.5, 0xfb923c, 0.16, 0.08);
    scene.add(vecPArrow, vecHydroArrow, vecDevArrow, vecPiDevArrow);

    const dropPos = new Float32Array(6);
    const dropGeo = new THREE.BufferGeometry();
    dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
    const dropLine = new THREE.Line(
      dropGeo,
      new THREE.LineDashedMaterial({ color: 0x94a3b8, dashSize: 0.1, gapSize: 0.07 }),
    );
    scene.add(dropLine);

    const lblP = makeSpriteLabel(THREE, '应力点 P', '#F8FAFC', 0.4);
    scene.add(lblP);

    syncRef.current = () => {
      const p = paramsRef.current;
      piPlaneGroup.visible = p.showPiPlane;

      const P = new THREE.Vector3(p.s1 * SCALE, p.s2 * SCALE, p.s3 * SCALE);
      const sm = (p.s1 + p.s2 + p.s3) / 3;
      const Ph = new THREE.Vector3(sm * SCALE, sm * SCALE, sm * SCALE);
      const sDev = P.clone().sub(Ph);

      const tr = Math.max(Math.abs(p.s1 - p.s2), Math.abs(p.s2 - p.s3), Math.abs(p.s3 - p.s1));
      const vm = Math.sqrt(0.5 * ((p.s1 - p.s2) ** 2 + (p.s2 - p.s3) ** 2 + (p.s3 - p.s1) ** 2));

      if (vm > 1.0) {
        ptMat.color.setHex(0xff5c5c);
        ptMat.emissive.setHex(0xb91c1c);
      } else if (tr > 1.0) {
        ptMat.color.setHex(0xfbbf24);
        ptMat.emissive.setHex(0xb45309);
      } else {
        ptMat.color.setHex(0x4ade80);
        ptMat.emissive.setHex(0x15803d);
      }

      ptMesh.position.copy(P);
      lblP.position.copy(P).add(new THREE.Vector3(0.26, 0.24, 0));
      piDot.position.copy(sDev);
      piDot.visible = p.showPiPlane && sDev.length() > 0.03;

      const pLen = P.length();
      vecPArrow.visible = pLen > 0.05;
      if (pLen > 0.05) {
        vecPArrow.setDirection(P.clone().normalize());
        vecPArrow.setLength(pLen, Math.min(0.2, pLen * 0.24), Math.min(0.095, pLen * 0.12));
      }

      const hLen = Ph.length();
      vecHydroArrow.visible = hLen > 0.05;
      if (hLen > 0.05) {
        vecHydroArrow.setDirection(Ph.clone().normalize());
        vecHydroArrow.setLength(hLen, Math.min(0.18, hLen * 0.25), Math.min(0.09, hLen * 0.12));
      }

      const dLen = sDev.length();
      vecDevArrow.visible = dLen > 0.05;
      vecPiDevArrow.visible = p.showPiPlane && dLen > 0.05 && hLen > 0.05;
      if (dLen > 0.05) {
        const dDir = sDev.clone().normalize();
        vecDevArrow.position.copy(Ph);
        vecDevArrow.setDirection(dDir);
        vecDevArrow.setLength(dLen, Math.min(0.2, dLen * 0.25), Math.min(0.095, dLen * 0.12));

        vecPiDevArrow.position.set(0, 0, 0);
        vecPiDevArrow.setDirection(dDir);
        vecPiDevArrow.setLength(dLen, Math.min(0.16, dLen * 0.24), Math.min(0.08, dLen * 0.12));
      }

      dropLine.visible = p.showPiPlane && hLen > 0.04;
      const dAttr = dropGeo.getAttribute('position') as ThreeNS.BufferAttribute;
      dAttr.setXYZ(0, P.x, P.y, P.z);
      dAttr.setXYZ(1, sDev.x, sDev.y, sDev.z);
      dAttr.needsUpdate = true;
      dropLine.computeLineDistances();
    };
    syncRef.current();

    return {
      onFrame: (elapsed: number) => {
        const s = 1 + 0.08 * Math.sin(elapsed * 4.2);
        ptMesh.scale.set(s, s, s);
      },
      dispose: () => {
        syncRef.current = null;
      },
    };
  }, []);

  return (
    <div className="three-lab-block">
      <ThreeViewport
        buildScene={buildScene}
        rebuildKey="zpy-mohr-v1"
        height={365}
        cameraPos={[4.2, 3.3, 4.4]}
        backdrop="space"
        badge={`3D 主应力屈服柱面 · Tresca ${fmt(sigmaTresca, 2)}σ_s · von Mises ${fmt(sigmaVM, 2)}σ_s`}
        ariaLabel="三维主应力空间中米塞斯圆柱面与内接特雷斯卡六棱柱屈服面交互模型"
      />
      <div className="three-lab-controls">
        <div className="three-pill-row">
          <button
            type="button"
            className={showPiPlane ? 'three-pill three-pill--active' : 'three-pill'}
            onClick={() => setShowPiPlane((v) => !v)}
          >
            {showPiPlane ? '已高亮 π 平面截面' : '高亮 π 平面截面'}
          </button>
          <button
            type="button"
            className="three-pill"
            onClick={() => {
              setS1(0.54);
              setS2(0.0);
              setS3(-0.54);
            }}
          >
            纯剪切差异区
          </button>
          <button
            type="button"
            className="three-pill"
            onClick={() => {
              setS1(1.0);
              setS2(0.0);
              setS3(0.0);
            }}
          >
            单向拉伸角点
          </button>
          <button
            type="button"
            className="three-pill"
            onClick={() => {
              setS1(1.1);
              setS2(1.1);
              setS3(1.1);
            }}
          >
            三向等静水压
          </button>
        </div>

        <label className="three-slider">
          <span>
            σ₁ / σ_s = <strong>{fmt(s1, 2)}</strong>
          </span>
          <input
            type="range"
            min={-1.4}
            max={1.4}
            step={0.02}
            value={s1}
            onChange={(e) => setS1(parseFloat(e.target.value))}
          />
        </label>
        <label className="three-slider">
          <span>
            σ₂ / σ_s = <strong>{fmt(s2, 2)}</strong>
          </span>
          <input
            type="range"
            min={-1.4}
            max={1.4}
            step={0.02}
            value={s2}
            onChange={(e) => setS2(parseFloat(e.target.value))}
          />
        </label>
        <label className="three-slider">
          <span>
            σ₃ / σ_s = <strong>{fmt(s3, 2)}</strong>
          </span>
          <input
            type="range"
            min={-1.4}
            max={1.4}
            step={0.02}
            value={s3}
            onChange={(e) => setS3(parseFloat(e.target.value))}
          />
        </label>

        <span className="three-metric num">
          平均应力 σ_m = {fmt(sigmaMean, 2)}σ_s · 判据结论：{statusText}
        </span>
      </div>
    </div>
  );
}

/* ============================================================================
 * 3. zpy-combined-loading — 3D Cantilever Shaft under Bending M + Torsion T
 * ========================================================================== */
function CombinedLoading3DScene() {
  const [momentM, setMomentM] = useState(5.5);
  const [torqueT, setTorqueT] = useState(6.0);
  const [hollowAlpha, setHollowAlpha] = useState(0.45);

  const paramsRef = useRef({ momentM, torqueT, hollowAlpha });
  paramsRef.current = { momentM, torqueT, hollowAlpha };
  const syncRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    syncRef.current?.();
  }, [momentM, torqueT, hollowAlpha]);

  // Exact circular shaft mechanics (D = 80 mm -> W_z0 = 50.2655 cm^3, W_p0 = 100.531 cm^3)
  const wz0 = (Math.PI * 80 ** 3) / 32; // mm^3
  const factor = Math.max(0.05, 1 - hollowAlpha ** 4);
  const sigmaA = (momentM * 1e6) / (wz0 * factor); // MPa
  const tauA = (torqueT * 1e6) / (2 * wz0 * factor); // MPa
  const alpha0Deg =
    sigmaA < 1e-4 && tauA < 1e-4 ? 0 : (0.5 * Math.atan2(2 * tauA, sigmaA)) / DEG2RAD;
  const sigmaEq3 = Math.sqrt(sigmaA * sigmaA + 4 * tauA * tauA);
  const sigmaEq4 = Math.sqrt(sigmaA * sigmaA + 3 * tauA * tauA);
  const massSavedPct = hollowAlpha * hollowAlpha * 100;

  const buildScene = useCallback((THREE: ThreeModule, scene: ThreeNS.Scene) => {
    const L = 3.6;
    const R = 0.56;
    const xStart = -1.65;
    const nU = 38;
    const nV = 48;

    // Fixed wall mount & flanged support at x = xStart
    const wallGroup = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x263142, roughness: 0.55, metalness: 0.72 });
    const wallPlate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.2, 2.1), wallMat);
    wallPlate.position.set(xStart - 0.12, -0.1, 0);
    wallGroup.add(wallPlate);

    const flange = new THREE.Mesh(
      new THREE.CylinderGeometry(0.84, 0.88, 0.16, 40),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.85 }),
    );
    flange.rotation.z = Math.PI / 2;
    flange.position.set(xStart + 0.04, 0, 0);
    wallGroup.add(flange);

    const boltMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.9 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.12, 6), boltMat);
      bolt.rotation.z = Math.PI / 2;
      bolt.position.set(xStart + 0.13, 0.72 * Math.sin(a), 0.72 * Math.cos(a));
      wallGroup.add(bolt);
    }
    scene.add(wallGroup);

    // Pre-allocate outer cylindrical surface geometry (with vertex colors)
    const buildGridGeo = () => {
      const numVerts = (nU + 1) * (nV + 1);
      const pos = new Float32Array(numVerts * 3);
      const col = new Float32Array(numVerts * 3);
      const idx: number[] = [];
      const stride = nV + 1;
      for (let iu = 0; iu < nU; iu++) {
        for (let iv = 0; iv < nV; iv++) {
          const a = iu * stride + iv;
          const b = (iu + 1) * stride + iv;
          const c = (iu + 1) * stride + (iv + 1);
          const d = iu * stride + (iv + 1);
          idx.push(a, b, d, b, c, d);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(idx);
      return g;
    };

    const outerGeo = buildGridGeo();
    const outerMesh = new THREE.Mesh(
      outerGeo,
      new THREE.MeshPhongMaterial({
        vertexColors: true,
        shininess: 65,
        side: THREE.DoubleSide,
      }),
    );
    scene.add(outerMesh);

    const innerGeo = buildGridGeo();
    const innerMesh = new THREE.Mesh(
      innerGeo,
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.5,
        metalness: 0.7,
        side: THREE.DoubleSide,
      }),
    );
    scene.add(innerMesh);

    // Annular free-end cross-section cap (2 radial rings x nV segments)
    const capVerts = new Float32Array(2 * (nV + 1) * 3);
    const capIdx: number[] = [];
    const capStride = nV + 1;
    for (let iv = 0; iv < nV; iv++) {
      const a = iv;
      const b = capStride + iv;
      const c = capStride + iv + 1;
      const d = iv + 1;
      capIdx.push(a, b, d, b, c, d);
    }
    const capGeo = new THREE.BufferGeometry();
    capGeo.setAttribute('position', new THREE.BufferAttribute(capVerts, 3));
    capGeo.setIndex(capIdx);
    const capMesh = new THREE.Mesh(
      capGeo,
      new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        roughness: 0.35,
        metalness: 0.75,
        side: THREE.DoubleSide,
      }),
    );
    scene.add(capMesh);

    // 8 helical generator lines on outer surface
    const nHelix = 8;
    const helixLines: ThreeNS.Line[] = [];
    for (let h = 0; h < nHelix; h++) {
      const arr = new Float32Array((nU + 1) * 3);
      const hg = new THREE.BufferGeometry();
      hg.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const ln = new THREE.Line(
        hg,
        new THREE.LineBasicMaterial({
          color: h === 2 ? 0xfde047 : 0xe2e8f0,
          transparent: true,
          opacity: h === 2 ? 0.95 : 0.45,
        }),
      );
      scene.add(ln);
      helixLines.push(ln);
    }

    // Circumferential shear arrows around mid-shaft
    const shearArrows: ThreeNS.ArrowHelper[] = [];
    for (let k = 0; k < 6; k++) {
      const arr = new THREE.ArrowHelper(
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(0, 0, 0),
        0.38,
        0x34d399,
        0.12,
        0.065,
      );
      scene.add(arr);
      shearArrows.push(arr);
    }

    // Tip bending force & torque indicators
    const tipBendArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, -1, 0),
      new THREE.Vector3(xStart + L, 0.8, 0),
      0.95,
      0xff5c5c,
      0.22,
      0.11,
    );
    scene.add(tipBendArrow);
    const lblLoadM = makeSpriteLabel(THREE, '弯矩 M', '#FCA5A5', 0.38);
    scene.add(lblLoadM);

    const tipTorqueRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.76, 0.026, 10, 48, Math.PI * 1.45),
      new THREE.MeshBasicMaterial({ color: 0x34d399 }),
    );
    tipTorqueRing.rotation.y = Math.PI / 2;
    scene.add(tipTorqueRing);
    const lblLoadT = makeSpriteLabel(THREE, '扭矩 T', '#6EE7B7', 0.38);
    scene.add(lblLoadT);

    // Dangerous point A marker on top root fiber + leader line to magnified floating 3D stress cube
    const pointAMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 18, 16),
      new THREE.MeshBasicMaterial({ color: 0xfde047 }),
    );
    scene.add(pointAMarker);

    const cubeCenter = new THREE.Vector3(xStart + 0.95, 1.72, 0.0);
    const leaderPos = new Float32Array(6);
    const leaderGeo = new THREE.BufferGeometry();
    leaderGeo.setAttribute('position', new THREE.BufferAttribute(leaderPos, 3));
    const leaderLine = new THREE.Line(
      leaderGeo,
      new THREE.LineDashedMaterial({ color: 0xfde047, dashSize: 0.08, gapSize: 0.06 }),
    );
    scene.add(leaderLine);

    // Magnified Floating 3D Stress Element Cube Group at top dangerous point A
    const cubeGroup = new THREE.Group();
    cubeGroup.position.copy(cubeCenter);
    scene.add(cubeGroup);

    const cubeSize = 0.72;
    const halfC = cubeSize * 0.5;
    const elementBox = new THREE.Mesh(
      new THREE.BoxGeometry(cubeSize, cubeSize * 0.42, cubeSize),
      new THREE.MeshPhongMaterial({
        color: 0x334155,
        transparent: true,
        opacity: 0.48,
        shininess: 80,
      }),
    );
    cubeGroup.add(elementBox);
    cubeGroup.add(
      new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(cubeSize, cubeSize * 0.42, cubeSize)),
        new THREE.LineBasicMaterial({ color: 0x94a3b8 }),
      ),
    );

    // Normal bending tension arrows (+X and -X)
    const sigmaPosArr = new THREE.ArrowHelper(
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(halfC, 0, 0),
      0.48,
      0xff5c5c,
      0.14,
      0.075,
    );
    const sigmaNegArr = new THREE.ArrowHelper(
      new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(-halfC, 0, 0),
      0.48,
      0xff5c5c,
      0.14,
      0.075,
    );
    cubeGroup.add(sigmaPosArr, sigmaNegArr);

    // Shear stress arrows on +X, -X, +Z, -Z faces (top surface tangent X-Z plane)
    const tauArr1 = new THREE.ArrowHelper(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(halfC + 0.05, 0, -halfC * 0.7),
      0.5,
      0x34d399,
      0.12,
      0.065,
    );
    const tauArr2 = new THREE.ArrowHelper(
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(-halfC - 0.05, 0, halfC * 0.7),
      0.5,
      0x34d399,
      0.12,
      0.065,
    );
    const tauArr3 = new THREE.ArrowHelper(
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(-halfC * 0.7, 0, halfC + 0.05),
      0.5,
      0x34d399,
      0.12,
      0.065,
    );
    const tauArr4 = new THREE.ArrowHelper(
      new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(halfC * 0.7, 0, -halfC - 0.05),
      0.5,
      0x34d399,
      0.12,
      0.065,
    );
    cubeGroup.add(tauArr1, tauArr2, tauArr3, tauArr4);

    // Rotating principal stress element frame inside the cube (rotates by alpha_0 around outward Y normal)
    const principalGroup = new THREE.Group();
    principalGroup.position.set(0, cubeSize * 0.24, 0);
    cubeGroup.add(principalGroup);

    const pSqSize = 0.56;
    principalGroup.add(
      new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(pSqSize, 0.05, pSqSize)),
        new THREE.LineBasicMaterial({ color: 0xfde047 }),
      ),
    );
    const s1ArrowPos = new THREE.ArrowHelper(
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(pSqSize * 0.5, 0, 0),
      0.55,
      0xf472b6,
      0.14,
      0.075,
    );
    const s1ArrowNeg = new THREE.ArrowHelper(
      new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(-pSqSize * 0.5, 0, 0),
      0.55,
      0xf472b6,
      0.14,
      0.075,
    );
    const s3ArrowPos = new THREE.ArrowHelper(
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(0, 0, pSqSize * 0.5 + 0.42),
      0.42,
      0x38bdf8,
      0.13,
      0.07,
    );
    const s3ArrowNeg = new THREE.ArrowHelper(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, 0, -pSqSize * 0.5 - 0.42),
      0.42,
      0x38bdf8,
      0.13,
      0.07,
    );
    principalGroup.add(s1ArrowPos, s1ArrowNeg, s3ArrowPos, s3ArrowNeg);

    const lblCube = makeSpriteLabel(THREE, '危险点 A 应力微元 · 主方向 α₀', '#FDE68A', 0.4);
    lblCube.position.set(0, 0.72, 0);
    cubeGroup.add(lblCube);

    syncRef.current = () => {
      const p = paramsRef.current;
      const stiffFactor = Math.max(0.28, 1 - p.hollowAlpha ** 4);
      const bendAmp = clamp((p.momentM * 0.068) / Math.pow(stiffFactor, 0.45), 0, 0.85);
      const twistAmp = clamp((p.torqueT * 0.135) / Math.pow(stiffFactor, 0.45), 0, 1.55);
      const rIn = p.hollowAlpha * R;

      const evalFrame = (u: number) => {
        const x = xStart + u * L;
        const y = -bendAmp * u * u;
        const dydx = (-2 * bendAmp * u) / L;
        const slope = Math.atan(dydx);
        const nx = -Math.sin(slope);
        const ny = Math.cos(slope);
        const phi = twistAmp * u;
        return { x, y, nx, ny, phi, slope };
      };

      const outerPos = outerGeo.getAttribute('position') as ThreeNS.BufferAttribute;
      const outerCol = outerGeo.getAttribute('color') as ThreeNS.BufferAttribute;
      const innerPos = innerGeo.getAttribute('position') as ThreeNS.BufferAttribute;
      const stride = nV + 1;

      const sigNorm = clamp(p.momentM / 8, 0, 1);
      const tauNorm = clamp(p.torqueT / 8, 0, 1);

      for (let iu = 0; iu <= nU; iu++) {
        const u = iu / nU;
        const f = evalFrame(u);
        const rootWeight = 1 - 0.58 * u;
        for (let iv = 0; iv <= nV; iv++) {
          const ang = (iv / nV) * Math.PI * 2;
          const angT = ang + f.phi;
          const c = Math.cos(angT);
          const s = Math.sin(angT);
          const idx = iu * stride + iv;

          outerPos.setXYZ(idx, f.x + R * s * f.nx, f.y + R * s * f.ny, R * c);
          innerPos.setXYZ(idx, f.x + rIn * s * f.nx, f.y + rIn * s * f.ny, rIn * c);

          // Bending tension (top, red) to compression (bottom, blue), blended with torsional shear warmth
          const bendVal = s * sigNorm * rootWeight;
          let r = 0.42 + 0.18 * tauNorm;
          let g = 0.48 + 0.15 * tauNorm;
          let b = 0.56 - 0.12 * tauNorm;
          if (bendVal >= 0) {
            r = clamp(r + 0.58 * bendVal, 0, 1);
            g = clamp(g - 0.25 * bendVal, 0.12, 1);
            b = clamp(b - 0.42 * bendVal, 0.12, 1);
          } else {
            const comp = -bendVal;
            r = clamp(r - 0.34 * comp, 0.1, 1);
            g = clamp(g - 0.1 * comp, 0.2, 1);
            b = clamp(b + 0.44 * comp, 0, 1);
          }
          outerCol.setXYZ(idx, r, g, b);
        }
      }
      outerPos.needsUpdate = true;
      outerCol.needsUpdate = true;
      outerGeo.computeVertexNormals();

      innerMesh.visible = p.hollowAlpha > 0.03;
      if (innerMesh.visible) {
        innerPos.needsUpdate = true;
        innerGeo.computeVertexNormals();
      }

      // Update free-end annular cross-section cap at u = 1
      const fEnd = evalFrame(1);
      const capPos = capGeo.getAttribute('position') as ThreeNS.BufferAttribute;
      const rCapIn = p.hollowAlpha > 0.03 ? rIn : 0.001;
      for (let iv = 0; iv <= nV; iv++) {
        const angT = (iv / nV) * Math.PI * 2 + fEnd.phi;
        const c = Math.cos(angT);
        const s = Math.sin(angT);
        capPos.setXYZ(iv, fEnd.x + rCapIn * s * fEnd.nx, fEnd.y + rCapIn * s * fEnd.ny, rCapIn * c);
        capPos.setXYZ(
          capStride + iv,
          fEnd.x + R * s * fEnd.nx,
          fEnd.y + R * s * fEnd.ny,
          R * c,
        );
      }
      capPos.needsUpdate = true;
      capGeo.computeVertexNormals();

      // Update 8 helical generator lines
      for (let h = 0; h < nHelix; h++) {
        const baseAng = (h / nHelix) * Math.PI * 2;
        const hAttr = helixLines[h].geometry.getAttribute('position') as ThreeNS.BufferAttribute;
        for (let iu = 0; iu <= nU; iu++) {
          const u = iu / nU;
          const f = evalFrame(u);
          const angT = baseAng + f.phi;
          const rLine = R * 1.012;
          hAttr.setXYZ(
            iu,
            f.x + rLine * Math.sin(angT) * f.nx,
            f.y + rLine * Math.sin(angT) * f.ny,
            rLine * Math.cos(angT),
          );
        }
        hAttr.needsUpdate = true;
      }

      // Circumferential shear stress arrows at mid-span u = 0.62
      const fMid = evalFrame(0.62);
      const showShear = p.torqueT > 0.15;
      const shearLen = clamp(0.16 + p.torqueT * 0.035, 0.16, 0.5);
      shearArrows.forEach((arr, k) => {
        arr.visible = showShear;
        const ang = (k / 6) * Math.PI * 2 + fMid.phi;
        const rArr = R * 1.08;
        const px = fMid.x + rArr * Math.sin(ang) * fMid.nx;
        const py = fMid.y + rArr * Math.sin(ang) * fMid.ny;
        const pz = rArr * Math.cos(ang);
        // Tangent direction of increasing ang
        const tx = Math.cos(ang) * fMid.nx;
        const ty = Math.cos(ang) * fMid.ny;
        const tz = -Math.sin(ang);
        arr.position.set(px, py, pz);
        arr.setDirection(new THREE.Vector3(tx, ty, tz).normalize());
        arr.setLength(shearLen, 0.12, 0.065);
      });

      // Tip bending & torque indicators
      tipBendArrow.visible = p.momentM > 0.1;
      tipBendArrow.position.set(fEnd.x, fEnd.y + R + 0.92, 0);
      tipBendArrow.setLength(clamp(0.42 + p.momentM * 0.052, 0.42, 0.96), 0.2, 0.1);
      lblLoadM.visible = p.momentM > 0.1;
      lblLoadM.position.set(fEnd.x + 0.35, fEnd.y + R + 0.96, 0);

      tipTorqueRing.visible = p.torqueT > 0.1;
      tipTorqueRing.position.set(fEnd.x + 0.14, fEnd.y, 0);
      tipTorqueRing.rotation.set(0, Math.PI / 2, fEnd.slope);
      lblLoadT.visible = p.torqueT > 0.1;
      lblLoadT.position.set(fEnd.x + 0.32, fEnd.y - 0.96, 0.42);

      // Dangerous point A at top root fiber (u = 0.14, top of cross-section)
      const fA = evalFrame(0.14);
      const ptA = new THREE.Vector3(fA.x + R * fA.nx, fA.y + R * fA.ny, 0);
      pointAMarker.position.copy(ptA);

      const lAttr = leaderGeo.getAttribute('position') as ThreeNS.BufferAttribute;
      lAttr.setXYZ(0, ptA.x, ptA.y, ptA.z);
      lAttr.setXYZ(1, cubeCenter.x, cubeCenter.y - 0.2, cubeCenter.z);
      lAttr.needsUpdate = true;
      leaderLine.computeLineDistances();

      // Update floating stress element arrows & principal stress angle alpha_0
      const sLoc = p.momentM;
      const tLoc = p.torqueT * 0.5;
      const a0 = sLoc < 1e-4 && tLoc < 1e-4 ? 0 : 0.5 * Math.atan2(2 * tLoc, sLoc);

      const sigLen = clamp(p.momentM * 0.06, 0.0, 0.62);
      sigmaPosArr.visible = sigLen > 0.04;
      sigmaNegArr.visible = sigLen > 0.04;
      if (sigLen > 0.04) {
        sigmaPosArr.setLength(sigLen, 0.13, 0.07);
        sigmaNegArr.setLength(sigLen, 0.13, 0.07);
      }

      const tauLen = clamp(p.torqueT * 0.055, 0.0, 0.56);
      for (const ta of [tauArr1, tauArr2, tauArr3, tauArr4]) {
        ta.visible = tauLen > 0.04;
        if (tauLen > 0.04) ta.setLength(tauLen, 0.11, 0.06);
      }

      // Rotate principal stress frame in tangent X-Z plane by -a0 around outward +Y normal
      principalGroup.rotation.y = -a0;
      const s1Mag = 0.5 * sLoc + Math.hypot(0.5 * sLoc, tLoc);
      const s3Mag = Math.max(0, Math.hypot(0.5 * sLoc, tLoc) - 0.5 * sLoc);
      const s1Len = clamp(0.18 + s1Mag * 0.05, 0.18, 0.66);
      const s3Len = clamp(s3Mag * 0.095, 0.0, 0.48);

      s1ArrowPos.visible = s1Mag > 0.05;
      s1ArrowNeg.visible = s1Mag > 0.05;
      if (s1Mag > 0.05) {
        s1ArrowPos.setLength(s1Len, 0.14, 0.075);
        s1ArrowNeg.setLength(s1Len, 0.14, 0.075);
      }
      s3ArrowPos.visible = s3Len > 0.06;
      s3ArrowNeg.visible = s3Len > 0.06;
      if (s3Len > 0.06) {
        s3ArrowPos.position.set(0, 0, pSqSize * 0.5 + s3Len);
        s3ArrowPos.setLength(s3Len, 0.12, 0.065);
        s3ArrowNeg.position.set(0, 0, -pSqSize * 0.5 - s3Len);
        s3ArrowNeg.setLength(s3Len, 0.12, 0.065);
      }
    };
    syncRef.current();

    return {
      onFrame: (elapsed: number) => {
        cubeGroup.position.y = cubeCenter.y + 0.045 * Math.sin(elapsed * 2.1);
      },
      dispose: () => {
        syncRef.current = null;
      },
    };
  }, []);

  return (
    <div className="three-lab-block">
      <ThreeViewport
        buildScene={buildScene}
        rebuildKey="zpy-combined-v1"
        height={365}
        cameraPos={[3.8, 2.55, 5.0]}
        cameraTarget={[0.05, 0.35, 0]}
        backdrop="space"
        badge={`3D 弯扭组合圆轴 · σ_A = ${fmt(sigmaA, 1)} MPa · τ_A = ${fmt(tauA, 1)} MPa · α₀ = ${fmt(alpha0Deg, 1)}°`}
        ariaLabel="三维悬臂空心圆轴在弯矩与扭矩共同作用下的弯曲扭转变形与危险点主应力微元模型"
      />
      <div className="three-lab-controls">
        <label className="three-slider">
          <span>
            弯矩 M = <strong>{fmt(momentM, 1)} kN·m</strong>
          </span>
          <input
            type="range"
            min={0}
            max={10}
            step={0.2}
            value={momentM}
            onChange={(e) => setMomentM(parseFloat(e.target.value))}
          />
        </label>
        <label className="three-slider">
          <span>
            扭矩 T = <strong>{fmt(torqueT, 1)} kN·m</strong>
          </span>
          <input
            type="range"
            min={0}
            max={10}
            step={0.2}
            value={torqueT}
            onChange={(e) => setTorqueT(parseFloat(e.target.value))}
          />
        </label>
        <label className="three-slider">
          <span>
            空心比 α = d/D = <strong>{fmt(hollowAlpha, 2)}</strong>
          </span>
          <input
            type="range"
            min={0}
            max={0.85}
            step={0.05}
            value={hollowAlpha}
            onChange={(e) => setHollowAlpha(parseFloat(e.target.value))}
          />
        </label>

        <span className="three-metric num">
          第三强度 σ_r3 = {fmt(sigmaEq3, 1)} MPa · 第四强度 σ_r4 = {fmt(sigmaEq4, 1)} MPa · 空心减重 {fmt(massSavedPct, 1)}%
        </span>
      </div>
    </div>
  );
}

/* ============================================================================
 * 4. zpy-torsion-deflection — Closed vs. Longitudinal-Slit Open Thin-Walled Tube
 * ========================================================================== */
function TorsionTube3DScene() {
  const [torque, setTorque] = useState(5.5);
  const [tOverR, setTOverR] = useState(0.08);
  const [viewMode, setViewMode] = useState<'both' | 'closed' | 'open'>('both');

  const paramsRef = useRef({ torque, tOverR, viewMode });
  paramsRef.current = { torque, tOverR, viewMode };
  const syncRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    syncRef.current?.();
  }, [torque, tOverR, viewMode]);

  const stiffnessRatio = 3 / (tOverR * tOverR);
  const stressRatio = 3 / tOverR;

  const buildScene = useCallback((THREE: ThreeModule, scene: ThreeNS.Scene) => {
    const L = 3.0;
    const R = 0.66;
    const yBase = -1.5;
    const nU = 34;
    const nV = 54;

    const makeGridGeo = () => {
      const verts = (nU + 1) * (nV + 1);
      const pos = new Float32Array(verts * 3);
      const col = new Float32Array(verts * 3);
      const idx: number[] = [];
      const stride = nV + 1;
      for (let iu = 0; iu < nU; iu++) {
        for (let iv = 0; iv < nV; iv++) {
          const a = iu * stride + iv;
          const b = (iu + 1) * stride + iv;
          const c = (iu + 1) * stride + (iv + 1);
          const d = iu * stride + (iv + 1);
          idx.push(a, d, b, b, d, c);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(idx);
      return g;
    };

    const makeRimGeo = () => {
      const pos = new Float32Array(2 * (nV + 1) * 3);
      const idx: number[] = [];
      const stride = nV + 1;
      for (let iv = 0; iv < nV; iv++) {
        const a = iv;
        const b = stride + iv;
        const c = stride + iv + 1;
        const d = iv + 1;
        idx.push(a, b, d, b, c, d);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setIndex(idx);
      return g;
    };

    const makePedestal = (colorHex: number) => {
      const grp = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 1.02, 0.2, 40),
        new THREE.MeshStandardMaterial({ color: 0x263142, roughness: 0.45, metalness: 0.78 }),
      );
      base.position.set(0, yBase - 0.1, 0);
      grp.add(base);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.96, 0.025, 10, 48),
        new THREE.MeshBasicMaterial({ color: colorHex }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, yBase, 0);
      grp.add(ring);
      return grp;
    };

    // === LEFT: Closed Thin-Walled Tube ===
    const closedGroup = new THREE.Group();
    scene.add(closedGroup);
    closedGroup.add(makePedestal(0x38bdf8));

    const closedOuterGeo = makeGridGeo();
    const closedInnerGeo = makeGridGeo();
    const closedRimGeo = makeRimGeo();
    closedGroup.add(
      new THREE.Mesh(
        closedOuterGeo,
        new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 75, side: THREE.DoubleSide }),
      ),
    );
    closedGroup.add(
      new THREE.Mesh(
        closedInnerGeo,
        new THREE.MeshStandardMaterial({ color: 0x164e63, roughness: 0.5, metalness: 0.65, side: THREE.DoubleSide }),
      ),
    );
    closedGroup.add(
      new THREE.Mesh(
        closedRimGeo,
        new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.3, metalness: 0.7, side: THREE.DoubleSide }),
      ),
    );

    // Closed generator lines
    const closedGenLines: ThreeNS.Line[] = [];
    for (let k = 0; k < 12; k++) {
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((nU + 1) * 3), 3));
      const ln = new THREE.Line(
        lg,
        new THREE.LineBasicMaterial({ color: k === 0 ? 0xfde047 : 0xbae6fd, transparent: true, opacity: k === 0 ? 0.95 : 0.45 }),
      );
      closedGroup.add(ln);
      closedGenLines.push(ln);
    }

    // Uniform closed shear-flow arrows looping around top perimeter
    const closedShearArrows: ThreeNS.ArrowHelper[] = [];
    for (let k = 0; k < 6; k++) {
      const a = new THREE.ArrowHelper(
        new THREE.Vector3(1, 0, 0),
        new THREE.Vector3(0, yBase + L + 0.1, 0),
        0.34,
        0x38bdf8,
        0.11,
        0.06,
      );
      closedGroup.add(a);
      closedShearArrows.push(a);
    }
    const closedNeedle = new THREE.ArrowHelper(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, yBase + L + 0.14, 0),
      0.92,
      0x7dd3fc,
      0.16,
      0.08,
    );
    closedGroup.add(closedNeedle);
    const closedLbl = makeSpriteLabel(THREE, '闭口薄壁管 · 剪力流闭合', '#7DD3FC', 0.42);
    closedLbl.position.set(0, yBase + L + 0.65, 0);
    closedGroup.add(closedLbl);

    // === RIGHT: Longitudinal-Slit Open Thin-Walled Tube ===
    const openGroup = new THREE.Group();
    scene.add(openGroup);
    openGroup.add(makePedestal(0xff6b6b));

    const openOuterGeo = makeGridGeo();
    const openInnerGeo = makeGridGeo();
    const openRimGeo = makeRimGeo();
    openGroup.add(
      new THREE.Mesh(
        openOuterGeo,
        new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 65, side: THREE.DoubleSide }),
      ),
    );
    openGroup.add(
      new THREE.Mesh(
        openInnerGeo,
        new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.55, metalness: 0.6, side: THREE.DoubleSide }),
      ),
    );
    openGroup.add(
      new THREE.Mesh(
        openRimGeo,
        new THREE.MeshStandardMaterial({ color: 0xfca5a5, roughness: 0.3, metalness: 0.7, side: THREE.DoubleSide }),
      ),
    );

    // Two exposed slit-cut face quads (nU segments tall) so wall thickness along the cut is solid
    const makeSlitWallGeo = () => {
      const pos = new Float32Array(2 * (nU + 1) * 3);
      const idx: number[] = [];
      for (let iu = 0; iu < nU; iu++) {
        const a = iu * 2;
        const b = iu * 2 + 1;
        const c = (iu + 1) * 2 + 1;
        const d = (iu + 1) * 2;
        idx.push(a, b, d, b, c, d);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setIndex(idx);
      return g;
    };
    const slitLeftWallGeo = makeSlitWallGeo();
    const slitRightWallGeo = makeSlitWallGeo();
    openGroup.add(
      new THREE.Mesh(
        slitLeftWallGeo,
        new THREE.MeshBasicMaterial({ color: 0xff5c5c, side: THREE.DoubleSide }),
      ),
    );
    openGroup.add(
      new THREE.Mesh(
        slitRightWallGeo,
        new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide }),
      ),
    );

    // Open generator lines
    const openGenLines: ThreeNS.Line[] = [];
    for (let k = 0; k < 11; k++) {
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((nU + 1) * 3), 3));
      const ln = new THREE.Line(
        lg,
        new THREE.LineBasicMaterial({ color: 0xfed7aa, transparent: true, opacity: 0.5 }),
      );
      openGroup.add(ln);
      openGenLines.push(ln);
    }

    // Axial warping step indicator arrow at the top of the slit
    const warpArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, yBase + L, R),
      0.5,
      0xff5c5c,
      0.16,
      0.085,
    );
    openGroup.add(warpArrow);
    const warpLbl = makeSpriteLabel(THREE, '纵缝轴向翘曲错动 Δu', '#FCA5A5', 0.36);
    openGroup.add(warpLbl);

    const openNeedle = new THREE.ArrowHelper(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, yBase + L + 0.14, 0),
      0.92,
      0xfca5a5,
      0.16,
      0.08,
    );
    openGroup.add(openNeedle);

    const openLbl = makeSpriteLabel(THREE, '开口纵缝管 · 刚度暴跌与翘曲', '#FCA5A5', 0.42);
    openLbl.position.set(0, yBase + L + 0.72, 0);
    openGroup.add(openLbl);

    const updateGeometry = (pulseRatio: number) => {
      const p = paramsRef.current;
      const tVis = clamp(p.tOverR * R * 1.45, 0.048, 0.16);
      const rOut = R + tVis * 0.5;
      const rIn = R - tVis * 0.5;
      const effT = p.torque * pulseRatio;

      // Layout positioning for side-by-side vs single focus
      closedGroup.visible = p.viewMode !== 'open';
      openGroup.visible = p.viewMode !== 'closed';
      closedGroup.position.x = p.viewMode === 'both' ? -1.42 : 0;
      openGroup.position.x = p.viewMode === 'both' ? 1.42 : 0;

      // Twist angles: closed tube stays very stiff; open slit tube twists dramatically + warps axially
      const phiClosed = clamp((effT * 0.011) / (p.tOverR * 7.5), 0, 0.14);
      const phiOpen = clamp(effT * 0.095 * Math.pow(0.08 / p.tOverR, 1.1), 0, 1.92);
      const warpAmp = clamp(phiOpen * 0.25, 0, 0.46);

      const stride = nV + 1;

      // --- Update Closed Tube ---
      const cOutP = closedOuterGeo.getAttribute('position') as ThreeNS.BufferAttribute;
      const cOutC = closedOuterGeo.getAttribute('color') as ThreeNS.BufferAttribute;
      const cInP = closedInnerGeo.getAttribute('position') as ThreeNS.BufferAttribute;
      const cRimP = closedRimGeo.getAttribute('position') as ThreeNS.BufferAttribute;
      const stressClosed = clamp(effT / 16, 0, 0.55);

      for (let iu = 0; iu <= nU; iu++) {
        const u = iu / nU;
        const y = yBase + u * L;
        const twist = phiClosed * u;
        for (let iv = 0; iv <= nV; iv++) {
          const th = (iv / nV) * Math.PI * 2 + twist;
          const sx = Math.sin(th);
          const cz = Math.cos(th);
          const idx = iu * stride + iv;
          cOutP.setXYZ(idx, rOut * sx, y, rOut * cz);
          cInP.setXYZ(idx, rIn * sx, y, rIn * cz);
          cOutC.setXYZ(idx, 0.16 + 0.14 * stressClosed, 0.56 + 0.22 * u * stressClosed, 0.86);
        }
      }
      cOutP.needsUpdate = true;
      cOutC.needsUpdate = true;
      cInP.needsUpdate = true;
      closedOuterGeo.computeVertexNormals();
      closedInnerGeo.computeVertexNormals();

      for (let iv = 0; iv <= nV; iv++) {
        const th = (iv / nV) * Math.PI * 2 + phiClosed;
        cRimP.setXYZ(iv, rIn * Math.sin(th), yBase + L, rIn * Math.cos(th));
        cRimP.setXYZ(stride + iv, rOut * Math.sin(th), yBase + L, rOut * Math.cos(th));
      }
      cRimP.needsUpdate = true;
      closedRimGeo.computeVertexNormals();

      closedGenLines.forEach((ln, k) => {
        const a0 = (k / 12) * Math.PI * 2;
        const attr = ln.geometry.getAttribute('position') as ThreeNS.BufferAttribute;
        for (let iu = 0; iu <= nU; iu++) {
          const u = iu / nU;
          const th = a0 + phiClosed * u;
          attr.setXYZ(iu, (rOut + 0.01) * Math.sin(th), yBase + u * L, (rOut + 0.01) * Math.cos(th));
        }
        attr.needsUpdate = true;
      });

      closedShearArrows.forEach((arr, k) => {
        arr.visible = effT > 0.15;
        const th = (k / 6) * Math.PI * 2 + phiClosed;
        const rA = rOut + 0.08;
        arr.position.set(rA * Math.sin(th), yBase + L - 0.12, rA * Math.cos(th));
        arr.setDirection(new THREE.Vector3(Math.cos(th), 0, -Math.sin(th)).normalize());
        arr.setLength(clamp(0.18 + effT * 0.025, 0.18, 0.4), 0.11, 0.055);
      });
      closedNeedle.setDirection(new THREE.Vector3(Math.sin(phiClosed), 0, Math.cos(phiClosed)));

      // --- Update Open Longitudinal-Slit Tube ---
      const gapHalf = 0.075; // crisp narrow longitudinal slit centered at front (+Z, theta = 0 / 2pi)
      const oOutP = openOuterGeo.getAttribute('position') as ThreeNS.BufferAttribute;
      const oOutC = openOuterGeo.getAttribute('color') as ThreeNS.BufferAttribute;
      const oInP = openInnerGeo.getAttribute('position') as ThreeNS.BufferAttribute;
      const oRimP = openRimGeo.getAttribute('position') as ThreeNS.BufferAttribute;
      const sLeftP = slitLeftWallGeo.getAttribute('position') as ThreeNS.BufferAttribute;
      const sRightP = slitRightWallGeo.getAttribute('position') as ThreeNS.BufferAttribute;

      const stressOpen = clamp((effT / 8) * Math.pow(0.08 / p.tOverR, 0.55), 0, 1);

      for (let iu = 0; iu <= nU; iu++) {
        const u = iu / nU;
        const twist = phiOpen * u;
        for (let iv = 0; iv <= nV; iv++) {
          const sFrac = iv / nV;
          const th0 = gapHalf + sFrac * (Math.PI * 2 - 2 * gapHalf);
          const th = th0 + twist;
          // Out-of-plane Saint-Venant axial warping across the longitudinal slit
          const warp = warpAmp * u * ((th0 - Math.PI) / Math.PI);
          const y = yBase + u * L + warp;
          const sx = Math.sin(th);
          const cz = Math.cos(th);
          const idx = iu * stride + iv;

          oOutP.setXYZ(idx, rOut * sx, y, rOut * cz);
          oInP.setXYZ(idx, rIn * sx, y, rIn * cz);

          // High-stress orange-red gradient intensifying toward top & thinner walls
          const hot = clamp(0.25 + 0.75 * stressOpen * (0.45 + 0.55 * u), 0, 1);
          oOutC.setXYZ(idx, 0.85 + 0.15 * hot, 0.62 - 0.38 * hot, 0.28 - 0.16 * hot);
        }

        // Exposed slit cut edges at th0 = gapHalf (right/lower) and th0 = 2pi - gapHalf (left/upper)
        const thR = gapHalf + twist;
        const yR = yBase + u * L - warpAmp * u;
        sRightP.setXYZ(iu * 2, rIn * Math.sin(thR), yR, rIn * Math.cos(thR));
        sRightP.setXYZ(iu * 2 + 1, rOut * Math.sin(thR), yR, rOut * Math.cos(thR));

        const thL = Math.PI * 2 - gapHalf + twist;
        const yL = yBase + u * L + warpAmp * u;
        sLeftP.setXYZ(iu * 2, rIn * Math.sin(thL), yL, rIn * Math.cos(thL));
        sLeftP.setXYZ(iu * 2 + 1, rOut * Math.sin(thL), yL, rOut * Math.cos(thL));
      }
      oOutP.needsUpdate = true;
      oOutC.needsUpdate = true;
      oInP.needsUpdate = true;
      sLeftP.needsUpdate = true;
      sRightP.needsUpdate = true;
      openOuterGeo.computeVertexNormals();
      openInnerGeo.computeVertexNormals();
      slitLeftWallGeo.computeVertexNormals();
      slitRightWallGeo.computeVertexNormals();

      for (let iv = 0; iv <= nV; iv++) {
        const sFrac = iv / nV;
        const th0 = gapHalf + sFrac * (Math.PI * 2 - 2 * gapHalf);
        const th = th0 + phiOpen;
        const y = yBase + L + warpAmp * ((th0 - Math.PI) / Math.PI);
        oRimP.setXYZ(iv, rIn * Math.sin(th), y, rIn * Math.cos(th));
        oRimP.setXYZ(stride + iv, rOut * Math.sin(th), y, rOut * Math.cos(th));
      }
      oRimP.needsUpdate = true;
      openRimGeo.computeVertexNormals();

      openGenLines.forEach((ln, k) => {
        const sFrac = (k + 0.5) / 11;
        const th0 = gapHalf + sFrac * (Math.PI * 2 - 2 * gapHalf);
        const attr = ln.geometry.getAttribute('position') as ThreeNS.BufferAttribute;
        for (let iu = 0; iu <= nU; iu++) {
          const u = iu / nU;
          const th = th0 + phiOpen * u;
          const y = yBase + u * L + warpAmp * u * ((th0 - Math.PI) / Math.PI);
          attr.setXYZ(iu, (rOut + 0.012) * Math.sin(th), y, (rOut + 0.012) * Math.cos(th));
        }
        attr.needsUpdate = true;
      });

      // Axial warping indicator between the two top slit edges
      const slitMidTh = phiOpen;
      const stepHeight = 2 * warpAmp;
      warpArrow.visible = stepHeight > 0.08;
      warpLbl.visible = stepHeight > 0.08;
      if (stepHeight > 0.08) {
        const rInd = rOut + 0.16;
        warpArrow.position.set(rInd * Math.sin(slitMidTh), yBase + L - warpAmp, rInd * Math.cos(slitMidTh));
        warpArrow.setDirection(new THREE.Vector3(0, 1, 0));
        warpArrow.setLength(stepHeight, Math.min(0.18, stepHeight * 0.35), 0.08);
        warpLbl.position.set(
          (rInd + 0.38) * Math.sin(slitMidTh),
          yBase + L + 0.05,
          (rInd + 0.38) * Math.cos(slitMidTh),
        );
      }

      openNeedle.setDirection(new THREE.Vector3(Math.sin(phiOpen), 0, Math.cos(phiOpen)));
    };

    syncRef.current = () => updateGeometry(1.0);
    syncRef.current();

    return {
      onFrame: (elapsed: number) => {
        // Gentle elastic loading pulse so the huge contrast between closed and open tubes stays palpable
        const pulse = 0.94 + 0.06 * Math.sin(elapsed * 2.4);
        updateGeometry(pulse);
      },
      dispose: () => {
        syncRef.current = null;
      },
    };
  }, []);

  return (
    <div className="three-lab-block">
      <ThreeViewport
        buildScene={buildScene}
        rebuildKey="zpy-torsion-v1"
        height={365}
        cameraPos={[0.0, 2.25, 5.75]}
        cameraTarget={[0, 0.15, 0]}
        backdrop="space"
        defaultAutoRotate={false}
        badge={`3D 闭口/开口薄壁管扭转对比 · 刚度比 ${fmt(stiffnessRatio, 1)} 倍 · 切应力比 ${fmt(stressRatio, 1)} 倍`}
        ariaLabel="三维闭口薄壁圆管与切开纵向细缝后的开口薄壁圆管扭转刚度及翘曲位移对比模型"
      />
      <div className="three-lab-controls">
        <div className="three-pill-row">
          <button
            type="button"
            className={viewMode === 'both' ? 'three-pill three-pill--active' : 'three-pill'}
            onClick={() => setViewMode('both')}
          >
            双管并排对比
          </button>
          <button
            type="button"
            className={viewMode === 'closed' ? 'three-pill three-pill--active' : 'three-pill'}
            onClick={() => setViewMode('closed')}
          >
            聚焦闭口薄壁管
          </button>
          <button
            type="button"
            className={viewMode === 'open' ? 'three-pill three-pill--active' : 'three-pill'}
            onClick={() => setViewMode('open')}
          >
            聚焦开口纵缝管
          </button>
        </div>

        <label className="three-slider">
          <span>
            外加扭矩 T = <strong>{fmt(torque, 1)}</strong>
          </span>
          <input
            type="range"
            min={0}
            max={10}
            step={0.2}
            value={torque}
            onChange={(e) => setTorque(parseFloat(e.target.value))}
          />
        </label>
        <label className="three-slider">
          <span>
            壁厚比 t/R = <strong>{fmt(tOverR, 2)}</strong>
          </span>
          <input
            type="range"
            min={0.04}
            max={0.2}
            step={0.01}
            value={tOverR}
            onChange={(e) => setTOverR(parseFloat(e.target.value))}
          />
        </label>

        <span className="three-metric num">
          φ_开 / φ_闭 = 3(R/t)² = {fmt(stiffnessRatio, 1)} 倍 · τ_开 / τ_闭 = 3(R/t) = {fmt(stressRatio, 1)} 倍
        </span>
      </div>
    </div>
  );
}

/* ============================================================================
 * 5. zpy-buckling — 3D Slender Euler Column Buckling across 4 End Conditions
 * ========================================================================== */
type EndConditionId = 'pp' | 'ffree' | 'fp' | 'ff';
type SectionAspectId = 'square' | 'wide' | 'tall';

interface EndConditionSpec {
  id: EndConditionId;
  label: string;
  mu: number;
  bottomType: 'pinned' | 'fixed';
  topType: 'pinned' | 'fixed' | 'free';
  inflections: number[];
}

const END_CONDITIONS: Record<EndConditionId, EndConditionSpec> = {
  pp: {
    id: 'pp',
    label: '两端铰支 μ=1',
    mu: 1.0,
    bottomType: 'pinned',
    topType: 'pinned',
    inflections: [],
  },
  ffree: {
    id: 'ffree',
    label: '一端固定一端自由 μ=2',
    mu: 2.0,
    bottomType: 'fixed',
    topType: 'free',
    inflections: [],
  },
  fp: {
    id: 'fp',
    label: '一端固定一端铰支 μ=0.7',
    mu: 0.6992,
    bottomType: 'fixed',
    topType: 'pinned',
    inflections: [0.3008],
  },
  ff: {
    id: 'ff',
    label: '两端固定 μ=0.5',
    mu: 0.5,
    bottomType: 'fixed',
    topType: 'fixed',
    inflections: [0.25, 0.75],
  },
};

const FP_LAMBDA = 4.4934094579;
// Exact normalization factor for fixed-pinned mode f(xi) = sin(l*xi) - l*cos(l*xi) - l*xi + l
const FP_MAX = (() => {
  let mx = 1;
  for (let i = 0; i <= 200; i++) {
    const xi = i / 200;
    const val = Math.abs(
      Math.sin(FP_LAMBDA * xi) - FP_LAMBDA * Math.cos(FP_LAMBDA * xi) - FP_LAMBDA * xi + FP_LAMBDA,
    );
    if (val > mx) mx = val;
  }
  return mx;
})();

function evalBucklingMode(cond: EndConditionId, xi: number): number {
  if (cond === 'pp') return Math.sin(Math.PI * xi);
  if (cond === 'ffree') return 1 - Math.cos(0.5 * Math.PI * xi);
  if (cond === 'ff') return 0.5 * (1 - Math.cos(2 * Math.PI * xi));
  const raw =
    Math.sin(FP_LAMBDA * xi) -
    FP_LAMBDA * Math.cos(FP_LAMBDA * xi) -
    FP_LAMBDA * xi +
    FP_LAMBDA;
  return raw / FP_MAX;
}

function BucklingColumn3DScene() {
  const [endCond, setEndCond] = useState<EndConditionId>('pp');
  const [loadRatio, setLoadRatio] = useState(1.38);
  const [aspect, setAspect] = useState<SectionAspectId>('wide');

  const paramsRef = useRef({ endCond, loadRatio, aspect });
  paramsRef.current = { endCond, loadRatio, aspect };
  const syncRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    syncRef.current?.();
  }, [endCond, loadRatio, aspect]);

  const spec = END_CONDITIONS[endCond];
  const pcrRel = 1 / (spec.mu * spec.mu);
  const isBuckled = loadRatio > 1.0;
  const weakAxisText =
    aspect === 'wide'
      ? '沿 Z 方向弯曲失稳，绕弱主轴 X 转动'
      : aspect === 'tall'
        ? '沿 X 方向弯曲失稳，绕弱主轴 Z 转动'
        : '两主惯性矩相等，演示沿 X 方向失稳';

  const buildScene = useCallback((THREE: ThreeModule, scene: ThreeNS.Scene) => {
    const L = 3.5;
    const y0 = -1.75;
    const nSeg = 52;

    addCoordinateAxes3D(THREE, scene, 1.35, ['X', 'Y 柱轴', 'Z'], true);

    // Ghost undeformed centerline
    const ghostLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, y0, 0),
        new THREE.Vector3(0, y0 + L, 0),
      ]),
      new THREE.LineDashedMaterial({ color: 0x64748b, dashSize: 0.1, gapSize: 0.08 }),
    );
    ghostLine.computeLineDistances();
    scene.add(ghostLine);

    // Pre-allocate extruded rectangular prism column (4 separate faces for crisp architectural edges!)
    // 4 faces * 2 verts per face per station = 8 verts per station
    const vertsPerStation = 8;
    const totalVerts = (nSeg + 1) * vertsPerStation;
    const colPos = new Float32Array(totalVerts * 3);
    const colRgb = new Float32Array(totalVerts * 3);
    const colIdx: number[] = [];
    for (let i = 0; i < nSeg; i++) {
      const base = i * vertsPerStation;
      const next = (i + 1) * vertsPerStation;
      for (let f = 0; f < 4; f++) {
        const a = base + f * 2;
        const b = base + f * 2 + 1;
        const c = next + f * 2 + 1;
        const d = next + f * 2;
        colIdx.push(a, b, d, b, c, d);
      }
    }
    const columnGeo = new THREE.BufferGeometry();
    columnGeo.setAttribute('position', new THREE.BufferAttribute(colPos, 3));
    columnGeo.setAttribute('color', new THREE.BufferAttribute(colRgb, 3));
    columnGeo.setIndex(colIdx);

    const columnMesh = new THREE.Mesh(
      columnGeo,
      new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, side: THREE.DoubleSide }),
    );
    scene.add(columnMesh);

    // Floor foundation plinth
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.7 });
    const floorBlock = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 1.8), floorMat);
    floorBlock.position.set(0, y0 - 0.34, 0);
    scene.add(floorBlock);

    const clampMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.32, metalness: 0.85 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.88 });

    // Bottom fixture variants
    const fixedBottomGroup = new THREE.Group();
    fixedBottomGroup.position.set(0, y0, 0);
    const bClamp = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.36, 0.95), clampMat);
    bClamp.position.set(0, -0.1, 0);
    fixedBottomGroup.add(bClamp);
    for (const sx of [-0.34, 0.34]) {
      for (const sz of [-0.34, 0.34]) {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 6), brassMat);
        bolt.position.set(sx, 0.12, sz);
        fixedBottomGroup.add(bolt);
      }
    }
    scene.add(fixedBottomGroup);

    const pinnedBottomGroup = new THREE.Group();
    pinnedBottomGroup.position.set(0, y0, 0);
    const pBase = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.86), clampMat);
    pBase.position.set(0, -0.2, 0);
    pinnedBottomGroup.add(pBase);
    for (const offset of [-0.26, 0.26]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.08), clampMat);
      ear.position.set(0, -0.02, offset);
      pinnedBottomGroup.add(ear);
    }
    const bPin = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.68, 20), brassMat);
    bPin.rotation.x = Math.PI / 2;
    pinnedBottomGroup.add(bPin);
    scene.add(pinnedBottomGroup);

    // Top fixture variants (move dynamically with top tip!)
    const topAnchorGroup = new THREE.Group();
    scene.add(topAnchorGroup);

    const fixedTopGroup = new THREE.Group();
    const tClamp = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.32, 0.92), clampMat);
    tClamp.position.set(0, 0.12, 0);
    fixedTopGroup.add(tClamp);
    topAnchorGroup.add(fixedTopGroup);

    const pinnedTopGroup = new THREE.Group();
    for (const offset of [-0.26, 0.26]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.28, 0.08), clampMat);
      ear.position.set(0, 0.06, offset);
      pinnedTopGroup.add(ear);
    }
    const tPin = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.68, 20), brassMat);
    tPin.rotation.x = Math.PI / 2;
    pinnedTopGroup.add(tPin);
    const tCap = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.12, 0.78), clampMat);
    tCap.position.set(0, 0.22, 0);
    pinnedTopGroup.add(tCap);
    topAnchorGroup.add(pinnedTopGroup);

    const freeTopGroup = new THREE.Group();
    const fCap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.46), brassMat);
    fCap.position.set(0, 0.05, 0);
    freeTopGroup.add(fCap);
    topAnchorGroup.add(freeTopGroup);

    // Vertical compressive load arrow P pressing on top cap
    const loadArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, -1, 0),
      new THREE.Vector3(0, y0 + L + 1.15, 0),
      0.85,
      0x38bdf8,
      0.24,
      0.13,
    );
    scene.add(loadArrow);
    const lblP = makeSpriteLabel(THREE, '轴向压力 P', '#93C5FD', 0.42);
    scene.add(lblP);

    // Inflection point spheres (M = 0)
    const inflSpheres = [0, 1].map(() => {
      const sp = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 18, 16),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
      );
      sp.visible = false;
      scene.add(sp);
      return sp;
    });
    const inflLbl = makeSpriteLabel(THREE, '拐点 M=0', '#7DD3FC', 0.36);
    inflLbl.visible = false;
    scene.add(inflLbl);

    const updateColumn = (vibFactor: number) => {
      const p = paramsRef.current;
      const condSpec = END_CONDITIONS[p.endCond];

      const halfX = p.aspect === 'wide' ? 0.2 : p.aspect === 'tall' ? 0.075 : 0.13;
      const halfZ = p.aspect === 'wide' ? 0.075 : p.aspect === 'tall' ? 0.2 : 0.13;
      const buckleInZ = p.aspect === 'wide';

      // Align pin clevis rotation to buckling axis so pin axis is perpendicular to buckling plane
      pinnedBottomGroup.rotation.y = buckleInZ ? Math.PI / 2 : 0;
      pinnedTopGroup.rotation.y = buckleInZ ? Math.PI / 2 : 0;

      fixedBottomGroup.visible = condSpec.bottomType === 'fixed';
      pinnedBottomGroup.visible = condSpec.bottomType === 'pinned';
      fixedTopGroup.visible = condSpec.topType === 'fixed';
      pinnedTopGroup.visible = condSpec.topType === 'pinned';
      freeTopGroup.visible = condSpec.topType === 'free';

      // Supercritical pitchfork buckling amplitude
      const excess = Math.max(0, p.loadRatio - 1.0);
      const baseAmp = excess > 0 ? clamp(0.68 * Math.sqrt(excess), 0, 0.78) * vibFactor : 0;

      // Sample centerline, slope, curvature & axial arc-length shortening
      const ds = 1 / nSeg;
      const ws = new Float32Array(nSeg + 1);
      const ys = new Float32Array(nSeg + 1);
      const slopes = new Float32Array(nSeg + 1);
      const curvs = new Float32Array(nSeg + 1);

      let shorten = 0;
      for (let i = 0; i <= nSeg; i++) {
        const xi = i * ds;
        ws[i] = baseAmp * evalBucklingMode(p.endCond, xi);
      }
      let maxCurv = 1e-4;
      for (let i = 0; i <= nSeg; i++) {
        const iPrev = Math.max(0, i - 1);
        const iNext = Math.min(nSeg, i + 1);
        const dXi = (iNext - iPrev) * ds;
        const dwDy = (ws[iNext] - ws[iPrev]) / (dXi * L);
        slopes[i] = Math.atan(dwDy);
        if (i > 0) {
          shorten += 0.5 * dwDy * dwDy * (ds * L);
        }
        ys[i] = y0 + i * ds * L - shorten;

        if (i > 0 && i < nSeg) {
          const d2 = Math.abs(ws[i + 1] - 2 * ws[i] + ws[i - 1]) / ((ds * L) ** 2);
          curvs[i] = d2;
          if (d2 > maxCurv) maxCurv = d2;
        }
      }
      curvs[0] = curvs[1];
      curvs[nSeg] = curvs[nSeg - 1];

      const posAttr = columnGeo.getAttribute('position') as ThreeNS.BufferAttribute;
      const rgbAttr = columnGeo.getAttribute('color') as ThreeNS.BufferAttribute;

      const preStressHeat = clamp(p.loadRatio * 0.38, 0, 0.45);

      for (let i = 0; i <= nSeg; i++) {
        const cx = buckleInZ ? 0 : ws[i];
        const cy = ys[i];
        const cz = buckleInZ ? ws[i] : 0;
        const sl = slopes[i];
        const cSl = Math.cos(sl);
        const sSl = Math.sin(sl);

        // Local cross-section basis vectors (ex, ez) perpendicular to buckled tangent
        let exX = 1;
        let exY = 0;
        let ezY = 0;
        let ezZ = 1;
        if (buckleInZ) {
          ezZ = cSl;
          ezY = -sSl;
        } else {
          exX = cSl;
          exY = -sSl;
        }

        // 4 corners in CCW order around cross-section
        const c0 = [cx - halfX * exX, cy - halfX * exY - halfZ * ezY, cz - halfZ * ezZ];
        const c1 = [cx + halfX * exX, cy + halfX * exY - halfZ * ezY, cz - halfZ * ezZ];
        const c2 = [cx + halfX * exX, cy + halfX * exY + halfZ * ezY, cz + halfZ * ezZ];
        const c3 = [cx - halfX * exX, cy - halfX * exY + halfZ * ezY, cz + halfZ * ezZ];
        const pairs = [
          [c0, c1],
          [c1, c2],
          [c2, c3],
          [c3, c0],
        ];

        const curvHeat = excess > 0 ? clamp(curvs[i] / maxCurv, 0, 1) : 0;
        const r = clamp(0.42 + 0.56 * curvHeat + 0.14 * preStressHeat, 0, 1);
        const g = clamp(0.55 - 0.25 * curvHeat + 0.08 * preStressHeat, 0.15, 1);
        const b = clamp(0.68 - 0.52 * curvHeat - 0.12 * preStressHeat, 0.14, 1);

        const baseV = i * vertsPerStation;
        for (let f = 0; f < 4; f++) {
          const [pA, pB] = pairs[f];
          posAttr.setXYZ(baseV + f * 2, pA[0], pA[1], pA[2]);
          posAttr.setXYZ(baseV + f * 2 + 1, pB[0], pB[1], pB[2]);
          rgbAttr.setXYZ(baseV + f * 2, r, g, b);
          rgbAttr.setXYZ(baseV + f * 2 + 1, r, g, b);
        }
      }
      posAttr.needsUpdate = true;
      rgbAttr.needsUpdate = true;
      columnGeo.computeVertexNormals();

      // Update top anchor & vertical load arrow
      const topX = buckleInZ ? 0 : ws[nSeg];
      const topY = ys[nSeg];
      const topZ = buckleInZ ? ws[nSeg] : 0;
      topAnchorGroup.position.set(topX, topY, topZ);
      if (condSpec.topType === 'free') {
        freeTopGroup.rotation.set(buckleInZ ? slopes[nSeg] : 0, 0, buckleInZ ? 0 : -slopes[nSeg]);
      }

      const arrowLen = clamp(0.55 + p.loadRatio * 0.26, 0.55, 1.12);
      const topClear = condSpec.topType === 'free' ? 0.14 : 0.34;
      loadArrow.position.set(topX, topY + topClear + arrowLen, topZ);
      loadArrow.setLength(arrowLen, 0.22, 0.12);
      loadArrow.setColor(excess > 0 ? 0xff5c5c : 0x38bdf8);
      lblP.position.set(topX + 0.45, topY + topClear + arrowLen * 0.65, topZ);

      // Update inflection point markers
      inflSpheres.forEach((sp, idx) => {
        const xi = condSpec.inflections[idx];
        if (xi !== undefined && excess > 0) {
          const st = Math.round(xi * nSeg);
          sp.visible = true;
          sp.position.set(buckleInZ ? 0 : ws[st], ys[st], buckleInZ ? ws[st] : 0);
        } else {
          sp.visible = false;
        }
      });
      if (condSpec.inflections.length > 0 && excess > 0) {
        const st0 = Math.round(condSpec.inflections[0] * nSeg);
        inflLbl.visible = true;
        inflLbl.position.set(
          (buckleInZ ? 0 : ws[st0]) + 0.55,
          ys[st0],
          (buckleInZ ? ws[st0] : 0) + 0.25,
        );
      } else {
        inflLbl.visible = false;
      }
    };

    syncRef.current = () => updateColumn(1.0);
    syncRef.current();

    return {
      onFrame: (elapsed: number) => {
        if (paramsRef.current.loadRatio > 1.0) {
          const vib = 1.0 + 0.055 * Math.sin(elapsed * 4.2);
          updateColumn(vib);
        }
      },
      dispose: () => {
        syncRef.current = null;
      },
    };
  }, []);

  return (
    <div className="three-lab-block">
      <ThreeViewport
        buildScene={buildScene}
        rebuildKey="zpy-buckling-v1"
        height={375}
        cameraPos={[3.9, 1.55, 4.35]}
        cameraTarget={[0, 0.15, 0]}
        backdrop="space"
        badge={`3D 欧拉压杆失稳 · ${spec.label} · P/P_cr = ${fmt(loadRatio, 2)} · ${isBuckled ? '超临界屈曲' : '直线稳定'}`}
        ariaLabel="三维细长欧拉压杆在四种端约束与矩形截面弱轴方向下的失稳屈曲形态交互模型"
      />
      <div className="three-lab-controls">
        <div className="three-pill-row">
          {(Object.values(END_CONDITIONS) as EndConditionSpec[]).map((item) => (
            <button
              key={item.id}
              type="button"
              className={endCond === item.id ? 'three-pill three-pill--active' : 'three-pill'}
              onClick={() => setEndCond(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="three-pill-row">
          <button
            type="button"
            className={aspect === 'square' ? 'three-pill three-pill--active' : 'three-pill'}
            onClick={() => setAspect('square')}
          >
            正方形截面 b/h = 1.0
          </button>
          <button
            type="button"
            className={aspect === 'wide' ? 'three-pill three-pill--active' : 'three-pill'}
            onClick={() => setAspect('wide')}
          >
            扁矩形 b/h = 2.6 · 弱轴沿 X
          </button>
          <button
            type="button"
            className={aspect === 'tall' ? 'three-pill three-pill--active' : 'three-pill'}
            onClick={() => setAspect('tall')}
          >
            立矩形 b/h = 0.38 · 弱轴沿 Z
          </button>
        </div>

        <label className="three-slider">
          <span>
            荷载比 P / P_cr = <strong>{fmt(loadRatio, 2)}</strong>
          </span>
          <input
            type="range"
            min={0.2}
            max={2.2}
            step={0.04}
            value={loadRatio}
            onChange={(e) => setLoadRatio(parseFloat(e.target.value))}
          />
        </label>

        <span className="three-metric num">
          临界力倍比 P_cr / P_0 = {fmt(pcrRel, 2)} · {weakAxisText}
        </span>
      </div>
    </div>
  );
}

/* ============================================================================
 * 6. zpy-compound — 3D Rotating Turntable & Coriolis Acceleration 2 ω × v_r
 * ========================================================================== */
function CoriolisTurntable3DScene() {
  const [omega, setOmega] = useState(1.2);
  const [vr, setVr] = useState(0.9);
  const [showTrail, setShowTrail] = useState(true);

  const paramsRef = useRef({ omega, vr, showTrail });
  paramsRef.current = { omega, vr, showTrail };
  const syncRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    syncRef.current?.();
  }, [omega, vr, showTrail]);

  const aCorMag = 2 * Math.abs(omega * vr);
  const corDirText =
    aCorMag < 0.05
      ? '角速度或相对速度为零，科氏加速度消失'
      : omega * vr > 0
        ? '2ω×v_r 沿逆时针切向，推动滑块贴紧槽壁'
        : '2ω×v_r 沿顺时针切向，方向随右手定则反转';

  const buildScene = useCallback((THREE: ThreeModule, scene: ThreeNS.Scene) => {
    const R_DISK = 2.45;
    const R_MIN = 0.34;
    const R_MAX = 2.18;

    // Subtle fixed laboratory ground grid
    const labRing = new THREE.Mesh(
      new THREE.RingGeometry(R_DISK + 0.14, R_DISK + 0.19, 72),
      new THREE.MeshBasicMaterial({ color: 0x334155, side: THREE.DoubleSide }),
    );
    labRing.rotation.x = -Math.PI / 2;
    labRing.position.y = -0.09;
    scene.add(labRing);

    // Central spindle & vertical 3D angular velocity arrow omega along Z (Three.js Y)
    const spindle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.16, 0.45, 24),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.3, metalness: 0.85 }),
    );
    spindle.position.y = 0.06;
    scene.add(spindle);

    const omegaArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0.2, 0),
      1.75,
      0x38bdf8,
      0.24,
      0.12,
    );
    scene.add(omegaArrow);
    const lblOmega = makeSpriteLabel(THREE, 'ω 角速度', '#7DD3FC', 0.44);
    lblOmega.position.set(0.45, 2.05, 0);
    scene.add(lblOmega);

    // Rotating circular arc around spindle showing rotation sense
    const spinArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.024, 10, 40, Math.PI * 1.45),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    );
    spinArc.rotation.x = Math.PI / 2;
    spinArc.position.y = 0.92;
    scene.add(spinArc);

    // === Rotating Turntable Group (rotation.y = +theta => CCW viewed from +Y) ===
    const turntableGroup = new THREE.Group();
    scene.add(turntableGroup);

    const diskMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(R_DISK, R_DISK + 0.06, 0.16, 64),
      new THREE.MeshStandardMaterial({
        color: 0x1a2335,
        roughness: 0.45,
        metalness: 0.65,
      }),
    );
    diskMesh.position.y = -0.08;
    turntableGroup.add(diskMesh);

    const rimTorus = new THREE.Mesh(
      new THREE.TorusGeometry(R_DISK, 0.045, 14, 72),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.3, metalness: 0.85 }),
    );
    rimTorus.rotation.x = Math.PI / 2;
    rimTorus.position.y = 0;
    turntableGroup.add(rimTorus);

    // Concentric radius calibration circles & 12 radial spokes on turntable top
    for (const rad of [0.8, 1.45, 2.1]) {
      const rRing = new THREE.Mesh(
        new THREE.RingGeometry(rad - 0.012, rad + 0.012, 64),
        new THREE.MeshBasicMaterial({ color: 0x334155, side: THREE.DoubleSide }),
      );
      rRing.rotation.x = -Math.PI / 2;
      rRing.position.y = 0.004;
      turntableGroup.add(rRing);
    }
    const spokePts: ThreeNS.Vector3[] = [];
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      spokePts.push(new THREE.Vector3(0.32 * Math.cos(a), 0.005, 0.32 * Math.sin(a)));
      spokePts.push(new THREE.Vector3((R_DISK - 0.08) * Math.cos(a), 0.005, (R_DISK - 0.08) * Math.sin(a)));
    }
    turntableGroup.add(
      new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(spokePts),
        new THREE.LineBasicMaterial({ color: 0x334155, transparent: true, opacity: 0.65 }),
      ),
    );

    // Raised radial twin-rail slotted arm along local +X
    const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.86 });
    for (const zOff of [-0.15, 0.15]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.1, 0.055), railMat);
      rail.position.set(1.26, 0.05, zOff);
      turntableGroup.add(rail);
    }
    const endStop = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.14, 0.36),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.8 }),
    );
    endStop.position.set(2.33, 0.07, 0);
    turntableGroup.add(endStop);

    const slotFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(2.04, 0.24),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide }),
    );
    slotFloor.rotation.x = -Math.PI / 2;
    slotFloor.position.set(1.26, 0.008, 0);
    turntableGroup.add(slotFloor);

    // === Sliding Bead Group inside local radial slot ===
    const beadGroup = new THREE.Group();
    beadGroup.position.set(1.2, 0.16, 0);
    turntableGroup.add(beadGroup);

    const beadMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.155, 26, 20),
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.18,
        metalness: 0.88,
        emissive: 0x334155,
        emissiveIntensity: 0.25,
      }),
    );
    beadGroup.add(beadMesh);

    const beadCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.165, 0.026, 12, 32),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.85 }),
    );
    beadCollar.rotation.x = Math.PI / 2;
    beadGroup.add(beadCollar);

    // Relative velocity arrow v_r (along local +-X)
    const vrArrow = new THREE.ArrowHelper(
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, 0, 0),
      0.95,
      0x4ade80,
      0.2,
      0.1,
    );
    beadGroup.add(vrArrow);
    const lblVr = makeSpriteLabel(THREE, 'v_r', '#86EFAC', 0.38);
    beadGroup.add(lblVr);

    // Glowing orthogonal Coriolis acceleration arrow a_C = 2 omega x v_r (along local +-Z)
    const aCorArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(0, 0, 0),
      1.25,
      0xff5e3a,
      0.24,
      0.13,
    );
    beadGroup.add(aCorArrow);
    const lblCor = makeSpriteLabel(THREE, 'a_C = 2ω×v_r', '#FF9F87', 0.42);
    beadGroup.add(lblCor);

    // Centripetal convective acceleration a_e = -omega^2 r e_r (inward along -X)
    const aeArrow = new THREE.ArrowHelper(
      new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(0, -0.04, 0),
      0.7,
      0x818cf8,
      0.16,
      0.085,
    );
    beadGroup.add(aeArrow);
    const lblAe = makeSpriteLabel(THREE, 'a_e 向心', '#C7D2FE', 0.34);
    beadGroup.add(lblAe);

    // Right-angle bracket between v_r and a_C demonstrating 90-degree orthogonality
    const orthoPts = new Float32Array(9);
    const orthoGeo = new THREE.BufferGeometry();
    orthoGeo.setAttribute('position', new THREE.BufferAttribute(orthoPts, 3));
    const orthoCorner = new THREE.Line(orthoGeo, new THREE.LineBasicMaterial({ color: 0xfde047 }));
    beadGroup.add(orthoCorner);

    // Absolute inertial-frame spiral trajectory trail
    const MAX_TRAIL = 150;
    const trailPos = new Float32Array(MAX_TRAIL * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
    trailGeo.setDrawRange(0, 0);
    const trailLine = new THREE.Line(
      trailGeo,
      new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.85 }),
    );
    scene.add(trailLine);

    let diskAngle = 0.45;
    let beadR = 1.1;
    let trailCount = 0;

    const resetTrail = () => {
      trailCount = 0;
      trailGeo.setDrawRange(0, 0);
    };

    const pushTrailPoint = (rVal: number, thetaVal: number) => {
      // Three.js rotation.y = +thetaVal maps local (r, y, 0) -> (r cos theta, y, -r sin theta)
      const wx = rVal * Math.cos(thetaVal);
      const wy = 0.16;
      const wz = -rVal * Math.sin(thetaVal);
      const attr = trailGeo.getAttribute('position') as ThreeNS.BufferAttribute;
      if (trailCount < MAX_TRAIL) {
        attr.setXYZ(trailCount, wx, wy, wz);
        trailCount += 1;
      } else {
        for (let i = 0; i < MAX_TRAIL - 1; i++) {
          attr.setXYZ(i, attr.getX(i + 1), attr.getY(i + 1), attr.getZ(i + 1));
        }
        attr.setXYZ(MAX_TRAIL - 1, wx, wy, wz);
      }
      attr.needsUpdate = true;
      trailGeo.setDrawRange(0, trailCount);
    };

    const updateVectors = () => {
      const p = paramsRef.current;
      turntableGroup.rotation.y = diskAngle;
      beadGroup.position.x = beadR;
      trailLine.visible = p.showTrail;

      // Vertical omega vector (flips cleanly between +Y and -Y when omega reverses!)
      const wAbs = Math.abs(p.omega);
      omegaArrow.visible = wAbs > 0.05;
      spinArc.visible = wAbs > 0.05;
      if (wAbs > 0.05) {
        const wSign = p.omega >= 0 ? 1 : -1;
        const wLen = clamp(0.65 + wAbs * 0.55, 0.65, 2.0);
        omegaArrow.position.set(0, wSign > 0 ? 0.18 : -0.18, 0);
        omegaArrow.setDirection(new THREE.Vector3(0, wSign, 0));
        omegaArrow.setLength(wLen, 0.24, 0.12);
        lblOmega.position.set(0.45, wSign * (wLen + 0.34), 0);
        spinArc.position.y = wSign * 0.72;
      } else {
        lblOmega.position.set(0.45, 0.85, 0);
      }

      // Relative velocity v_r along local +-X
      const vrAbs = Math.abs(p.vr);
      vrArrow.visible = vrAbs > 0.04;
      lblVr.visible = vrAbs > 0.04;
      const vrSign = p.vr >= 0 ? 1 : -1;
      if (vrAbs > 0.04) {
        const vLen = clamp(0.35 + vrAbs * 0.45, 0.35, 1.2);
        vrArrow.setDirection(new THREE.Vector3(vrSign, 0, 0));
        vrArrow.setLength(vLen, 0.18, 0.09);
        lblVr.position.set(vrSign * (vLen + 0.26), 0.24, 0);
      }

      // Coriolis acceleration a_C = 2 omega x v_r = (0, 0, -2 * omega * vr) in Three.js turntable coords!
      const corVal = 2 * p.omega * p.vr;
      const corAbs = Math.abs(corVal);
      aCorArrow.visible = corAbs > 0.05;
      lblCor.visible = corAbs > 0.05;
      orthoCorner.visible = corAbs > 0.05;
      if (corAbs > 0.05) {
        const zSign = corVal > 0 ? -1 : 1; // +omega, +vr => -Z (+e_theta, CCW tangent!)
        const cLen = clamp(0.42 + corAbs * 0.26, 0.42, 1.65);
        aCorArrow.setDirection(new THREE.Vector3(0, 0, zSign));
        aCorArrow.setLength(cLen, 0.24, 0.13);
        lblCor.position.set(0.2, 0.34, zSign * (cLen + 0.34));

        // 90-degree orthogonality corner bracket
        const sq = 0.22;
        const oAttr = orthoGeo.getAttribute('position') as ThreeNS.BufferAttribute;
        oAttr.setXYZ(0, vrSign * sq, 0.01, 0);
        oAttr.setXYZ(1, vrSign * sq, 0.01, zSign * sq);
        oAttr.setXYZ(2, 0, 0.01, zSign * sq);
        oAttr.needsUpdate = true;
      }

      // Centripetal acceleration a_e = -omega^2 r e_r (inward along -X)
      const aeMag = p.omega * p.omega * beadR;
      aeArrow.visible = aeMag > 0.12;
      lblAe.visible = aeMag > 0.12;
      if (aeMag > 0.12) {
        const aeLen = clamp(0.28 + aeMag * 0.13, 0.28, 1.05);
        aeArrow.setDirection(new THREE.Vector3(-1, 0, 0));
        aeArrow.setLength(aeLen, 0.15, 0.08);
        lblAe.position.set(-aeLen - 0.25, -0.22, 0.22);
      }
    };

    syncRef.current = () => {
      updateVectors();
    };
    syncRef.current();

    return {
      onFrame: (_elapsed: number, dt: number) => {
        const p = paramsRef.current;
        diskAngle += p.omega * dt;
        beadR += p.vr * 0.58 * dt;
        spinArc.rotation.z = -diskAngle * 1.4;

        if (beadR > R_MAX) {
          beadR = R_MIN;
          resetTrail();
        } else if (beadR < R_MIN) {
          beadR = R_MAX;
          resetTrail();
        }
        pushTrailPoint(beadR, diskAngle);
        updateVectors();
      },
      dispose: () => {
        syncRef.current = null;
      },
    };
  }, []);

  return (
    <div className="three-lab-block">
      <ThreeViewport
        buildScene={buildScene}
        rebuildKey="zpy-compound-v1"
        height={365}
        cameraPos={[3.8, 3.65, 4.1]}
        cameraTarget={[0, 0.2, 0]}
        backdrop="space"
        defaultAutoRotate={false}
        badge={`3D 旋转圆盘科氏加速度 · ω = ${fmt(omega, 1)} rad/s · v_r = ${fmt(vr, 1)} m/s · |a_C| = ${fmt(aCorMag, 2)} m/s²`}
        ariaLabel="三维旋转圆盘与径向滑槽滑块演示科氏加速度右手定则正交方向模型"
      />
      <div className="three-lab-controls">
        <div className="three-pill-row">
          <button
            type="button"
            className="three-pill"
            onClick={() => setOmega((w) => -w)}
          >
            反转转盘角速度 ω
          </button>
          <button
            type="button"
            className="three-pill"
            onClick={() => setVr((v) => -v)}
          >
            反转滑块相对速度 v_r
          </button>
          <button
            type="button"
            className={showTrail ? 'three-pill three-pill--active' : 'three-pill'}
            onClick={() => setShowTrail((t) => !t)}
          >
            {showTrail ? '已显示惯性系绝对轨迹' : '显示惯性系绝对轨迹'}
          </button>
        </div>

        <label className="three-slider">
          <span>
            转盘角速度 ω = <strong>{fmt(omega, 1)} rad/s</strong>
          </span>
          <input
            type="range"
            min={-2.4}
            max={2.4}
            step={0.1}
            value={omega}
            onChange={(e) => setOmega(parseFloat(e.target.value))}
          />
        </label>
        <label className="three-slider">
          <span>
            径向相对速度 v_r = <strong>{fmt(vr, 1)} m/s</strong>
          </span>
          <input
            type="range"
            min={-1.8}
            max={1.8}
            step={0.1}
            value={vr}
            onChange={(e) => setVr(parseFloat(e.target.value))}
          />
        </label>

        <span className="three-metric num">
          |a_C| = 2|ω v_r| = {fmt(aCorMag, 2)} m/s² · {corDirText}
        </span>
      </div>
    </div>
  );
}

export const THREE_SCENES: Record<string, ComponentType> = {
  'zpy-euler': EulerGimbal3DScene,
  'zpy-mohr': MohrYield3DScene,
  'zpy-combined-loading': CombinedLoading3DScene,
  'zpy-torsion-deflection': TorsionTube3DScene,
  'zpy-buckling': BucklingColumn3DScene,
  'zpy-compound': CoriolisTurntable3DScene,
};
