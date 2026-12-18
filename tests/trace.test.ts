import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import { guidesForGlyphs } from "../src/engine/generators/shared";
import { grade } from "../src/engine/grade";
import type { TracePoint } from "../src/engine/trace";
import { evaluateTrace } from "../src/engine/trace";
import type { Item } from "../src/engine/items";

const content = loadContent();

function guides(glyphs: string[]): TracePoint[][] {
  return guidesForGlyphs(content, glyphs).map((stroke) => stroke.map((point) => [point[0] ?? 0, point[1] ?? 0]));
}

function wobble(strokes: TracePoint[][], amount: number): TracePoint[][] {
  return strokes.map((stroke) =>
    stroke.map((point, index) => {
      const next = stroke[Math.min(stroke.length - 1, index + 1)]!;
      const prev = stroke[Math.max(0, index - 1)]!;
      const dx = next[0] - prev[0];
      const dy = next[1] - prev[1];
      const len = Math.hypot(dx, dy) || 1;
      const sign = index % 2 === 0 ? 1 : -1;
      return [point[0] + (-dy / len) * amount * sign, point[1] + (dx / len) * amount * sign];
    }),
  );
}

function asItem(glyphs: string[]): Item {
  return {
    item_id: "trace",
    template_id: "numeral-writing/trace",
    skill_id: "M.K.CC.write-10",
    family: "numeral-writing",
    seed: 1,
    tier: 1,
    easier: false,
    promptText: "Trace",
    speak: [],
    stimulus: { renderer: "trace", props: {} },
    answerType: "trace",
    choices: [],
    correctIds: [],
    hints: [],
    trace: { glyphs, guides: guides(glyphs), guide: "full" },
  };
}

describe("stroke verification", () => {
  it("accepts a clean trace and a wobbly trace inside the corridor", () => {
    for (const glyph of ["0", "8", "circle", "square", "hexagon"]) {
      const path = guides([glyph]);
      expect(evaluateTrace(path, path).pass, glyph).toBe(true);
      expect(evaluateTrace(path, wobble(path, 5)).pass, `${glyph} wobble`).toBe(true);
    }
    const fourteen = guides(["1", "4"]);
    expect(evaluateTrace(fourteen, fourteen).pass).toBe(true);
    expect(evaluateTrace(fourteen, wobble(fourteen, 5)).pass).toBe(true);
    expect(grade(asItem(["8"]), { strokes: guides(["8"]) })).toBe(true);
  });

  it("rejects a straight line, a canvas scribble, a half trace, one digit, and a dot", () => {
    const eight = guides(["8"]);
    expect(evaluateTrace(eight, [[[0, 0], [110, 100]]]).pass).toBe(false);
    const scribble: TracePoint[][] = [];
    for (let y = 0; y <= 100; y += 8) {
      const row: TracePoint[] = [];
      for (let x = 0; x <= 110; x += 5) row.push([y % 16 === 0 ? x : 110 - x, y]);
      scribble.push(row);
    }
    const messy = evaluateTrace(eight, scribble);
    expect(messy.pass).toBe(false);
    expect(messy.lengthRatio).toBeGreaterThan(3);
    const zero = guides(["0"]);
    const half = zero.map((stroke) => stroke.slice(0, Math.max(2, Math.floor(stroke.length / 2))));
    expect(evaluateTrace(zero, half).pass).toBe(false);
    const fourteen = guides(["1", "4"]);
    const onlyOne = fourteen.filter((stroke) => (stroke[0]?.[0] ?? 0) < 110);
    const oneDigit = evaluateTrace(fourteen, onlyOne);
    expect(oneDigit.pass).toBe(false);
    expect(oneDigit.coverage).toBeLessThan(0.8);
    expect(evaluateTrace(eight, []).pass).toBe(false);
    expect(evaluateTrace(eight, [[[40, 40]]]).pass).toBe(false);
    expect(grade(asItem(["0"]), { strokes: [[[0, 0], [1, 1]]] })).toBe(false);
  });
});
