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
        <button type="button" className="secondary" onClick={onBack}>Home</button>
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
    <svg className="world-art" viewBox={`0 0 ${WORLD_W} ${WORLD_H}`} aria-hidden="true">
      <defs>
        <pattern id="ocean-waves" width="80" height="40" patternUnits="userSpaceOnUse">
          <path d="M0 22 Q 20 10 40 22 T 80 22" fill="none" stroke="#7ec8e3" strokeWidth="3" opacity="0.45" />
        </pattern>
      </defs>
      <rect width={WORLD_W} height={WORLD_H} fill="#1a6f98" />
      <rect width={WORLD_W} height={WORLD_H} fill="url(#ocean-waves)" />
      <path
        d="M180 220 C 420 80, 760 120, 1040 210 C 1380 90, 1760 140, 2080 230 C 2460 110, 2920 160, 3220 280 C 3360 520, 3320 860, 3240 1120 C 3340 1380, 3180 1680, 2860 1760 C 2460 1860, 1980 1780, 1620 1700 C 1240 1820, 820 1760, 480 1640 C 180 1540, 70 1180, 90 860 C 40 560, 60 340, 180 220 Z"
        fill="#e7c98a"
      />
      <path
        d="M230 270 C 460 150, 780 180, 1060 260 C 1400 150, 1760 200, 2060 280 C 2420 170, 2860 220, 3140 330 C 3260 540, 3220 860, 3160 1100 C 3240 1340, 3080 1600, 2800 1680 C 2420 1760, 1980 1700, 1640 1620 C 1260 1720, 860 1680, 540 1560 C 280 1460, 160 1140, 180 860 C 140 580, 150 380, 230 270 Z"
        fill="#3f8f4a"
      />
      <path d="M260 300 C 700 180, 1200 220, 1700 300 C 2200 200, 2700 260, 3100 360 L 3000 620 C 2400 520, 1800 560, 1200 500 C 700 460, 360 520, 250 560 Z" fill="#2f7d57" />
      <path d="M240 780 C 800 680, 1400 820, 2000 760 C 2500 700, 2900 780, 3120 860 L 3080 1120 C 2500 1040, 1900 1120, 1300 1080 C 800 1040, 360 1100, 230 1040 Z" fill="#d9842b" />
      <path d="M250 1280 C 780 1200, 1400 1340, 1980 1280 C 2500 1220, 2920 1300, 3120 1380 L 3040 1640 C 2500 1580, 1900 1660, 1320 1600 C 820 1560, 360 1620, 240 1540 Z" fill="#5c4d86" />
      {realmPath("Reading").length ? <Road subject="Reading" color="#1f7a62" rail="#f4e2b8" /> : null}
      <Road subject="Math" color="#c46a1b" rail="#f6d7a1" />
      <Road subject="Logic" color="#4c3d78" rail="#efe6ff" />
      <Pine x={420} y={300} />
      <Pine x={980} y={250} />
      <Pine x={1500} y={280} />
      <Pine x={2060} y={250} />
      <Lantern x={640} y={430} />
      <Lantern x={1280} y={470} />
      <Lantern x={1900} y={430} />
      <Hill x={520} y={860} />
      <Hill x={1200} y={900} />
      <Volcano x={1760} y={820} />
      <Hill x={2500} y={900} />
      <Peak x={560} y={1460} />
      <Peak x={1180} y={1500} />
      <Peak x={1880} y={1460} />
      <Rune x={860} y={1500} />
      <Rune x={1500} y={1540} />
      <Rune x={2140} y={1490} />
    </svg>
  );
}

function Road({ subject, color, rail }: { subject: Realm; color: string; rail: string }) {
  const d = pathD(realmPath(subject));
  return (
    <>
      <path d={d} fill="none" stroke={color} strokeWidth="78" strokeLinecap="round" />
      <path d={d} fill="none" stroke={rail} strokeWidth="22" strokeLinecap="round" />
    </>
  );
}

function Pine({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-6" y="18" width="12" height="22" fill="#6b4226" />
      <path d="M0 -28 L 28 18 L -28 18 Z" fill="#1f6b3a" stroke="#243044" strokeWidth="3" />
      <path d="M0 -8 L 22 28 L -22 28 Z" fill="#2e8b4a" stroke="#243044" strokeWidth="3" />
    </g>
  );
}

function Lantern({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-3" y="0" width="6" height="28" fill="#5c4030" />
      <circle cx="0" cy="-6" r="12" fill="#ffe08a" stroke="#243044" strokeWidth="3" />
    </g>
  );
}

function Hill({ x, y }: { x: number; y: number }) {
  return <path d={`M${x - 70} ${y + 30} Q ${x} ${y - 40} ${x + 70} ${y + 30} Z`} fill="#f0b429" stroke="#243044" strokeWidth="3" />;
}

function Volcano({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <path d={`M${x - 80} ${y + 40} L ${x} ${y - 50} L ${x + 80} ${y + 40} Z`} fill="#8a3b12" stroke="#243044" strokeWidth="3" />
      <path d={`M${x - 16} ${y - 28} L ${x} ${y - 50} L ${x + 16} ${y - 28} Z`} fill="#ff6a2a" />
    </g>
  );
}

function Peak({ x, y }: { x: number; y: number }) {
  return <path d={`M${x - 70} ${y + 36} L ${x} ${y - 54} L ${x + 70} ${y + 36} Z`} fill="#7d6bb0" stroke="#243044" strokeWidth="3" />;
}

function Rune({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} fill="none" stroke="#efe6ff" strokeWidth="4">
      <path d="M-16 16 L 0 -18 L 16 16" />
      <path d="M-10 4 H 10" />
    </g>
  );
}

export function quarterReadyMessage(content: Content, profile: Profile, quarter: number): string | null {
  if (!quarterOpen(profile, content.units, quarter)) return "Beat the earlier quarter boss first.";
  if (!quarterModulesComplete(profile, content.units, quarter)) return "Finish this quarter's games first.";
  return null;
}

export function quarterBossTitle(quarter: number): string {
  return bossByQuarter(quarter).dungeonName;
}
