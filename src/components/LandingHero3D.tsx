import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  EyeOff,
  GitPullRequest,
  Loader2,
  Package,
  Radar,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { SAMPLE_SNAPSHOTS } from '../shared/demoProjects';
import type { AIAskResult } from '../shared/types';
import { useTheme } from '../lib/theme';

interface LandingHero3DProps {
  onOpenStudio?: () => void;
}

type IconNodeId = 'repo' | 'watch' | 'hidden' | 'osv' | 'ai' | 'alerts';

interface OrbitIconSpec {
  id: IconNodeId;
  label: string;
  title: string;
  desc: string;
  bg: string;
  ring: string;
  fg: string;
  ringIdx: 0 | 1;
  angle: number;
  LucideIcon: React.FC<{ className?: string }>;
}

const ORBIT_ICONS: OrbitIconSpec[] = [
  {
    id: 'repo',
    label: 'Repo',
    title: 'Your Next.js Repo',
    desc: 'Statically reads package.json, lockfiles, and next.config.*—zero install scripts ever run.',
    bg: '#1D1D1F',
    ring: '#3A3A3C',
    fg: '#FFFFFF',
    ringIdx: 0,
    angle: 0.2,
    LucideIcon: Package,
  },
  {
    id: 'watch',
    label: 'Watch',
    title: '@wideway-studio/next-watch',
    desc: 'Installed from our registry via CLI login or API key; streams dependency edits in real time.',
    bg: '#0071E3',
    ring: '#60A5FA',
    fg: '#FFFFFF',
    ringIdx: 0,
    angle: 1.25,
    LucideIcon: Radar,
  },
  {
    id: 'hidden',
    label: 'Hidden',
    title: 'Hidden Dep Radar',
    desc: 'Flags phantom imports, shadowed versions, build plugins, and risky lifecycle scripts.',
    bg: '#FFF4E5',
    ring: '#F59E0B',
    fg: '#B45309',
    ringIdx: 0,
    angle: 2.3,
    LucideIcon: EyeOff,
  },
  {
    id: 'osv',
    label: 'OSV',
    title: 'Verified npm & OSV Facts',
    desc: 'Pulls real CVEs, CVSS scores, licenses, and fixed versions with TTL caching—never invented.',
    bg: '#FFF1F2',
    ring: '#D70015',
    fg: '#D70015',
    ringIdx: 0,
    angle: 3.35,
    LucideIcon: ShieldCheck,
  },
  {
    id: 'ai',
    label: 'AI Fix',
    title: 'Gemini Fenced Advisor',
    desc: 'Explains real impact, groups safe patch batches, and drafts one-click PR fixes for any branch.',
    bg: '#EEF5FF',
    ring: '#0071E3',
    fg: '#0071E3',
    ringIdx: 0,
    angle: 4.4,
    LucideIcon: Sparkles,
  },
  {
    id: 'alerts',
    label: 'Alerts',
    title: 'Live Pop-ups & Email',
    desc: 'Every synced repo funnels into one calm hub with instant pop-up banners and email digests.',
    bg: '#ECFDF5',
    ring: '#248A3D',
    fg: '#15803D',
    ringIdx: 0,
    angle: 5.45,
    LucideIcon: BellRing,
  },
];

