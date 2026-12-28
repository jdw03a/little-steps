export interface SkillState {
  state: "locked" | "practicing" | "mastered";
  window: number[];
  days: string[];
  mastered_on?: string;
  review: { step: number; next_due: string; checks_left: number } | null;
  placed: boolean;
  streak_miss: number;
  step_back: boolean;
  needs_review: boolean;
}

export interface WordProgress {
  correct: number;
  days: string[];
  state: "learning" | "known";
}

export interface AttemptLog {
  item_id: string;
  skill_id: string;
  answer_type: string;
  correct: boolean;
  tries: number;
  hints_used: number;
  response_ms: number;
  ts: string;
  session_id: string;
  score: number;
}

export interface SessionLog {
  id: string;
  date: string;
  ms: number;
  items: number;
  correct: number;
  stars: number;
}

export interface ModuleProgress {
  lesson_done: boolean;
  best_score: number;
  complete: boolean;
  runs: number;
  review: { step: number; next_due: string } | null;
  /** Best challenge result. Never cleared by a later miss. Not used for stars. */
  challenge_badge?: boolean;
  /** Completed from a unit check. Full stars, and the badge stays so a grown-up can see how they were earned. */
  tested_out?: boolean;
}

export interface UnitProgress {
  passed: boolean;
  best_ratio: number;
  locked_until?: string;
  history: { date: string; ratio: number; passed: boolean; missed: string[] }[];
}

export interface PlannedItem {
  skill_id: string;
  template_id?: string;
  module_id?: string;
  tier: number;
  easier: boolean;
  reason: "review" | "practice" | "prereq" | "easy-finish" | "focus" | "lesson" | "unit-test" | "challenge";
  review?: boolean;
  prereq_of?: string;
  /** Chosen so a question set does not repeat the same answer. */
  seed?: number;
  /** Position in the question set. Early slots can stay easier than later ones. */
  slot?: number;
}

export interface LiveSession {
  id: string;
  kind: "practice" | "lesson" | "unit-test" | "review";
  queue: PlannedItem[];
  index: number;
  stars: number;
  correct: number;
  answered: number;
  points: number[];
  missed: string[];
  misses_in_a_row: number;
  review_tallies: Record<string, { correct: number; total: number; closed?: boolean }>;
  prereq_tally?: { skill_id: string; prereq_id: string; correct: number; total: number; closed?: boolean };
  started_ms: number;
  deadline_ms?: number;
  module_id?: string;
  unit_id?: string;
  /** Quarterly boss exam. Scored like a unit test, then saved on the quest. */
  quarter?: number;
  /** Path that started the quarter test. Older saves omit this and default to Math. */
  quarterRealm?: "Math" | "Reading" | "Logic";
  easier?: boolean;
  break_offered?: boolean;
  challenge_ok?: boolean;
  /** Grown-up preview. Gameplay runs, but nothing is written to the child. */
  parentTest?: boolean;
  /** Scored exercise length for this practice run. Challenges are not included. */
  scored_count?: number;
}

export interface PlacementState {
  math: "pending" | "done" | "skipped";
  reading: "pending" | "done" | "skipped";
  placed: string[];
  not_yet: string[];
}

export interface CheckpointReward {
  note: string;
  given: boolean;
  opened: boolean;
}

export interface Profile {
  id: string;
  nickname: string;
  avatar: string;
  created: string;
  placement: PlacementState;
  skills: Record<string, SkillState>;
  words: Record<string, WordProgress>;
  attempts: AttemptLog[];
  sessions: SessionLog[];
  stars_total: number;
  debug_day_offset: number;
  live: LiveSession | null;
  practice_focus: string | null;
  progress_version?: number;
  modules: Record<string, ModuleProgress>;
  units: Record<string, UnitProgress>;
  /** Real-world reward notes keyed by checkpoint id. Stays on this device. */
  rewards: Record<string, CheckpointReward>;
  /** Concept lessons the child has finished. Does not change stars. */
  concept_watched: Record<string, { watched: true }>;
  /** Per-unit "What do I know?" results. Skills already tested out are kept. */
  unit_checks: Record<string, { date: string; tested_out: string[] }>;
  quest: QuestState;
}

export interface QuestState {
  gold: number;
  owned: string[];
  equipped: { weapon?: string; shield?: string; helmet?: string; cloak?: string; pet?: string };
  slain: string[];
  relocked: string[];
  paidModules: string[];
  paidChallenges: string[];
  migrated?: boolean;
  heardOpening?: boolean;
  /** Quarterly boss results. Older saves omit this and keep playing. */
  quarterBosses?: Record<string, { defeated: boolean; badge: string }>;
  gradeCrown?: boolean;
}

export interface PinRecord {
  algo: "PBKDF2-SHA256";
  iterations: number;
  salt_b64: string;
  hash_b64: string;
}

export interface Settings {
  sound: boolean;
  session_items: number;
  session_minutes: number;
  skip_placement: boolean;
  audio_rate: number;
  /** Browser voiceURI. Null means pick the best English voice automatically. */
  voice_uri: string | null;
  show_helper: boolean;
  content_packs: string[];
  unit_test_minutes: number;
  unit_pass_percent: number;
  unit_retry_days: number;
  /** When on, a defeated monster shows a small cartoon splat. When off, it falls with stars. */
  cartoonBlood: boolean;
  /** Show the spoken prompt as text. On by default. Listening items that would reveal the answer stay hidden. */
  show_prompts: boolean;
  /** Scored questions in one exercise. Null or omitted uses the content default of 10. */
  exercise_questions: 3 | 5 | 8 | null;
}

export interface Database {
  schema_version: 1;
  parent: { pin: PinRecord | null; settings: Settings };
  profiles: Profile[];
  active_id: string | null;
}

export function blankSkill(): SkillState {
  return {
    state: "locked",
    window: [],
    days: [],
    review: null,
    placed: false,
    streak_miss: 0,
    step_back: false,
    needs_review: false,
  };
}

export function defaultSettings(): Settings {
  return {
    sound: true,
    session_items: 16,
    session_minutes: 10,
    skip_placement: false,
    audio_rate: 0.9,
    voice_uri: null,
    show_helper: false,
    content_packs: ["k"],
    unit_test_minutes: 5,
    unit_pass_percent: 80,
    unit_retry_days: 1,
    cartoonBlood: true,
    show_prompts: true,
    exercise_questions: null,
  };
}
