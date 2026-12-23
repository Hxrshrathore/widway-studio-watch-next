import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, RotateCcw, Crosshair, Eye, Layers } from 'lucide-react';
import type { DependencyNode, ScanSnapshot, SeverityLevel } from '../shared/types';
import { SEVERITY_HEX, SEVERITY_INT, SEVERITY_LABEL } from '../utils/format';
import {
  createBrushedMetalTexture,
  createCalibrationFloorTextures,
  createContactShadowTexture,
} from './three/textures';
import { useTheme } from '../lib/theme';

interface DependencyScene3DProps {
  snapshot: ScanSnapshot;
  selectedNodeId: string | null;
  onSelectNode: (node: DependencyNode | null) => void;
}

type LayoutMode = 'radial' | 'tiers';
type CameraPreset = 'overview' | 'attacks' | 'top';
type SeverityFilter3D = 'ALL' | 'VULN' | 'CRITICAL' | 'HIGH';

interface NodePlacement {
  node: DependencyNode;
  position: THREE.Vector3;
  height: number;
}

// Pre-allocated scratch helpers (zero GC inside animation loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function computePlacements(snapshot: ScanSnapshot, mode: LayoutMode): Map<string, NodePlacement> {
  const map = new Map<string, NodePlacement>();
  const byDepth = new Map<number, DependencyNode[]>();
  for (const node of snapshot.nodes) {
    const d = Math.max(1, Math.min(4, node.depth));
    const list = byDepth.get(d) || [];
    list.push(node);
    byDepth.set(d, list);
  }

  for (const [depth, list] of byDepth.entries()) {
    list.sort((a, b) => b.risk.finalScore - a.risk.finalScore || a.name.localeCompare(b.name));
    const baseRadius = depth === 1 ? 5.6 : depth === 2 ? 9.6 : depth === 3 ? 13.0 : 15.6;
    const count = Math.max(1, list.length);

    list.forEach((node, idx) => {
      const angle = (idx / count) * Math.PI * 2 + depth * 0.42;
      const riskHeight = 0.55 + (node.risk.finalScore / 100) * 1.9;
      const tierY = mode === 'tiers' ? (depth - 1) * 1.55 : 0;
      const pos = new THREE.Vector3(
        Math.cos(angle) * baseRadius,
        tierY,
        Math.sin(angle) * baseRadius
      );
      map.set(node.id, { node, position: pos, height: riskHeight });
    });
  }
  return map;
}

/**
 * Builds an 8-part bead-blasted silver aluminum & sapphire-glass core inspired by Apple Silicon hardware design.
 */
