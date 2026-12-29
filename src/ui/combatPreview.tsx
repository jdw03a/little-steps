import { battleLoadout, monsterForSubject } from "../battle/catalog";
import { previewUnitBattleSpec } from "../battle/engineBattle";
import { bossFor } from "../engine/quarters";
import type { Content } from "../content/types";
import type { Profile, Settings } from "../model/types";
import { BattleCutscene } from "./battle";
import { BossGateScreen } from "./bossGate";
import { BossVictory } from "./bossVictory";
import { COMBAT_SCENES, monsterSceneOutcome, type CombatScene } from "./combatScenes";

export function CombatPreviewList({ onPlay }: { onPlay: (scene: CombatScene) => void }) {
  const groups = [...new Set(COMBAT_SCENES.map((scene) => scene.group))];
  return (
    <section className="combat-preview" data-testid="combat-preview">
      <h2>Combat and cutscene previews</h2>
      <p>Play any battle or boss scene without taking a test. Previews use this child's equipped gear and do not change progress, gold, or unlocks.</p>
      {groups.map((group) => (
        <div key={group} className="combat-preview-group">
          <h3>{group}</h3>
          <div className="combat-preview-grid">
            {COMBAT_SCENES.filter((scene) => scene.group === group).map((scene) => (
              <button key={scene.id} type="button" className="secondary" data-testid={`scene-${scene.id}`} onClick={() => onPlay(scene)}>
                {scene.label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

export function CombatPreviewPlayer({
  scene,
  content,
  profile,
  settings,
  onBack,
}: {
  scene: CombatScene;
  content: Content;
  profile: Profile;
  settings: Settings;
  onBack: () => void;
}) {
  const loadout = battleLoadout(profile.quest);
  return (
    <div className="parent-play" data-testid="combat-preview-player">
      <div className="parent-test-banner" data-testid="parent-test-banner">
        <span>Scene preview — progress is not saved</span>
        <button type="button" data-testid="preview-back" onClick={onBack}>Back to previews</button>
      </div>
      {scene.kind === "monster" ? (
        <BattleCutscene
          kind={scene.outcome === "lose" ? "defeat" : "victory"}
          monster={{ name: monsterForSubject(scene.subject).name, emoji: "" }}
          illustrated={monsterForSubject(scene.subject)}
          loadout={loadout}
          outcome={monsterSceneOutcome(scene.outcome)}
          line={monsterSceneOutcome(scene.outcome).message}
          settings={settings}
          audio={content.audioById}
          units={content.units}
          unitBattle={previewUnitBattleSpec({
            units: content.units,
            subject: scene.subject,
            loadout,
            outcome: scene.outcome === "lose" ? "lose" : "win",
            ending: scene.ending,
          })}
          onDone={onBack}
        />
      ) : null}
      {scene.kind === "boss-taunt" ? (
        <BossGateScreen
          content={content}
          profile={profile}
          settings={settings}
          quarter={scene.quarter}
          realm={scene.realm}
          preview
          tauntOnly
          onChange={() => undefined}
          onStart={() => undefined}
          onArmory={() => undefined}
          onBack={onBack}
        />
      ) : null}
      {scene.kind === "boss-battle" || scene.kind === "boss-victory" ? (
        <BossVictory
          boss={bossFor(scene.realm, scene.quarter)}
          passed={scene.kind === "boss-victory" || scene.outcome === "win"}
          loadout={loadout}
          settings={settings}
          preview
          allowVideo={scene.kind === "boss-victory"}
          startAt={scene.kind === "boss-victory" && !bossFor(scene.realm, scene.quarter).videoUrl ? "summary" : "battle"}
          onDone={onBack}
        />
      ) : null}
    </div>
  );
}
