import * as THREE from 'three';
import { classifyChar, type CharClass } from '../utils/password';

export const RING_SLOTS = 12;

export interface MetalTextureSet {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/** Deterministic PRNG for repeatable procedural surface grain */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Creates subtle linear brushed metal bump + roughness maps (linear space). */
export function createBrushedMetalMaps(maxAnisotropy: number): MetalTextureSet {
  const size = 512;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const rand = mulberry32(4219);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#606060';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1800; i++) {
    const y = rand() * size;
    const len = 60 + rand() * 340;
    const x = rand() * size;
    const alpha = 0.04 + rand() * 0.14;
    const bright = rand() > 0.5 ? 215 : 48;
    bCtx.strokeStyle = `rgba(${bright},${bright},${bright},${alpha})`;
    bCtx.lineWidth = 0.7 + rand() * 1.1;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + len, y);
    bCtx.stroke();

    const rVal = 65 + Math.floor(rand() * 90);
    rCtx.strokeStyle = `rgba(${rVal},${rVal},${rVal},${alpha * 1.1})`;
    rCtx.lineWidth = 1;
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x + len, y);
    rCtx.stroke();
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  return { bumpMap, roughnessMap };
}

/** Creates matte architectural stone micro-grain bump texture for the plinth. */
export function createStoneBumpMap(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(9917);

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 16000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 96 + Math.floor(rand() * 68);
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    const s = 1 + Math.floor(rand() * 2.2);
    ctx.fillRect(x, y, s, s);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Soft radial contact shadow placed beneath the cryptex plinth. */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.08,
    size * 0.5,
    size * 0.5,
    size * 0.5,
  );
  grad.addColorStop(0, 'rgba(10, 14, 22, 0.52)');
  grad.addColorStop(0.45, 'rgba(10, 14, 22, 0.24)');
  grad.addColorStop(0.75, 'rgba(10, 14, 22, 0.06)');
  grad.addColorStop(1, 'rgba(10, 14, 22, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Subtle knurled diamond texture for axle collars and crank handle. */
export function createKnurlBumpMap(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#383838';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#d4d4d4';
  ctx.lineWidth = 4;
  const step = 16;
  for (let i = -size; i < size * 2; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + size, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function getAccentForClass(cls: CharClass, isDark: boolean): string {
  if (isDark) {
    switch (cls) {
      case 'upper':
        return '#e8be74';
      case 'lower':
        return '#e5e9f0';
      case 'digit':
        return '#67c3c6';
      case 'symbol':
        return '#e2907e';
    }
  }
  switch (cls) {
    case 'upper':
      return '#996012';
    case 'lower':
      return '#18202c';
    case 'digit':
      return '#0e6f74';
    case 'symbol':
      return '#9f3626';
  }
}

/**
 * Draws a crisp upright glyph band for a single tumbler ring.
 *
 * Geometry orientation note:
 * CylinderGeometry(r, r, width) is baked with rotateZ(-Math.PI / 2):
 * - Canvas X (u: 0..1) wraps vertically around the cylinder (increasing u moves DOWN -Y at front +Z).
 * - Canvas Y (v: 1 at top -> 0 at bottom) runs horizontally left-to-right (-X -> +X).
 * Rotating the 2D canvas context by -Math.PI / 2 maps:
 * - Glyph reading direction (+x_local) -> -y_canvas (+X right in 3D world)
 * - Glyph ascender/up (-y_local)       -> -x_canvas (+Y up in 3D world)
 */
export function paintRingGlyphCanvas(
  canvas: HTMLCanvasElement,
  glyphs: string[],
  highlightIndex: number,
  isDark: boolean,
  isAlt: boolean,
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  const slotW = w / glyphs.length;

  // Base metallic band fill
  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  if (isDark) {
    if (isAlt) {
      baseGrad.addColorStop(0, '#1e242e');
      baseGrad.addColorStop(0.5, '#252c38');
      baseGrad.addColorStop(1, '#1b2029');
    } else {
      baseGrad.addColorStop(0, '#151921');
      baseGrad.addColorStop(0.5, '#1c222d');
      baseGrad.addColorStop(1, '#13171e');
    }
  } else if (isAlt) {
    baseGrad.addColorStop(0, '#dfe3e9');
    baseGrad.addColorStop(0.5, '#eceff3');
    baseGrad.addColorStop(1, '#d8dde5');
  } else {
    baseGrad.addColorStop(0, '#d2d7df');
    baseGrad.addColorStop(0.5, '#e2e6ec');
    baseGrad.addColorStop(1, '#cbd1db');
  }
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle radial brushed lines along circumference
  const rand = mulberry32(highlightIndex * 131 + (isAlt ? 7 : 3));
  for (let i = 0; i < 60; i++) {
    const y = rand() * h;
    ctx.strokeStyle = isDark
      ? `rgba(255,255,255,${0.015 + rand() * 0.025})`
      : `rgba(15,23,42,${0.012 + rand() * 0.02})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Edge shoulder trim bands
  const trimColor = isDark ? 'rgba(218, 174, 96, 0.35)' : 'rgba(148, 102, 34, 0.30)';
  ctx.fillStyle = trimColor;
  ctx.fillRect(0, 0, w, 5);
  ctx.fillRect(0, h - 5, w, 5);

  const fontSize = Math.floor(Math.min(slotW * 0.62, h * 0.64));

  for (let i = 0; i < glyphs.length; i++) {
    const cx = (i + 0.5) * slotW;
    const ch = glyphs[i];
    const cls = classifyChar(ch);
    const isTarget = i === highlightIndex;

    // Subtle slot recess highlight for the active character
    if (isTarget) {
      ctx.fillStyle = isDark
        ? 'rgba(218, 174, 96, 0.14)'
        : 'rgba(180, 120, 36, 0.10)';
      ctx.fillRect(i * slotW, 5, slotW, h - 10);
    }

    // Hairline horizontal groove between adjacent characters on the ring
    ctx.strokeStyle = isDark
      ? 'rgba(255, 255, 255, 0.08)'
      : 'rgba(15, 23, 42, 0.10)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(i * slotW, 8);
    ctx.lineTo(i * slotW, h - 8);
    ctx.stroke();

    // Small engraved class tick mark on bottom-right edge
    ctx.fillStyle = getAccentForClass(cls, isDark);
    ctx.globalAlpha = isTarget ? 0.95 : 0.42;
    ctx.fillRect(i * slotW + slotW - 10, h * 0.5 - 10, 4, 20);
    ctx.globalAlpha = 1;

    // Upright rotated glyph
    ctx.save();
    ctx.translate(cx, h * 0.5);
    ctx.rotate(-Math.PI / 2);
    ctx.font = `700 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Subtle debossed shadow
    ctx.fillStyle = isDark ? 'rgba(0, 0, 0, 0.55)' : 'rgba(255, 255, 255, 0.72)';
    ctx.fillText(ch, 0, isDark ? 2 : 1.5);

    ctx.fillStyle = isTarget
      ? getAccentForClass(cls, isDark)
      : isDark
        ? 'rgba(229, 233, 240, 0.62)'
        : 'rgba(24, 32, 44, 0.58)';
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  }
}
