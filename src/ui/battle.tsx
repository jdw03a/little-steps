import { useEffect, useMemo, useRef, useState } from "react";
import { speakParts, stopSpeech } from "../audio/player";
import { playSfx, unlockSfx } from "../audio/sfx";
import { battleArtUrl, heroPoseFile, type BattleLoadout, type MonsterConfig } from "../battle/catalog";
import { unitBattleSpec, type UnitBattleSpec } from "../battle/engineBattle";
import type { BattleOutcome } from "../battle/outcome";
import type { LearningUnit } from "../content/types";
import type { QuestPack } from "../engine/quest";
import type { Settings } from "../model/types";
import { BattleStage } from "./battleStage";

export const VICTORY_MS = 10500;
export const DEFEAT_MS = 10500;
export const UNIT_BATTLE_SKIP_MS = 2000;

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
  monster,
  illustrated,
  loadout,
  outcome,
  line,
  settings,
  audio,
  units,
  unitId,
  unitBattle,
  onDone,
  onToggleSound,
}: {
  kind: "victory" | "defeat";
  hero?: string[];
  monster: { name: string; emoji: string };
  illustrated: MonsterConfig;
  loadout: BattleLoadout;
  outcome: BattleOutcome;
  blood?: boolean;
  line: string;
  settings: Settings;
  audio: Parameters<typeof speakParts>[1];
  units?: LearningUnit[];
  unitId?: string;
  unitBattle?: UnitBattleSpec;
  onDone: () => void;
  onToggleSound?: () => void;
}) {
  const [phase, setPhase] = useState<"fight" | "summary">("fight");
  const [runId, setRunId] = useState(1);
  const [engineActive, setEngineActive] = useState(false);
  const [skipReady, setSkipReady] = useState(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const spec = useMemo(() => {
    if (unitBattle) return unitBattle;
    if (!units) return undefined;
    return unitBattleSpec({
      units,
      unitId,
      subject: illustrated.subject,
      loadout,
      outcome: outcome.result,
    });
  }, [illustrated.subject, loadout, outcome.result, unitBattle, unitId, units]);

  useEffect(() => {
    unlockSfx();
    void import("../battle/engine/audioPlayer.js").then((mod) => mod.unlockBattleAudio()).catch(() => undefined);
    if (settings.sound) void speakParts([{ text: line }], audio, 1);
    return () => stopSpeech();
  }, [audio, line, runId, settings.sound]);

  useEffect(() => {
    setSkipReady(false);
    if (phase !== "fight") return;
    const timer = window.setTimeout(() => setSkipReady(true), UNIT_BATTLE_SKIP_MS);
    return () => window.clearTimeout(timer);
  }, [phase, runId]);

  if (phase === "summary") {
    return (
      <div className="battle-summary screen" data-testid="battle-summary">
        <h1>{outcome.result === "win" ? "Victory!" : "Close!"}</h1>
        <p className="prompt">{outcome.message}</p>
        <p className="quiet">{illustrated.realm} · {illustrated.name}</p>
        <img className="summary-hero" src={battleArtUrl(heroPoseFile(loadout.style, outcome.result === "win" ? "victory" : "idle"))} alt="" />
        <button
          type="button"
          className="primary"
          data-testid="replay-battle"
          onClick={() => {
            playSfx("pop", settings.sound);
            setRunId((value) => value + 1);
            setPhase("fight");
          }}
        >
          Replay Battle
        </button>
        <button type="button" className="secondary" data-testid="battle-continue" onClick={() => doneRef.current()}>
          Continue
        </button>
      </div>
    );
  }

  return (
    <div className={`cutscene battle-cutscene cutscene-${kind}`} data-testid={kind === "victory" ? "cutscene-victory" : "cutscene-defeat"}>
      {!engineActive && skipReady ? (
        <button type="button" className="secondary skip-cutscene" data-testid="skip-cutscene" onClick={() => setPhase("summary")}>
          Skip
        </button>
      ) : null}
      {onToggleSound ? (
        <button type="button" className="secondary mute-toggle" data-testid="mute-toggle" onClick={onToggleSound}>
          {settings.sound ? "Sound on" : "Sound off"}
        </button>
      ) : null}
      <BattleStage
        monster={illustrated}
        loadout={loadout}
        outcome={outcome}
        sound={settings.sound}
        runId={runId}
        unitBattle={spec}
        onEngineActive={setEngineActive}
        onFinished={() => setPhase("summary")}
      />
      <p className="narrator" data-testid="narrator">{monster.name ? line : line}</p>
    </div>
  );
}

export function heroSprites(pack: QuestPack, equipped: { weapon?: string; shield?: string; helmet?: string; cloak?: string; pet?: string }, ownedEmoji: (id: string) => string | undefined): string[] {
  return [ownedEmoji(equipped.helmet ?? "") ?? "", pack.heroEmoji, ownedEmoji(equipped.weapon ?? "") ?? "", ownedEmoji(equipped.shield ?? "") ?? "", ownedEmoji(equipped.cloak ?? "") ?? "", ownedEmoji(equipped.pet ?? "") ?? ""].filter(Boolean);
}
