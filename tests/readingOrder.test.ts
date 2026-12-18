import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import { lessonAnchors } from "../src/engine/conceptLesson";
import { migrateProfile, newProfile } from "../src/model/profile";

const content = loadContent();
const reading = content.units.filter((unit) => unit.subject === "Reading").sort((a, b) => a.order - b.order);
const trail = reading.flatMap((unit) => unit.modules);
const build = "R.K.RF1.speech-to-print::print/follow";

describe("reading path order", () => {
  it("starts with letters and sounds and saves sentences for later", () => {
    expect(reading.map((unit) => unit.name)).toEqual([
      "Letter names",
      "Letter sounds 1",
      "Letter sounds 2",
      "Rhymes and beats",
      "Sounds in words",
      "Blend words",
      "Sight words",
      "Sentences",
      "Stories 1",
      "Stories 2",
      "Information books 1",
      "Information books 2",
      "Word meanings",
    ]);
    expect(reading[0]!.modules.every((id) => id.includes("letter-names") || id.includes("letters-all"))).toBe(true);
    expect(reading[0]!.modules).not.toContain(build);
    const sight = trail.indexOf("R.K.RF3.sight-set-3::sight/set-3");
    const sentence = "R.K.RF4.read-simple-sentence::emergent/sentence";
    expect(trail.indexOf(build)).toBeGreaterThan(sight);
    expect(trail.indexOf(build)).toBeLessThan(trail.indexOf(sentence));
    expect(reading.find((unit) => unit.modules.includes(build))!.modules).toContain(sentence);
  });

  it("shows each reading lesson once, at the first module of that section", () => {
    const anchors = lessonAnchors(
      trail.map((id) => ({ id, skillId: content.moduleById[id]!.skill_id })),
      content.conceptLessons.filter((lesson) => lesson.subject === "Reading"),
    );
    const at = Object.fromEntries(anchors.map((anchor) => [anchor.lessonId, anchor.moduleId]));
    expect(anchors).toHaveLength(11);
    expect(at["concept.k.letter-names"]).toBe(reading[0]!.modules[0]);
    expect(at["concept.k.letter-sounds"]).toBe(reading[1]!.modules[0]);
    expect(at["concept.k.rhymes"]).toBe(reading[3]!.modules[0]);
    expect(at["concept.k.how-books-work"]).toBe("R.K.RF1.print-direction::print/first-word");
    expect(at["concept.k.sight-words"]).toBe("R.K.RF3.sight-set-1::sight/set-1");
  });

  it("keeps stars, badges, and gold when a module moves to a later unit", () => {
    const child = newProfile(content, "Sam", "⭐", "2026-12-18", "sam");
    child.modules[build] = { lesson_done: true, best_score: 10, complete: true, runs: 1, review: null, challenge_badge: true };
    child.quest = { ...child.quest, gold: 250, owned: [`gear:${build}`], migrated: true };
    child.units["reading-1"] = { passed: true, best_ratio: 1, history: [] };
    const next = migrateProfile(child, content);
    expect(next.modules[build]).toMatchObject({ best_score: 10, complete: true, challenge_badge: true });
    expect(next.quest.gold).toBe(250);
    expect(next.quest.owned).toContain(`gear:${build}`);
    expect(next.units["reading-1"]?.passed).toBe(true);
  });
});
