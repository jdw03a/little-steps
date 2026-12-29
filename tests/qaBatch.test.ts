import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import { blankQuest } from "../src/engine/quest";
import {
  QUARTER_BOSSES,
  persistQuarterResult,
  quarterDefeated,
  quarterRewardLabel,
} from "../src/engine/quarters";
import { newProfile } from "../src/model/profile";
import type { LiveSession } from "../src/model/types";
import bossGateSource from "../src/ui/bossGate.tsx?raw";
import bossVictorySource from "../src/ui/bossVictory.tsx?raw";
import previewSource from "../src/ui/combatPreview.tsx?raw";
import sessionSource from "../src/ui/session.tsx?raw";
import worldHubSource from "../src/ui/worldHub.tsx?raw";
import cinematicSource from "../src/ui/bossCinematic.tsx?raw";

const content = loadContent();

function quarterSession(id = "q-win"): LiveSession {
  return {
    id,
    kind: "unit-test",
    queue: [],
    index: 12,
    stars: 12,
    correct: 12,
    answered: 12,
    points: Array.from({ length: 12 }, () => 1),
    missed: [],
    misses_in_a_row: 0,
    review_tallies: {},
    started_ms: 1_000,
    quarter: 1,
    quarterRealm: "Math",
  };
}

describe("QA fix batch", () => {
  it("keeps the hub Resume control in its own row clear of the realm plaques", () => {
    expect(worldHubSource).toContain('className="hub-resume-row"');
    expect(worldHubSource).toContain('className="hub-stage"');
    expect(worldHubSource).toContain('data-testid="resume-session"');
    expect(worldHubSource.indexOf("hub-resume-row")).toBeLessThan(worldHubSource.indexOf("hub-stage"));
  });

  it("saves a quarter win as soon as the test ends and never grants gold twice", () => {
    let child = newProfile(content, "Sam", "⭐", "2026-12-27", "sam");
    child = { ...child, quest: { ...blankQuest(), gold: 40, migrated: true }, live: quarterSession() };
    const won = persistQuarterResult(child, child.live!, true, "2026-12-29", 5_000);
    expect(won.live).toBeNull();
    expect(won.quest.gold).toBe(160);
    expect(quarterDefeated(won.quest, 1, "Math")).toBe(true);
    expect(won.sessions.at(-1)?.id).toBe("q-win");
    const again = persistQuarterResult(won, quarterSession(), true, "2026-12-29", 6_000);
    expect(again.quest.gold).toBe(160);
    expect(again.sessions.filter((entry) => entry.id === "q-win")).toHaveLength(1);
    expect(sessionSource).toContain("persistQuarterResult");
    expect(sessionSource).toContain("onChange(quarterProfile)");
    expect(sessionSource.indexOf("onChange(quarterProfile)")).toBeLessThan(sessionSource.indexOf("setCutscene({"));
  });

  it("does not grant quarter gold for a parent preview or a failed test", () => {
    let child = newProfile(content, "Sam", "⭐", "2026-12-27", "sam");
    child = { ...child, quest: { ...blankQuest(), gold: 40, migrated: true }, live: { ...quarterSession("q-parent"), parentTest: true } };
    const preview = persistQuarterResult(child, child.live!, true, "2026-12-29", 5_000);
    expect(preview.quest.gold).toBe(40);
    expect(preview.live).toBeNull();
    const failed = persistQuarterResult({ ...child, live: quarterSession("q-fail") }, quarterSession("q-fail"), false, "2026-12-29", 5_000);
    expect(failed.quest.gold).toBe(40);
    expect(quarterDefeated(failed.quest, 1, "Math")).toBe(false);
  });

  it("plays the sprite battle for a parent battle-win preview and the movie only for the victory scene", () => {
    expect(previewSource).toContain('allowVideo={scene.kind === "boss-victory"}');
    expect(bossVictorySource).toContain("allowVideo");
    expect(bossVictorySource).toContain('allowVideo ? bossFightPresentation(passed, boss.videoUrl) : "battle"');
  });

  it("labels a beaten boss reward as already earned on the gate and summary", () => {
    const crypt = QUARTER_BOSSES[0]!;
    expect(quarterRewardLabel(crypt, false)).toBe("+120 Gold");
    expect(quarterRewardLabel(crypt, true)).toBe("Already earned");
    expect(quarterRewardLabel(QUARTER_BOSSES[3]!, false)).toBe("+250 Gold & Crown");
    expect(quarterRewardLabel(QUARTER_BOSSES[3]!, true)).toBe("Already earned");
    expect(bossGateSource).toContain("quarterRewardLabel");
    expect(bossGateSource).toContain("quarterDefeated");
    expect(bossVictorySource).toContain("alreadyEarned");
    expect(sessionSource).toContain("alreadyEarned");
  });

  it("warms the Crypt Warden movie when the quarter test starts", () => {
    expect(cinematicSource).toContain("export function warmCinematic");
    expect(sessionSource).toContain("warmCinematic");
    expect(sessionSource).toContain("cinematicAssetUrl(boss.videoUrl)");
  });
});