function buildRootObservatory(
  brushedBump: THREE.CanvasTexture,
  isSoftwareGl: boolean,
  shadowTex: THREE.CanvasTexture
): THREE.Group {
  const root = new THREE.Group();
  root.name = 'RootProjectHub';

  const ceramicMat = new THREE.MeshStandardMaterial({
    color: 0xe5e5ea,
    roughness: 0.62,
    metalness: 0.12,
    bumpMap: brushedBump,
    bumpScale: 0.008,
  });
  const aluminumMat = new THREE.MeshStandardMaterial({
    color: 0xc7c7cc,
    roughness: 0.28,
    metalness: 0.85,
    bumpMap: brushedBump,
    bumpScale: 0.006,
  });
  const accentBlueMat = new THREE.MeshStandardMaterial({
    color: 0x0071e3,
    roughness: 0.22,
    metalness: 0.72,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.08,
    metalness: 0.04,
    clearcoat: 1.0,
    transmission: isSoftwareGl ? 0 : 0.78,
    transparent: true,
    opacity: isSoftwareGl ? 0.34 : 1.0,
    thickness: 0.7,
    ior: 1.52,
    depthWrite: false,
  });
  const coreGlowMat = new THREE.MeshStandardMaterial({
    color: 0x0071e3,
    emissive: 0x0071e3,
    emissiveIntensity: 0.45,
    roughness: 0.22,
    metalness: 0.45,
  });

  // 1. Soft studio contact shadow
  const contact = new THREE.Mesh(
    new THREE.CircleGeometry(3.4, 48),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.85, depthWrite: false })
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.025;
  root.add(contact);

  // 2. White ceramic stepped base plinth (pivot flush at y=0)
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.48, 0.42, 32), ceramicMat);
  base.position.y = 0.21;
  base.castShadow = !isSoftwareGl;
  base.receiveShadow = true;
  root.add(base);

  // 3. Precision anodized silver aluminum collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.98, 0.38, 32), aluminumMat);
  collar.position.y = 0.61;
  collar.castShadow = !isSoftwareGl;
  root.add(collar);

  // 4. Anodized blue chamfer ring
  const flange = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.075, 14, 48), accentBlueMat);
  flange.rotation.x = Math.PI / 2;
  flange.position.y = 0.82;
  root.add(flange);

  // 5. Recessed inner core cylinder
  const coreRotor = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.05, 1.15, 24), ceramicMat);
  coreRotor.position.y = 1.38;
  coreRotor.castShadow = !isSoftwareGl;
  root.add(coreRotor);

  // 6. Inner Apple Blue silicon prism
  const innerBeacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), coreGlowMat);
  innerBeacon.position.y = 2.18;
  innerBeacon.name = 'RootBeacon';
  root.add(innerBeacon);

  // 7. Optical sapphire dome
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.22, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.65), glassMat);
  dome.position.y = 1.86;
  dome.renderOrder = 3;
  root.add(dome);

  // 8. 4 Radial beveled aluminum buttresses
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(0.85, 0);
  finShape.lineTo(0.32, 1.15);
  finShape.lineTo(0, 1.15);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelSize: 0.035,
    bevelThickness: 0.035,
    bevelSegments: 3,
  });
  finGeo.translate(0, 0, -0.08);
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(finGeo, aluminumMat);
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    fin.position.set(Math.cos(a) * 1.15, 0.42, Math.sin(a) * 1.15);
    fin.rotation.y = -a;
    fin.castShadow = !isSoftwareGl;
    root.add(fin);
  }

  // 9. Crown finial ring
  const crown = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.048, 12, 36), aluminumMat);
  crown.rotation.x = Math.PI / 2;
  crown.position.y = 3.02;
  root.add(crown);

  return root;
}

/**
 * Builds a composite ceramic & anodized aluminum package tower with an optical severity cap.
 */
