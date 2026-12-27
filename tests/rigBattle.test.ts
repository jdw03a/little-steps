import { describe, expect, it } from "vitest";
import { battleLoadout, MONSTERS } from "../src/battle/catalog";
import { mapBattleOutcome } from "../src/battle/outcome";
import { blankQuest } from "../src/engine/quest";
import { evaluateChoreography } from "../src/battle/rig/choreography.js";
import {
  canUseRigBattle,
  RIG_ATLAS_FILES,
  RIG_LOSS_MS,
  RIG_WIN_MS,
  rigArtUrl,
  rigCaptions,
  rigSfxCues,
} from "../src/battle/rig/rigBattle";
import battleStageSource from "../src/ui/battleStage.tsx?raw";
import previewSource from "../src/ui/combatPreview.tsx?raw";
import rigStageSource from "../src/ui/rigBattleStage.tsx?raw";

const starter = battleLoadout(blankQuest());
const skeleton = MONSTERS["ember-skeleton-knight"];

describe("illustrated rig combat", () => {
  it("uses the live rig only for the starter sword hero against the Ember Skeleton Knight", () => {
    expect(canUseRigBattle({ monster: skeleton, loadout: starter })).toBe(true);
    expect(canUseRigBattle({ monster: skeleton, loadout: starter, preview: true })).toBe(false);
    expect(canUseRigBattle({ monster: skeleton, loadout: starter, bossSrc: "boss.png" })).toBe(false);
    expect(canUseRigBattle({ monster: MONSTERS["spectral-lantern-wraith"], loadout: starter })).toBe(false);
    expect(canUseRigBattle({ monster: MONSTERS["mossy-crag-troll"], loadout: starter })).toBe(false);
    expect(canUseRigBattle({ monster: skeleton, loadout: { ...starter, style: "bow", weaponId: "hunter-bow" } })).toBe(false);
    expect(canUseRigBattle({ monster: skeleton, loadout: { ...starter, style: "staff", weaponId: "crystal-staff" } })).toBe(false);
    expect(canUseRigBattle({ monster: skeleton, loadout: { ...starter, style: "flame", weaponId: "flame-blade" } })).toBe(false);
    expect(canUseRigBattle({ monster: skeleton, loadout: { ...starter, fox: true } })).toBe(false);
    expect(canUseRigBattle({ monster: skeleton, loadout: { ...starter, cloak: true } })).toBe(false);
  });

  it("keeps the old sprite battle available and routes parent previews through BattleStage", () => {
    expect(battleStageSource).toContain("SpriteBattleStage");
    expect(battleStageSource).toContain("canUseRigBattle");
    expect(battleStageSource).toContain("RigBattleStage");
    expect(previewSource).toContain("BattleCutscene");
    expect(previewSource).toContain("progress is not saved");
  });

  it("resolves rig atlases under the GitHub Pages base path and precaches them", () => {
    expect(RIG_ATLAS_FILES).toEqual(["hero-atlas.png", "skel-atlas.png"]);
    expect(rigArtUrl("hero-atlas.png", "/little-steps/")).toBe("/little-steps/art/battle/rig/hero-atlas.png");
    expect(rigArtUrl("skel-atlas.png", "./")).toBe("./art/battle/rig/skel-atlas.png");
    expect(rigStageSource).toContain("rigArtUrl(\"hero-atlas.png\")");
    expect(rigStageSource).toContain("rigArtUrl(\"skel-atlas.png\")");
    expect(rigStageSource).toContain("[outcome.result, outcome.threeStar, runId]");
    expect(battleStageSource).toContain("outcome.result, outcome.threeStar");
  });

  it("plays the approved win and loss timelines to a finished pose", () => {
    const win = evaluateChoreography("fight", RIG_WIN_MS / 1000);
    const loss = evaluateChoreography("loss", RIG_LOSS_MS / 1000);
    expect(win.enemy.hp).toBe(0);
    expect(win.hero.hp).toBe(100);
    expect(loss.hero.hp).toBe(0);
    expect(loss.enemy.hp).toBe(100);
  });

  it("keeps a normal win from claiming 3-star mastery and keeps loss captions encouraging", () => {
    const win = mapBattleOutcome(true, false);
    const mastery = mapBattleOutcome(true, true);
    const loss = mapBattleOutcome(false, false);
    expect(rigCaptions("fight", 18.2, win).caption).toBe("You did it! The monster is beaten!");
    expect(rigCaptions("fight", 18.2, win).caption.includes("3-Star")).toBe(false);
    expect(rigCaptions("fight", 18.2, mastery).caption).toBe("3-Star Mastery! The monster is beaten!");
    expect(rigCaptions("loss", 6.2, loss).caption).toBe("Close! Let's train and try again!");
    expect(rigSfxCues(win).some((cue) => cue.sfx.includes("star"))).toBe(false);
    expect(rigSfxCues(mastery).some((cue) => cue.sfx.includes("star"))).toBe(true);
    expect(rigSfxCues(loss).some((cue) => cue.sfx.includes("victory"))).toBe(false);
  });
});
