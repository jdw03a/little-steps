import { useState } from "react";
import { bossArtUrl, bossVictoryMode, type QuarterBoss } from "../engine/quarters";

export function BossVictory({
  boss,
  passed,
  onDone,
}: {
  boss: QuarterBoss;
  passed: boolean;
  onDone: () => void;
}) {
  const [replay, setReplay] = useState(0);
  const mode = bossVictoryMode(boss.videoUrl);
  if (!passed) {
    return (
      <div className="boss-victory screen" data-testid="boss-defeat">
        <h1>Not yet!</h1>
        <p className="prompt" data-testid="defeat-line">{boss.defeatLine}</p>
        <img className="boss-portrait" src={bossArtUrl(boss.portrait)} alt="" />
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
      <p data-testid="boss-reward">+{boss.rewardGold} Gold{boss.isFinale ? " & Crown" : ""}</p>
      <button type="button" className="secondary" data-testid="replay-battle" onClick={() => setReplay((value) => value + 1)}>Replay Battle</button>
      <button type="button" className="primary" data-testid="battle-continue" onClick={onDone}>Continue</button>
      <span className="sr-only">{replay}</span>
    </div>
  );
}