function buildNodeAssembly(
  placement: NodePlacement,
  isSelected: boolean,
  dimmed: boolean,
  sharedGeos: {
    baseHex: THREE.CylinderGeometry;
    baseOct: THREE.CylinderGeometry;
    collar: THREE.CylinderGeometry;
    core: THREE.CylinderGeometry;
    cap: THREE.CylinderGeometry;
    dome: THREE.SphereGeometry;
    halo: THREE.TorusGeometry;
    alertRing: THREE.TorusGeometry;
    shadowDisc: THREE.CircleGeometry;
  },
  brushedBump: THREE.CanvasTexture,
  shadowTex: THREE.CanvasTexture,
  isSoftwareGl: boolean
): { group: THREE.Group; hitMesh: THREE.Mesh } {
  const { node, height } = placement;
  const group = new THREE.Group();
  const sevHex = SEVERITY_INT[node.highestSeverity];
  const opacityScale = dimmed ? 0.22 : 1.0;

  const ceramicMat = new THREE.MeshStandardMaterial({
    color: dimmed ? 0xe5e5ea : node.direct ? 0xfafafc : 0xebebef,
    roughness: 0.58,
    metalness: 0.1,
    bumpMap: brushedBump,
    bumpScale: 0.008,
    transparent: dimmed,
    opacity: opacityScale,
  });

  const metalMat = new THREE.MeshStandardMaterial({
    color: isSelected ? 0x0071e3 : node.direct ? 0x8e8e93 : 0xaeb0b7,
    roughness: 0.24,
    metalness: 0.88,
    transparent: dimmed,
    opacity: opacityScale,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: sevHex,
    emissive: sevHex,
    emissiveIntensity: dimmed ? 0.02 : isSelected ? 0.35 : node.vulnerabilities.length > 0 ? 0.16 : 0.04,
    roughness: 0.18,
    metalness: 0.15,
    transparent: dimmed,
    opacity: opacityScale,
  });

  // 1. Contact shadow disc
  const shadow = new THREE.Mesh(
    sharedGeos.shadowDisc,
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: dimmed ? 0.12 : 0.72, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  group.add(shadow);

  // 2. Stepped ceramic chassis base
  const scaleXZ = node.direct ? 1.12 : 0.88;
  const baseMesh = new THREE.Mesh(node.direct ? sharedGeos.baseHex : sharedGeos.baseOct, ceramicMat);
  baseMesh.scale.set(scaleXZ, 1, scaleXZ);
  baseMesh.position.y = 0.14;
  baseMesh.castShadow = !isSoftwareGl && !dimmed;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  // 3. Brushed aluminum collar ring
  const collar = new THREE.Mesh(sharedGeos.collar, metalMat);
  collar.scale.set(scaleXZ, 1, scaleXZ);
  collar.position.y = 0.34;
  group.add(collar);

  // 4. Risk-scaled vertical ceramic core
  const core = new THREE.Mesh(sharedGeos.core, ceramicMat);
  core.scale.set(scaleXZ * 0.9, height, scaleXZ * 0.9);
  core.position.y = 0.38 + height * 0.5;
  core.castShadow = !isSoftwareGl && !dimmed;
  group.add(core);

  // 5. Machined metal cap bezel
  const capY = 0.38 + height;
  const cap = new THREE.Mesh(sharedGeos.cap, metalMat);
  cap.scale.set(scaleXZ, 1, scaleXZ);
  cap.position.y = capY + 0.07;
  group.add(cap);

  // 6. Optical severity dome (crisp Apple system color)
  const dome = new THREE.Mesh(sharedGeos.dome, accentMat);
  dome.scale.setScalar(scaleXZ * (node.vulnerabilities.length > 0 ? 1.08 : 0.82));
  dome.position.y = capY + 0.14;
  group.add(dome);

  // 7. Precision ring indicator for selected / direct / high-risk nodes
  if (isSelected || node.direct || node.highestSeverity === 'CRITICAL' || node.highestSeverity === 'HIGH') {
    const ringMat = isSelected
      ? new THREE.MeshStandardMaterial({ color: 0x0071e3, emissive: 0x0071e3, emissiveIntensity: 0.35, roughness: 0.2, metalness: 0.7 })
      : node.highestSeverity === 'CRITICAL' || node.highestSeverity === 'HIGH'
        ? accentMat
        : new THREE.MeshStandardMaterial({ color: 0x0071e3, roughness: 0.28, metalness: 0.78 });
    const ring = new THREE.Mesh(isSelected ? sharedGeos.alertRing : sharedGeos.halo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.scale.setScalar(scaleXZ * (isSelected ? 1.24 : 1.04));
    ring.position.y = isSelected ? 0.28 : 0.36;
    group.add(ring);
  }

  // Dedicated invisible hit proxy for fast raycasting
  const hitMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(scaleXZ * 0.92, scaleXZ * 0.92, capY + 0.85, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.y = (capY + 0.85) * 0.5;
  hitMesh.layers.set(1);
  hitMesh.userData = { node };
  group.add(hitMesh);

  return { group, hitMesh };
}

export const DependencyScene3D: React.FC<DependencyScene3DProps> = ({
  snapshot,
  selectedNodeId,
  onSelectNode,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('radial');
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter3D>('ALL');
  const [dockOpen, setDockOpen] = useState(true);
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setDockOpen(false);
    }
  }, []);
  const [hoveredInfo, setHoveredInfo] = useState<{
    node: DependencyNode;
    x: number;
    y: number;
  } | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const sceneRef = useRef<THREE.Scene | null>(null);
  const hemiRef = useRef<THREE.HemisphereLight | null>(null);
  const floorMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const horizonFloorMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const onSelectNodeRef = useRef(onSelectNode);
  onSelectNodeRef.current = onSelectNode;

  const sceneControllerRef = useRef<{
    setCameraPreset: (preset: CameraPreset) => void;
    requestRender: () => void;
  } | null>(null);

  useEffect(() => {
    const bgHex = isDark ? 0x0d0f13 : 0xe2e6ed;
    if (sceneRef.current) {
      sceneRef.current.background = new THREE.Color(bgHex);
      sceneRef.current.fog = new THREE.FogExp2(bgHex, isDark ? 0.017 : 0.015);
    }
    if (hemiRef.current) {
      hemiRef.current.color.setHex(isDark ? 0xcbd5e1 : 0xf8fafc);
      hemiRef.current.groundColor.setHex(isDark ? 0x1e293b : 0x94a3b8);
      hemiRef.current.intensity = isDark ? 0.52 : 0.72;
    }
    if (floorMatRef.current) {
      floorMatRef.current.color.setHex(isDark ? 0x262b36 : 0xffffff);
    }
    if (horizonFloorMatRef.current) {
      horizonFloorMatRef.current.color.setHex(bgHex);
    }
    sceneControllerRef.current?.requestRender();
  }, [isDark]);

  const placements = useMemo(() => computePlacements(snapshot, layoutMode), [snapshot, layoutMode]);

  const filteredIds = useMemo(() => {
    const s = new Set<string>();
    for (const n of snapshot.nodes) {
      if (severityFilter === 'ALL') s.add(n.id);
      else if (severityFilter === 'VULN' && n.vulnerabilities.length > 0) s.add(n.id);
      else if (severityFilter === 'CRITICAL' && n.highestSeverity === 'CRITICAL') s.add(n.id);
      else if (severityFilter === 'HIGH' && (n.highestSeverity === 'CRITICAL' || n.highestSeverity === 'HIGH')) s.add(n.id);
    }
    return s;
  }, [snapshot, severityFilter]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') setDockOpen((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL is unavailable in this browser context.');
      return;
    }

    setWebglError(null);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 1200, container.clientHeight || 720);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('WebGL rendering context was lost.');
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const isDarkNow = document.documentElement.classList.contains('dark');
    const scene = new THREE.Scene();
    const bgHex = isDarkNow ? 0x0d0f13 : 0xe2e6ed;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, isDarkNow ? 0.017 : 0.015);
    sceneRef.current = scene;

    // Mandatory studio PBR environment map on all devices
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const aspect = (container.clientWidth || 1200) / Math.max(1, container.clientHeight || 720);
    const camera = new THREE.PerspectiveCamera(40, aspect, 0.2, 160);
    camera.position.set(19.0, 20.5, 27.5);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, -0.4, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minDistance = 8;
    controls.maxDistance = 52;
    controls.update();

    // Soft studio lighting rig (calibrated for ceramic separation in light & dark modes)
    const hemi = new THREE.HemisphereLight(
      isDarkNow ? 0xcbd5e1 : 0xf8fafc,
      isDarkNow ? 0x1e293b : 0x94a3b8,
      isDarkNow ? 0.52 : 0.72
    );
    hemiRef.current = hemi;
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffaf2, 1.28);
    keyLight.position.set(14, 28, 16);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 65;
    keyLight.shadow.camera.left = -20;
    keyLight.shadow.camera.right = 20;
    keyLight.shadow.camera.top = 20;
    keyLight.shadow.camera.bottom = -20;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xd0e3ff, 0.62);
    rimLight.position.set(-18, 14, -14);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const { albedoTex, roughnessTex } = createCalibrationFloorTextures(maxAniso);
    const shadowTex = createContactShadowTexture();
    const brushedBump = createBrushedMetalTexture();

    // Pearl / graphite ceramic inspection pedestal
    const floorGeo = new THREE.CircleGeometry(21.5, 72);
    const floorMat = new THREE.MeshStandardMaterial({
      color: isDarkNow ? 0x262b36 : 0xffffff,
      map: albedoTex,
      roughnessMap: roughnessTex,
      roughness: 0.78,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    floorMatRef.current = floorMat;
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = true;
    scene.add(floor);

    // Seamless studio floor plane extending into horizon fog
    const horizonFloorMat = new THREE.MeshStandardMaterial({
      color: bgHex,
      roughness: 0.94,
      metalness: 0.02,
    });
    horizonFloorMatRef.current = horizonFloorMat;
    const horizonFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      horizonFloorMat
    );
    horizonFloor.rotation.x = -Math.PI / 2;
    horizonFloor.position.y = -0.08;
    scene.add(horizonFloor);

    // Anodized aluminum outer calibration studs (InstancedMesh)
    const studCount = 36;
    const studGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.18, 12);
    const studMat = new THREE.MeshStandardMaterial({ color: 0xaeaeb2, roughness: 0.3, metalness: 0.82 });
    const studs = new THREE.InstancedMesh(studGeo, studMat, studCount);
    const colorScratch = new THREE.Color();
    for (let i = 0; i < studCount; i++) {
      const a = (i / studCount) * Math.PI * 2;
      const isMajor = i % 3 === 0;
      const hScale = isMajor ? 1.55 : 0.85;
      _vecA.set(Math.cos(a) * 18.2, 0.09 * hScale, Math.sin(a) * 18.2);
      _mat4.makeTranslation(_vecA.x, _vecA.y, _vecA.z);
      _mat4.scale(_vecB.set(1, hScale, 1));
      studs.setMatrixAt(i, _mat4);
      colorScratch.setHex(isMajor ? 0x0071e3 : 0xb0b3b8);
      studs.setColorAt(i, colorScratch);
    }
    studs.instanceMatrix.needsUpdate = true;
    if (studs.instanceColor) studs.instanceColor.needsUpdate = true;
    studs.computeBoundingSphere();
    scene.add(studs);

    const rootHub = buildRootObservatory(brushedBump, isSoftwareGl, shadowTex);
    scene.add(rootHub);

    const sharedGeos = {
      baseHex: new THREE.CylinderGeometry(0.62, 0.74, 0.28, 24),
      baseOct: new THREE.CylinderGeometry(0.56, 0.68, 0.28, 24),
      collar: new THREE.CylinderGeometry(0.49, 0.56, 0.12, 24),
      core: new THREE.CylinderGeometry(0.36, 0.42, 1.0, 20),
      cap: new THREE.CylinderGeometry(0.48, 0.44, 0.14, 24),
      dome: new THREE.SphereGeometry(0.34, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
      halo: new THREE.TorusGeometry(0.66, 0.03, 10, 32),
      alertRing: new THREE.TorusGeometry(0.76, 0.044, 10, 36),
      shadowDisc: new THREE.CircleGeometry(1.2, 28),
    };

    const nodesGroup = new THREE.Group();
    const edgesGroup = new THREE.Group();
    scene.add(nodesGroup);
    scene.add(edgesGroup);

    const hitMeshes: THREE.Mesh[] = [];
    for (const placement of placements.values()) {
      const isSelected = placement.node.id === selectedNodeId;
      const dimmed = !filteredIds.has(placement.node.id) && !isSelected;
      const { group, hitMesh } = buildNodeAssembly(
        placement,
        isSelected,
        dimmed,
        sharedGeos,
        brushedBump,
        shadowTex,
        isSoftwareGl
      );
      group.position.copy(placement.position);
      nodesGroup.add(group);
      hitMeshes.push(hitMesh);
    }

    const edgeMaterials = new Map<string, THREE.MeshBasicMaterial>();
    const getEdgeMat = (sev: SeverityLevel, dimmed: boolean) => {
      const key = `${sev}-${dimmed ? 'd' : 'b'}`;
      let mat = edgeMaterials.get(key);
      if (!mat) {
        const isRisk = sev === 'CRITICAL' || sev === 'HIGH' || sev === 'MODERATE';
        mat = new THREE.MeshBasicMaterial({
          color: isRisk ? SEVERITY_INT[sev] : 0x6e6e73,
          transparent: true,
          opacity: dimmed ? 0.06 : isRisk ? 0.78 : 0.34,
        });
        edgeMaterials.set(key, mat);
      }
      return mat;
    };

    for (const edge of snapshot.edges) {
      const targetPlacement = placements.get(edge.target);
      if (!targetPlacement) continue;

      const startPos = edge.source === 'ROOT' ? _vecA.set(0, 1.05, 0) : placements.get(edge.source)?.position;
      if (!startPos) continue;

      const p0 = startPos.clone();
      if (edge.source !== 'ROOT') p0.y += 0.42 + (placements.get(edge.source)?.height || 0.6) * 0.5;
      const p2 = targetPlacement.position.clone();
      p2.y += 0.42 + targetPlacement.height * 0.45;
      const p1 = p0.clone().lerp(p2, 0.5);
      p1.y = Math.max(p0.y, p2.y) + (edge.isDirect ? 1.65 : 1.05);

      const isTargetVisible = filteredIds.has(edge.target) || edge.target === selectedNodeId;
      const isSourceVisible = edge.source === 'ROOT' || filteredIds.has(edge.source) || edge.source === selectedNodeId;
      const dimmed = !(isTargetVisible && isSourceVisible);

      const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
      const radius = edge.carriesRisk === 'CRITICAL' || edge.carriesRisk === 'HIGH' ? 0.046 : 0.022;
      const tubeGeo = new THREE.TubeGeometry(curve, 16, radius, 6, false);
      edgesGroup.add(new THREE.Mesh(tubeGeo, getEdgeMat(edge.carriesRisk, dimmed)));
    }

    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let transitionTargetPos: THREE.Vector3 | null = null;
    let transitionTargetLook: THREE.Vector3 | null = null;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        let animating = false;
        if (transitionTargetPos && transitionTargetLook) {
          if (isSoftwareGl) {
            camera.position.copy(transitionTargetPos);
            controls.target.copy(transitionTargetLook);
            transitionTargetPos = null;
            transitionTargetLook = null;
          } else {
            camera.position.x = THREE.MathUtils.damp(camera.position.x, transitionTargetPos.x, 5.5, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, transitionTargetPos.y, 5.5, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, transitionTargetPos.z, 5.5, dt);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, transitionTargetLook.x, 5.5, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, transitionTargetLook.y, 5.5, dt);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, transitionTargetLook.z, 5.5, dt);
            if (camera.position.distanceTo(transitionTargetPos) < 0.08) {
              transitionTargetPos = null;
              transitionTargetLook = null;
            } else {
              animating = true;
            }
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (!disposed && (renderDirty || animating)) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    const cancelTransition = () => {
      transitionTargetPos = null;
      transitionTargetLook = null;
    };
    controls.addEventListener('start', cancelTransition);
    controls.addEventListener('change', requestRender);

    sceneControllerRef.current = {
      setCameraPreset: (preset: CameraPreset) => {
        if (preset === 'overview') {
          transitionTargetPos = new THREE.Vector3(19.0, 20.5, 27.5);
          transitionTargetLook = new THREE.Vector3(0, -0.4, 0);
        } else if (preset === 'top') {
          transitionTargetPos = new THREE.Vector3(0, 31, 0.8);
          transitionTargetLook = new THREE.Vector3(0, 0, 0);
        } else {
          const topRisk = [...snapshot.nodes].sort((a, b) => b.risk.finalScore - a.risk.finalScore)[0];
          const pl = topRisk ? placements.get(topRisk.id) : null;
          if (pl) {
            const dir = pl.position.clone().normalize();
            transitionTargetPos = pl.position.clone().addScaledVector(dir, 7.5).add(new THREE.Vector3(0, 5.2, 0));
            transitionTargetLook = pl.position.clone().add(new THREE.Vector3(0, 1.0, 0));
          } else {
            transitionTargetPos = new THREE.Vector3(11, 8, 12);
            transitionTargetLook = new THREE.Vector3(0, 1.0, 0);
          }
        }
        requestRender();
      },
      requestRender,
    };

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let lastMove = 0;

    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastMove < 55) return;
      lastMove = now;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0) {
        const node = hits[0].object.userData.node as DependencyNode;
        renderer.domElement.style.cursor = 'pointer';
        const pl = placements.get(node.id);
        if (pl) {
          _proj.copy(pl.position);
          _proj.y += pl.height + 1.1;
          _proj.project(camera);
          setHoveredInfo({
            node,
            x: ((_proj.x + 1) / 2) * rect.width,
            y: (-(_proj.y - 1) / 2) * rect.height,
          });
        }
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoveredInfo(null);
      }
    };

    let pointerDownPos = { x: 0, y: 0 };
    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const handlePointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0) {
        const node = hits[0].object.userData.node as DependencyNode;
        onSelectNodeRef.current(node);
      }
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 1200;
      const h = Math.max(1, container.clientHeight || 720);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', handleResize);
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObs.disconnect();
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('start', cancelTransition);
      controls.removeEventListener('change', requestRender);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      controls.dispose();
      envTex.dispose();
      albedoTex.dispose();
      roughnessTex.dispose();
      shadowTex.dispose();
      brushedBump.dispose();
      Object.values(sharedGeos).forEach((g) => g.dispose());
      edgeMaterials.forEach((m) => m.dispose());
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry && !Object.values(sharedGeos).includes(mesh.geometry as THREE.CylinderGeometry)) {
            mesh.geometry.dispose();
          }
          if (mesh.material) {
            if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
            else mesh.material.dispose();
          }
        }
      });
      sceneRef.current = null;
      hemiRef.current = null;
      floorMatRef.current = null;
      horizonFloorMatRef.current = null;
      renderer.dispose();
    };
  }, [snapshot, placements, filteredIds, selectedNodeId]);

  if (webglError) {
    return (
      <div className="flex h-[calc(100dvh-3.5rem)] w-full flex-col items-center justify-center bg-[#EEF0F4] px-4 text-center sm:px-6">
        <p className="font-display text-xl font-semibold text-[#1D1D1F]">3D Graph Unavailable</p>
        <p className="mt-2 max-w-md text-sm text-[#6E6E73]">{webglError}</p>
      </div>
    );
  }

  return (
    <div
      className="relative h-[calc(100dvh-3.5rem)] w-full overflow-hidden bg-[#EEF0F4]"
      data-testid="dependency-3d-viewport"
      data-node-count={snapshot.nodes.length}
      data-layout={layoutMode}
    >
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="h-full w-full" data-testid="three-canvas-container" />

      {/* Minimal top-left alabaster readout (solid rgba surface, no backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 rounded-2xl border border-black/[0.06] bg-white/94 px-3.5 py-2.5 shadow-[0_4px_20px_rgba(0,0,0,0.06)] sm:top-5 sm:left-5 sm:right-auto sm:px-4 sm:py-3">
        <h1 className="truncate font-display text-sm font-semibold tracking-tight text-[#1D1D1F]">
          {snapshot.projectName}
        </h1>
        <p className="mt-0.5 font-mono text-[10.5px] tabular-nums text-[#6E6E73] sm:text-[11px]">
          {snapshot.summary.directCount} direct · {snapshot.summary.transitiveCount} transitive · depth {snapshot.summary.maxDepth}
        </p>
      </div>

      {/* Hover tooltip */}
      {hoveredInfo && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-xl border border-black/[0.08] bg-white/98 px-3.5 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.12)]"
          style={{
            left: Math.min(Math.max(hoveredInfo.x, 110), (typeof window !== 'undefined' ? window.innerWidth : 1280) - 110),
            top: Math.max(hoveredInfo.y - 10, 68),
          }}
        >
          <p className="font-mono text-xs font-medium text-[#1D1D1F]">
            {hoveredInfo.node.name}@{hoveredInfo.node.version}
          </p>
          <p className="mt-0.5 text-[11px] tabular-nums text-[#6E6E73]">
            <span className="font-medium" style={{ color: SEVERITY_HEX[hoveredInfo.node.highestSeverity] }}>
              {SEVERITY_LABEL[hoveredInfo.node.highestSeverity]}
            </span>
            {' · '}
            Risk {hoveredInfo.node.risk.finalScore}/100 · Depth {hoveredInfo.node.depth}
          </p>
        </div>
      )}

      {/* Quiet legend at bottom-left */}
      <div className="pointer-events-none absolute bottom-5 left-5 hidden rounded-full border border-black/[0.06] bg-white/92 px-4 py-2 text-[11px] font-medium text-[#6E6E73] shadow-[0_4px_16px_rgba(0,0,0,0.05)] lg:flex lg:items-center lg:gap-3.5">
        {(['CRITICAL', 'HIGH', 'MODERATE', 'LOW', 'NONE'] as SeverityLevel[]).map((sev) => (
          <span key={sev} className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: SEVERITY_HEX[sev] }}
            />
            {SEVERITY_LABEL[sev]}
          </span>
        ))}
      </div>

      {/* Collapsible Apple Floating Bottom Control Dock (solid rgba, zero backdrop-filter over WebGL) */}
      <div className="absolute bottom-[calc(0.85rem+env(safe-area-inset-bottom))] left-1/2 z-10 flex w-fit max-w-[calc(100vw-1.5rem)] -translate-x-1/2 flex-col items-center sm:bottom-5 sm:max-w-[94vw]">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          aria-expanded={dockOpen}
          className="mb-1.5 inline-flex items-center gap-1 rounded-full border border-black/[0.08] bg-white/95 px-3 py-1 text-[11px] font-medium text-[#6E6E73] shadow-[0_2px_10px_rgba(0,0,0,0.06)] transition-colors hover:text-[#1D1D1F] whitespace-nowrap"
        >
          {dockOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
          {dockOpen ? 'Hide Controls' : 'Show Controls'}
        </button>

        {dockOpen && (
          <div className="flex max-w-[calc(100vw-1.5rem)] flex-wrap items-center justify-center gap-1.5 overflow-x-auto rounded-2xl border border-black/[0.08] bg-white/95 px-2.5 py-2 shadow-[0_10px_34px_rgba(0,0,0,0.10)] md:flex-nowrap">
            {/* Camera presets */}
            <div className="flex items-center gap-0.5 pr-2 md:border-r md:border-black/[0.08]">
              <button
                type="button"
                onClick={() => sceneControllerRef.current?.setCameraPreset('overview')}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#1D1D1F] transition-colors hover:bg-black/[0.05] whitespace-nowrap shrink-0"
              >
                <Eye className="h-3.5 w-3.5 text-[#0071E3]" />
                Overview
              </button>
              <button
                type="button"
                onClick={() => sceneControllerRef.current?.setCameraPreset('attacks')}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#1D1D1F] transition-colors hover:bg-black/[0.05] whitespace-nowrap shrink-0"
              >
                <Crosshair className="h-3.5 w-3.5 text-[#D70015]" />
                Top Risk
              </button>
              <button
                type="button"
                onClick={() => sceneControllerRef.current?.setCameraPreset('top')}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#1D1D1F] transition-colors hover:bg-black/[0.05] whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#6E6E73]" />
                Top-Down
              </button>
            </div>

            {/* Layout switch */}
            <div className="flex items-center gap-0.5 rounded-xl bg-black/[0.05] p-0.5 md:mr-1">
              <Layers className="ml-1.5 mr-1 h-3.5 w-3.5 text-[#86868B]" />
              <button
                type="button"
                onClick={() => setLayoutMode('radial')}
                className={`rounded-[9px] px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-all ${
                  layoutMode === 'radial'
                    ? 'bg-white text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                Radial
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('tiers')}
                className={`rounded-[9px] px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-all ${
                  layoutMode === 'tiers'
                    ? 'bg-white text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                Depth Tiers
              </button>
            </div>

            {/* Severity filter */}
            <div className="flex items-center gap-0.5 rounded-xl bg-black/[0.05] p-0.5">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'VULN', label: 'Vulnerable' },
                  { id: 'HIGH', label: 'High+' },
                  { id: 'CRITICAL', label: 'Critical' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSeverityFilter(item.id)}
                  className={`rounded-[9px] px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-all ${
                    severityFilter === item.id
                      ? 'bg-[#0071E3] text-white shadow-[0_1px_3px_rgba(0,113,227,0.28)]'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
