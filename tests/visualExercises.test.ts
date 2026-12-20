import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { loadContent } from "../src/content/load";
import { correctResponse, wrongResponse } from "../src/engine/debugAnswers";
import { generateItem } from "../src/engine/generate";
import { grade } from "../src/engine/grade";
import { tapPoolSize, WORLD_OBJECTS } from "../src/engine/generators/math";
import { newProfile } from "../src/model/profile";
import { pictureChoiceHidesCaption } from "../src/ui/activity";
import { ComposeFig, ShapeFig, WorldFig } from "../src/ui/visuals";

const content = loadContent();
const profile = newProfile(content, "Sam", "⭐", "2026-12-20", "sam");

function itemFor(skillId: string, templateId: string, seed: number, slot?: number) {
  return generateItem(content, profile, { skillId, templateId, tier: 2, slot }, seed);
}

describe("tap to show a number of objects", () => {
  it("asks for a target count from a larger pool and grades the exact count", () => {
    const counts = new Set<number>();
    for (let seed = 1; seed <= 24; seed++) {
      const item = itemFor("M.K.CC.one-to-one-5", "object-counting/tap-each", seed);
      const target = item.requiredCount ?? 0;
      counts.add(target);
      expect(item.promptVisibility).toBe("print");
      expect(item.promptText.toLowerCase()).toContain("show me");
      expect(item.speak.some((part) => part.text.toLowerCase().includes("show me"))).toBe(true);
      expect(item.stimulus.renderer).toBe("none");
      expect(item.targets?.length).toBe(tapPoolSize(target));
      expect(item.targets!.length).toBeGreaterThan(target);
      expect(grade(item, correctResponse(item))).toBe(true);
      expect(grade(item, wrongResponse(item))).toBe(false);
      expect(grade(item, { tap_order: item.targets!.map((entry) => entry.id) })).toBe(false);
      const exact = item.targets!.slice(0, target).map((entry) => entry.id).reverse();
      expect(grade(item, { tap_order: exact })).toBe(true);
    }
    expect(counts.size).toBeGreaterThan(1);
  });

  it("uses a pool of 10 below ten and more than 10 when the target is 10", () => {
    expect(tapPoolSize(4)).toBe(10);
    expect(tapPoolSize(9)).toBe(10);
    expect(tapPoolSize(10)).toBeGreaterThan(10);
    expect(tapPoolSize(10)).toBeLessThanOrEqual(12);
  });
});

