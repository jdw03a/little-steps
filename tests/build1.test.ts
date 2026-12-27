import { describe, expect, it } from "vitest";
import { loadContent } from "../src/content/load";
import { buyGear, equipItem, migrateQuest } from "../src/engine/quest";
import { blankQuest } from "../src/engine/quest";
import { newProfile, migrateProfile } from "../src/model/profile";
import {
  BATTLE_SPRITE_FILES,
  MONSTERS,
  WEAPONS,
  battleArtUrl,
  battleLoadout,
  heroPoseFile,
  monsterForSubject,
  weaponOwned,
  weaponStyle,
} from "../src/battle/catalog";
import { mapBattleOutcome, practiceThreeStar, unitThreeStar } from "../src/battle/outcome";

const content = loadContent();

describe("Build 1 battle and armory", () => {
  it("lists all 21 battle sprites and resolves them under the app base path", () => {
    expect(BATTLE_SPRITE_FILES).toHaveLength(21);
    expect(new Set(BATTLE_SPRITE_FILES).size).toBe(21);
    expect(battleArtUrl("hero-sword-idle.png", "./")).toBe("./art/battle/hero-sword-idle.png");
    expect(battleArtUrl("hero-sword-idle.png", "/little-steps/")).toBe("/little-steps/art/battle/hero-sword-idle.png");
    expect(Object.values(MONSTERS).flatMap((monster) => [monster.idle, monster.attack, monster.hit]).every((file) => BATTLE_SPRITE_FILES.includes(file))).toBe(true);
  });

  it("maps module results to battle wins, 3-star finishers, and encouraging defeats", () => {
    expect(mapBattleOutcome(true, false)).toMatchObject({ result: "win", threeStar: false });
    expect(mapBattleOutcome(true, true)).toMatchObject({ result: "win", threeStar: true });
    expect(mapBattleOutcome(false, true)).toMatchObject({ result: "lose", threeStar: false, message: "Close! Let's train and try again!" });
    expect(practiceThreeStar(10)).toBe(true);
    expect(practiceThreeStar(9)).toBe(false);
    expect(unitThreeStar(1)).toBe(true);
    expect(unitThreeStar(0.8)).toBe(false);
    expect(monsterForSubject("Math").name).toBe("Ember Skeleton Knight");
    expect(monsterForSubject("Reading").arenaTheme).toBe("forest");
    expect(monsterForSubject("Logic").id).toBe("mossy-crag-troll");
  });

  it("keeps weapon and gear styles distinct", () => {
    expect(WEAPONS.map((weapon) => weapon.styleLabel)).toEqual(["Melee Slash", "Ranged Volley", "Magic Burst", "Fire Combo"]);
    expect(weaponStyle("hunter-bow")).toBe("bow");
    expect(weaponStyle("crystal-staff")).toBe("staff");
    expect(weaponStyle("flame-blade")).toBe("flame");
    expect(weaponStyle(undefined)).toBe("sword");
    expect(heroPoseFile("bow", "attack")).toBe("hero-bow-attack.png");
    expect(heroPoseFile("staff", "idle")).toBe("hero-staff-idle.png");
    expect(heroPoseFile("flame", "attack")).toBe("hero-sword-attack.png");
  });

  it("buys and equips armory items without dropping older owned gear or gold", () => {
    let child = newProfile(content, "Sam", "⭐", "2026-12-27", "sam");
    child = {
      ...child,
      quest: {
        ...blankQuest(),
        gold: 240,
        owned: ["pet-fox", "cloak-star", "sword-plus"],
        equipped: { pet: "pet-fox", cloak: "cloak-star", weapon: "sword-plus" },
        migrated: true,
      },
    };
    const restored = migrateProfile(child, content);
    expect(restored.quest.gold).toBe(240);
    expect(restored.quest.owned).toEqual(expect.arrayContaining(["pet-fox", "cloak-star", "sword-plus"]));
    expect(battleLoadout(restored.quest)).toMatchObject({ fox: true, cloak: true, style: "flame" });
    expect(weaponOwned(restored.quest, "flame-blade")).toBe(true);

    const bought = equipItem(buyGear(restored, "hunter-bow", 90), "hunter-bow", "weapon");
    expect(bought.quest.gold).toBe(150);
    expect(bought.quest.owned).toContain("hunter-bow");
    expect(bought.quest.owned).toContain("pet-fox");
    expect(battleLoadout(bought.quest).style).toBe("bow");
    expect(migrateQuest(bought, content).quest.gold).toBe(150);
  });
});
