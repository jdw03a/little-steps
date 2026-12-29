// Dynamic Camera Controller with Headroom Protection & Reduced-Motion Support
export const STAGE_W = 1280;
export const STAGE_H = 720;

export class BattleCamera {
  constructor({ reducedMotion = false } = {}) {
    this.reducedMotion = reducedMotion;
    this.zoom = 1.42;
    this.focusX = STAGE_W / 2;
    this.focusY = 452;
    this.shake = 0;
  }

  reset() {
    this.zoom = this.reducedMotion ? 1.32 : 1.42;
    this.focusX = STAGE_W / 2;
    this.focusY = 452;
    this.shake = 0;
  }

  apply(worldContainer, camState, realT) {
    const targetZoom = this.reducedMotion ? Math.min(1.34, camState.zoom) : camState.zoom;
    const shakeAmp = this.reducedMotion ? 0 : (camState.shake || 0);
    // Keep camera inside world bleed bounds so stage edges never show
    const halfVisW = (STAGE_W / 2) / targetZoom;
    const minFX = Math.max(460, halfVisW - 80);
    const maxFX = Math.min(820, STAGE_W - halfVisW + 80);
    const fx = Math.max(minFX, Math.min(maxFX, camState.focusX));
    // Headroom guard: prevent focusY from going so low that high jumps clip top HUD
    const fy = Math.max(408, Math.min(468, camState.focusY));

    const sx = shakeAmp > 0 ? Math.sin(realT * 74) * shakeAmp : 0;
    const sy = shakeAmp > 0 ? Math.cos(realT * 58) * shakeAmp * 0.65 : 0;

    worldContainer.scale.set(targetZoom);
    worldContainer.pivot.set(fx, fy);
    worldContainer.position.set(STAGE_W / 2 + sx, STAGE_H / 2 + sy);
    this.zoom = targetZoom;
    this.focusX = fx;
    this.focusY = fy;
    this.shake = shakeAmp;
  }
}
