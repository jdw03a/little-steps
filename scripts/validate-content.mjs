/**
 * Port of content/validate.py. Run from the repo root:
 *   node scripts/validate-content.mjs
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = join(dirname(fileURLToPath(import.meta.url)), "..", "content");

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (name.endsWith(".json")) out.push(path);
  }
  return out;
}

function load(rel) {
  return JSON.parse(readFileSync(join(here, rel), "utf8"));
}

const errs = [];
for (const file of walk(here)) JSON.parse(readFileSync(file, "utf8"));
const skills = load("skills.k.json").skills;
const ids = new Set(skills.map((s) => s.id));
for (const skill of skills) {
  for (const pre of skill.prerequisites) {
    if (!ids.has(pre)) errs.push(["bad prereq", skill.id, pre]);
  }
}
const plan = load("k_item_plan.json").families;
const answerTypes = new Set(load("answer-types.json").types.map((t) => t.id));
const strategies = new Set(load("distractor-strategies.json").strategies.map((d) => d.id));
const hintActions = new Set(load("hint-actions.json").actions.map((h) => h.id));
const coverage = {};
for (const family of plan) {
  for (const skill of family.skills) {
    if (!ids.has(skill)) errs.push(["plan skill missing", skill]);
    coverage[skill] = (coverage[skill] ?? 0) + 1;
  }
  for (const type of family.answer_types) {
    if (!answerTypes.has(type)) errs.push(["answer type", family.id, type]);
  }
}
if (Object.keys(coverage).length !== ids.size || Object.values(coverage).some((v) => v !== 1)) {
  errs.push(["coverage", Object.keys(coverage).length, ids.size]);
}
for (const file of ["templates/templates.generated.example.json", "templates/templates.bank.example.json"]) {
  for (const template of load(file).templates) {
    for (const skill of template.skills) {
      if (!ids.has(skill)) errs.push(["template skill", template.template_id, skill]);
    }
    if (!answerTypes.has(template.answer.type)) errs.push(["template answer", template.template_id]);
    const future = template.future_answer;
    if (future && !answerTypes.has(future.type)) errs.push(["future answer", template.template_id]);
    const strategy = template.answer?.choices?.distractors;
    if (strategy && !strategies.has(strategy.strategy)) errs.push(["strategy", template.template_id, strategy.strategy]);
    for (const hint of template.hints) {
      if (!hintActions.has(hint.action)) errs.push(["hint", template.template_id, hint.action]);
    }
  }
}
const placement = load("placement.json");
for (const anchor of [...placement.anchors.math, ...placement.anchors.reading]) {
  if (!ids.has(anchor)) errs.push(["anchor", anchor]);
}
const words = load("banks/dolch-sight-words.json").words;
if (words.length !== 92 || new Set(words.map((w) => w.word)).size !== 92) errs.push(["sight words", words.length]);
const letters = load("banks/letters.json").letters;
const groups = Object.fromEntries(letters.map((letter) => [letter.letter, letter.group]));
if (Object.keys(groups).length !== 26) errs.push(["letters", Object.keys(groups).length]);
for (const entry of load("banks/cvc-words.sample.json").words) {
  const group = Math.max(...entry.word.split("").map((ch) => groups[ch]));
  if (entry.unlock_group !== group) errs.push(["cvc group", entry.word]);
}
const mods = load("modules.k.json").modules;
const seen = new Set();
const pairs = new Set();
const tplType = {};
const playable = readdirSync(join(here, "templates"))
  .filter((name) => name.startsWith("k-") && name.endsWith(".json") && !name.includes("example"))
  .sort()
  .flatMap((name) => load(`templates/${name}`).templates);
for (const tpl of playable) tplType[tpl.template_id] = tpl.answer_type;
for (const mod of mods) {
  if (!ids.has(mod.skill_id)) errs.push(["module skill", mod.id]);
  if (!answerTypes.has(mod.answer_type)) errs.push(["module format", mod.id, mod.answer_type]);
  if (tplType[mod.template_id] !== mod.answer_type) errs.push(["module one format", mod.id, mod.answer_type]);
  const key = `${mod.skill_id}|${mod.template_id}`;
  if (pairs.has(key)) errs.push(["module duplicate", mod.id]);
  pairs.add(key);
  if (seen.has(mod.id)) errs.push(["module id", mod.id]);
  seen.add(mod.id);
}
const expected = new Set();
for (const tpl of playable) {
  for (const sid of tpl.skills) expected.add(`${sid}|${tpl.template_id}`);
}
const bySkill = {};
for (const mod of mods) (bySkill[mod.skill_id] ??= []).push(mod);
for (const [sid, group] of Object.entries(bySkill)) {
  let seenPad = false;
  for (const mod of group) {
    if (mod.answer_type === "number-pad") seenPad = true;
    else if (seenPad) errs.push(["typed after tap", sid, mod.id]);
  }
  const pads = group.filter((mod) => mod.answer_type === "number-pad");
  const equations = pads.filter((mod) => mod.template_id.endsWith("equation"));
  if (equations.length && pads.at(-1).id !== equations.at(-1).id) errs.push(["equation last", sid, pads.at(-1).id]);
  if (group.some((mod) => mod.grade !== "K")) errs.push(["module grade", sid]);
}
if (pairs.size !== expected.size || [...pairs].some((key) => !expected.has(key))) {
  errs.push(["module coverage", pairs.size, expected.size]);
}
const unitsDoc = load("units.k.json");
const listed = [];
for (const unit of unitsDoc.units) {
  if (unit.modules.length < 4 || unit.modules.length > 6) errs.push(["unit size", unit.id, unit.modules.length]);
  for (const mid of unit.modules) {
    if (!seen.has(mid)) errs.push(["unit module", unit.id, mid]);
    listed.push(mid);
  }
}
if (listed.length !== new Set(listed).size || new Set(listed).size !== seen.size) errs.push(["unit coverage", listed.length, seen.size]);
const lessonIds = new Set();
for (const file of ["lessons/k-math.json", "lessons/k-reading.json", "lessons/k-logic.json"]) {
  for (const row of load(file).lessons) {
    if (!seen.has(row.module_id)) errs.push(["lesson module", row.module_id]);
    if (lessonIds.has(row.module_id)) errs.push(["lesson duplicate", row.module_id]);
    lessonIds.add(row.module_id);
    if ((row.guided_count ?? 0) < 1) errs.push(["lesson guided", row.module_id]);
  }
}
if (lessonIds.size !== seen.size) errs.push(["lesson coverage", lessonIds.size, seen.size]);
const ops = new Set(["show", "move", "fade", "hide", "highlight", "number-line", "ten-frame", "equation", "axes", "tiles", "pairs", "book", "sort", "compare"]);
const active = new Set(load("answer-types.json").types.filter((type) => type.status === "active").map((type) => type.id));
const seenLessons = new Set();
const covered = new Set();
for (const name of readdirSync(join(here, "concept-lessons")).filter((file) => file.endsWith(".json")).sort()) {
  const doc = load(`concept-lessons/${name}`);
  if (!doc.id || seenLessons.has(doc.id)) errs.push(["concept id", name]);
  seenLessons.add(doc.id);
  if (!doc.title || !doc.grade || !doc.subject) errs.push(["concept fields", name]);
  if (!doc.covers?.length) errs.push(["concept covers", name]);
  for (const cover of doc.covers ?? []) {
    if (String(cover).startsWith("skill:")) {
      const skillId = cover.slice(6);
      if (!ids.has(skillId)) errs.push(["concept skill", cover]);
      else for (const mod of mods) if (mod.skill_id === skillId) covered.add(mod.id);
    } else if (!seen.has(cover)) errs.push(["concept module", cover]);
    else covered.add(cover);
  }
  const beats = doc.beats ?? [];
  if (!beats.length) errs.push(["concept beats", name]);
  let turn = 0;
  let length = 0;
  const beatIds = new Set();
  for (const beat of beats) {
    if (!beat.id || beatIds.has(beat.id)) errs.push(["concept beat", beat.id]);
    beatIds.add(beat.id);
    if (!beat.caption || !beat.narration?.text) errs.push(["concept narration", beat.id]);
    if (!Number.isInteger(beat.duration_ms) || beat.duration_ms < 1000) errs.push(["concept duration", beat.id]);
    length += beat.duration_ms ?? 0;
    if (beat.kind === "your-turn") {
      turn += 1;
      if (!active.has(beat.check?.answer_type)) errs.push(["concept answer", beat.id, beat.check?.answer_type]);
    }
    for (const action of beat.actions ?? []) {
      if (!ops.has(action.op)) errs.push(["concept op", beat.id, action.op]);
      if (!Number.isInteger(action.at_ms) || action.at_ms < 0) errs.push(["concept action time", beat.id]);
    }
  }
  if (turn < 1) errs.push(["concept your-turn", doc.id]);
  if (length < 90000 || length > 180000) errs.push(["concept length", doc.id, length]);
}
for (const mod of mods) {
  if (mod.template_id === "print/follow" && mod.answer_type !== "build-sentence") errs.push(["ordered sentence tiles", mod.id]);
}
const gaps = [...seen].filter((id) => !covered.has(id));
if (gaps.length) errs.push(["concept coverage gaps", gaps.length, gaps]);
console.log("concept lessons", seenLessons.size, "uncovered modules", gaps.length);
console.log("modules", mods.length, "units", unitsDoc.units.length);
const sets = {};
for (const word of words) (sets[word.set] ??= []).push(word.word);
console.log("skills", ids.size, "families", plan.length);
console.log("sight sets", Object.fromEntries(Object.entries(sets).map(([k, v]) => [k, v.length])));
const thin = [];
for (const family of plan) {
  const per = family.pool_estimate / family.skills.length;
  if (per < family.min_pool_per_skill) thin.push([family.id, Math.round(per), family.min_pool_per_skill]);
}
console.log("below pool guideline:", thin);
console.log("total pool estimate", plan.reduce((sum, family) => sum + family.pool_estimate, 0));
const modes = {};
for (const mode of ["generated", "hybrid", "bank"]) {
  modes[mode] = plan.filter((family) => family.mode === mode).reduce((sum, family) => sum + family.skills.length, 0);
}
console.log("mode counts", modes);
const battleDir = join(here, "..", "public", "art", "battle");
const battleSprites = [
  "hero-sword-idle.png", "hero-sword-dash.png", "hero-sword-attack.png", "hero-sword-victory.png",
  "hero-bow-idle.png", "hero-bow-attack.png", "hero-staff-idle.png", "hero-staff-attack.png",
  "fox-idle.png", "fox-dash.png", "fox-attack.png", "fox-cheer.png",
  "skeleton-idle.png", "skeleton-attack.png", "skeleton-hit.png",
  "wraith-idle.png", "wraith-attack.png", "wraith-hit.png",
  "troll-idle.png", "troll-attack.png", "troll-hit.png",
];
for (const file of battleSprites) {
  try { statSync(join(battleDir, file)); }
  catch { errs.push(["missing battle sprite", file]); }
}
const bossDir = join(here, "..", "public", "art", "bosses");
for (const file of [
  "boss-q1-crypt-warden.jpg", "boss-q2-abyssal-shark.jpg", "boss-q3-shadow-lion.jpg", "boss-q4-obsidian-dragon.jpg",
  "boss-q1-crypt-warden-cutout.png", "boss-q2-abyssal-shark-cutout.png", "boss-q3-shadow-lion-cutout.png", "boss-q4-obsidian-dragon-cutout.png",
  "boss-sw-q1-gravebound-stag.jpg", "boss-sw-q2-moonfang-wolf.jpg", "boss-sw-q3-hollow-archmage.jpg", "boss-sw-q4-dread-hydra.jpg",
  "boss-sw-q1-gravebound-stag-cutout.png", "boss-sw-q2-moonfang-wolf-cutout.png", "boss-sw-q3-hollow-archmage-cutout.png", "boss-sw-q4-dread-hydra-cutout.png",
  "boss-pp-q1-mirror-gargoyle.jpg", "boss-pp-q2-ashen-colossus.jpg", "boss-pp-q3-frost-mourner.jpg", "boss-pp-q4-eclipse-lich.jpg",
  "boss-pp-q1-mirror-gargoyle-cutout.png", "boss-pp-q2-ashen-colossus-cutout.png", "boss-pp-q3-frost-mourner-cutout.png", "boss-pp-q4-eclipse-lich-cutout.png",
]) {
  try { statSync(join(bossDir, file)); }
  catch { errs.push(["missing boss art", file]); }
}
const mapDir = join(here, "..", "public", "art", "map");
for (const file of ["world-hub-3path.jpg", "world-map-bg.jpg"]) {
  try { statSync(join(mapDir, file)); }
  catch { errs.push(["missing map art", file]); }
}
const realmDir = join(here, "..", "public", "art", "maps");
for (const file of ["realm-number-wilds-bg.jpg", "realm-story-woods-bg.jpg", "realm-puzzle-peaks-bg.jpg"]) {
  try { statSync(join(realmDir, file)); }
  catch { errs.push(["missing realm map", file]); }
}
console.log(errs.length ? "ERRORS" : "all checks passed", errs);
process.exit(errs.length ? 1 : 0);
