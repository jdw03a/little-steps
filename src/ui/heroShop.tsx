import { useEffect } from "react";
import { speakParts } from "../audio/player";
import type { Content } from "../content/types";
import { buyGear, equipItem, gearOwnedCount, unitGear } from "../engine/quest";
import { heroSprites } from "./battle";
import type { Profile, Settings } from "../model/types";

export function HeroShop({
  content,
  profile,
  settings,
  onChange,
  onBack,
}: {
  content: Content;
  profile: Profile;
  settings: Settings;
  onChange: (profile: Profile) => void;
  onBack: () => void;
}) {
  const pack = content.quest;
  const quest = profile.quest;
  const openUnit = content.units
    .filter((unit) => unit.subject)
    .sort((a, b) => a.order - b.order)
    .find((unit) => !profile.units[unit.id]?.passed) ?? content.units[0];
  const required = openUnit ? unitGear(openUnit, pack) : [];
  const cost = content.rules.quest?.gearCost ?? 100;
  const emojiFor = (id: string) => pack.optional.find((item) => item.id === id)?.emoji ?? (id.startsWith("gear:") ? "🛡️" : undefined);
  const hero = heroSprites(pack, quest.equipped, emojiFor);
  useEffect(() => {
    if (!settings.sound) return;
    const line = profile.quest.heardOpening ? pack.lines.shop : `${pack.lines.opening} ${pack.lines.shop}`;
    void speakParts([{ text: line }], content.audioById, 1);
    if (!profile.quest.heardOpening) onChange({ ...profile, quest: { ...quest, heardOpening: true } });
    // Speak the shop line when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="screen shop-screen" data-testid="hero-shop">
      <header className="topbar">
        <button type="button" className="texty" onClick={onBack}>Back</button>
        <h1>Hero</h1>
        <span className="star-count" data-testid="gold-total">{quest.gold} gold</span>
      </header>
      <p className="hero-line" data-testid="equipped-hero">{hero.join(" ") || pack.heroEmoji}</p>
      <p className="narrator">{profile.quest.heardOpening ? pack.lines.shop : pack.lines.opening}</p>
      {openUnit ? (
        <section>
          <h2>{openUnit.name} gear {gearOwnedCount(openUnit, quest)}/{openUnit.modules.length}</h2>
          <ul className="shop-list">
            {required.map((piece) => (
              <li key={piece.id}>
                <span>🛡️ {piece.name}</span>
                {quest.owned.includes(piece.id) ? <em>owned</em> : (
                  <button type="button" className="secondary" disabled={quest.gold < cost} onClick={() => onChange(buyGear(profile, piece.id, cost))}>
                    Buy {cost}g
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section>
        <h2>Optional items</h2>
        <ul className="shop-list">
          {pack.optional.map((item) => (
            <li key={item.id}>
              <span>{item.emoji} {item.name}</span>
              {quest.owned.includes(item.id) ? (
                <button type="button" className="secondary" onClick={() => onChange(equipItem(profile, item.id, item.kind))}>
                  {quest.equipped[item.kind] === item.id ? "Wearing" : "Wear"}
                </button>
              ) : (
                <button type="button" className="secondary" disabled={quest.gold < item.cost} onClick={() => onChange(buyGear({ ...profile, quest: { ...profile.quest, owned: profile.quest.owned } }, item.id, item.cost))}>
                  Buy {item.cost}g
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2>Defeated</h2>
        <p>{quest.slain.length === 0 ? "No monsters yet." : `${quest.slain.length} monsters and bosses.`}</p>
      </section>
    </div>
  );
}
