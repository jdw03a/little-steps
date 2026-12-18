import type { Item, ResponseBody } from "./items";
import { grade } from "./grade";

export const SCENE_OPS = ["show", "move", "fade", "hide", "highlight", "number-line", "ten-frame", "equation", "axes", "tiles", "pairs", "book", "sort", "compare"] as const;

export interface Narration {
  text: string;
  clip_id?: string;
}

export interface SceneAction {
  at_ms: number;
  op: (typeof SCENE_OPS)[number] | string;
  id?: string;
  ids?: string[];
  kind?: "emoji" | "shape" | "text";
  emoji?: string;
  shape?: string;
  text?: string;
  x?: number;
  y?: number;
  scale?: number;
  opacity?: number;
  min?: number;
  max?: number;
  marker?: number;
  filled?: number;
  added?: number;
  parts?: string[];
  shown?: number;
  points?: { x: number; y: number }[];
  letters?: string[];
  joined?: boolean;
  left?: string[];
  right?: string[];
  links?: number;
  title?: string;
  lines?: string[];
  bins?: string[];
  item?: string;
  bin?: string;
  mark?: string;
}

export interface LessonCheck {
  answer_type: string;
  prompt: string;
  choices?: { id: string; label: string; emoji?: string }[];
  correct_ids?: string[];
  numeric_answer?: number;
  max_digits?: number;
  praise: string;
  gently: string;
}

export interface LessonBeat {
  id: string;
  kind?: "watch" | "your-turn";
  duration_ms: number;
  caption: string;
  narration: Narration;
  actions?: SceneAction[];
  check?: LessonCheck;
}

export interface ConceptLesson {
  id: string;
  title: string;
  grade: string;
  subject: string;
  summary?: string;
  covers: string[];
  beats: LessonBeat[];
}

export interface Actor {
  id: string;
  kind: "emoji" | "shape" | "text";
  emoji?: string;
  shape?: string;
  text?: string;
  x: number;
  y: number;
  scale: number;
  opacity: number;
  highlight: boolean;
  countLabel?: number;
}

export interface SceneFrame {
  actors: Actor[];
  numberLine?: { min: number; max: number; marker: number | null };
  tenFrame?: { filled: number; added: number };
  equation?: { parts: string[]; shown: number };
  axes?: { max: number; points: { x: number; y: number }[] };
  tiles?: { letters: string[]; joined: boolean };
  pairs?: { left: string[]; right: string[]; links: number };
  book?: { title: string; lines: string[]; shown: number };
  sort?: { bins: string[]; item: string; bin: string };
  compare?: { left: string; right: string; mark: string };
  caption: string;
}

export interface Playhead {
  beat: number;
  ms: number;
  playing: boolean;
  holding: boolean;
  feedback: "good" | "gentle" | null;
}

export interface EntryChoice {
  conceptId?: string;
  conceptTitle?: string;
  quickTip: boolean;
  play: true;
}

export function totalMs(lesson: ConceptLesson): number {
  return lesson.beats.reduce((sum, beat) => sum + beat.duration_ms, 0);
}

export function absoluteMs(lesson: ConceptLesson, head: Playhead): number {
  const prior = lesson.beats.slice(0, head.beat).reduce((sum, beat) => sum + beat.duration_ms, 0);
  return prior + Math.min(head.ms, lesson.beats[head.beat]?.duration_ms ?? 0);
}

export function conceptForModule(lessons: ConceptLesson[], moduleId: string, skillId?: string): ConceptLesson | undefined {
  return lessons.find((lesson) => lesson.covers.includes(moduleId) || (skillId ? lesson.covers.includes(`skill:${skillId}`) : false));
}

