import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { useTheme } from '../lib/theme';

export type Capability3DKind = 'radar' | 'alerts' | 'observatory' | 'ai' | 'zerotrust';

interface BuiltScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  update: (elapsed: number, dt: number, isDark: boolean) => void;
  dispose: () => void;
}

const SNAPSHOT_SIZE = 512;

interface SharedEngine {
  renderer: THREE.WebGLRenderer;
  envTarget: THREE.WebGLRenderTarget;
  pmrem: THREE.PMREMGenerator;
  snapshots: Map<string, string>;
  scenes: Map<Capability3DKind, BuiltScene>;
  rafId: number;
  activeHost: HTMLElement | null;
  activeKind: Capability3DKind | null;
  activeIsDark: boolean;
  lastTime: number;
  elapsedByKind: Map<Capability3DKind, number>;
  refCount: number;
}

let sharedEngine: SharedEngine | null = null;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function getOrCreateEngine(): SharedEngine | null {
  if (typeof window === 'undefined') return null;
  if (sharedEngine) return sharedEngine;

  try {
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'default',
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(SNAPSHOT_SIZE, SNAPSHOT_SIZE, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.pointerEvents = 'none';

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);

    sharedEngine = {
      renderer,
      envTarget,
      pmrem,
      snapshots: new Map(),
      scenes: new Map(),
      rafId: 0,
      activeHost: null,
      activeKind: null,
      activeIsDark: false,
      lastTime: performance.now(),
      elapsedByKind: new Map(),
      refCount: 0,
    };
    return sharedEngine;
  } catch {
    return null;
  }
}

