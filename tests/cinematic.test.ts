import { describe, expect, it } from "vitest";
import {
  ALL_QUARTER_BOSSES,
  bossFightPresentation,
  bossFor,
  bossVictoryMode,
  cinematicAssetUrl,
  shouldFallbackCinematic,
} from "../src/engine/quarters";
import bossVictorySource from "../src/ui/bossVictory.tsx?raw";
import cinematicSource from "../src/ui/bossCinematic.tsx?raw";
import previewSource from "../src/ui/combatPreview.tsx?raw";
import viteConfigSource from "../vite.config.ts?raw";

describe("Crypt Warden victory cinematic", () => {
  it("ships the movie and poster and points only the Number Wilds Q1 boss at them", () => {
    const crypt = bossFor("Math", 1);
    expect(crypt.id).toBe("q1-crypt-warden");
    expect(crypt.videoUrl).toBe("cinematics/boss-q1-crypt-warden.web.mp4");
    expect(crypt.videoPoster).toBe("cinematics/boss-q1-crypt-warden.poster.jpg");
    expect(ALL_QUARTER_BOSSES).toHaveLength(12);
    expect(ALL_QUARTER_BOSSES.filter((boss) => boss.videoUrl).map((boss) => boss.id)).toEqual(["q1-crypt-warden"]);
  });

  it("resolves cinematic URLs with the GitHub Pages base path", () => {
    expect(cinematicAssetUrl("cinematics/boss-q1-crypt-warden.web.mp4", "/little-steps/")).toBe(
      "/little-steps/cinematics/boss-q1-crypt-warden.web.mp4",
    );
    expect(cinematicAssetUrl("cinematics/boss-q1-crypt-warden.poster.jpg", "/little-steps/")).toBe(
      "/little-steps/cinematics/boss-q1-crypt-warden.poster.jpg",
    );
    expect(cinematicAssetUrl(null, "/little-steps/")).toBeNull();
  });

  it("plays the cinematic only after a win when a movie is ready", () => {
    const crypt = bossFor("Math", 1);
    expect(bossFightPresentation(true, crypt.videoUrl)).toBe("cinematic");
    expect(bossFightPresentation(false, crypt.videoUrl)).toBe("battle");
    expect(bossFightPresentation(true, null)).toBe("battle");
    expect(bossFightPresentation(false, null)).toBe("battle");
    expect(bossVictoryMode(crypt.videoUrl)).toBe("video");
    expect(bossVictoryMode(null)).toBe("battle");
    for (const boss of ALL_QUARTER_BOSSES.filter((entry) => entry.id !== "q1-crypt-warden")) {
      expect(bossFightPresentation(true, boss.videoUrl)).toBe("battle");
      expect(bossFightPresentation(false, boss.videoUrl)).toBe("battle");
    }
  });

  it("falls back when the movie errors, stalls, or is offline and uncached", () => {
    expect(shouldFallbackCinematic({ online: true, cached: false })).toBe(false);
    expect(shouldFallbackCinematic({ online: false, cached: true })).toBe(false);
    expect(shouldFallbackCinematic({ online: false, cached: false })).toBe(true);
    expect(shouldFallbackCinematic({ online: true, cached: false, errored: true })).toBe(true);
    expect(shouldFallbackCinematic({ online: true, cached: true, timedOut: true })).toBe(true);
  });

  it("keeps the sprite battle for losses and wires the full-screen player, skip, and parent replay", () => {
    expect(bossVictorySource).toContain("bossFightPresentation");
    expect(bossVictorySource).toContain("BossCinematic");
    expect(bossVictorySource).toContain("BattleStage");
    expect(bossVictorySource).toContain("cinematicFailed");
    expect(cinematicSource).toContain('data-testid="boss-cinematic"');
    expect(cinematicSource).toContain('data-testid="skip-cutscene"');
    expect(cinematicSource).toContain("CINEMATIC_SKIP_DELAY_MS");
    expect(cinematicSource).toContain("poster");
    expect(cinematicSource).toContain("fetch(src)");
    expect(cinematicSource).toContain("waitForCinematicWorker");
    expect(cinematicSource).toContain("warmCinematic");
    expect(previewSource).toContain("bossFor(scene.realm, scene.quarter).videoUrl");
    expect(previewSource).toContain('allowVideo={scene.kind === "boss-victory"}');
  });

  it("keeps mp4 files out of the precache and runtime-caches cinematic movies", () => {
    expect(viteConfigSource).toContain("**/cinematics/**/*.mp4");
    expect(viteConfigSource).toContain("**/*.mp4");
    expect(viteConfigSource).not.toMatch(/globPatterns: \[[^\]]*mp4/);
    expect(viteConfigSource).toContain('handler: "CacheFirst"');
    expect(viteConfigSource).toContain("rangeRequests: true");
    expect(viteConfigSource).toContain("statuses: [0, 200]");
    expect(viteConfigSource).toContain("/cinematics/");
  });
});