describe("picture captions and shape drawings", () => {
  it("hides captions on visual choices and keeps text choices as text", () => {
    const shape = itemFor("M.K.G.name-2d-basic", "shapes/find", 4);
    expect(shape.choices.every((choice) => choice.shape && pictureChoiceHidesCaption(choice))).toBe(true);
    const multi = itemFor("M.K.G.name-2d-basic", "shapes/all", 5);
    expect(multi.choices.every((choice) => pictureChoiceHidesCaption(choice))).toBe(true);
    const compose = itemFor("M.K.G.compose-shapes", "shape-properties/compose", 2);
    expect(compose.choices.every((choice) => choice.compose && pictureChoiceHidesCaption(choice))).toBe(true);
    expect(compose.choices.some((choice) => /triangle|circle|rectangle/i.test(choice.label))).toBe(true);
    const decodeSkill = content.templates.find((template) => template.generator === "decode-word")!.skills[0]!;
    const decodeTemplate = content.templates.find((template) => template.generator === "decode-word")!.template_id;
    const words = itemFor(decodeSkill, decodeTemplate, 3);
    expect(words.choices.every((choice) => !pictureChoiceHidesCaption(choice) && !!choice.word)).toBe(true);
  });

  it("draws solids with depth instead of flat lookalikes", () => {
    const cone = renderToStaticMarkup(createElement(ShapeFig, { name: "cone" }));
    const triangle = renderToStaticMarkup(createElement(ShapeFig, { name: "triangle" }));
    const sphere = renderToStaticMarkup(createElement(ShapeFig, { name: "sphere" }));
    const circle = renderToStaticMarkup(createElement(ShapeFig, { name: "circle" }));
    const cylinder = renderToStaticMarkup(createElement(ShapeFig, { name: "cylinder" }));
    const cube = renderToStaticMarkup(createElement(ShapeFig, { name: "cube" }));
    expect(cone).toContain('data-solid="true"');
    expect(cone).toContain("<ellipse");
    expect(cone).not.toEqual(triangle);
    expect(triangle).toContain('data-solid="false"');
    expect(sphere).toContain("radialGradient");
    expect(sphere).not.toEqual(circle);
    expect(cylinder.match(/<ellipse/g)?.length).toBe(2);
    expect(cube.match(/<polygon/g)?.length).toBe(3);
    const fills = [...cube.matchAll(/fill="(#[0-9a-fA-F]{6})"/g)].map((match) => match[1]);
    expect(new Set(fills).size).toBeGreaterThan(1);
  });

  it("joins two right triangles into a rectangle", () => {
    const markup = renderToStaticMarkup(createElement(ComposeFig, { kind: "tri-rect" }));
    const polygons = [...markup.matchAll(/points="([^"]+)"/g)].map((match) =>
      match[1]!.split(" ").map((pair) => pair.split(",").map(Number) as [number, number]),
    );
    expect(polygons).toHaveLength(2);
    const points = polygons.flat();
    const xs = points.map((point) => point[0]);
    const ys = points.map((point) => point[1]);
    const left = Math.min(...xs);
    const right = Math.max(...xs);
    const top = Math.min(...ys);
    const bottom = Math.max(...ys);
    for (const [x, y] of points) {
      const onEdge = x === left || x === right || y === top || y === bottom;
      expect(onEdge).toBe(true);
    }
    const shared = polygons[0]!.filter((point) => polygons[1]!.some((other) => other[0] === point[0] && other[1] === point[1]));
    expect(shared).toHaveLength(2);
    const diagonal =
      (shared[0]![0] === left && shared[1]![0] === right) || (shared[0]![0] === right && shared[1]![0] === left);
    expect(diagonal).toBe(true);
  });
});

describe("shapes around us", () => {
  it("offers many distinct everyday drawings across a session", () => {
    expect(WORLD_OBJECTS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(WORLD_OBJECTS.map((item) => item.id)).size).toBe(WORLD_OBJECTS.length);
    const shapes = new Set(WORLD_OBJECTS.map((item) => item.shape));
    expect(shapes.size).toBe(8);
    const seen = new Set<string>();
    for (let slot = 0; slot < 10; slot++) {
      const item = itemFor("M.K.G.shapes-in-world", "shapes/world", 20 + slot, slot);
      const ids = item.choices.map((choice) => choice.world);
      expect(ids.every(Boolean)).toBe(true);
      expect(item.choices.every((choice) => pictureChoiceHidesCaption(choice))).toBe(true);
      const correct = item.choices.find((choice) => choice.id === item.correctIds[0]);
      const target = WORLD_OBJECTS.find((entry) => entry.id === correct?.world);
      expect(target).toBeTruthy();
      for (const choice of item.choices) {
        if (choice.id === item.correctIds[0]) continue;
        const other = WORLD_OBJECTS.find((entry) => entry.id === choice.world);
        expect(other?.shape).not.toBe(target?.shape);
      }
      for (const id of ids) if (id) seen.add(id);
      const markup = renderToStaticMarkup(createElement(WorldFig, { kind: correct!.world! }));
      expect(markup).toContain(`data-world="${correct!.world}"`);
      expect(markup).toContain("<svg");
    }
    expect(seen.size).toBeGreaterThanOrEqual(8);
  });

  it("leaves flat-or-solid cards without shape-name captions", () => {
    const item = itemFor("M.K.G.flat-or-solid", "shapes/flat-solid", 8);
    expect(item.pieces?.length).toBeGreaterThan(0);
    expect(item.pieces?.every((piece) => piece.shape)).toBe(true);
    const solids = item.pieces!.filter((piece) => item.expectedPlacements?.[piece.id] === "solid");
    expect(solids.length).toBeGreaterThan(0);
  });
});