function createBaseStage(envTex: THREE.Texture, isDark: boolean) {
  const scene = new THREE.Scene();
  scene.environment = envTex;

  const hemi = new THREE.HemisphereLight(
    isDark ? 0xcbd5ff : 0xffffff,
    isDark ? 0x1e293b : 0xcbd5e1,
    isDark ? 0.9 : 1.05
  );
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xffffff, isDark ? 1.5 : 1.7);
  key.position.set(4, 5, 6);
  scene.add(key);

  const rim = new THREE.DirectionalLight(0x60a5fa, isDark ? 1.35 : 0.85);
  rim.position.set(-4, -2, -3);
  scene.add(rim);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
  camera.position.set(0, 0, 5.2);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  return {
    scene,
    camera,
    hemi,
    key,
    rim,
    trackGeo,
    trackMat,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

function applyThemeLights(
  hemi: THREE.HemisphereLight,
  key: THREE.DirectionalLight,
  rim: THREE.DirectionalLight,
  isDark: boolean
) {
  hemi.color.setHex(isDark ? 0xcbd5ff : 0xffffff);
  hemi.groundColor.setHex(isDark ? 0x1e293b : 0xcbd5e1);
  hemi.intensity = isDark ? 0.9 : 1.05;
  key.intensity = isDark ? 1.5 : 1.7;
  rim.intensity = isDark ? 1.35 : 0.85;
}

function makeSweepGradientTexture(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const cx = s / 2;
  const cy = s / 2;
  const r = s * 0.48;

  for (let i = 0; i < 64; i++) {
    const a0 = -Math.PI * 0.5 + (i / 64) * Math.PI * 0.55;
    const a1 = a0 + (Math.PI * 0.55) / 60;
    const t = i / 64;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, a0, a1);
    ctx.closePath();
    ctx.fillStyle = `rgba(0, 113, 227, ${(t * t * 0.42).toFixed(3)})`;
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRadarScene(envTex: THREE.Texture, isDark: boolean): BuiltScene {
  const stage = createBaseStage(envTex, isDark);
  const { scene, camera, trackGeo, trackMat } = stage;
  camera.position.set(0, 0.25, 5.2);
  camera.lookAt(0, 0, 0);

  const root = new THREE.Group();
  root.rotation.x = 0.55;
  root.rotation.z = -0.18;
  scene.add(root);

  // Subtle frosted glass dish base
  const dishMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isDark ? 0x1e293b : 0xdbeafe,
      metalness: 0.15,
      roughness: 0.22,
      transparent: true,
      opacity: isDark ? 0.42 : 0.48,
      clearcoat: 0.9,
      side: THREE.DoubleSide,
    })
  );
  const dish = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(1.75, 64)), dishMat);
  root.add(dish);

  // Concentric brushed-titanium radar range rings
  const ringMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isDark ? 0x93c5fd : 0x64748b,
      metalness: 0.85,
      roughness: 0.24,
      transparent: true,
      opacity: 0.72,
    })
  );
  [0.52, 1.0, 1.48, 1.76].forEach((radius, idx) => {
    const ring = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(radius, idx === 3 ? 0.036 : 0.018, 16, 96)),
      ringMat
    );
    ring.position.z = 0.01;
    root.add(ring);
  });

  // Crosshair axes
  const axisMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: isDark ? 0x60a5fa : 0x0071e3,
      transparent: true,
      opacity: 0.26,
    })
  );
  const hAxis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.48, 0.014, 0.008)), axisMat);
  hAxis.position.z = 0.015;
  const vAxis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.014, 3.48, 0.008)), axisMat);
  vAxis.position.z = 0.015;
  root.add(hAxis, vAxis);

  // Center emitter hub
  const hubMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0071e3,
      emissive: 0x0071e3,
      emissiveIntensity: 0.45,
      metalness: 0.5,
      roughness: 0.2,
      clearcoat: 1,
    })
  );
  const hub = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.11, 24, 24)), hubMat);
  hub.position.z = 0.05;
  root.add(hub);

  // Rotating sweep wedge + crisp leading beam
  const sweepGroup = new THREE.Group();
  sweepGroup.position.z = 0.03;
  const sweepTex = makeSweepGradientTexture();
  const sweepMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: sweepTex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const sweepDisc = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(1.74, 64)), sweepMat);
  sweepGroup.add(sweepDisc);

  const armMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0071e3,
      emissiveIntensity: 0.9,
      roughness: 0.15,
    })
  );
  const arm = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.028, 1.74, 12)), armMat);
  arm.position.set(0.87, 0.0, 0.02);
  arm.rotation.z = Math.PI * 0.5;
  sweepGroup.add(arm);
  root.add(sweepGroup);

  // Phantom dependency blips (amber & critical red) that pulse when sweep passes
  const blipSpecs = [
    { angle: 0.65, radius: 1.24, color: 0xf59e0b },
    { angle: 2.05, radius: 0.86, color: 0xd70015 },
    { angle: 3.45, radius: 1.4, color: 0x0071e3 },
    { angle: 4.85, radius: 0.7, color: 0xf59e0b },
    { angle: 5.7, radius: 1.15, color: 0xd70015 },
  ];
  const blips = blipSpecs.map((b) => {
    const grp = new THREE.Group();
    grp.position.set(Math.cos(b.angle) * b.radius, Math.sin(b.angle) * b.radius, 0.06);
    const mat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: b.color,
        emissive: b.color,
        emissiveIntensity: 0.55,
        roughness: 0.2,
      })
    );
    const dot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.075, 20, 20)), mat);
    const pMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: b.color,
        transparent: true,
        opacity: 0.5,
      })
    );
    const pRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.13, 0.014, 12, 32)), pMat);
    grp.add(dot, pRing);
    root.add(grp);
    return { ...b, mat, pRing, pMat, dot };
  });

  // Start at a crisp photogenic sweep angle
  sweepGroup.rotation.z = 0.75;

  return {
    scene,
    camera,
    update: (elapsed, _dt, dark) => {
      applyThemeLights(stage.hemi, stage.key, stage.rim, dark);
      dishMat.color.setHex(dark ? 0x1e293b : 0xdbeafe);
      dishMat.opacity = dark ? 0.42 : 0.48;
      ringMat.color.setHex(dark ? 0x93c5fd : 0x64748b);
      axisMat.color.setHex(dark ? 0x60a5fa : 0x0071e3);

      const sweepAngle = 0.75 - elapsed * 1.45;
      sweepGroup.rotation.z = sweepAngle;
      root.rotation.x = 0.55 + Math.sin(elapsed * 0.9) * 0.06;

      const normSweep = ((sweepAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      for (const b of blips) {
        const diff = ((normSweep - b.angle) + Math.PI * 2) % (Math.PI * 2);
        const ping = Math.max(0, 1 - diff / 1.5);
        b.dot.scale.setScalar(1 + ping * 0.55);
        b.mat.emissiveIntensity = 0.35 + ping * 1.25;
        b.pRing.scale.setScalar(0.85 + (1 - ping) * 0.75 + ping * 0.25);
        b.pMat.opacity = 0.14 + ping * 0.68;
      }
    },
    dispose: () => {
      sweepTex.dispose();
      stage.dispose();
    },
  };
}

function buildAlertsScene(envTex: THREE.Texture, isDark: boolean): BuiltScene {
  const stage = createBaseStage(envTex, isDark);
  const { scene, camera, trackGeo, trackMat } = stage;
  camera.position.set(0.1, 0.2, 4.9);

  const root = new THREE.Group();
  root.rotation.y = -0.35;
  root.rotation.x = 0.15;
  scene.add(root);

  const bellPivot = new THREE.Group();
  bellPivot.position.set(0, 0.7, 0);
  root.add(bellPivot);

  // Sculpted flared bell via LatheGeometry
  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.22, -0.04),
    new THREE.Vector2(0.52, -0.25),
    new THREE.Vector2(0.66, -0.82),
    new THREE.Vector2(0.8, -1.25),
    new THREE.Vector2(1.06, -1.48),
    new THREE.Vector2(1.1, -1.56),
    new THREE.Vector2(0.95, -1.56),
  ];
  const bellMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isDark ? 0xfb923c : 0xea580c,
      metalness: 0.72,
      roughness: 0.22,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    })
  );
  const bell = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(pts, 48)), bellMat);
  bellPivot.add(bell);

  const metalMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isDark ? 0xe2e8f0 : 0x334155,
      metalness: 0.9,
      roughness: 0.2,
    })
  );
  const topLoop = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.19, 0.055, 16, 36)), metalMat);
  topLoop.position.set(0, 0.12, 0);
  bellPivot.add(topLoop);

  const clapper = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.22, 28, 28)), metalMat);
  clapper.position.set(0, -1.62, 0);
  bellPivot.add(clapper);

  // Unread red indicator orb perched on the bell shoulder
  const badgeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xd70015,
      emissive: 0xd70015,
      emissiveIntensity: 0.45,
      roughness: 0.16,
      clearcoat: 1,
    })
  );
  const badge = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.26, 28, 28)), badgeMat);
  badge.position.set(0.68, -0.35, 0.56);
  bellPivot.add(badge);

  // Concentric signal wave arcs
  const waves = [0, 1, 2].map((i) => {
    const wMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: isDark ? 0xfb923c : 0xc93400,
        transparent: true,
        opacity: 0.36 - i * 0.09,
      })
    );
    const arc = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.18 + i * 0.28, 0.026, 12, 48, Math.PI * 0.55)),
      wMat
    );
    arc.position.set(0, -0.05, -0.1);
    arc.rotation.z = -0.25;
    root.add(arc);
    return { arc, wMat, baseIdx: i };
  });

  return {
    scene,
    camera,
    update: (elapsed, _dt, dark) => {
      applyThemeLights(stage.hemi, stage.key, stage.rim, dark);
      bellMat.color.setHex(dark ? 0xfb923c : 0xea580c);
      metalMat.color.setHex(dark ? 0xe2e8f0 : 0x334155);

      bellPivot.rotation.z = Math.sin(elapsed * 5.2) * 0.18 * Math.exp(-((elapsed % 2.4) * 0.45));
      clapper.position.x = -Math.sin(elapsed * 5.2 - 0.3) * 0.12;
      badge.scale.setScalar(1 + Math.sin(elapsed * 4) * 0.08);
      waves.forEach(({ arc, wMat, baseIdx }) => {
        const cycle = (elapsed * 0.75 + baseIdx * 0.33) % 1;
        arc.scale.setScalar(0.85 + cycle * 0.52);
        wMat.color.setHex(dark ? 0xfb923c : 0xc93400);
        wMat.opacity = (1 - cycle) * 0.52;
      });
    },
    dispose: stage.dispose,
  };
}