const SUGGESTED_PROMPTS = [
  { text: 'Which packages are most urgent?', Icon: AlertTriangle, color: '#D70015' },
  { text: 'Explain hidden dependency risks', Icon: EyeOff, color: '#C93400' },
  { text: 'Plan a safe patch batch', Icon: GitPullRequest, color: '#0071E3' },
];

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function makeSoftShadow(): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(s / 2, s / 2, 16, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(15, 23, 42, 0.24)');
  g.addColorStop(0.45, 'rgba(15, 23, 42, 0.08)');
  g.addColorStop(0.8, 'rgba(15, 23, 42, 0.015)');
  g.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeOrbGradientTexture(): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, s, s);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.32, '#d6e9ff');
  g.addColorStop(0.68, '#7ab8ff');
  g.addColorStop(1, '#0071e3');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const CENTER_BRAND_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="100 100 1400 1400">
  <g fill="none" stroke="#111827">
    <circle cx="800" cy="800" r="671" stroke-width="53"/>
    <g stroke-width="24">
      <path d="M409 349 A597 597 0 0 1 1191 349 M1251 409 A597 597 0 0 1 1251 1191 M1191 1251 A597 597 0 0 1 409 1251 M349 1191 A597 597 0 0 1 349 409"/>
      <path d="M429 488 A485 485 0 0 1 1171 488 M1266 665 A485 485 0 1 1 334 665"/>
    </g>
  </g>
  <g fill="#111827">
    <path d="M468 668 A357 357 0 0 1 1132 668 L1118 703 A333 333 0 0 0 482 703 Z"/>
    <path d="M948 1125 A357 357 0 0 1 652 1125 L662 1103 A333 333 0 0 0 938 1103 Z"/>
    <path d="M619 923 A219 219 0 1 1 981 923 L965 904 A195 195 0 1 0 635 904 Z"/>
    <path d="M897 996 A219 219 0 0 1 703 996 L720 978 A195 195 0 0 0 880 978 Z"/>
  </g>
  <g fill="#111827">
    <path d="M788 202 H812 V697 H788 Z M788 903 H812 V1398 H788 Z"/>
    <path d="M202 788 H397 L405 812 H202 Z M514 788 H697 V812 H523 Z M903 788 H1086 L1077 812 H903 Z M1203 788 H1398 V812 H1195 Z"/>
    <path d="M327 344 L344 327 L394 377 L377 394 Z M1273 344 L1256 327 L1206 377 L1223 394 Z M327 1256 L344 1273 L394 1223 L377 1206 Z M1273 1256 L1256 1273 L1206 1223 L1223 1206 Z"/>
  </g>
  <g fill="#111827">
    <path d="M373 571 L566 1069 L800 800 L1034 1069 L1227 571" fill="none" stroke="#111827" stroke-width="49" stroke-linejoin="round"/>
    <circle cx="373" cy="571" r="72"/>
    <circle cx="566" cy="1069" r="72"/>
    <circle cx="800" cy="800" r="72"/>
    <circle cx="1034" cy="1069" r="72"/>
    <circle cx="1227" cy="571" r="72"/>
  </g>
</svg>`;

function makeCenterLogoTexture(): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const cx = s / 2;
  const cy = s / 2;

  const drawBackdrop = () => {
    ctx.clearRect(0, 0, s, s);
    // Soft luminous porcelain halo behind the circular W emblem
    const glow = ctx.createRadialGradient(cx, cy, 40, cx, cy, 232);
    glow.addColorStop(0, 'rgba(255,255,255,0.96)');
    glow.addColorStop(0.58, 'rgba(255,255,255,0.82)');
    glow.addColorStop(0.8, 'rgba(220,236,255,0.28)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, s, s);
  };

  drawBackdrop();

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;

  // Rasterize the exact circular W SVG logo cleanly onto the canvas texture
  const img = new Image();
  img.onload = () => {
    drawBackdrop();
    const logoSize = 316;
    ctx.drawImage(img, (s - logoSize) / 2, (s - logoSize) / 2, logoSize, logoSize);
    t.needsUpdate = true;
  };
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(CENTER_BRAND_LOGO_SVG)}`;

  return t;
}

