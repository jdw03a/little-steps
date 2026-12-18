/** A browser voice, or a plain stand-in used by tests. */
export interface VoiceLike {
  name: string;
  lang: string;
  voiceURI: string;
}

const NOVELTY = [
  /espeak/i,
  /\bFred\b/i,
  /\bAlbert\b/i,
  /Bad News/i,
  /\bBahh\b/i,
  /\bBells\b/i,
  /\bBoing\b/i,
  /\bBubbles\b/i,
  /\bCellos\b/i,
  /Good News/i,
  /\bJester\b/i,
  /\bOrgan\b/i,
  /\bRalph\b/i,
  /\bSuperstar\b/i,
  /\bTrinoids\b/i,
  /\bWhisper\b/i,
  /\bWobble\b/i,
  /\bZarvox\b/i,
  /\bReed\b/i,
  /\bEddy\b/i,
  /\bFlo\b/i,
  /\bGrandma\b/i,
  /\bGrandpa\b/i,
  /\bRocko\b/i,
  /\bSandy\b/i,
  /\bShelley\b/i,
];

const STANDARD = [/\bSamantha\b/i, /\bKaren\b/i, /\bMoira\b/i, /\bTessa\b/i, /\bDaniel\b/i, /\bZira\b/i, /\bDavid\b/i, /\bMark\b/i];

const NATURAL_NAMES = /\b(Jenny|Aria|Ava|Emma|Ana|Sonia|Guy|Zoe|Allison|Nicky|Siri)\b/i;

export function isEnglishVoice(lang: string): boolean {
  return lang.toLowerCase().startsWith("en");
}

function localeBonus(lang: string): number {
  const code = lang.toLowerCase();
  if (code === "en-us" || code.startsWith("en-us")) return 8;
  if (code.startsWith("en-gb")) return 3;
  return 1;
}

/** Higher is more natural. Non-English voices score below zero so they sort last. */
export function voiceScore(voice: VoiceLike): number {
  if (!isEnglishVoice(voice.lang)) return -100;
  const name = voice.name;
  const bonus = localeBonus(voice.lang);
  if (NOVELTY.some((pattern) => pattern.test(name))) return 10 + bonus;
  if (/natural|neural|premium|enhanced/i.test(name) || /^Google\b/i.test(name) || /\bSiri\b/i.test(name) || NATURAL_NAMES.test(name)) {
    return 100 + bonus;
  }
  if (STANDARD.some((pattern) => pattern.test(name))) return 60 + bonus;
  return 40 + bonus;
}

/** English voices, best first. A slightly higher score prefers en-US when quality matches. */
export function rankVoices<T extends VoiceLike>(voices: T[]): T[] {
  return voices
    .filter((voice) => isEnglishVoice(voice.lang))
    .slice()
    .sort((a, b) => voiceScore(b) - voiceScore(a) || a.name.localeCompare(b.name));
}

/** The saved voice when it is still installed, otherwise the best English voice. */
export function resolveVoice<T extends VoiceLike>(voices: T[], savedUri: string | null | undefined): T | null {
  if (savedUri) {
    const saved = voices.find((voice) => voice.voiceURI === savedUri);
    if (saved) return saved;
  }
  return rankVoices(voices)[0] ?? null;
}