function buildObservatoryScene(envTex: THREE.Texture, isDark: boolean): BuiltScene {
  const stage = createBaseStage(envTex, isDark);
  const { scene, camera, trackGeo, trackMat } = stage;
  camera.position.set(0, 0.2, 5.1);

  const root = new THREE.Group();
  root.rotation.x = 0.28;
  root.rotation.y = -0.25;
  scene.add(root);

  const coreMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isDark ? 0x4ade80 : 0x248a3d,
      emissive: 0x16a34a,
      emissiveIntensity: 0.25,
      metalness: 0.35,
      roughness: 0.18,
      clearcoat: 1,
    })
  );
  const core = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.46, 36, 36)), coreMat);
  root.add(core);

  const orbitRingMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isDark ? 0x86efac : 0x64748b,
      metalness: 0.88,
      roughness: 0.22,
    })
  );
  const ringA = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.42, 0.022, 16, 96)), orbitRingMat);
  ringA.rotation.x = Math.PI * 0.38;
  const ringB = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.12, 0.018, 16, 96)), orbitRingMat);
  ringB.rotation.y = Math.PI * 0.36;
  ringB.rotation.x = -0.4;
  root.add(ringA, ringB);

  const nodePositions = [
    new THREE.Vector3(1.22, 0.45, 0.25),
    new THREE.Vector3(-1.18, 0.55, -0.15),
    new THREE.Vector3(0.4, -1.15, 0.38),
    new THREE.Vector3(-0.78, -0.82, 0.65),
    new THREE.Vector3(0.95, -0.5, -0.78),
    new THREE.Vector3(-0.1, 1.25, -0.42),
    new THREE.Vector3(0.5, 0.9, 0.72),
  ];
  const nodeColors = [0x0071e3, 0x248a3d, 0xf59e0b, 0xd70015, 0x0ea5e9, 0x4ade80, 0x64748b];
  const edgeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isDark ? 0x94a3b8 : 0x475569,
      metalness: 0.8,
      roughness: 0.28,
      transparent: true,
      opacity: 0.6,
    })
  );

  const satellites = nodePositions.map((pos, i) => {
    const sMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: nodeColors[i % nodeColors.length],
        metalness: 0.3,
        roughness: 0.22,
        clearcoat: 0.9,
      })
    );
    const mesh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(i === 3 ? 0.22 : 0.16, 24, 24)), sMat);
    mesh.position.copy(pos);
    root.add(mesh);

    // Connecting cylinder edge back to core
    const dir = pos.clone();
    const len = dir.length();
    const edge = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.018, len, 10)), edgeMat);
    edge.position.copy(dir.clone().multiplyScalar(0.5));
    edge.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    root.add(edge);
    return { mesh, basePos: pos };
  });

  return {
    scene,
    camera,
    update: (elapsed, _dt, dark) => {
      applyThemeLights(stage.hemi, stage.key, stage.rim, dark);
      coreMat.color.setHex(dark ? 0x4ade80 : 0x248a3d);
      orbitRingMat.color.setHex(dark ? 0x86efac : 0x64748b);
      root.rotation.y = -0.25 + elapsed * 0.52;
      root.rotation.x = 0.28 + Math.sin(elapsed * 0.7) * 0.1;
      ringA.rotation.z = elapsed * 0.6;
      ringB.rotation.z = -elapsed * 0.45;
      core.scale.setScalar(1 + Math.sin(elapsed * 2.2) * 0.05);
      satellites.forEach(({ mesh }, idx) => {
        mesh.scale.setScalar(1 + Math.sin(elapsed * 2.6 + idx) * 0.08);
      });
    },
    dispose: stage.dispose,
  };
}

