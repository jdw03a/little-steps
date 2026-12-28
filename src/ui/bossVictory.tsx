import { useState } from "react";
import { bossArtUrl, bossCutoutUrl, bossVictoryMode, type QuarterBoss } from "../engine/quarters";
import type { BattleLoadout } from "../battle/catalog";
import { mapBattleOutcome } from "../battle/outcome";
import type { Settings } from "../model/types";
import { BattleStage } from "./battleStage";
import { bossArenaMonster } from "./combatScenes";

export function BossVictory({
  boss,
  passed,
  loadout,
  settings,
  preview = false,
  startAt = "battle",
  onDone,
}: {
  boss: QuarterBoss;
  passed: boolean;
  loadout: BattleLoadout;
  settings: Settings;
  preview?: boolean;
  startAt?: "battle" | "summary";
  onDone: () => void;
}) {
  const [replay, setReplay] = useState(0);
  const [phase, setPhase] = useState<"fight" | "summary">(startAt === "summary" ? "summary" : "fight");
  const mode = bossVictoryMode(boss.videoUrl);
  const outcome = mapBattleOutcome(passed, false);
  const monster = bossArenaMonster(boss.quarter, boss.bossName, boss.realm ?? "Math");

  function replayBattle() {
    setReplay((value) => value + 1);
    setPhase("fight");
  }

  if (phase === "fight" && mode === "battle") {
    return (
      <div className={`cutscene battle-cutscene cutscene-${passed ? "victory" : "defeat"}`} data-testid={passed ? "boss-battle" : "boss-battle-defeat"}>
        <button type="button" className="secondary skip-cutscene" data-testid="skip-cutscene" onClick={() => setPhase("summary")}>
          Skip
        </button>
        <BattleStage
          monster={monster}
          loadout={loadout}
          outcome={outcome}
          sound={settings.sound}
          runId={replay + 1}
          bossSrc={bossCutoutUrl(boss.quarter, boss.realm ?? "Math")}
          onFinished={() => setPhase("summary")}
        />
        <p className="narrator" data-testid="narrator">{passed ? boss.victoryLine : boss.defeatLine}</p>
      </div>
    );
  }

  if (!passed) {
    return (
      <div className="boss-victory screen" data-testid="boss-defeat">
        <h1>Not yet!</h1>
        <p className="prompt" data-testid="defeat-line">{boss.defeatLine}</p>
        <img className="boss-portrait" src={bossArtUrl(boss.portrait)} alt="" />
        {mode === "battle" ? (
          <button type="button" className="secondary" data-testid="replay-battle" onClick={replayBattle}>Replay Battle</button>
        ) : null}
        <button type="button" className="primary" data-testid="battle-continue" onClick={onDone}>Continue</button>
      </div>
    );
  }
  if (mode === "video" && boss.videoUrl) {
    return (
      <div className="boss-victory screen" data-testid="boss-video">
        <video key={replay} data-testid="boss-video-player" src={boss.videoUrl} controls autoPlay />
        <button type="button" className="secondary" data-testid="skip-cutscene" onClick={onDone}>Skip</button>
        <button type="button" className="secondary" data-testid="replay-battle" onClick={() => setReplay((value) => value + 1)}>Replay</button>
      </div>
    );
  }
  return (
    <div className="boss-victory screen" data-testid="boss-victory">
      <h1>{boss.isFinale ? "Grade Crown!" : "Quarter Badge!"}</h1>
      <img className="boss-portrait fallen" src={bossArtUrl(boss.portrait)} alt="" />
      <p className="prompt" data-testid="victory-line">{boss.victoryLine}</p>
      {preview ? <p data-testid="boss-reward">Preview only. No gold or unlocks change.</p> : <p data-testid="boss-reward">+{boss.rewardGold} Gold{boss.isFinale ? " & Crown" : ""}</p>}
      <button type="button" className="secondary" data-testid="replay-battle" onClick={replayBattle}>Replay Battle</button>
      <button type="button" className="primary" data-testid="battle-continue" onClick={onDone}>Continue</button>
    </div>
  );
}
