import { describe, expect, it } from "vitest";
import { COMBAT_SCENES, monsterSceneOutcome } from "../src/ui/combatScenes";
import { bossVictoryMode } from "../src/engine/quarters";
import bossVictorySource from "../src/ui/bossVictory.tsx?raw";
import parentSource from "../src/ui/parent.tsx?raw";
import previewSource from "../src/ui/combatPreview.tsx?raw";

describe("combat and cutscene previews", () => {
  it("lists every regular monster outcome and every quarterly boss scene", () => {
    const monsters = COMBAT_SCENES.filter((scene) => scene.kind === "monster");
    expect(monsters).toHaveLength(9);
    expect(new Set(monsters.map((scene) => scene.kind === "monster" ? scene.subject : ""))).toEqual(new Set(["Math", "Reading", "Logic"]));
    expect(monsters.filter((scene) => scene.kind === "monster" && scene.outcome === "win-flee")).toHaveLength(3);
    expect(monsters.filter((scene) => scene.kind === "monster" && scene.outcome === "win-destroy")).toHaveLength(3);
    expect(monsters.filter((scene) => scene.kind === "monster" && scene.outcome === "lose")).toHaveLength(3);
    expect(COMBAT_SCENES.filter((scene) => scene.kind === "boss-taunt")).toHaveLength(12);
    expect(COMBAT_SCENES.filter((scene) => scene.kind === "boss-battle")).toHaveLength(24);
    expect(COMBAT_SCENES.filter((scene) => scene.kind === "boss-victory")).toHaveLength(12);
    expect(COMBAT_SCENES.filter((scene) => scene.kind !== "monster")).toHaveLength(48);
    expect(COMBAT_SCENES.some((scene) => scene.id === "boss-1-taunt")).toBe(true);
    expect(COMBAT_SCENES.some((scene) => scene.id === "boss-sw-1-taunt")).toBe(true);
    expect(COMBAT_SCENES.some((scene) => scene.id === "boss-pp-4-victory")).toBe(true);
    expect(new Set(COMBAT_SCENES.map((scene) => scene.id)).size).toBe(COMBAT_SCENES.length);
  });

  it("maps preview outcomes to a win-flee, a win-destroy, and an encouraging defeat", () => {
    expect(monsterSceneOutcome("win-flee")).toMatchObject({ result: "win", threeStar: false });
    expect(monsterSceneOutcome("win-destroy")).toMatchObject({ result: "win", threeStar: false });
    expect(monsterSceneOutcome("lose")).toMatchObject({ result: "lose", message: "Close! Let's train and try again!" });
  });

  it("plays the 2D boss battle when no movie is ready, including replay", () => {
    expect(bossVictoryMode(null)).toBe("battle");
    expect(bossVictorySource).toContain("BattleStage");
    expect(bossVictorySource).toContain("bossCutoutUrl");
    expect(bossVictorySource).toContain("replayBattle");
    expect(bossVictorySource).toContain('data-testid="replay-battle"');
    expect(bossVictorySource).toContain("BossCinematic");
  });

  it("keeps parent scene previews from saving progress", () => {
    expect(parentSource).toContain("parent-tab-scenes");
    expect(parentSource).toContain("CombatPreviewPlayer");
    expect(previewSource).toContain("progress is not saved");
    expect(previewSource).toContain("preview");
    expect(previewSource).toContain('allowVideo={scene.kind === "boss-victory"}');
    expect(previewSource).not.toContain("applyQuarterVictory");
    expect(previewSource).not.toContain("updateProfile");
  });
});