function buildAiScene(envTex: THREE.Texture, isDark: boolean): BuiltScene {
  const stage = createBaseStage(envTex, isDark);
  const { scene, camera, trackGeo, trackMat } = stage;
  camera.position.set(0.1, 0.35, 5.2);

  const root = new THREE.Group();
  root.rotation.y = -0.35;
  root.rotation.x = 0.18;
  scene.add(root);

  // Ascending semver upgrade step bars
  const barSpecs = [
    { x: -1.02, h: 0.7, color: 0x94a3b8 },
    { x: -0.34, h: 1.15, color: 0x38bdf8 },
    { x: 0.34, h: 1.62, color: 0x0ea5e9 },
    { x: 1.02, h: 2.1, color: 0x0071e3 },
  ];
  const bars = barSpecs.map((b) => {
    const mat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: b.color,
        emissive: b.color,
        emissiveIntensity: 0.12,
        metalness: 0.35,
        roughness: 0.18,
        clearcoat: 1,
        transparent: true,
        opacity: 0.88,
      })
    );
    const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, b.h, 0.46)), mat);
    mesh.position.set(b.x, -1.05 + b.h / 2, 0);
    root.add(mesh);
    return { mesh, mat, baseH: b.h, x: b.x };
  });

  // Curved upgrade trajectory + traveling bead
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.02, -0.1, 0.36),
    new THREE.Vector3(-0.34, 0.38, 0.45),
    new THREE.Vector3(0.34, 0.88, 0.42),
    new THREE.Vector3(1.02, 1.38, 0.32),
  ]);
  const tubeMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isDark ? 0x7dd3fc : 0x0071e3,
      emissive: 0x0071e3,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    })
  );
  const tube = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 48, 0.032, 12, false)), tubeMat);
  root.add(tube);

  const beadMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.0,
      roughness: 0.1,
    })
  );
  const bead = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.11, 20, 20)), beadMat);
  bead.position.copy(curve.getPoint(0.75));
  root.add(bead);

  // Floating optical crystal prism (AI sparkle)
  const prismMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isDark ? 0x93c5fd : 0x0071e3,
      emissive: 0x0071e3,
      emissiveIntensity: 0.35,
      metalness: 0.25,
      roughness: 0.08,
      clearcoat: 1,
    })
  );
  const prism = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.34, 0)), prismMat);
  prism.position.set(-0.75, 1.05, -0.2);
  prism.scale.set(0.85, 1.25, 0.85);
  root.add(prism);

  return {
    scene,
    camera,
    update: (elapsed, _dt, dark) => {
      applyThemeLights(stage.hemi, stage.key, stage.rim, dark);
      const t = (elapsed * 0.6) % 1;
      bead.position.copy(curve.getPoint(t));
      prism.rotation.y = elapsed * 1.6;
      prism.position.y = 1.05 + Math.sin(elapsed * 2.1) * 0.1;
      bars.forEach(({ mesh, mat, baseH }, idx) => {
        const wave = Math.max(0, Math.sin(elapsed * 2.4 - idx * 0.75));
        const sY = 1 + wave * 0.14;
        mesh.scale.y = sY;
        mesh.position.y = -1.05 + (baseH * sY) / 2;
        mat.emissiveIntensity = 0.08 + wave * 0.38;
      });
    },
    dispose: stage.dispose,
  };
}

