import * as THREE from 'three';

/**
 * Generates procedural white-ceramic / bead-blasted aluminum calibration plate textures
 * inspired by Apple hardware product photography (zero external URL fetches).
 */
export function createCalibrationFloorTextures(maxAnisotropy: number) {
  const size = 1024;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;

  // Soft anodized-pearl radial studio pedestal gradient for crisp ceramic separation
  const bg = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.5);
  bg.addColorStop(0, '#F5F6F9');
  bg.addColorStop(0.55, '#E7EBF1');
  bg.addColorStop(0.92, '#D7DCE6');
  bg.addColorStop(1, '#CED4E0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Precision hair-thin concentric depth rings matching the radial graph
  const ringRadii = [110, 210, 310, 410, 475];
  ringRadii.forEach((r, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = idx === 0 ? 'rgba(0, 113, 227, 0.36)' : 'rgba(29, 29, 31, 0.16)';
    ctx.lineWidth = idx === 0 ? 2.1 : 1.3;
    if (idx >= 2) ctx.setLineDash([5, 9]);
    else ctx.setLineDash([]);
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // Fine watch-dial degree ticks around outer bezel
  for (let i = 0; i < 72; i++) {
    const angle = (i / 72) * Math.PI * 2;
    const isMajor = i % 6 === 0;
    const r0 = isMajor ? 454 : 466;
    const r1 = 478;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * r0, cy + Math.sin(angle) * r0);
    ctx.lineTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
    ctx.strokeStyle = isMajor ? 'rgba(29, 29, 31, 0.32)' : 'rgba(29, 29, 31, 0.14)';
    ctx.lineWidth = isMajor ? 1.9 : 1.1;
    ctx.stroke();
  }

  // Subtle cardinal crosshairs
  ctx.strokeStyle = 'rgba(29, 29, 31, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - 480, cy);
  ctx.lineTo(cx + 480, cy);
  ctx.moveTo(cx, cy - 480);
  ctx.lineTo(cx, cy + 480);
  ctx.stroke();

  const albedoTex = new THREE.CanvasTexture(albedoCanvas);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.anisotropy = maxAnisotropy;

  // Satin matte ceramic roughness map (very gentle micro-variation)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 512;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#d4d4d4';
  rctx.fillRect(0, 0, 512, 512);
  for (let r = 16; r < 252; r += 8) {
    const shade = 208 + Math.round(Math.sin(r * 0.2) * 4);
    rctx.beginPath();
    rctx.arc(256, 256, r, 0, Math.PI * 2);
    rctx.strokeStyle = `rgb(${shade},${shade},${shade})`;
    rctx.lineWidth = 2;
    rctx.stroke();
  }

  const roughnessTex = new THREE.CanvasTexture(roughCanvas);
  roughnessTex.colorSpace = THREE.NoColorSpace;
  roughnessTex.anisotropy = maxAnisotropy;

  return { albedoTex, roughnessTex };
}

export function createContactShadowTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(29, 29, 31, 0.36)');
  grad.addColorStop(0.5, 'rgba(29, 29, 31, 0.14)');
  grad.addColorStop(1, 'rgba(29, 29, 31, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a fine bead-blasted aluminum bump map for hardware housings.
 */
export function createBrushedMetalTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#848484';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const v = 122 + ((y * 23) % 18);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, 256, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
