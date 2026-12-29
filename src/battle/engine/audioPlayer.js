// Web Audio API Cue & Music Loop Player with User-Tap Unlock + Deterministic Log

let sharedCtx = null;
let sharedSfxGain = null;
let sharedMusicGain = null;

function audioContextCtor() {
  if (typeof window === "undefined") return null;
  return window.AudioContext || window.webkitAudioContext || null;
}

/** Create or resume the shared battle AudioContext during a user tap. */
export function unlockBattleAudio() {
  const AC = audioContextCtor();
  if (!AC) return null;
  if (!sharedCtx) {
    sharedCtx = new AC();
    sharedSfxGain = sharedCtx.createGain();
    sharedSfxGain.gain.value = 0.85;
    sharedSfxGain.connect(sharedCtx.destination);
    sharedMusicGain = sharedCtx.createGain();
    sharedMusicGain.gain.value = 0.32;
    sharedMusicGain.connect(sharedCtx.destination);
  }
  if (sharedCtx.state === "suspended") {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export class BattleAudioPlayer {
  constructor({ baseUrl = "", muted = false } = {}) {
    this.baseUrl = String(baseUrl || "").replace(/\/$/, "");
    this.muted = muted;
    this.ctx = null;
    this.buffers = new Map();
    this.musicSource = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.firedIds = new Set();
    this.log = [];
    this.ext = this._pickFormat();
  }

  _pickFormat() {
    if (typeof document === "undefined") return ".ogg";
    const a = document.createElement("audio");
    if (a.canPlayType && a.canPlayType("audio/ogg; codecs=vorbis")) return ".ogg";
    return ".mp3";
  }

  unlock() {
    if (this.muted || typeof window === "undefined") return;
    const ctx = unlockBattleAudio();
    if (!ctx) return;
    this.ctx = ctx;
    this.sfxGain = sharedSfxGain;
    this.musicGain = sharedMusicGain;
  }

  async preload(sfxNames = [], musicPath = null) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const prefix = this.baseUrl;
    const loadOne = async (key, url) => {
      if (this.buffers.has(key)) return;
      try {
        const res = await fetch(url);
        if (!res.ok) return;
        const arr = await res.arrayBuffer();
        const buf = await this.ctx.decodeAudioData(arr);
        this.buffers.set(key, buf);
      } catch {
        // Offline or headless fallback: stay silent without failing battle
      }
    };
    const jobs = sfxNames.map((n) => loadOne("sfx:" + n, `${prefix}/assets/audio/sfx/${n}${this.ext}`));
    if (musicPath) {
      jobs.push(loadOne("music", `${prefix}/${musicPath}${this.ext}`));
    }
    await Promise.all(jobs);
  }

  startMusic() {
    if (this.muted || !this.ctx || !this.buffers.has("music")) return;
    this.stopMusic();
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers.get("music");
    src.loop = true;
    src.connect(this.musicGain);
    src.start(0);
    this.musicSource = src;
  }

  stopMusic() {
    if (this.musicSource) {
      try { this.musicSource.stop(); } catch {}
      this.musicSource = null;
    }
  }

  reset() {
    this.firedIds.clear();
    this.log.length = 0;
  }

  triggerCue(id, sfx, t, x = 640) {
    if (this.firedIds.has(id)) return false;
    this.firedIds.add(id);
    this.log.push({ id, sfx, t, x });
    if (!this.muted && this.ctx && this.ctx.state === "running" && this.buffers.has("sfx:" + sfx)) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffers.get("sfx:" + sfx);
      src.connect(this.sfxGain);
      src.start(0);
    }
    return true;
  }

  getLog() {
    return this.log.slice();
  }

  destroy() {
    this.stopMusic();
    this.ctx = null;
  }
}