function buildZeroTrustScene(envTex: THREE.Texture, isDark: boolean): BuiltScene {
  const stage = createBaseStage(envTex, isDark);
  const { scene, camera, trackGeo, trackMat } = stage;
  camera.position.set(0, 0.1, 5.0);

  const root = new THREE.Group();
  root.rotation.y = -0.3;
  root.rotation.x = 0.12;
  scene.add(root);

  // Chamfered shield silhouette
  const shape = new THREE.Shape();
  shape.moveTo(0, 1.38);
  shape.bezierCurveTo(0.6, 1.22, 1.05, 1.15, 1.18, 1.05);
  shape.bezierCurveTo(1.18, 0.1, 0.92, -0.82, 0, -1.42);
  shape.bezierCurveTo(-0.92, -0.82, -1.18, 0.1, -1.18, 1.05);
  shape.bezierCurveTo(-1.05, 1.15, -0.6, 1.22, 0, 1.38);

  const shieldMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isDark ? 0x334155 : 0xe2e8f0,
      metalness: 0.78,
      roughness: 0.22,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08,
    })
  );
  const shield = new THREE.Mesh(
    trackGeo(
      new THREE.ExtrudeGeometry(shape, {
        depth: 0.32,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.07,
        bevelSegments: 5,
      })
    ),
    shieldMat
  );
  shield.position.z = -0.16;
  root.add(shield);

  // Inner brushed-metal lock ring
  const ringMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isDark ? 0x94a3b8 : 0x1d1d1f,
      metalness: 0.92,
      roughness: 0.2,
    })
  );
  const lockRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.56, 0.055, 16, 48, Math.PI * 1.6)),
    ringMat
  );
  lockRing.position.set(0, 0.05, 0.28);
  root.add(lockRing);

  // Padlock body & curved shackle centered inside the shield
  const shackle = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.24, 0.052, 16, 36, Math.PI)),
    ringMat
  );
  shackle.position.set(0, 0.14, 0.3);
  root.add(shackle);

  const coreMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isDark ? 0x60a5fa : 0x0071e3,
      emissive: 0x0071e3,
      emissiveIntensity: 0.35,
      metalness: 0.45,
      roughness: 0.18,
      clearcoat: 1,
    })
  );
  const lockBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 0.48, 0.18)), coreMat);
  lockBody.position.set(0, -0.06, 0.3);
  root.add(lockBody);

  return {
    scene,
    camera,
    update: (elapsed, _dt, dark) => {
      applyThemeLights(stage.hemi, stage.key, stage.rim, dark);
      shieldMat.color.setHex(dark ? 0x334155 : 0xe2e8f0);
      ringMat.color.setHex(dark ? 0x94a3b8 : 0x1d1d1f);
      coreMat.color.setHex(dark ? 0x60a5fa : 0x0071e3);

      root.rotation.y = -0.3 + Math.sin(elapsed * 1.0) * 0.22;
      lockRing.rotation.z = elapsed * 1.1;
      shackle.position.y = 0.14 + Math.max(0, Math.sin(elapsed * 1.8)) * 0.06;
      coreMat.emissiveIntensity = 0.32 + Math.sin(elapsed * 2.4) * 0.18;
    },
    dispose: stage.dispose,
  };
}

