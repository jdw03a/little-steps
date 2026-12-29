import { Container, Sprite, Texture, Rectangle, MeshPlane, Graphics, ColorMatrixFilter } from "pixi.js";
import { DEG2RAD } from "./skeleton.js";

export const D = DEG2RAD;

export function applyWhiteFlash(filter, container, flashAmount) {
  if (flashAmount > 0.02) {
    const f = Math.min(1, flashAmount);
    filter.matrix = [
      1, 0, 0, 0, f * 0.92,
      0, 1, 0, 0, f * 0.92,
      0, 0, 1, 0, f * 0.92,
      0, 0, 0, 1, 0
    ];
    container.filters = [filter];
  } else if (container.filters) {
    container.filters = null;
  }
}

export function getAtlasRects(atlasJson) {
  if (atlasJson.parts) return atlasJson.parts;
  const out = {};
  if (atlasJson.frames) {
    for (const [k, v] of Object.entries(atlasJson.frames)) {
      out[k] = v.frame || v;
    }
  }
  return out;
}

export function sliceAtlas(baseTex, atlasJson) {
  const out = {};
  const rects = getAtlasRects(atlasJson);
  for (const [name, r] of Object.entries(rects)) {
    out[name] = new Texture({
      source: baseTex.source,
      frame: new Rectangle(r.x, r.y, r.w, r.h)
    });
  }
  return out;
}

export function sizeByHeight(rect, targetH) {
  if (!rect) return { w: targetH * 0.5, h: targetH };
  const s = targetH / rect.h;
  return { w: rect.w * s, h: targetH };
}

export function makeSprite(tex, w, h, ax = 0.5, ay = 0.5) {
  const sp = new Sprite(tex);
  sp.anchor.set(ax, ay);
  sp.width = w;
  sp.height = h;
  return sp;
}

export function createDeformablePlane(tex, vertsX, vertsY, w, h, pivotFracX = 0.5, pivotFracY = 0.5) {
  const mesh = new MeshPlane({ texture: tex, verticesX: vertsX, verticesY: vertsY });
  const posAttr = mesh.geometry.getAttribute("aPosition");
  const base = new Float32Array(posAttr.buffer.data.length);
  const srcW = tex.width || 1;
  const srcH = tex.height || 1;
  const scaleX = w / srcW;
  const scaleY = h / srcH;
  const offX = -pivotFracX * w;
  const offY = -pivotFracY * h;
  const data = posAttr.buffer.data;
  for (let i = 0; i < data.length; i += 2) {
    const bx = data[i] * scaleX + offX;
    const by = data[i + 1] * scaleY + offY;
    base[i] = bx;
    base[i + 1] = by;
    data[i] = bx;
    data[i + 1] = by;
  }
  posAttr.buffer.update();
  return { mesh, base, vertsX, vertsY, w, h, pivotFracX, pivotFracY };
}

export function deformTorso(plane, leanBend, breathe, squashX = 1, stretchY = 1) {
  const posAttr = plane.mesh.geometry.getAttribute("aPosition");
  const data = posAttr.buffer.data;
  const base = plane.base;
  const { vertsX, vertsY } = plane;
  for (let iy = 0; iy < vertsY; iy++) {
    const v = 1 - iy / (vertsY - 1);
    const bendX = Math.pow(v, 1.55) * leanBend;
    const breathScale = 1 + Math.sin(v * Math.PI) * breathe * 0.06;
    for (let ix = 0; ix < vertsX; ix++) {
      const idx = (iy * vertsX + ix) * 2;
      data[idx] = base[idx] * breathScale * squashX + bendX;
      data[idx + 1] = base[idx + 1] * stretchY;
    }
  }
  posAttr.buffer.update();
}

export function deformLimb(plane, curveAmp, stretchY = 1) {
  const posAttr = plane.mesh.geometry.getAttribute("aPosition");
  const data = posAttr.buffer.data;
  const base = plane.base;
  const { vertsX, vertsY } = plane;
  for (let iy = 0; iy < vertsY; iy++) {
    const v = iy / (vertsY - 1);
    const bulge = Math.sin(v * Math.PI) * curveAmp;
    for (let ix = 0; ix < vertsX; ix++) {
      const idx = (iy * vertsX + ix) * 2;
      data[idx] = base[idx] + bulge;
      data[idx + 1] = base[idx + 1] * stretchY;
    }
  }
  posAttr.buffer.update();
}

export function deformCape(plane, swayX, wavePhase, waveAmp, flare = 0.20, dir = 1) {
  const posAttr = plane.mesh.geometry.getAttribute("aPosition");
  const data = posAttr.buffer.data;
  const base = plane.base;
  const { vertsX, vertsY } = plane;
  for (let iy = 0; iy < vertsY; iy++) {
    const v = iy / (vertsY - 1);
    const v2 = v * v;
    const wave = Math.sin(wavePhase - v * 4.2) * waveAmp * v2;
    const lift = Math.abs(swayX) * 0.10 * v2;
    for (let ix = 0; ix < vertsX; ix++) {
      const u = ix / (vertsX - 1) - 0.5;
      const idx = (iy * vertsX + ix) * 2;
      data[idx] = base[idx] * (1 + v2 * flare) + (swayX * v2 + wave) * dir + u * Math.sin(wavePhase - v * 3.0) * waveAmp * 0.22;
      data[idx + 1] = base[idx + 1] - lift;
    }
  }
  posAttr.buffer.update();
}

export function limbEndRight(ox, oy, deg, len) {
  const r = deg * D;
  return [ox + Math.sin(r) * len, oy + Math.cos(r) * len, -r];
}

export function limbEndLeft(ox, oy, deg, len) {
  const r = deg * D;
  return [ox - Math.sin(r) * len, oy + Math.cos(r) * len, r];
}

export function makeDeformingLimb(tex, width, height, segsY = 4) {
  const mesh = new MeshPlane({ texture: tex, verticesX: 2, verticesY: segsY + 1 });
  const basePos = new Float32Array(mesh.geometry.positions);
  const wScale = width / tex.width;
  const hScale = height / tex.height;
  for (let i = 0; i < basePos.length; i += 2) {
    basePos[i] = (basePos[i] - tex.width * 0.5) * wScale;
    basePos[i + 1] = basePos[i + 1] * hScale;
  }
  const posAttr = mesh.geometry.getAttribute("aPosition");
  posAttr.buffer.data.set(basePos);
  posAttr.buffer.update();
  return { mesh, basePos, width, height, segsY };
}

export function bendLimbMesh(limb, bendAmount = 0) {
  const posAttr = limb.mesh.geometry.getAttribute("aPosition");
  const data = posAttr.buffer.data;
  const base = limb.basePos;
  const h = limb.height || 1;
  for (let i = 0; i < base.length; i += 2) {
    const bx = base[i];
    const by = base[i + 1];
    const v = Math.max(0, Math.min(1, by / h));
    const bow = Math.sin(v * Math.PI) * bendAmount;
    data[i] = bx + bow;
    data[i + 1] = by;
  }
  posAttr.buffer.update();
}

