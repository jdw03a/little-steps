export interface SpeakPart {
  text: string;
  clipId?: string;
  phoneme?: boolean;
  fallbackText?: string;
}

export interface Choice {
  id: string;
  label: string;
  speak?: string;
  numeral?: number;
  word?: string;
  letter?: string;
  emoji?: string;
  shape?: { name: string; rotation?: number; color?: string };
  group?: { count: number; emoji: string };
  compose?: string;
  scene?: { relation: string };
  book?: "front" | "back" | "title";
  /** Everyday object drawing for Shapes around us. */
  world?: string;
}

export interface Item {
  item_id: string;
  template_id: string;
  skill_id: string;
  family: string;
  seed: number;
  tier: number;
  easier: boolean;
  promptText: string;
  /** spoken: hear the question. stem: a fill-in line with a blank. print: the words on screen are the reading skill. audio: listening-only; keep the prompt off screen. */
  promptVisibility?: "spoken" | "stem" | "print" | "audio";
  /** Listening-only item. The prompt stays available to screen readers and the Hear it button. */
  audioOnly?: boolean;
  speak: SpeakPart[];
  stimulus: { renderer: string; props: Record<string, unknown> };
  answerType: string;
  choices: Choice[];
  correctIds: string[];
  sequence?: string[];
  targets?: { id: string; label?: string; emoji?: string; numeral?: number }[];
  orderMatters?: boolean;
  /** When set, tap-each is correct if exactly this many pool objects are selected. */
  requiredCount?: number;
  containers?: { id: string; label: string }[];
  poolEmoji?: string;
  poolSize?: number;
  expectedCounts?: Record<string, number>;
  countRule?: { mode: "exact" | "any-split"; total: number };
  pairs?: { leftId: string; rightId: string }[];
  pairRule?: { mode: "exact" | "any-matching"; leftIds: string[]; rightIds: string[] };
  leftChoices?: Choice[];
  rightChoices?: Choice[];
  slots?: { id: string; label: string; emoji?: string }[];
  pieces?: { id: string; label: string; emoji?: string; shape?: string }[];
  expectedPlacements?: Record<string, string>;
  trace?: { glyphs: string[]; guides: number[][][]; guide: "full" | "dots" };
  hints: { level: number; action: string }[];
  evidenceText?: string;
  reveal?: { emoji?: string; label: string };
  wordStat?: { word: string; set: number };
  futureAnswer?: { type: string; target: string };
  soundHelper?: string;
  /** Expected whole number for a number-pad item. */
  numericAnswer?: number;
  maxDigits?: number;
  /** Shown after a hint so a typed equation can fall back to objects or a ten frame. */
  hintStimulus?: { renderer: string; props: Record<string, unknown> };
  /** Bonus question. Not part of the star score. */
  challenge?: boolean;
  difficulty?: number;
  /** Sentence to show after a listening item is answered. */
  revealSentence?: string;
}

export type ResponseBody =
  | { choice_id: string }
  | { choice_ids: string[] }
  | { tap_order: string[] }
  | { pairs: [string, string][] }
  | { placements: Record<string, string> }
  | { order: string[] }
  | { counts: Record<string, number> }
  | { strokes: number[][][] }
  | { mark: "right" | "not-yet" }
  | { value: string };