function getOrCreateScene(engine: SharedEngine, kind: Capability3DKind, isDark: boolean): BuiltScene {
  const existing = engine.scenes.get(kind);
  if (existing) return existing;
  const tex = engine.envTarget.texture;
  const built =
    kind === 'radar'
      ? buildRadarScene(tex, isDark)
      : kind === 'alerts'
        ? buildAlertsScene(tex, isDark)
        : kind === 'observatory'
          ? buildObservatoryScene(tex, isDark)
          : kind === 'ai'
            ? buildAiScene(tex, isDark)
            : buildZeroTrustScene(tex, isDark);
  engine.scenes.set(kind, built);
  return built;
}

function renderSnapshot(kind: Capability3DKind, isDark: boolean): string | null {
  const engine = getOrCreateEngine();
  if (!engine) return null;
  const key = `${kind}:${isDark ? 'dark' : 'light'}`;
  const cached = engine.snapshots.get(key);
  if (cached) return cached;

  const built = getOrCreateScene(engine, kind, isDark);
  engine.renderer.setSize(SNAPSHOT_SIZE, SNAPSHOT_SIZE, false);
  built.update(0, 0, isDark);
  engine.renderer.render(built.scene, built.camera);
  try {
    const dataUrl = engine.renderer.domElement.toDataURL('image/png');
    engine.snapshots.set(key, dataUrl);
    return dataUrl;
  } catch {
    return null;
  }
}

function stopAnimation() {
  if (!sharedEngine) return;
  if (sharedEngine.rafId) {
    cancelAnimationFrame(sharedEngine.rafId);
    sharedEngine.rafId = 0;
  }
  const dom = sharedEngine.renderer.domElement;
  if (dom.parentNode) dom.parentNode.removeChild(dom);
  sharedEngine.activeHost = null;
  sharedEngine.activeKind = null;
}

function startAnimation(host: HTMLElement, kind: Capability3DKind, isDark: boolean) {
  if (prefersReducedMotion()) return;
  const engine = getOrCreateEngine();
  if (!engine) return;

  stopAnimation();
  engine.activeHost = host;
  engine.activeKind = kind;
  engine.activeIsDark = isDark;
  engine.lastTime = performance.now();

  const built = getOrCreateScene(engine, kind, isDark);
  engine.renderer.setSize(SNAPSHOT_SIZE, SNAPSHOT_SIZE, false);
  host.appendChild(engine.renderer.domElement);

  const tick = () => {
    if (!sharedEngine || sharedEngine.activeKind !== kind || sharedEngine.activeHost !== host) {
      return;
    }
    const now = performance.now();
    const dt = Math.min(0.05, (now - sharedEngine.lastTime) / 1000);
    sharedEngine.lastTime = now;
    const prev = sharedEngine.elapsedByKind.get(kind) || 0;
    const next = prev + dt;
    sharedEngine.elapsedByKind.set(kind, next);

    built.update(next, dt, sharedEngine.activeIsDark);
    sharedEngine.renderer.render(built.scene, built.camera);
    sharedEngine.rafId = requestAnimationFrame(tick);
  };

  tick();
}