/** One marker per lesson, placed on the first module that lesson covers, in trail order. */
export function lessonAnchors(rows: { id: string; skillId: string }[], lessons: ConceptLesson[]): { moduleId: string; lessonId: string }[] {
  const seen = new Set<string>();
  const anchors: { moduleId: string; lessonId: string }[] = [];
  for (const row of rows) {
    const lesson = conceptForModule(lessons, row.id, row.skillId);
    if (!lesson || seen.has(lesson.id)) continue;
    seen.add(lesson.id);
    anchors.push({ moduleId: row.id, lessonId: lesson.id });
  }
  return anchors;
}

const PHONICS_LESSONS = new Set(["concept.k.letter-sounds", "concept.k.blend-words", "concept.k.sounds-in-words"]);

export function isPhonicsBeat(lesson: ConceptLesson, beat: LessonBeat): boolean {
  if (PHONICS_LESSONS.has(lesson.id)) return true;
  return /sss|short [aeiou]|first sound|as in/i.test(beat.narration.text);
}

/** How long a beat should take: the spoken line, a short gap, and only a little extra when an animation steps. */
export function beatPlayMs(lesson: ConceptLesson, beat: LessonBeat): number {
  const words = beat.narration.text.trim().split(/\s+/).filter(Boolean).length;
  const perWord = isPhonicsBeat(lesson, beat) ? 460 : 340;
  const speech = Math.max(700, words * perWord);
  const steps = (beat.actions ?? []).filter((action) => action.at_ms > 0).length;
  const anim = steps > 0 ? Math.min(900, steps * 280) : 0;
  return Math.max(speech, anim) + 300;
}

export function playTotalMs(lesson: ConceptLesson): number {
  return lesson.beats.reduce((sum, beat) => sum + beatPlayMs(lesson, beat), 0);
}

export function playAbsoluteMs(lesson: ConceptLesson, head: Playhead): number {
  const prior = lesson.beats.slice(0, head.beat).reduce((sum, beat) => sum + beatPlayMs(lesson, beat), 0);
  const beat = lesson.beats[head.beat];
  if (!beat) return prior;
  const frac = beat.duration_ms > 0 ? Math.min(1, head.ms / beat.duration_ms) : 0;
  return prior + frac * beatPlayMs(lesson, beat);
}

export function seekPlay(lesson: ConceptLesson, absolute: number): Playhead {
  let remain = Math.max(0, Math.min(playTotalMs(lesson), absolute));
  for (let index = 0; index < lesson.beats.length; index += 1) {
    const beat = lesson.beats[index]!;
    const span = beatPlayMs(lesson, beat);
    const last = index === lesson.beats.length - 1;
    if (remain < span || last) {
      const frac = span === 0 ? 0 : Math.min(1, remain / span);
      const holding = beat.kind === "your-turn" && frac >= 0.98;
      return { beat: index, ms: frac * beat.duration_ms, playing: !holding, holding, feedback: null };
    }
    remain -= span;
  }
  return initialPlayhead();
}

export function entryChoice(moduleId: string, skillId: string | undefined, lessons: ConceptLesson[], hasMini: boolean): EntryChoice {
  const concept = conceptForModule(lessons, moduleId, skillId);
  return { conceptId: concept?.id, conceptTitle: concept?.title, quickTip: hasMini, play: true };
}

export function initialPlayhead(): Playhead {
  return { beat: 0, ms: 0, playing: false, holding: false, feedback: null };
}

export function tick(lesson: ConceptLesson, head: Playhead, dt: number): Playhead {
  if (!head.playing || head.holding || head.feedback || dt <= 0) return head;
  const beat = lesson.beats[head.beat];
  if (!beat) return { ...head, playing: false };
  const ms = head.ms + dt;
  if (ms < beat.duration_ms) return { ...head, ms };
  if (beat.kind === "your-turn") return { ...head, ms: beat.duration_ms, playing: false, holding: true };
  if (head.beat >= lesson.beats.length - 1) return { ...head, ms: beat.duration_ms, playing: false };
  return { beat: head.beat + 1, ms: 0, playing: true, holding: false, feedback: null };
}

