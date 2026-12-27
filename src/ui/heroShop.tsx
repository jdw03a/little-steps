import { useEffect, useState } from "react";
import { speakParts } from "../audio/player";
import { playSfx, unlockSfx } from "../audio/sfx";
import { COMBOS, WEAPONS, battleArtUrl, battleLoadout, heroPoseFile, monsterForSubject, weaponOwned } from "../battle/catalog";
import { mapBattleOutcome } from "../battle/outcome";
import type { Content } from "../content/types";
import { buyGear, equipItem, gearOwnedCount, unitGear } from "../engine/quest";
import type { Profile, Settings } from "../model/types";
import { BattleStage } from "./battleStage";

export function HeroShop({
  content,
  profile,
  settings,
  onChange,
  onBack,
  onToggleSound,
}: {
  content: Content;
  profile: Profile;
  settings: Settings;
  onChange: (profile: Profile) => void;
  onBack: () => void;
  onToggleSound?: () => void;
}) {
  const pack = content.quest;
  const quest = profile.quest;
  const [tab, setTab] = useState<"weapons" | "gear" | "combos">("weapons");
  const [previewRun, setPreviewRun] = useState(0);
  const loadout = battleLoadout(quest);
  const openUnit = content.units
    .filter((unit) => unit.subject)
    .sort((a, b) => a.order - b.order)
    .find((unit) => !profile.units[unit.id]?.passed) ?? content.units[0];
  const required = openUnit ? unitGear(openUnit, pack) : [];
  const cost = content.rules.quest?.gearCost ?? 100;

  useEffect(() => {
    if (!settings.sound) return;
    const line = profile.quest.heardOpening ? pack.lines.shop : `${pack.lines.opening} ${pack.lines.shop}`;
    void speakParts([{ text: line }], content.audioById, 1);
    if (!profile.quest.heardOpening) onChange({ ...profile, quest: { ...quest, heardOpening: true } });
    // Speak the shop line when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function buyAndMaybeEquip(id: string, price: number, kind?: "weapon" | "pet" | "cloak" | "helmet") {
    if (quest.gold < price || quest.owned.includes(id)) return;
    let next = buyGear(profile, id, price);
    if (kind) next = equipItem(next, id, kind);
    playSfx("coin", settings.sound);
    onChange(next);
  }

  function equipOwned(id: string, kind: "weapon" | "pet" | "cloak" | "helmet") {
    playSfx("pop", settings.sound);
    onChange(equipItem(profile, id, kind));
  }

  return (
    <div className="armory-screen" data-testid="hero-shop">
      <header className="armory-top">
        <button type="button" className="secondary" data-testid="armory-back" onClick={onBack}>World Map</button>
        <h1>HERO ARMORY</h1>
        <div className="armory-gold-wrap">
          {onToggleSound ? (
            <button type="button" className="secondary mute-toggle" data-testid="mute-toggle" onClick={onToggleSound}>
              {settings.sound ? "Sound on" : "Sound off"}
            </button>
          ) : null}
          <span className="armory-gold" data-testid="gold-total">{quest.gold} Gold</span>
        </div>
      </header>
      <div className="armory-layout">
        <section className="armory-preview" data-testid="hero-preview">
          <p className="preview-label">Hero Preview</p>
          <div className="preview-stage">
            {previewRun > 0 ? (
              <BattleStage
                monster={monsterForSubject("Math")}
                loadout={loadout}
                outcome={mapBattleOutcome(true, false)}
                sound={settings.sound}
                preview
                runId={previewRun}
                onFinished={() => setPreviewRun(0)}
              />
            ) : (
              <>
                <img className="preview-hero" src={battleArtUrl(heroPoseFile(loadout.style, "idle"))} alt="Hero" />
                {loadout.fox ? <img className="preview-fox" src={battleArtUrl("fox-idle.png")} alt="Fox companion" /> : null}
              </>
            )}
          </div>
          <button
            type="button"
            className="primary test-combo"
            data-testid="test-combo"
            onClick={() => {
              unlockSfx();
              playSfx("pop", settings.sound);
              setPreviewRun((value) => value + 1);
            }}
          >
            Test Combo
          </button>
        </section>
        <section className="armory-shop">
          <div className="armory-tabs" role="tablist">
            <button type="button" role="tab" className={tab === "weapons" ? "on" : ""} data-testid="tab-weapons" onClick={() => setTab("weapons")}>Weapons</button>
            <button type="button" role="tab" className={tab === "gear" ? "on" : ""} data-testid="tab-gear" onClick={() => setTab("gear")}>Gear & Pets</button>
            <button type="button" role="tab" className={tab === "combos" ? "on" : ""} data-testid="tab-combos" onClick={() => setTab("combos")}>Combos</button>
          </div>
          {tab === "weapons" ? (
            <div className="armory-grid">
              {WEAPONS.map((weapon) => {
                const owned = weaponOwned(quest, weapon.id);
                const equipped = loadout.weaponId === weapon.id || (weapon.id === "oak-sword" && loadout.weaponId === "oak-sword");
                return (
                  <article key={weapon.id} className="armory-card">
                    <img src={battleArtUrl(heroPoseFile(weapon.style, "idle"))} alt="" />
                    <div>
                      <strong>{weapon.name}</strong>
                      <span>{weapon.styleLabel}</span>
                      {equipped ? (
                        <button type="button" className="equipped-btn" disabled>Equipped</button>
                      ) : owned ? (
                        <button type="button" className="equip-btn" onClick={() => equipOwned(weapon.id, "weapon")}>Equip</button>
                      ) : (
                        <button type="button" className="buy-btn" disabled={quest.gold < weapon.cost} onClick={() => buyAndMaybeEquip(weapon.id, weapon.cost, "weapon")}>
                          {weapon.cost} Gold
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : null}
          {tab === "gear" ? (
            <div className="armory-grid">
              {[
                { id: "pet-fox", name: "Fox Companion", label: "Fox Pounce", kind: "pet" as const, cost: 80, art: "fox-idle.png" },
                { id: "cloak-star", name: "Star Cloak", label: "Star Shield", kind: "cloak" as const, cost: 70, art: "hero-sword-idle.png" },
                { id: "helm-gold", name: "Gold Helm", label: "Brave Helm", kind: "helmet" as const, cost: 60, art: "hero-sword-victory.png" },
              ].map((item) => {
                const owned = quest.owned.includes(item.id);
                const equipped = quest.equipped[item.kind] === item.id;
                return (
                  <article key={item.id} className="armory-card">
                    <img src={battleArtUrl(item.art)} alt="" />
                    <div>
                      <strong>{item.name}</strong>
                      <span>{item.label}</span>
                      {equipped ? (
                        <button type="button" className="equipped-btn" disabled>Equipped</button>
                      ) : owned ? (
                        <button type="button" className="equip-btn" onClick={() => equipOwned(item.id, item.kind)}>Equip</button>
                      ) : (
                        <button type="button" className="buy-btn" disabled={quest.gold < item.cost} onClick={() => buyAndMaybeEquip(item.id, item.cost, item.kind)}>
                          {item.cost} Gold
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : null}
          {tab === "combos" ? (
            <div className="armory-grid">
              {COMBOS.map((combo) => {
                const owned = quest.owned.includes(combo.id);
                const active = combo.id === "pet-fox" ? loadout.fox : loadout.cloak;
                return (
                  <article key={combo.id} className="armory-card">
                    <img src={battleArtUrl(combo.id === "pet-fox" ? "fox-attack.png" : "hero-sword-idle.png")} alt="" />
                    <div>
                      <strong>{combo.name}</strong>
                      <span>{active ? "Active" : owned ? "Ready" : "Locked"}</span>
                      {active ? (
                        <button type="button" className="equipped-btn" disabled>Active</button>
                      ) : owned ? (
                        <button type="button" className="equip-btn" onClick={() => equipOwned(combo.id, combo.kind)}>Equip</button>
                      ) : (
                        <button type="button" className="buy-btn" disabled={quest.gold < combo.cost} onClick={() => buyAndMaybeEquip(combo.id, combo.cost, combo.kind)}>
                          {combo.cost} Gold
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : null}
          <div className="combo-strip" data-testid="battle-combos">
            <strong>Battle Combos</strong>
            {COMBOS.map((combo) => {
              const owned = quest.owned.includes(combo.id);
              const active = combo.id === "pet-fox" ? loadout.fox : loadout.cloak;
              return (
                <button
                  key={combo.id}
                  type="button"
                  className={`combo-chip${active ? " active" : ""}`}
                  disabled={!owned && quest.gold < combo.cost}
                  onClick={() => {
                    if (active) return;
                    if (owned) equipOwned(combo.id, combo.kind);
                    else buyAndMaybeEquip(combo.id, combo.cost, combo.kind);
                  }}
                >
                  {combo.name} {active ? "Active" : owned ? "Equip" : `${combo.cost} Gold`}
                </button>
              );
            })}
          </div>
        </section>
      </div>
      {openUnit ? (
        <section className="unit-gear" data-testid="unit-gear">
          <h2>{openUnit.name} gear {gearOwnedCount(openUnit, quest)}/{openUnit.modules.length}</h2>
          <ul className="shop-list">
            {required.map((piece) => (
              <li key={piece.id}>
                <span>{piece.name}</span>
                {quest.owned.includes(piece.id) ? <em>owned</em> : (
                  <button type="button" className="secondary" disabled={quest.gold < cost} onClick={() => onChange(buyGear(profile, piece.id, cost))}>
                    Buy {cost} Gold
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
