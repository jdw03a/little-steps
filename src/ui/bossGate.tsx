import { useEffect } from "react";
import { speakParts } from "../audio/player";
import { battleArtUrl, battleLoadout, heroPoseFile } from "../battle/catalog";
import type { Content } from "../content/types";
import { bossCutoutUrl, bossFor, bossGlowClass, equipBossGear, goldNeededForBoss, missingBossGear, quarterDefeated, quarterRewardLabel, type Realm } from "../engine/quarters";
import type { Profile, Settings } from "../model/types";

const GEAR_COST: Record<string, number> = {
  "oak-sword": 0,
  "hunter-bow": 90,
  "crystal-staff": 120,
  "cloak-star": 70,
  "flame-blade": 200,
  "pet-fox": 80,
};

export function BossGateScreen({
  content,
  profile,
  settings,
  quarter,
  realm = "Math",
  preview,
  tauntOnly,
  blocked,
  onChange,
  onStart,
  onArmory,
  onBack,
}: {
  content: Content;
  profile: Profile;
  settings: Settings;
  quarter: number;
  realm?: Realm;
  preview?: boolean;
  tauntOnly?: boolean;
  blocked?: string | null;
  onChange: (profile: Profile) => void;
  onStart: () => void;
  onArmory: () => void;
  onBack: () => void;
}) {
  const boss = bossFor(realm, quarter);
  const loadout = battleLoadout(profile.quest);
  const missing = missingBossGear(profile.quest, boss);
  const needGold = goldNeededForBoss(profile.quest, boss, GEAR_COST);
  const ready = missing.length === 0 && (!blocked || preview);

  useEffect(() => {
    if (!settings.sound) return;
    void speakParts([{ text: boss.taunt }], content.audioById, settings.audio_rate);
  }, [boss.taunt, content.audioById, settings.audio_rate, settings.sound]);

  return (
    <div className={`boss-gate boss-gate-q${boss.quarter}`} data-testid="boss-gate">
      <header className="world-hud">
        <button type="button" className="secondary" onClick={onBack}>{tauntOnly ? "Back to previews" : "World Map"}</button>
        <h1>QUARTER {boss.quarter} BOSS — {boss.dungeonName.toUpperCase()}</h1>
      </header>
      <div className="boss-stage">
        <div className="boss-hero">
          <img src={battleArtUrl(heroPoseFile(loadout.style, "idle"))} alt="Hero" />
          {loadout.fox ? <img className="boss-fox" src={battleArtUrl("fox-idle.png")} alt="Fox companion" /> : null}
        </div>
        <div className="boss-figure">
          <div className="boss-ground" aria-hidden="true" />
          <img
            className={`boss-cutout ${bossGlowClass(boss)}`}
            data-testid="boss-portrait"
            src={bossCutoutUrl(boss.quarter, realm)}
            alt={boss.bossName}
          />
          <strong>{boss.bossName}</strong>
        </div>
        <div className="boss-taunt">
          <p className="taunt-bubble" data-testid="boss-taunt">{boss.taunt}</p>
          <button
            type="button"
            className="speaker"
            data-testid="replay-voice"
            onClick={() => void speakParts([{ text: boss.taunt }], content.audioById, settings.audio_rate)}
          >
            Replay Voice
          </button>
        </div>
      </div>
      <section className="gate-card" data-testid="gear-gate">
        <ul>
          {boss.requiredGear.map((id, index) => {
            const owned = !missing.includes(id);
            return (
              <li key={id} data-testid={`gear-${id}`}>
                <span>{owned ? "✓" : "🔒"}</span>
                <span>{boss.requiredGearLabels[index] ?? id}</span>
              </li>
            );
          })}
        </ul>
        <p data-testid="gate-reward">{quarterRewardLabel(boss, quarterDefeated(profile.quest, quarter, realm))}</p>
        {blocked && !preview ? <p className="easier">{blocked}</p> : null}
        {tauntOnly ? (
          <button type="button" className="primary" data-testid="taunt-done" onClick={onBack}>Back to previews</button>
        ) : ready ? (
          <button
            type="button"
            className="primary"
            data-testid="start-quarter-test"
            onClick={() => {
              onChange(equipBossGear(profile, boss));
              onStart();
            }}
          >
            Start Quarter Test!
          </button>
        ) : missing.length > 0 ? (
          <>
            <p data-testid="gold-needed">Need {needGold} more gold for the missing gear.</p>
            <button type="button" className="primary" data-testid="visit-armory" onClick={onArmory}>Visit Armory</button>
          </>
        ) : (
          <button type="button" className="secondary" onClick={onBack}>Back to the map</button>
        )}
      </section>
    </div>
  );
}