export function seek(lesson: ConceptLesson, absolute: number): Playhead {
  let remain = Math.max(0, Math.min(totalMs(lesson), absolute));
  for (let index = 0; index < lesson.beats.length; index += 1) {
    const beat = lesson.beats[index]!;
    const last = index === lesson.beats.length - 1;
    if (remain < beat.duration_ms || last) {
      const ms = Math.min(remain, beat.duration_ms);
      const holding = beat.kind === "your-turn" && ms >= beat.duration_ms;
      return { beat: index, ms, playing: !holding, holding, feedback: null };
    }
    remain -= beat.duration_ms;
  }
  return { beat: 0, ms: 0, playing: false, holding: false, feedback: null };
}

export function answerTurn(lesson: ConceptLesson, head: Playhead, correct: boolean): Playhead {
  const beat = lesson.beats[head.beat];
  if (!beat || beat.kind !== "your-turn" || !head.holding) return head;
  return { ...head, holding: false, playing: false, feedback: correct ? "good" : "gentle" };
}

export function releaseTurn(lesson: ConceptLesson, head: Playhead): Playhead {
  if (head.beat >= lesson.beats.length - 1) return { ...head, playing: false, holding: false, feedback: null, ms: lesson.beats[head.beat]?.duration_ms ?? 0 };
  return { beat: head.beat + 1, ms: 0, playing: true, holding: false, feedback: null };
}

export function finished(lesson: ConceptLesson, head: Playhead): boolean {
  const last = lesson.beats.length - 1;
  return head.beat === last && !head.playing && !head.holding && head.ms >= (lesson.beats[last]?.duration_ms ?? 0);
}

export function frameAt(lesson: ConceptLesson, head: Playhead): SceneFrame {
  const beat = lesson.beats[head.beat];
  const actors = new Map<string, Actor>();
  let numberLine: SceneFrame["numberLine"];
  let tenFrame: SceneFrame["tenFrame"];
  let equation: SceneFrame["equation"];
  let axes: SceneFrame["axes"];
  let tiles: SceneFrame["tiles"];
  let pairs: SceneFrame["pairs"];
  let book: SceneFrame["book"];
  let sortBins: SceneFrame["sort"];
  let compare: SceneFrame["compare"];
  let highlighted: string[] = [];
  for (const action of beat?.actions ?? []) {
    if (action.at_ms > head.ms) continue;
    if (action.op === "show" && action.id) {
      actors.set(action.id, {
        id: action.id,
        kind: action.kind ?? "emoji",
        emoji: action.emoji,
        shape: action.shape,
        text: action.text,
        x: action.x ?? 50,
        y: action.y ?? 50,
        scale: action.scale ?? 1,
        opacity: 1,
        highlight: false,
      });
    } else if (action.op === "move" && action.id && actors.has(action.id)) {
      const actor = actors.get(action.id)!;
      actors.set(action.id, { ...actor, x: action.x ?? actor.x, y: action.y ?? actor.y });
    } else if (action.op === "fade" && action.id && actors.has(action.id)) {
      const actor = actors.get(action.id)!;
      actors.set(action.id, { ...actor, opacity: action.opacity ?? 1 });
    } else if (action.op === "hide" && action.id) {
      actors.delete(action.id);
    } else if (action.op === "highlight") {
      highlighted = [...(action.ids ?? [])];
    } else if (action.op === "number-line") {
      numberLine = { min: action.min ?? 0, max: action.max ?? 5, marker: action.marker ?? null };
    } else if (action.op === "ten-frame") {
      tenFrame = { filled: action.filled ?? 0, added: action.added ?? 0 };
    } else if (action.op === "equation") {
      equation = { parts: action.parts ?? [], shown: action.shown ?? 0 };
    } else if (action.op === "axes") {
      axes = { max: action.max ?? 5, points: action.points ?? [] };
    } else if (action.op === "tiles") {
      tiles = { letters: action.letters ?? [], joined: Boolean(action.joined) };
    } else if (action.op === "pairs") {
      pairs = { left: action.left ?? [], right: action.right ?? [], links: action.links ?? 0 };
    } else if (action.op === "book") {
      book = { title: action.title ?? "", lines: action.lines ?? [], shown: action.shown ?? 0 };
    } else if (action.op === "sort") {
      sortBins = { bins: action.bins ?? [], item: action.item ?? "", bin: action.bin ?? "" };
    } else if (action.op === "compare") {
      compare = { left: action.left?.[0] ?? "", right: action.right?.[0] ?? "", mark: action.mark ?? "" };
    }
  }
  highlighted.forEach((id, index) => {
    const actor = actors.get(id);
    if (!actor) return;
    actor.highlight = true;
    actor.countLabel = index + 1;
  });
  return { actors: [...actors.values()], numberLine, tenFrame, equation, axes, tiles, pairs, book, sort: sortBins, compare, caption: beat?.caption ?? "" };
}

