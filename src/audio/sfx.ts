export type SfxName = "slash" | "bow" | "staff" | "fox" | "hit" | "victory" | "coin" | "pop" | "fire" | "star";

let shared: AudioContext | null = null;

function audioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!shared) shared = new Ctor();
  if (shared.state === "suspended") void shared.resume();
  return shared;
}

function tone(ctx: AudioContext, freq: number, endFreq: number, duration: number, type: OscillatorType, gainValue: number, delay = 0) {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
  gain.gain.setValueAtTime(gainValue, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function unlockSfx() {
  audioContext();
}

export function playSfx(name: SfxName, enabled: boolean) {
  if (!enabled) return;
  const ctx = audioContext();
  if (!ctx) return;
  try {
    if (name === "slash") tone(ctx, 620, 140, 0.16, "sawtooth", 0.08);
    else if (name === "bow") {
      tone(ctx, 740, 980, 0.12, "triangle", 0.08);
      tone(ctx, 220, 140, 0.08, "square", 0.03, 0.02);
    } else if (name === "staff") tone(ctx, 420, 980, 0.22, "sine", 0.09);
    else if (name === "fox") {
      tone(ctx, 680, 1040, 0.1, "sine", 0.08);
      tone(ctx, 920, 1240, 0.08, "triangle", 0.05, 0.08);
    } else if (name === "hit") tone(ctx, 180, 70, 0.16, "square", 0.07);
    else if (name === "fire") tone(ctx, 240, 90, 0.2, "sawtooth", 0.07);
    else if (name === "coin") {
      tone(ctx, 880, 1320, 0.08, "triangle", 0.07);
      tone(ctx, 1180, 1560, 0.1, "triangle", 0.06, 0.07);
    } else if (name === "pop") tone(ctx, 520, 760, 0.07, "sine", 0.06);
    else if (name === "star") {
      tone(ctx, 784, 1175, 0.1, "triangle", 0.08);
      tone(ctx, 1175, 1568, 0.16, "sine", 0.07, 0.08);
    } else if (name === "victory") {
      tone(ctx, 523, 523, 0.14, "triangle", 0.08);
      tone(ctx, 659, 659, 0.14, "triangle", 0.08, 0.12);
      tone(ctx, 784, 988, 0.28, "triangle", 0.09, 0.24);
    }
  } catch {
    /* Audio can be blocked until a tap. */
  }
}
