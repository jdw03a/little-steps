import type { AudioClip } from "../content/types";
import type { SpeakPart } from "../engine/items";

export interface ResolvedClip {
  mode: "file" | "tts";
  text: string;
  file?: string;
  phonemeFallback: boolean;
}

/** Ready clips win. Isolated sounds without a clip use the keyword phrase, never a bare phoneme. */
export function resolveClip(part: SpeakPart, clips: Record<string, AudioClip>): ResolvedClip {
  const clip = part.clipId ? clips[part.clipId] : undefined;
  if (clip?.status === "ready" && clip.file) {
    return { mode: "file", text: clip.text || part.text, file: clip.file, phonemeFallback: false };
  }
  const phoneme = part.phoneme || clip?.kind === "phoneme";
  if (phoneme) {
    const text = clip?.fallback_text || part.fallbackText || part.text;
    return { mode: "tts", text, phonemeFallback: true };
  }
  return { mode: "tts", text: part.text || clip?.text || "", phonemeFallback: false };
}