export function checkItem(lesson: ConceptLesson, beat: LessonBeat): Item {
  const check = beat.check!;
  return {
    item_id: `${lesson.id}/${beat.id}`,
    template_id: lesson.id,
    skill_id: lesson.id,
    family: "concept-lesson",
    seed: 1,
    tier: 1,
    easier: false,
    promptText: check.prompt,
    speak: [{ text: beat.narration.text, clipId: beat.narration.clip_id }],
    stimulus: { renderer: "none", props: {} },
    answerType: check.answer_type,
    choices: (check.choices ?? []).map((choice) => ({ id: choice.id, label: choice.label, emoji: choice.emoji, speak: choice.label })),
    correctIds: check.correct_ids ?? [],
    numericAnswer: check.numeric_answer,
    maxDigits: check.max_digits ?? 2,
    hints: [],
  };
}

export function gradeCheck(lesson: ConceptLesson, beat: LessonBeat, response: ResponseBody): boolean {
  if (!beat.check) return false;
  return grade(checkItem(lesson, beat), response);
}

export function lessonErrors(lesson: ConceptLesson, modules: Set<string>, skills: Set<string>, answerTypes: Set<string>): string[] {
  const errors: string[] = [];
  if (!lesson.id) errors.push("missing id");
  if (!lesson.title) errors.push("missing title");
  if (!lesson.grade) errors.push("missing grade");
  if (!lesson.subject) errors.push("missing subject");
  if (!lesson.covers?.length) errors.push("covers empty");
  for (const cover of lesson.covers ?? []) {
    if (cover.startsWith("skill:")) {
      if (!skills.has(cover.slice(6))) errors.push(`unknown skill ${cover}`);
    } else if (!modules.has(cover)) errors.push(`unknown module ${cover}`);
  }
  if (!lesson.beats?.length) errors.push("no beats");
  const ids = new Set<string>();
  let yourTurns = 0;
  for (const beat of lesson.beats ?? []) {
    if (!beat.id || ids.has(beat.id)) errors.push(`beat id ${beat.id}`);
    ids.add(beat.id);
    if (!beat.caption) errors.push(`${beat.id} caption`);
    if (!beat.narration?.text) errors.push(`${beat.id} narration`);
    if (!Number.isFinite(beat.duration_ms) || beat.duration_ms < 1000) errors.push(`${beat.id} duration`);
    if (beat.kind === "your-turn") {
      yourTurns += 1;
      if (!beat.check) errors.push(`${beat.id} check`);
      else if (!answerTypes.has(beat.check.answer_type)) errors.push(`${beat.id} answer ${beat.check.answer_type}`);
    }
    for (const action of beat.actions ?? []) {
      if (!Number.isFinite(action.at_ms) || action.at_ms < 0) errors.push(`${beat.id} action time`);
      if (!SCENE_OPS.includes(action.op as (typeof SCENE_OPS)[number])) errors.push(`${beat.id} op ${action.op}`);
    }
  }
  if (yourTurns < 1) errors.push("needs a your-turn");
  const length = totalMs(lesson);
  if (length < 90_000 || length > 180_000) errors.push(`length ${length}`);
  return errors;
}
