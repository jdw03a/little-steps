import { useEffect, useMemo, useRef, useState } from "react";
import type { Content } from "../content/types";
import { starsFor, unitOpen } from "../engine/path";
import { bossByQuarter, quarterModulesComplete, quarterOpen, QUARTER_BOSSES } from "../engine/quarters";
import type { Profile, Settings } from "../model/types";
import { battleArtUrl, battleLoadout, heroPoseFile } from "../battle/catalog";
import {
  BOSS_POINTS,
  REALM_LABELS,
  WORLD_H,
  WORLD_W,
  layoutUnitNodes,
  mapArtUrl,
  nextPlayableModule,
  pathD,
  realmPath,
  unitNodeState,
  type Realm,
  type UnitNode,
} from "./worldLayout";

export function WorldMapScreen({
  content,
  profile,
  settings,
  focusSubject,
  onBack,
  onChoose,
  onBoss,
  onShop,
  onParent,
}: {
  content: Content;
  profile: Profile;
  settings: Settings;
  focusSubject?: Realm;
  onBack: () => void;
  onChoose: (moduleId: string) => void;
  onBoss: (quarter: number) => void;
  onShop: () => void;
  onParent: () => void;
}) {
  const nodes = useMemo(() => layoutUnitNodes(content), [content]);
  const [zoom, setZoom] = useState<"path" | "world">("path");
  const [selected, setSelected] = useState<string | null>(null);
  const [heroAt, setHeroAt] = useState(() => activeUnitId(content, profile, nodes, focusSubject));
  const scroller = useRef<HTMLDivElement | null>(null);
  const [fit, setFit] = useState(0.36);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const loadout = battleLoadout(profile.quest);
  const hero = nodes.find((node) => node.unitId === heroAt) ?? nodes[0];
  const selectedNode = nodes.find((node) => node.unitId === selected) ?? null;

  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const measure = () => setFit(Math.min(box.clientWidth / WORLD_W, box.clientHeight / WORLD_H));
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  useEffect(() => {
    const box = scroller.current;
    const node = nodes.find((item) => item.unitId === heroAt);
    if (!box || !node) return;
    if (zoom === "world") {
      box.scrollTo({ left: 0, top: 0 });
      return;
    }
    box.scrollTo({ left: Math.max(0, node.x - box.clientWidth / 2), top: Math.max(0, node.y - box.clientHeight / 2), behavior: "smooth" });
  }, [heroAt, nodes, zoom]);

  const card = selectedNode ? cardModel(content, profile, selectedNode) : null;
  const cardPos = selectedNode && hero ? placeCard(selectedNode, hero) : null;

  return (
    <div className="world-map" data-testid="world-map">
      <header className="world-hud">
        <button type="button" className="secondary" data-testid="world-hub-back" onClick={onBack}>World Hub</button>
        <button type="button" className="secondary" data-testid="zoom-toggle" onClick={() => { setSelected(null); setZoom((value) => (value === "path" ? "world" : "path")); }}>
          {zoom === "path" ? "Whole World" : "Path View"}
        </button>
        <button type="button" className="secondary" data-testid="world-armory" onClick={onShop}>
          Hero Armory · {profile.quest?.gold ?? 0} Gold
        </button>
        <button type="button" className="secondary" data-testid="world-parent" onClick={onParent}>Parent</button>
      </header>
      <div
        className={`world-scroll zoom-${zoom}`}
        data-testid="world-scroll"
        ref={scroller}
        onPointerDown={(event) => {
          const box = scroller.current;
          if (!box) return;
          drag.current = { x: event.clientX, y: event.clientY, left: box.scrollLeft, top: box.scrollTop };
        }}
        onPointerMove={(event) => {
          const box = scroller.current;
          if (!box || !drag.current) return;
          box.scrollLeft = drag.current.left - (event.clientX - drag.current.x);
          box.scrollTop = drag.current.top - (event.clientY - drag.current.y);
        }}
        onPointerUp={() => { drag.current = null; }}
        onPointerLeave={() => { drag.current = null; }}
      >
        <div className="world-scale" style={{ width: zoom === "world" ? WORLD_W * fit : WORLD_W, height: zoom === "world" ? WORLD_H * fit : WORLD_H }}>
          <div className="world-canvas" style={{ width: WORLD_W, height: WORLD_H, transform: zoom === "world" ? `scale(${fit})` : undefined }}>
            <WorldArt />
            {REALM_LABELS.map((label) => (
              <div key={label.subject} className={`realm-banner realm-${label.subject.toLowerCase()}`} style={{ left: label.x, top: label.y }}>
                {label.text}
              </div>
            ))}
            {nodes.map((node) => {
              const state = stateOf(content, profile, node);
              return (
                <button
                  key={node.unitId}
                  type="button"
                  className={`world-node node-${state}`}
                  data-testid={`world-node-${state}`}
                  data-unit={node.unitId}
                  style={{ left: node.x, top: node.y }}
                  aria-label={node.title}
                  onClick={() => {
                    setSelected(node.unitId);
                    if (state !== "locked") setHeroAt(node.unitId);
                  }}
                >
                  {state === "locked" ? "🔒" : state === "completed" ? "★" : ""}
                </button>
              );
            })}
            {QUARTER_BOSSES.map((boss, index) => {
              const open = quarterOpen(profile, content.units, boss.quarter);
              const done = profile.quest?.quarterBosses?.[boss.id]?.defeated;
              const point = BOSS_POINTS[index]!;
              return (
                <button
                  key={boss.id}
                  type="button"
                  className={`boss-landmark${done ? " done" : ""}${open ? "" : " locked"}`}
                  data-testid={`boss-landmark-${boss.quarter}`}
                  style={{ left: point.x, top: point.y }}
                  onClick={() => onBoss(boss.quarter)}
                >
                  <span className="boss-castle" aria-hidden="true">{done ? "👑" : "🏰"}</span>
                  <strong>{boss.dungeonName}</strong>
                </button>
              );
            })}
            {hero ? (
              <img
                className="world-hero"
                data-testid="world-hero"
                src={battleArtUrl(heroPoseFile(loadout.style, "idle"))}
                alt=""
                style={{ left: hero.x - 36, top: hero.y - 108 }}
              />
            ) : null}
            {selectedNode && card && cardPos ? (
              <div className="node-card" data-testid="node-card" style={{ left: cardPos.x, top: cardPos.y }}>
                <strong>{card.unitTitle}</strong>
                <span data-testid="node-card-module">{card.moduleTitle}</span>
                <span data-testid="node-card-stars">{"★".repeat(card.stars)}{"☆".repeat(3 - card.stars)}</span>
                <span>+{card.gold} Gold</span>
                {card.locked ? (
                  <em>Locked</em>
                ) : (
                  <button type="button" className="primary" data-testid="node-play" onClick={() => onChoose(card.moduleId)}>Play</button>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>
      <p className="sr-only">{settings.sound ? "World map" : "World map"}</p>
    </div>
  );
}

function stateOf(content: Content, profile: Profile, node: UnitNode) {
  const unit = content.units.find((item) => item.id === node.unitId)!;
  return unitNodeState(unit, quarterOpen(profile, content.units, node.quarter), unitOpen(content.units, unit, profile.units), profile.modules);
}

function activeUnitId(content: Content, profile: Profile, nodes: UnitNode[], subject?: Realm): string {
  const pool = subject ? nodes.filter((node) => node.subject === subject) : nodes;
  return pool.find((node) => stateOf(content, profile, node) === "available")?.unitId ?? pool[0]?.unitId ?? nodes[0]?.unitId ?? "";
}

function cardModel(content: Content, profile: Profile, node: UnitNode) {
  const unit = content.units.find((item) => item.id === node.unitId)!;
  const moduleId = nextPlayableModule(unit, profile.modules);
  const module = content.moduleById[moduleId];
  const stars = starsFor(profile.modules[moduleId]?.best_score ?? 0, content.rules);
  return {
    unitTitle: unit.name,
    moduleTitle: module?.name ?? moduleId,
    moduleId,
    stars,
    gold: content.rules.quest?.firstPassGold ?? 100,
    locked: stateOf(content, profile, node) === "locked",
  };
}

function placeCard(node: UnitNode, hero: UnitNode) {
  const width = 250;
  const height = 176;
  const heroBox = { x: hero.x - 40, y: hero.y - 112, w: 96, h: 112 };
  const candidates = [
    { x: node.x + 52, y: node.y - height - 20 },
    { x: node.x + 52, y: node.y + 44 },
    { x: node.x - width - 52, y: node.y - height - 20 },
    { x: node.x - width - 52, y: node.y + 44 },
  ];
  const clear = (box: { x: number; y: number }) => {
    const x = Math.max(16, Math.min(WORLD_W - width - 16, box.x));
    const y = Math.max(16, Math.min(WORLD_H - height - 16, box.y));
    const hitsHero = x < heroBox.x + heroBox.w && x + width > heroBox.x && y < heroBox.y + heroBox.h && y + height > heroBox.y;
    const hitsLabel = REALM_LABELS.some((label) => x < label.x + 240 && x + width > label.x && y < label.y + 52 && y + height > label.y);
    return hitsHero || hitsLabel ? null : { x, y };
  };
  for (const candidate of candidates) {
    const placed = clear(candidate);
    if (placed) return placed;
  }
  return { x: Math.max(16, Math.min(WORLD_W - width - 16, node.x + 52)), y: Math.max(16, node.y + 120) };
}

function WorldArt() {
  return (
    <>
      <img className="world-bg" src={mapArtUrl("world-map-bg.jpg")} alt="" />
      <svg className="world-art" viewBox={`0 0 ${WORLD_W} ${WORLD_H}`} aria-hidden="true">
        <Road subject="Reading" color="#d9ffe8" />
        <Road subject="Math" color="#ffe7b0" />
        <Road subject="Logic" color="#efe6ff" />
      </svg>
    </>
  );
}

function Road({ subject, color }: { subject: Realm; color: string }) {
  const d = pathD(realmPath(subject));
  return <path d={d} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray="16 18" opacity="0.72" />;
}

export function quarterReadyMessage(content: Content, profile: Profile, quarter: number): string | null {
  if (!quarterOpen(profile, content.units, quarter)) return "Beat the earlier quarter boss first.";
  if (!quarterModulesComplete(profile, content.units, quarter)) return "Finish this quarter's games first.";
  return null;
}

export function quarterBossTitle(quarter: number): string {
  return bossByQuarter(quarter).dungeonName;
}