function retainEngine() {
  const engine = getOrCreateEngine();
  if (engine) engine.refCount += 1;
}

function releaseEngine() {
  if (!sharedEngine) return;
  sharedEngine.refCount -= 1;
  if (sharedEngine.refCount <= 0) {
    stopAnimation();
    sharedEngine.scenes.forEach((s) => s.dispose());
    sharedEngine.scenes.clear();
    sharedEngine.snapshots.clear();
    sharedEngine.envTarget.dispose();
    sharedEngine.pmrem.dispose();
    sharedEngine.renderer.dispose();
    sharedEngine = null;
  }
}

interface CapabilityCard3DBackdropProps {
  kind: Capability3DKind;
  hovered: boolean;
  positionClass?: string;
}

/**
 * Single-WebGL-context sculptural 3D card backdrop.
 * Displays a crisp cached static render at rest (0% CPU/GPU loop) and attaches
 * the live animated Three.js canvas exclusively to the card currently hovered.
 */
export const CapabilityCard3DBackdrop: React.FC<CapabilityCard3DBackdropProps> = ({
  kind,
  hovered,
  positionClass = '-right-12 -top-10 h-[210px] w-[210px] sm:-right-10 sm:-top-10 sm:h-[245px] sm:w-[245px]',
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [snapshotUrl, setSnapshotUrl] = useState<string | null>(null);

  useEffect(() => {
    retainEngine();
    return () => releaseEngine();
  }, []);

  useEffect(() => {
    const key = `${kind}:${isDark ? 'dark' : 'light'}`;
    if (sharedEngine?.snapshots.has(key)) {
      setSnapshotUrl(sharedEngine.snapshots.get(key) || null);
      return;
    }
    // Stagger snapshot captures slightly so initial mount stays buttery smooth
    const order: Capability3DKind[] = ['radar', 'alerts', 'observatory', 'ai', 'zerotrust'];
    const delay = Math.max(0, order.indexOf(kind)) * 28;
    const timer = window.setTimeout(() => {
      const url = renderSnapshot(kind, isDark);
      if (url) setSnapshotUrl(url);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [kind, isDark]);

  useEffect(() => {
    const host = hostRef.current;
    if (!hovered || !host) {
      if (sharedEngine && sharedEngine.activeKind === kind) {
        stopAnimation();
      }
      return;
    }
    startAnimation(host, kind, isDark);
    return () => {
      if (sharedEngine && sharedEngine.activeKind === kind && sharedEngine.activeHost === host) {
        stopAnimation();
      }
    };
  }, [hovered, kind, isDark]);

  const isRadar = kind === 'radar';

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden select-none">
      <div
        className={`absolute ${positionClass} transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          hovered ? 'scale-[1.06] opacity-100' : 'scale-100 opacity-85'
        }`}
      >
        {snapshotUrl && (
          <img
            src={snapshotUrl}
            alt=""
            draggable={false}
            className="h-full w-full object-contain"
          />
        )}
        <div
          ref={hostRef}
          className={`absolute inset-0 transition-opacity duration-200 ${
            hovered ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </div>

      {/* Soft readability scrim matched to the card corner so copy stays razor-sharp */}
      {isRadar ? (
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_68%_56%,rgba(255,255,255,0.88)_0%,rgba(255,255,255,0.62)_48%,rgba(255,255,255,0.16)_100%)] dark:bg-[radial-gradient(ellipse_at_68%_56%,rgba(22,24,29,0.88)_0%,rgba(22,24,29,0.62)_48%,rgba(22,24,29,0.18)_100%)]" />
      ) : (
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_24%_64%,rgba(255,255,255,0.86)_0%,rgba(255,255,255,0.55)_52%,rgba(255,255,255,0.14)_100%)] dark:bg-[radial-gradient(ellipse_at_24%_64%,rgba(22,24,29,0.88)_0%,rgba(22,24,29,0.56)_52%,rgba(22,24,29,0.16)_100%)]" />
      )}
    </div>
  );
};
