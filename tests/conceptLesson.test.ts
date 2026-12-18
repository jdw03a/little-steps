import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import {
  answerTurn,
  conceptForModule,
  entryChoice,
  finished,
  frameAt,
  gradeCheck,
  lessonErrors,
  releaseTurn,
  seek,
  tick,
  lessonAnchors,
  playTotalMs,
  totalMs,
  type ConceptLesson,
} from "../src/engine/conceptLesson";

const content = loadContent();
const sample = content.conceptLessons.find((lesson) => lesson.id === "concept.k.what-is-adding")!;

describe("concept lesson schema", () => {
  it("accepts the adding lesson and rejects a broken one", () => {
    const modules = new Set(content.modules.map((mod) => mod.id));
    const skills = new Set(content.skills.map((skill) => skill.id));
    const types = new Set(content.answerTypes.filter((type) => type.status === "active").map((type) => type.id));
    expect(lessonErrors(sample, modules, skills, types)).toEqual([]);
    expect(totalMs(sample)).toBeGreaterThanOrEqual(90_000);
    expect(totalMs(sample)).toBeLessThanOrEqual(180_000);
    expect(playTotalMs(sample)).toBeLessThan(totalMs(sample) / 2);
    const broken: ConceptLesson = { ...sample, id: "", covers: ["missing-module"], beats: [{ ...sample.beats[0]!, kind: "watch", check: undefined }] };
    const errors = lessonErrors(broken, modules, skills, types);
    expect(errors.some((error) => error.includes("id") || error.includes("module") || error.includes("your-turn"))).toBe(true);
  });

  it("covers every kindergarten module", () => {
    const modules = new Set(content.modules.map((mod) => mod.id));
    const skills = new Set(content.skills.map((skill) => skill.id));
    const types = new Set(content.answerTypes.filter((type) => type.status === "active").map((type) => type.id));
    const covered = new Set<string>();
    for (const lesson of content.conceptLessons) {
      expect(lessonErrors(lesson, modules, skills, types)).toEqual([]);
      for (const cover of lesson.covers) {
        if (cover.startsWith("skill:")) {
          for (const mod of content.modules) if (mod.skill_id === cover.slice(6)) covered.add(mod.id);
        } else covered.add(cover);
      }
    }
    const gaps = [...modules].filter((id) => !covered.has(id));
    expect(gaps).toEqual([]);
    const rows = content.modules.map((mod) => ({ id: mod.id, skillId: mod.skill_id }));
    const anchors = lessonAnchors(rows, content.conceptLessons);
    expect(new Set(anchors.map((anchor) => anchor.lessonId)).size).toBe(content.conceptLessons.length);
    expect(anchors).toHaveLength(content.conceptLessons.length);
    const blend = content.conceptLessons.find((lesson) => lesson.id === "concept.k.blend-words")!;
    const tiles = frameAt(blend, { beat: 1, ms: 9000, playing: false, holding: false, feedback: null });
    expect(tiles.tiles?.joined).toBe(true);
    expect(conceptForModule(content.conceptLessons, "R.K.RF3.read-cvc-a::nope", "R.K.RF3.read-cvc-a")?.id).toBe("concept.k.blend-words");
  });
});

describe("lesson player", () => {
  it("plays forward and holds on a your-turn beat", () => {
    const lesson: ConceptLesson = {
      id: "tiny",
      title: "Tiny",
      grade: "K",
      subject: "Math",
      covers: ["skill:M.K.OA.add-5-objects"],
      beats: [
        { id: "look", duration_ms: 1000, caption: "Look", narration: { text: "Look." }, actions: [{ at_ms: 0, op: "show", id: "a", kind: "emoji", emoji: "🍎", x: 10, y: 10 }] },
        {
          id: "turn",
          kind: "your-turn",
          duration_ms: 1000,
          caption: "Your turn",
          narration: { text: "Tap." },
          check: { answer_type: "number-pad", prompt: "1 + 1 = ?", numeric_answer: 2, praise: "Yes", gently: "It is 2" },
        },
      ],
    };
    let head = tick(lesson, { beat: 0, ms: 0, playing: true, holding: false, feedback: null }, 1000);
    expect(head.beat).toBe(1);
    expect(head.holding).toBe(false);
    head = tick(lesson, head, 1000);
    expect(head.holding).toBe(true);
    expect(head.playing).toBe(false);
    const scene = frameAt(lesson, { beat: 0, ms: 0, playing: true, holding: false, feedback: null });
    expect(scene.actors[0]?.emoji).toBe("🍎");
    const wrong = answerTurn(lesson, head, false);
    expect(wrong.feedback).toBe("gentle");
    const next = releaseTurn(lesson, wrong);
    expect(finished(lesson, next)).toBe(true);
    expect(gradeCheck(lesson, lesson.beats[1]!, { value: "2" })).toBe(true);
    expect(gradeCheck(lesson, lesson.beats[1]!, { value: "9" })).toBe(false);
    const scrubbed = seek(lesson, 1000);
    expect(scrubbed.beat).toBe(1);
    expect(scrubbed.holding).toBe(false);
    expect(seek(lesson, 2000).holding).toBe(true);
  });
});

describe("module entry", () => {
  it("offers the concept lesson, a quick tip, and play", () => {
    const adding = entryChoice("M.K.OA.add-5-objects::typed/add-equation", "M.K.OA.add-5-objects", content.conceptLessons, true);
    expect(adding.conceptTitle).toBe("What is adding?");
    expect(adding.quickTip).toBe(true);
    expect(adding.play).toBe(true);
    const sounds = entryChoice("R.K.RF3.sound-g1::letter-sound/find", "R.K.RF3.sound-g1", content.conceptLessons, true);
    expect(sounds.conceptId).toBe("concept.k.letter-sounds");
    expect(sounds.quickTip).toBe(true);
    const none = entryChoice("no-module", "no-skill", content.conceptLessons, true);
    expect(none.conceptId).toBeUndefined();
  });
});
