import type { ConceptLesson } from "../engine/conceptLesson";
import type { AudioClip, Content, CvcWord, DolchWord, LearningModule, LearningUnit, LessonDoc, Letter, Passage, Skill, Template } from "./types";

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export function normalizeModules(modules: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, mod] of Object.entries(modules)) {
    const rel = key.split("/content/")[1];
    if (!rel) continue;
    const body = asRecord(mod).default ?? mod;
    out[rel] = body;
  }
  return out;
}

function globMatch(pattern: string, path: string): boolean {
  const re = new RegExp("^" + pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$");
  return re.test(path);
}

function resolve(files: Record<string, unknown>, rel: string): unknown {
  if (files[rel] != null) return files[rel];
  const sample = rel.replace(/\.json$/, ".sample.json");
  return files[sample];
}

function bankKey(path: string): string {
  const base = path.split("/").pop()!.replace(/\.sample\.json$/, "").replace(/\.json$/, "");
  return base;
}

export function assemble(files: Record<string, unknown>): Content {
  const rules = files["mastery-rules.json"] as Content["rules"];
  const placementDoc = files["placement.json"] as { anchors: Content["placement"]["anchors"] };
  const answerDoc = files["answer-types.json"] as { types: { id: string; status: string }[] };
  const packsDoc = files["packs.json"] as {
    packs: { id: string; grade?: string; status?: string; skills: string; banks?: string[]; templates?: string[]; audio?: string }[];
  };
  const grades = packsDoc.packs.map((pack) => ({
    id: pack.id,
    grade: pack.grade ?? pack.id,
    label: (pack.grade ?? pack.id) === "K" ? "Kindergarten" : `Grade ${pack.grade ?? pack.id}`,
    status: pack.status === "future" ? ("future" as const) : ("ready" as const),
  }));
  const skills: Skill[] = [];
  const templates: Template[] = [];
  const banksRaw: Record<string, unknown> = {};
  let audioClips: AudioClip[] = [];

  for (const pack of packsDoc.packs) {
    if (pack.status === "future") continue;
    const skillDoc = resolve(files, pack.skills) as { skills?: Skill[] } | undefined;
    if (!skillDoc?.skills) throw new Error(`Missing skills file ${pack.skills}`);
    skills.push(...skillDoc.skills);
    for (const bankPath of pack.banks ?? []) {
      const data = resolve(files, bankPath);
      if (data == null) throw new Error(`Missing bank ${bankPath}`);
      banksRaw[bankKey(bankPath)] = data;
    }
    for (const pattern of pack.templates ?? []) {
      for (const path of Object.keys(files)) {
        if (!globMatch(pattern, path)) continue;
        const doc = files[path] as { templates?: Template[] };
        if (doc?.templates) templates.push(...doc.templates);
      }
    }
    if (pack.audio) {
      const audio = resolve(files, pack.audio) as { clips?: AudioClip[] } | undefined;
      audioClips = audio?.clips ?? [];
    }
  }

  const skillById: Record<string, Skill> = {};
  const skillIndex: Record<string, number> = {};
  skills.forEach((skill, index) => {
    skillById[skill.id] = skill;
    skillIndex[skill.id] = index;
  });
  const templatesBySkill: Record<string, Template[]> = {};
  for (const template of templates) {
    for (const id of template.skills) {
      (templatesBySkill[id] ??= []).push(template);
    }
  }

  const lettersDoc = banksRaw["letters"] as { letters: Letter[] };
  const dolchDoc = banksRaw["dolch-sight-words"] as { words: DolchWord[] };
  const cvcDoc = banksRaw["cvc-words"] as { words: CvcWord[] };
  const rhymeDoc = banksRaw["rhyme-families"] as { families: Content["banks"]["rhymes"] };
  const countDoc = banksRaw["countables"] as { items: Content["banks"]["countables"] };
  const spokenDoc = banksRaw["spoken-words"] as { words: Content["banks"]["spoken"] };
  const vocab = banksRaw["vocabulary"] as Content["banks"]["vocabulary"];
  const phraseDoc = banksRaw["phrases"] as { sentences: Content["banks"]["phrases"] };
  const passageDoc = banksRaw["passages"] as { passages: Passage[] };
  const audioById: Record<string, AudioClip> = {};
  for (const clip of audioClips) audioById[clip.id] = clip;
  const hintDoc = files["hint-actions.json"] as { actions: { id: string }[] };
  const distDoc = files["distractor-strategies.json"] as { strategies: { id: string }[] };
  const moduleList = ((files["modules.k.json"] as { modules?: LearningModule[] } | undefined)?.modules) ?? [];
  const unitList = ((files["units.k.json"] as { units?: LearningUnit[] } | undefined)?.units) ?? [];
  const moduleById: Record<string, LearningModule> = {};
  for (const mod of moduleList) moduleById[mod.id] = mod;
  const lessons: Record<string, LessonDoc> = {};
  const conceptLessons: ConceptLesson[] = [];
  for (const [path, value] of Object.entries(files)) {
    if (path.startsWith("lessons/") && path.endsWith(".json")) {
      const doc = value as { lessons?: LessonDoc[] };
      for (const lesson of doc.lessons ?? []) lessons[lesson.module_id] = lesson;
    }
    if (path.startsWith("concept-lessons/") && path.endsWith(".json")) {
      const doc = value as ConceptLesson;
      if (doc?.id && Array.isArray(doc.beats)) conceptLessons.push(doc);
    }
  }

  return {
    rules,
    placement: { anchors: placementDoc.anchors },
    answerTypes: answerDoc.types,
    skills,
    skillById,
    skillIndex,
    templates,
    templatesBySkill,
    grades,
    modules: moduleList,
    moduleById,
    units: unitList,
    lessons,
    conceptLessons,
    quest: files["quest.json"] as Content["quest"],
    banks: {
      letters: lettersDoc.letters,
      dolch: dolchDoc.words,
      cvc: cvcDoc.words,
      rhymes: rhymeDoc.families,
      countables: countDoc.items,
      spoken: spokenDoc.words,
      vocabulary: vocab,
      phrases: phraseDoc.sentences,
      passages: passageDoc.passages,
    },
    audioById,
    strokes: files["strokes.json"] as Content["strokes"],
    domains: files["domains.json"] as Content["domains"],
    emojiMap: files["emoji-map.json"] as Content["emojiMap"],
    hintActions: hintDoc.actions.map((a) => a.id),
    distractorIds: distDoc.strategies.map((s) => s.id),
  };
}

const modules = import.meta.glob("../../content/**/*.json", { eager: true });

let cached: Content | null = null;
export function loadContent(): Content {
  if (!cached) cached = assemble(normalizeModules(modules as Record<string, unknown>));
  return cached;
}