function makeMedallionTexture(spec: OrbitIconSpec): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const cx = s / 2;
  const cy = s / 2;

  // Soft elevation shadow
  const sh = ctx.createRadialGradient(cx, cy + 12, 34, cx, cy + 12, 122);
  sh.addColorStop(0, 'rgba(15, 23, 42, 0.24)');
  sh.addColorStop(0.75, 'rgba(15, 23, 42, 0.08)');
  sh.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = sh;
  ctx.fillRect(0, 0, s, s);

  // Outer medallion circle
  ctx.beginPath();
  ctx.arc(cx, cy - 4, 92, 0, Math.PI * 2);
  ctx.fillStyle = spec.bg;
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = spec.ring;
  ctx.stroke();

  // Crisp vector glyph inside medallion
  ctx.save();
  ctx.translate(cx, cy - 12);
  ctx.strokeStyle = spec.fg;
  ctx.fillStyle = spec.fg;
  ctx.lineWidth = 8.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (spec.id === 'repo') {
    // 3D isometric package box
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.lineTo(32, -16);
    ctx.lineTo(32, 20);
    ctx.lineTo(0, 38);
    ctx.lineTo(-32, 20);
    ctx.lineTo(-32, -16);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-32, -16);
    ctx.lineTo(0, 2);
    ctx.lineTo(32, -16);
    ctx.moveTo(0, 2);
    ctx.lineTo(0, 38);
    ctx.stroke();
  } else if (spec.id === 'watch') {
    // Radar arcs + center dot
    ctx.beginPath();
    ctx.arc(0, 2, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 2, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 2, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(24, -22);
    ctx.stroke();
  } else if (spec.id === 'hidden') {
    // Eye-off icon
    ctx.beginPath();
    ctx.moveTo(-38, 2);
    ctx.quadraticCurveTo(0, -32, 38, 2);
    ctx.quadraticCurveTo(0, 36, -38, 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 2, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-32, -28);
    ctx.lineTo(32, 32);
    ctx.stroke();
  } else if (spec.id === 'osv') {
    // Shield + checkmark
    ctx.beginPath();
    ctx.moveTo(0, -36);
    ctx.lineTo(30, -24);
    ctx.lineTo(30, 4);
    ctx.quadraticCurveTo(30, 28, 0, 40);
    ctx.quadraticCurveTo(-30, 28, -30, 4);
    ctx.lineTo(-30, -24);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-13, 2);
    ctx.lineTo(-3, 12);
    ctx.lineTo(15, -10);
    ctx.stroke();
  } else if (spec.id === 'ai') {
    // Dual 4-point sparkle
    const star = (ox: number, oy: number, r: number, inn: number) => {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 - Math.PI / 2;
        const rad = i % 2 === 0 ? r : inn;
        const x = ox + Math.cos(a) * rad;
        const y = oy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    };
    star(-6, 4, 34, 11);
    star(24, -22, 14, 5);
  } else if (spec.id === 'alerts') {
    // Bell icon
    ctx.beginPath();
    ctx.moveTo(-26, 20);
    ctx.lineTo(26, 20);
    ctx.lineTo(20, -4);
    ctx.arc(0, -6, 20, 0, Math.PI, true);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 29, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(22, -22, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Crisp tiny label badge anchored on the lower rim of the medallion
  ctx.fillStyle = spec.bg === '#1D1D1F' || spec.bg === '#0071E3' ? '#FFFFFF' : '#1D1D1F';
  ctx.font = '700 22px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(spec.label.toUpperCase(), cx, cy + 60);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const LandingHero3D: React.FC<LandingHero3DProps> = ({ onOpenStudio }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const mountRef = useRef<HTMLDivElement | null>(null);
  const pulseBoostRef = useRef(0);
  const activeIconRef = useRef<IconNodeId | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const hemiRef = useRef<THREE.HemisphereLight | null>(null);
  const ringOuterMatRef = useRef<THREE.MeshPhysicalMaterial | null>(null);

  const [activeIconId, setActiveIconId] = useState<IconNodeId | null>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AIAskResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (sceneRef.current) {
      sceneRef.current.background = new THREE.Color(isDark ? 0x111318 : 0xeef1f5);
    }
    if (hemiRef.current) {
      hemiRef.current.color.setHex(isDark ? 0xc7d2fe : 0xffffff);
      hemiRef.current.groundColor.setHex(isDark ? 0x1e293b : 0xcbd5e1);
      hemiRef.current.intensity = isDark ? 0.65 : 0.85;
    }
    if (ringOuterMatRef.current) {
      ringOuterMatRef.current.color.setHex(isDark ? 0x64748b : 0xb8c2cf);
    }
  }, [isDark]);

  useEffect(() => {
    activeIconRef.current = activeIconId;
    if (activeIconId) pulseBoostRef.current = Math.max(pulseBoostRef.current, 0.55);
  }, [activeIconId]);

  const askAi = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    setQuery(trimmed);
    setLoading(true);
    setError(null);
    pulseBoostRef.current = 1.0;

    try {
      const res = await fetch('/api/ai/demo-ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not reach next-watch AI.');
      }
      setResult(data.result as AIAskResult);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'Unable to query next-watch AI right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = mount.clientWidth || 960;
    const height = mount.clientHeight || 430;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isDark ? 0x111318 : 0xeef1f5);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 60);
    camera.position.set(0, 0.25, 8.65);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    mount.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.8;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(
      isDark ? 0xc7d2fe : 0xffffff,
      isDark ? 0x1e293b : 0xcbd5e1,
      isDark ? 0.65 : 0.85
    );
    hemiRef.current = hemi;
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffaf2, 1.65);
    keyLight.position.set(5, 7, 6);
    scene.add(keyLight);

    const coolRim = new THREE.DirectionalLight(0x7cc4ff, 1.35);
    coolRim.position.set(-5, 2, -4);
    scene.add(coolRim);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };
    const trackTex = (t: THREE.CanvasTexture): THREE.CanvasTexture => {
      textures.push(t);
      return t;
    };

    const shadowTex = trackTex(makeSoftShadow());
    const orbTex = trackTex(makeOrbGradientTexture());
    const centerLogoTex = trackTex(makeCenterLogoTexture());

    // Soft floating ground shadow
    const shadowPlane = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(6.4, 6.4)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.72,
        })
      )
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -1.92;
    scene.add(shadowPlane);

    const sculpture = new THREE.Group();
    sculpture.position.y = 0.08;
    scene.add(sculpture);

    // 1. Luminous inner AI core (soft porcelain-blue sphere)
    const innerCore = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.76, 48, 48)),
      trackMat(
        new THREE.MeshPhysicalMaterial({
          map: orbTex,
          roughness: 0.22,
          metalness: 0.08,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
          emissive: new THREE.Color(0x0071e3),
          emissiveIntensity: 0.14,
        })
      )
    );
    sculpture.add(innerCore);

    // 2. Central circular W next-watch logo inside the optical glass shell
    const centerIcon = new THREE.Sprite(
      trackMat(
        new THREE.SpriteMaterial({
          map: centerLogoTex,
          transparent: true,
          depthTest: false,
          depthWrite: false,
        })
      )
    );
    centerIcon.scale.set(1.22, 1.22, 1);
    centerIcon.renderOrder = 3;
    sculpture.add(centerIcon);

    // 3. Outer frosted optical glass shell
    const glassShell = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(1.12, 48, 48)),
      trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          roughness: 0.08,
          metalness: 0.0,
          transparent: true,
          opacity: isSoftwareGl ? 0.22 : 0.2,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          depthWrite: false,
        })
      )
    );
    sculpture.add(glassShell);

    // 4. Precision brushed-titanium outer icon halo (open angle so all 6 icons stay clearly visible)
    const ringOuterRadius = 2.0;
    const ringOuterMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: isDark ? 0x64748b : 0xb8c2cf,
        metalness: 0.9,
        roughness: 0.22,
        clearcoat: 0.4,
      })
    );
    ringOuterMatRef.current = ringOuterMat;
    const ringOuter = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(ringOuterRadius, 0.018, 24, 128)),
      ringOuterMat
    );
    ringOuter.rotation.x = Math.PI * 0.22;
    ringOuter.rotation.y = Math.PI * 0.03;
    ringOuter.renderOrder = 1;
    sculpture.add(ringOuter);

    // 5. Delicate tilted System Blue inner optical ring (pure sculptural accent)
    const ringInnerRadius = 1.54;
    const ringBlue = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(ringInnerRadius, 0.014, 20, 128)),
      trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x0071e3,
          metalness: 0.55,
          roughness: 0.22,
          clearcoat: 0.9,
        })
      )
    );
    ringBlue.rotation.x = Math.PI * 0.4;
    ringBlue.rotation.z = -Math.PI * 0.14;
    ringBlue.renderOrder = 1;
    sculpture.add(ringBlue);

    // 6. Six interactive 3D orbiting icon medallions (depthTest: false so rings never slice across icons)
    const spriteEntries = ORBIT_ICONS.map((spec) => {
      const tex = trackTex(makeMedallionTexture(spec));
      const mat = trackMat(
        new THREE.SpriteMaterial({
          map: tex,
          transparent: true,
          depthTest: false,
          depthWrite: false,
        })
      );
      const sprite = new THREE.Sprite(mat);
      const radius = ringOuterRadius;
      sprite.position.set(Math.cos(spec.angle) * radius, Math.sin(spec.angle) * radius, 0);
      sprite.scale.set(0.68, 0.68, 1);
      sprite.userData = { iconId: spec.id };
      sprite.renderOrder = 6;
      ringOuter.add(sprite);
      return { spec, sprite, mat, radius };
    });

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.05;
    controls.minPolarAngle = Math.PI * 0.25;
    controls.maxPolarAngle = Math.PI * 0.65;
    renderer.domElement.style.touchAction = 'pan-y';
    controls.update();

    // Pointer hover/click raycasting on the 3D icon medallions
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const spritesList = spriteEntries.map((e) => e.sprite);

    const pickIcon = (ev: PointerEvent): IconNodeId | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(spritesList, false);
      if (hits.length > 0) {
        return (hits[0].object.userData?.iconId as IconNodeId) || null;
      }
      return null;
    };

    const onPointerMove = (ev: PointerEvent) => {
      const hit = pickIcon(ev);
      renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    };
    const onPointerDown = (ev: PointerEvent) => {
      const hit = pickIcon(ev);
      if (hit) {
        setActiveIconId((cur) => (cur === hit ? null : hit));
      }
    };
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(260, Math.round(entry.contentRect.width));
        const h = Math.max(220, Math.round(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        if (isSoftwareGl) renderer.render(scene, camera);
      }
    });
    ro.observe(mount);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (!prefersReduced) elapsed += dt;

      pulseBoostRef.current = THREE.MathUtils.damp(pulseBoostRef.current, 0, 2.2, dt);
      const boost = pulseBoostRef.current;
      const focused = activeIconRef.current;

      const breath = 1 + Math.sin(elapsed * 1.15) * 0.025 + boost * 0.06;
      innerCore.scale.setScalar(breath);
      const coreMat = innerCore.material as THREE.MeshPhysicalMaterial;
      coreMat.emissiveIntensity = 0.12 + Math.sin(elapsed * 1.4) * 0.04 + boost * 0.35;

      centerIcon.scale.setScalar(0.88 + Math.sin(elapsed * 1.8) * 0.05 + boost * 0.12);
      sculpture.position.y = 0.08 + Math.sin(elapsed * 0.85) * 0.055;

      const speedScale = focused ? 0.25 : 1.0;
      ringOuter.rotation.z = elapsed * 0.06 * speedScale;
      ringBlue.rotation.z = -Math.PI * 0.14 - elapsed * 0.085 * speedScale;

      spriteEntries.forEach((entry) => {
        const isActive = focused === entry.spec.id;
        const targetScale = isActive ? 0.9 : focused ? 0.56 : 0.68;
        const cur = entry.sprite.scale.x;
        const next = THREE.MathUtils.damp(cur, targetScale, 8, dt);
        entry.sprite.scale.set(next, next, 1);

        const targetOp = focused && !isActive ? 0.42 : 1.0;
        entry.mat.opacity = THREE.MathUtils.damp(entry.mat.opacity, targetOp, 8, dt);
      });

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    return () => {
      disposed = true;
      sceneRef.current = null;
      hemiRef.current = null;
      ringOuterMatRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      controls.dispose();
      envTarget.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  const activeSpec = activeIconId ? ORBIT_ICONS.find((i) => i.id === activeIconId) || null : null;

  return (
    <div className="relative mx-auto mt-6 max-w-[960px] overflow-hidden rounded-[22px] border border-black/[0.06] bg-[#EEF1F5] shadow-[0_24px_70px_rgba(0,0,0,0.06)] sm:mt-10 sm:rounded-[32px]">
      {/* 3D optical glass orb with 6 orbiting explanatory icon medallions */}
      <div
        ref={mountRef}
        aria-label="Interactive 3D glass orb surrounded by six icons explaining next-watch"
        style={{ touchAction: 'pan-y' }}
        className="h-[260px] w-full cursor-grab active:cursor-grabbing sm:h-[380px] md:h-[430px]"
      />

      {/* Solid white Spotlight AI Command Dock (zero backdrop-filter over WebGL) */}
      <div className="border-t border-black/[0.06] bg-white px-3.5 py-4 text-left sm:px-7 sm:py-5">
        {/* Interactive 6-icon strip mirroring the 3D orbiting medallions */}
        <div className="mb-3.5 flex flex-col gap-2 sm:mb-4">
          <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
            {ORBIT_ICONS.map((spec) => {
              const Icon = spec.LucideIcon;
              const isSelected = activeIconId === spec.id;
              return (
                <button
                  key={spec.id}
                  type="button"
                  onClick={() => setActiveIconId((cur) => (cur === spec.id ? null : spec.id))}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium transition-all ${
                    isSelected
                      ? 'bg-[#1D1D1F] text-white shadow-sm'
                      : 'bg-[#F5F5F7] text-[#6E6E73] hover:bg-[#E8ECF1] hover:text-[#1D1D1F]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{spec.label}</span>
                </button>
              );
            })}
          </div>
          {activeSpec && (
            <p className="text-[12px] leading-snug text-[#6E6E73]">
              <strong className="font-semibold text-[#1D1D1F]">{activeSpec.title}:</strong>{' '}
              {activeSpec.desc}
            </p>
          )}
        </div>

        {/* AI Command Input + Animated Ask AI Button */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            askAi(query);
          }}
          className="flex items-center gap-2 rounded-2xl border border-black/[0.1] bg-[#F5F5F7] px-3 py-1.5 transition-colors focus-within:border-[#0071E3] focus-within:bg-white sm:gap-3 sm:px-4 sm:py-2"
        >
          <Sparkles className="ai-sparkle-twinkle h-4 w-4 shrink-0 text-[#0071E3]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask next-watch AI about risks, hidden deps, or upgrade paths…"
            aria-label="Ask next-watch AI"
            className="min-w-0 flex-1 bg-transparent text-[14px] text-[#1D1D1F] placeholder-[#86868B] outline-none"
          />
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="ai-btn-pill inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold text-white sm:px-4 sm:py-2"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="ai-sparkle-twinkle h-3.5 w-3.5" />
            )}
            <span>Ask AI</span>
          </button>
        </form>

        {/* Quick prompt chips with icons */}
        {!result && !error && !loading && (
          <div className="mt-3 flex flex-nowrap items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
            <span className="shrink-0 text-[11px] font-medium text-[#86868B]">Try:</span>
            {SUGGESTED_PROMPTS.map(({ text, Icon, color }) => (
              <button
                key={text}
                type="button"
                onClick={() => askAi(text)}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-black/[0.08] bg-[#FBFBFD] px-3 py-1 text-[11px] font-medium text-[#6E6E73] transition-colors hover:border-[#0071E3]/40 hover:text-[#1D1D1F]"
              >
                <Icon className="h-3 w-3 shrink-0" style={{ color }} />
                <span>{text}</span>
              </button>
            ))}
          </div>
        )}

        {/* Loading state */}
        {loading && (
          <p className="mt-3 flex items-center gap-2 text-xs text-[#6E6E73]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0071E3]" />
            Analyzing verified npm & OSV snapshot facts…
          </p>
        )}

        {/* Error state */}
        {error && !loading && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-[#D70015]/15 bg-[#FFF5F5] px-4 py-2.5 text-xs text-[#A30010]">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Dismiss error"
              className="shrink-0 rounded-full p-0.5 hover:bg-black/5"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Live grounded AI answer card */}
        {result && !loading && (
          <div className="mt-4 rounded-2xl border border-black/[0.07] bg-[#FBFBFD] p-4">
            <div className="flex items-start justify-between gap-3">
              <p className="text-[13.5px] leading-relaxed text-[#1D1D1F]">{result.answer}</p>
              <button
                type="button"
                onClick={() => setResult(null)}
                aria-label="Clear AI answer"
                className="shrink-0 rounded-full p-1 text-[#86868B] hover:bg-black/[0.05] hover:text-[#1D1D1F]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {result.highlights.length > 0 && (
              <ul className="mt-2.5 space-y-1 text-xs text-[#6E6E73]">
                {result.highlights.map((h, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#0071E3]" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] pt-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {result.matchedPackages.slice(0, 3).map((m) => (
                  <span
                    key={`${m.snapshotId}-${m.name}`}
                    className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] text-[#1D1D1F] ring-1 ring-black/[0.08]"
                  >
                    {m.name}@{m.version}
                  </span>
                ))}
                <span className="ml-1 text-[10px] font-medium text-[#86868B]">
                  Facts verified via npm & OSV
                </span>
              </div>

              {onOpenStudio && (
                <button
                  type="button"
                  onClick={onOpenStudio}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0071E3] hover:underline"
                >
                  Open full studio
                  <ArrowRight className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
