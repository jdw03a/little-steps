import type { AudioClip } from "../content/types";
import type { SpeakPart } from "../engine/items";
import { resolveClip } from "./resolve";
import { resolveVoice } from "./voices";

let token = 0;
let preferredUri: string | null = null;
let voicesPromise: Promise<SpeechSynthesisVoice[]> | null = null;

const VOICE_SAMPLE = "Great job! Count the five red apples and tap the right number.";

/** Remember the parent's voice. Null keeps the automatic ranking. */
export function setPreferredVoice(uri: string | null): void {
  preferredUri = uri || null;
}

function ensureVoices(): Promise<SpeechSynthesisVoice[]> {
  if (typeof speechSynthesis === "undefined") return Promise.resolve([]);
  const ready = speechSynthesis.getVoices();
  if (ready.length > 0) return Promise.resolve(ready);
  if (!voicesPromise) {
    voicesPromise = new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        speechSynthesis.removeEventListener("voiceschanged", finish);
        const list = speechSynthesis.getVoices();
        if (list.length === 0) voicesPromise = null;
        resolve(list);
      };
      speechSynthesis.addEventListener("voiceschanged", finish);
      window.setTimeout(finish, 500);
      speechSynthesis.getVoices();
    });
  }
  return voicesPromise;
}

function withBase(file: string): string {
  if (file.startsWith("http") || file.startsWith("blob:") || file.startsWith("data:")) return file;
  return `${import.meta.env.BASE_URL}${file.replace(/^\//, "")}`;
}

function playFile(file: string, current: number): Promise<boolean> {
  return new Promise((resolve) => {
    const audio = new Audio(withBase(file));
    audio.onended = () => resolve(current === token);
    audio.onerror = () => resolve(false);
    void audio.play().catch(() => resolve(false));
  });
}

function speakText(text: string, rate: number, current: number, voiceUri: string | null = preferredUri): Promise<void> {
  return new Promise((resolve) => {
    if (!text || typeof speechSynthesis === "undefined") {
      resolve();
      return;
    }
    const finish = () => resolve();
    void ensureVoices().then((voices) => {
      if (current !== token) {
        finish();
        return;
      }
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = rate;
      const chosen = resolveVoice(voices, voiceUri);
      utterance.lang = chosen?.lang || "en-US";
      if (chosen) utterance.voice = chosen;
      const timer = window.setTimeout(finish, 7000);
      utterance.onend = () => {
        window.clearTimeout(timer);
        finish();
      };
      utterance.onerror = () => {
        window.clearTimeout(timer);
        finish();
      };
      try {
        speechSynthesis.speak(utterance);
      } catch {
        window.clearTimeout(timer);
        finish();
      }
      if (current !== token) {
        speechSynthesis.cancel();
        finish();
      }
    });
  });
}

/** Cancel anything playing and say the settings sample in the chosen voice. */
export function previewVoice(uri: string | null, rate = 0.9): Promise<void> {
  const current = ++token;
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  return speakText(VOICE_SAMPLE, Math.max(0.6, Math.min(1.3, rate)), current, uri || null);
}

export function stopSpeech(): void {
  token += 1;
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}

export async function speakParts(
  parts: SpeakPart[],
  clips: Record<string, AudioClip>,
  rate: number,
  slow = false,
): Promise<{ usedPhonemeFallback: boolean }> {
  const current = ++token;
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  let usedPhonemeFallback = false;
  const spokenRate = Math.max(0.6, Math.min(1.3, rate * (slow ? 0.72 : 1)));
  for (const part of parts) {
    if (current !== token) break;
    const resolved = resolveClip(part, clips);
    if (resolved.phonemeFallback) usedPhonemeFallback = true;
    if (resolved.mode === "file" && resolved.file) {
      const played = await playFile(resolved.file, current);
      if (played) continue;
      if (resolved.phonemeFallback || part.phoneme) usedPhonemeFallback = true;
    }
    await speakText(resolved.text, part.phoneme ? Math.min(spokenRate, 0.82) : spokenRate, current);
  }
  return { usedPhonemeFallback };
}
