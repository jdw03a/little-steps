import { describe, expect, it } from "vitest";
import { rankVoices, resolveVoice, voiceScore, type VoiceLike } from "../src/audio/voices";

function voice(name: string, lang: string, voiceURI = name): VoiceLike {
  return { name, lang, voiceURI };
}

describe("read-aloud voice ranking", () => {
  it("prefers natural, enhanced, and Google voices over standard, and standard over novelty", () => {
    const natural = voice("Microsoft Aria Online (Natural) - English (United States)", "en-US", "aria");
    const google = voice("Google UK English Female", "en-GB", "google-uk");
    const enhanced = voice("Samantha (Enhanced)", "en-US", "sam-plus");
    const samantha = voice("Samantha", "en-US", "sam");
    const fred = voice("Fred", "en-US", "fred");
    const espeak = voice("English (America)+espeak", "en-US", "espeak");
    expect(voiceScore(natural)).toBeGreaterThan(voiceScore(samantha));
    expect(voiceScore(enhanced)).toBeGreaterThan(voiceScore(samantha));
    expect(voiceScore(google)).toBeGreaterThan(voiceScore(samantha));
    expect(voiceScore(samantha)).toBeGreaterThan(voiceScore(fred));
    expect(voiceScore(samantha)).toBeGreaterThan(voiceScore(espeak));
    expect(voiceScore(voice("Microsoft Zira Desktop", "en-US"))).toBeGreaterThan(voiceScore(voice("Karen", "en-AU")));
    expect(voiceScore(voice("Allison", "en-US"))).toBeGreaterThan(voiceScore(voice("Microsoft David", "en-US")));
    const french = voice("Amelie", "fr-FR", "fr");
    const ranked = rankVoices([fred, samantha, google, natural, espeak, french]);
    expect(ranked[0]?.voiceURI).toBe("aria");
    expect(ranked.map((item) => item.voiceURI)).not.toContain("fr");
    expect(ranked.slice(-2).map((item) => item.voiceURI).sort()).toEqual(["espeak", "fred"]);
  });

  it("uses a saved voice and falls back to automatic when that voice is gone", () => {
    const voices = [
      voice("Microsoft Aria Online (Natural)", "en-US", "aria"),
      voice("Samantha", "en-US", "sam"),
      voice("Fred", "en-US", "fred"),
    ];
    expect(resolveVoice(voices, "sam")?.voiceURI).toBe("sam");
    expect(resolveVoice(voices, "missing-on-this-computer")?.voiceURI).toBe("aria");
    expect(resolveVoice(voices, null)?.voiceURI).toBe("aria");
    expect(resolveVoice(voices, "")?.voiceURI).toBe("aria");
  });
});
