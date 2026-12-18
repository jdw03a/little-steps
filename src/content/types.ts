import type { ConceptLesson } from "../engine/conceptLesson";
import type { SkillState } from "../model/types";

export interface Skill {
  id: string;
  subject: string;
  domain: string;
  level: number;
  name: string;
  description: string;
  standards: string[];
  prerequisites: string[];
  family: string;
  /** The printed word, sentence, or letter is the skill, so it may stay on screen. */
  shows_print?: boolean;
}

export interface MasteryRules {
  schema_version: number;
  mastery: {
    window_items: number;
    min_items: number;
    min_distinct_days: number;
    threshold: number;
    scoring: {
      correct_first_try_no_hint: number;
      correct_after_hint_or_retry: number;
      wrong: number;
    };
  };
  step_up: {
    require_all_prerequisites_mastered: boolean;
    max_in_progress_per_subject: number;
    pick: string;
  };
  step_back: {
    consecutive_misses: number;
    window_items: number;
    below: number;
    actions: string[];
    on_prereq_fail: string;
    end_on_easy_win: boolean;
  };
  hints_retries: {
    max_tries: number;
    after_second_miss: string;
    no_timers: boolean;
    no_buzzers: boolean;
    replayable_audio: boolean;
  };
  spaced_review: {
    gaps_days: number[];
    items_per_review: number;
    pass_min_correct: number;
    on_fail: string;
  };
  session: {
    target_minutes: number;
    items_range: [number, number];
    plan_minutes: { review: number; new_or_practicing: number; favorite_finish: number };
    stop_signals: string[];
  };
  interleave: {
    blocks: string[];
    minutes_each: number;
    order: string;
    mix_review_into_blocks: boolean;
  };
  module: {
    questions: number;
    pass_points: number;
    stars: { points: number; stars: 1 | 2 | 3 }[];
  };
  challenge?: {
    default_count: number;
    count_by_grade?: Record<string, number>;
  };
  variety?: {
    distinctAnswersPerSet: boolean;
    noConsecutiveSameAnswer: boolean;
  };
  quest?: {
    firstPassGold: number;
    challengeGold: number;
    gearCost: number;
    bossRetryGoldCost: number;
  };
  unit_test: {
    minutes: number;
    pass_threshold: number;
    retry_days: number;
    questions_per_module_up_to_5: number;
    questions_per_module_over_5: number;
  };
  sight_words_extra: { per_word_correct: number; across_days: number };
}

export interface Template {
  template_id: string;
  family: string;
  generator: string;
  answer_type: string;
  skills: string[];
  skill_params?: Record<string, Record<string, string | number>>;
  tiers?: { tier: number; choices?: number }[];
  hints: { level: number; action: string }[];
  step_back?: { use_tier?: number; also?: string[] };
  future_answer?: { type: string; target: string };
  word_mastery_set?: number;
}

export interface Letter {
  letter: string;
  upper: string;
  group: number;
  vowel: boolean;
  name_audio: string;
  sound_audio: string;
  long_sound_audio: string | null;
  keyword: { word: string; emoji: string; position: string };
  look_alike: string[];
  sound_confusable: string[];
}

export interface DolchWord {
  word: string;
  set: number;
  audio: string;
  dolch_list?: string;
}

export interface CvcWord {
  word: string;
  phonemes: string[];
  unlock_group: number;
  art: string | null;
  audio: string;
  one_sound_neighbors: string[];
}

export interface Countable {
  id: string;
  emoji: string;
  singular: string;
  plural: string;
}

export interface SpokenWord {
  word: string;
  emoji: string;
  syllables: number;
  parts: string[];
  onset: string;
  rime: string;
  phonemes: string[];
  initial: string;
  final: string;
  medial: string;
}

export interface AudioClip {
  id: string;
  kind: string;
  text?: string;
  fallback_text?: string;
  file?: string;
  status: string;
  phoneme?: string;
  continuous?: boolean;
}

export interface PassageChoice {
  id: string;
  label: string;
  emoji?: string;
}

export interface PassageQuestion {
  skills: string[];
  prompt: string;
  evidence?: string;
  answer_type?: string;
  choices: PassageChoice[];
  answer: string;
  order?: string[];
}

export interface Passage {
  id: string;
  title: string;
  emoji?: string;
  sentences: string[];
  questions: PassageQuestion[];
}

export interface LearningModule {
  id: string;
  skill_id: string;
  template_id: string;
  answer_type: string;
  format_label: string;
  name: string;
  subject: string;
  domain: string;
  /** Grade band for this module. A later map filters by subject and grade together. */
  grade?: string;
}

export interface LearningUnit {
  id: string;
  subject: string;
  /** Grade band for this unit. Checkpoints stay inside one subject and one grade. */
  grade?: string;
  name: string;
  domain: string;
  order: number;
  modules: string[];
}

export interface LessonLine {
  text: string;
  clip_id?: string;
}

export interface LessonDoc {
  module_id: string;
  title: string;
  lines: LessonLine[];
  example: { text: string; emoji?: string };
  guided_count: number;
}

export interface GradeBand {
  id: string;
  grade: string;
  label: string;
  status: "ready" | "future";
}

export interface Content {
  rules: MasteryRules;
  placement: {
    anchors: { math: string[]; reading: string[] };
  };
  answerTypes: { id: string; status: string }[];
  skills: Skill[];
  skillById: Record<string, Skill>;
  skillIndex: Record<string, number>;
  templates: Template[];
  templatesBySkill: Record<string, Template[]>;
  grades: GradeBand[];
  modules: LearningModule[];
  moduleById: Record<string, LearningModule>;
  units: LearningUnit[];
  lessons: Record<string, LessonDoc>;
  conceptLessons: ConceptLesson[];
  quest: import("../engine/quest").QuestPack;
  banks: {
    letters: Letter[];
    dolch: DolchWord[];
    cvc: CvcWord[];
    rhymes: { rime: string; words: { w: string; emoji: string | null }[] }[];
    countables: Countable[];
    spoken: SpokenWord[];
    vocabulary: {
      categories: { id: string; label: string; emoji: string }[];
      items: { id: string; label: string; emoji: string; category: string }[];
      opposites: { a: { id: string; label: string; emoji: string }; b: { id: string; label: string; emoji: string } }[];
    };
    phrases: { text: string; emoji: string; words: string[] }[];
    passages: Passage[];
  };
  audioById: Record<string, AudioClip>;
  strokes: Record<string, number[][][]>;
  domains: Record<string, string>;
  emojiMap: Record<string, string>;
  hintActions: string[];
  distractorIds: string[];
}

export type DisplayStatus = "locked" | "mastered" | "in_progress" | "needs_review";

export function statusOf(state: SkillState | undefined, today: string): DisplayStatus {
  if (!state || state.state === "locked") return "locked";
  if (state.needs_review || state.step_back) return "needs_review";
  if (state.state === "mastered") {
    if (state.review && state.review.next_due <= today) return "needs_review";
    return "mastered";
  }
  return "in_progress";
}
