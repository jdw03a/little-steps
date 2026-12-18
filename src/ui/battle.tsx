import { useEffect, useRef } from "react";
import { speakParts, stopSpeech } from "../audio/player";
import type { QuestPack } from "../engine/quest";
import type { Settings } from "../model/types";

export const VICTORY_MS = 4200;
export const DEFEAT_MS = 2300;

/** What the monster may show. A riddle line, or a fill-in stem. Never the spoken question. */
export function monsterBubble(promptVisibility: string | undefined, promptText: string, riddle: string): string {
  if (promptVisibility === "stem" || promptVisibility === "print") return promptText;
  return riddle;
}

export function MonsterAsk({
  monster,
  bubble,
  talking,
  reaction,
  onHear,
}: {
  monster: { name: string; emoji: string };
  bubble: string;
  talking: boolean;
  reaction: "none" | "flinch" | "smirk";
  onHear: () => void;
}) {
  return (
    <div className={`monster-ask reaction-${reaction}`} data-testid="monster-ask">
      <button type="button" className="monster-frame" data-testid="monster-replay" onClick={onHear} aria-label={`Hear ${monster.name} again`}>
        <span className="monster-emoji" aria-hidden="true">{monster.emoji}</span>
        <span className="fighter-name">{monster.name}</span>
      </button>
      <div className="speech-bubble" data-testid="monster-bubble">
        <span className={`sound-waves${talking ? " talking" : ""}`} data-testid="sound-waves" aria-hidden="true">
          <i /><i /><i /><i />
        </span>
        <p>{bubble}</p>
      </div>
    </div>
  );
}

export function BattleCutscene({
  kind,
  hero,
  monster,
  blood,
  line,
  settings,
  audio,
  onDone,
}: {
  kind: "victory" | "defeat";
  hero: string[];
  monster: { name: string; emoji: string };
  blood: boolean;
  line: string;
  settings: Settings;
  audio: Parameters<typeof speakParts>[1];
  onDone: () => void;
}) {
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useEffect(() => {
    if (settings.sound) void speakParts([{ text: line }], audio, 1);
    const timer = window.setTimeout(() => doneRef.current(), kind === "victory" ? VICTORY_MS : DEFEAT_MS);
    return () => {
      window.clearTimeout(timer);
      stopSpeech();
    };
  }, [audio, kind, line, settings.sound]);
  return (
    <div className={`cutscene cutscene-${kind}`} data-testid={kind === "victory" ? "cutscene-victory" : "cutscene-defeat"}>
      <button type="button" className="secondary skip-cutscene" data-testid="skip-cutscene" onClick={onDone}>
        Skip
      </button>
      <div className="cut-hero" data-testid="cut-hero">
        <span className="sprite">{hero.join("")}</span>
        {kind === "defeat" ? <span className="spin-stars" data-testid="hero-stars">✨💫✨</span> : null}
      </div>
      <div className="cut-monster">
        <span className="sprite">{monster.emoji}</span>
        <span className="fighter-name">{monster.name}</span>
        {kind === "victory" && blood ? (
          <span className="blood" data-testid="cartoon-blood" aria-hidden="true"><i /><i /><i /></span>
        ) : null}
        {kind === "victory" && !blood ? <span className="spin-stars" data-testid="monster-poof">✨ poof</span> : null}
        {kind === "victory" ? <span className="gold-burst" data-testid="gold-burst">🪙🪙🪙</span> : null}
      </div>
      <p className="narrator" data-testid="narrator">{line}</p>
    </div>
  );
}

export function heroSprites(pack: QuestPack, equipped: { weapon?: string; shield?: string; helmet?: string; cloak?: string; pet?: string }, ownedEmoji: (id: string) => string | undefined): string[] {
  return [ownedEmoji(equipped.helmet ?? "") ?? "", pack.heroEmoji, ownedEmoji(equipped.weapon ?? "") ?? "", ownedEmoji(equipped.shield ?? "") ?? "", ownedEmoji(equipped.cloak ?? "") ?? "", ownedEmoji(equipped.pet ?? "") ?? ""].filter(Boolean);
}
