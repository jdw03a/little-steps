import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Content } from "../content/types";
import { starsFor, unitOpen } from "../engine/path";
import { bossFor, missingBossGear, quarterModulesComplete, quarterOpen, realmBosses, type Realm as QuarterRealm } from "../engine/quarters";
import type { Profile, Settings } from "../model/types";
import { battleArtUrl, battleLoadout, heroPoseFile } from "../battle/catalog";
import {
  REALM_LABELS,
  WORLD_H,
  WORLD_W,
  bossNormPoints,
  bossPoints,
  layoutUnitNodes,
  nextPlayableModule,
  realmArtUrl,
  standAlongPath,
  unitNodeState,
  walkRoute,
  type Point,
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
  onChoose: (unitId: string) => void;
  onBoss: (quarter: number) => void;
  onShop: () => void;
  onParent: () => void;
}) {
  const realm = focusSubject ?? "Math";
  const nodes = useMemo(() => layoutUnitNodes(content, realm), [content, realm]);
  const [zoom, setZoom] = useState<"path" | "world">("path");
  const [selected, setSelected] = useState<string | null>(null);
  const [hover, setHover] = useState<{ text: string; x: number; y: number } | null>(null);
  const [heroAt, setHeroAt] = useState(() => activeUnitId(content, profile, nodes, realm));
  const scroller = useRef<HTMLDivElement | null>(null);
  const [fit, setFit] = useState(0.36);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const loadout = battleLoadout(profile.quest);
  const hero = nodes.find((node) => node.unitId === heroAt) ?? nodes[0];
  const selectedNode = nodes.find((node) => node.unitId === selected) ?? null;
  const [heroPos, setHeroPos] = useState<Point>(() => (hero ? { x: hero.x, y: hero.y } : { x: 0, y: 0 }));
  const heroPosRef = useRef(heroPos);
  heroPosRef.current = heroPos;
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [cardHeight, setCardHeight] = useState(168);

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

  useEffect(() => {
    const target = nodes.find((node) => node.unitId === heroAt);
    if (!target) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const from = heroPosRef.current;
    if (reduce || Math.hypot(target.x - from.x, target.y - from.y) < 1) {
      const next = { x: target.x, y: target.y };
      heroPosRef.current = next;
      setHeroPos(next);
      return;
    }
    const route = walkRoute(realm, from, target);
    const lengths = route.slice(1).map((point, index) => Math.hypot(point.x - route[index]!.x, point.y - route[index]!.y));
    const total = lengths.reduce((sum, length) => sum + length, 0);
    const duration = Math.min(1800, Math.max(480, total * 0.85));
    const started = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / duration);
      let remaining = t * total;
      let point = route[route.length - 1]!;
      for (let index = 0; index < lengths.length; index++) {
        const length = lengths[index]!;
        if (remaining > length && index < lengths.length - 1) {
          remaining -= length;
          continue;
        }
        const start = route[index]!;
        const end = route[index + 1]!;
        const local = length === 0 ? 0 : remaining / length;
        point = { x: start.x + (end.x - start.x) * local, y: start.y + (end.y - start.y) * local };
        break;
      }
      heroPosRef.current = point;
      setHeroPos(point);
      if (t < 1) frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [heroAt, nodes, realm]);

  const activeNode = nodes.find((node) => node.unitId === heroAt) ?? null;
  const cardNode = selectedNode ?? activeNode;
  const card = cardNode ? cardModel(content, profile, cardNode) : null;
  const foxBehind = standAlongPath(realm, heroPos, -78);
  const foxStand = Math.hypot(foxBehind.x - heroPos.x, foxBehind.y - heroPos.y) < 36 ? standAlongPath(realm, heroPos, 78) : foxBehind;
  const cardPos = cardNode ? placeCard(cardNode, cardHeight) : null;

  useLayoutEffect(() => {
    const next = cardRef.current?.offsetHeight ?? 0;
    if (next > 0 && next !== cardHeight) setCardHeight(next);
  }, [card?.locked, card?.moduleTitle, card?.unitTitle, cardHeight, cardNode?.unitId, cardPos?.flipped]);
  const bosses = bossNormPoints(realm);
  const bossPixels = bossPoints(realm);

  return (
    <div className="world-map" data-testid="world-map">
      <header className="world-hud">
        <button type="button" className="secondary" data-testid="world-hub-back" onClick={onBack}>← World Map</button>
        <strong className="realm-title">{REALM_LABELS.find((label) => label.subject === realm)?.text}</strong>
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
        onWheel={(event) => {
          const box = scroller.current;
          if (!box) return;
          box.scrollLeft += event.deltaX || event.deltaY;
          box.scrollTop += event.deltaY;
        }}
      >
        <div className="world-scale" style={{ width: zoom === "world" ? WORLD_W * fit : WORLD_W, height: zoom === "world" ? WORLD_H * fit : WORLD_H }}>
          <div className="world-canvas" style={{ width: WORLD_W, height: WORLD_H, transform: zoom === "world" ? `scale(${fit})` : undefined }}>
            <WorldArt realm={realm} />
            {nodes.map((node) => {
              const state = stateOf(content, profile, node);
              const current = node.unitId === heroAt;
              return (
                <button
                  key={node.unitId}
                  type="button"
                  className={`world-node node-${state}${current ? " node-current" : ""}`}
                  data-testid={`world-node-${state}`}
                  data-unit={node.unitId}
                  style={{ left: `${node.nx * 100}%`, top: `${node.ny * 100}%` }}
                  aria-label={node.title}
                  title={node.title}
                  onMouseEnter={() => setHover({ text: node.title, x: node.x, y: node.y })}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover({ text: node.title, x: node.x, y: node.y })}
                  onBlur={() => setHover(null)}
                  onClick={() => {
                    setSelected(node.unitId);
                    if (state !== "locked") setHeroAt(node.unitId);
                  }}
                >
                  {state === "locked" ? "" : state === "completed" ? "★" : ""}
                </button>
              );
            })}
            {realmBosses(realm).map((boss, index) => {
              const open = quarterOpen(profile, content.units, boss.quarter, realm);
              const done = profile.quest?.quarterBosses?.[boss.id]?.defeated;
              const point = bosses[index]!;
              const pixel = bossPixels[index]!;
              const missing = missingBossGear(profile.quest, boss);
              const gate = done ? "defeated" : !open || missing.length ? "locked" : "ready";
              const tip = `${boss.bossName} · ${gate}`;
              return (
                <button
                  key={boss.id}
                  type="button"
                  className={`boss-landmark${done ? " done" : ""}${open ? "" : " locked"}`}
                  data-testid={`boss-landmark-${boss.quarter}`}
                  style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}
                  title={tip}
                  aria-label={tip}
                  onMouseEnter={() => setHover({ text: tip, x: pixel.x, y: pixel.y })}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover({ text: tip, x: pixel.x, y: pixel.y })}
                  onBlur={() => setHover(null)}
                  onClick={() => onBoss(boss.quarter)}
                >
                  <span className="boss-castle" aria-hidden="true">{done ? "👑" : "🏰"}</span>
                </button>
              );
            })}
            {hero ? (
              <>
                <img
                  className="world-hero"
                  data-testid="world-hero"
                  src={battleArtUrl(heroPoseFile(loadout.style, "idle"))}
                  alt=""
                  style={{ left: `${(heroPos.x / WORLD_W) * 100}%`, top: `${(heroPos.y / WORLD_H) * 100}%` }}
                />
                {loadout.fox ? (
                  <img className="world-fox" data-testid="world-fox" src={battleArtUrl("fox-idle.png")} alt="" style={{ left: `${(foxStand.x / WORLD_W) * 100}%`, top: `${(foxStand.y / WORLD_H) * 100}%` }} />
                ) : null}
              </>
            ) : null}
            {hover ? <div className="node-tip" data-testid="node-tip" style={{ left: hover.x, top: hover.y - 78 }}>{hover.text}</div> : null}
            {cardNode && card && cardPos ? (
              <div
                ref={cardRef}
                className={`node-card play-callout${cardPos.flipped ? " flipped" : ""}`}
                data-testid="node-card"
                style={{ left: cardPos.x, top: cardPos.y, "--pointer-x": `${cardPos.pointerX}px` } as CSSProperties}
              >
                <strong>{card.unitTitle}</strong>
                <span data-testid="node-card-module">{card.moduleTitle}</span>
                {card.locked ? (
                  <em>Locked</em>
                ) : (
                  <button type="button" className="primary" data-testid="node-play" onClick={() => onChoose(cardNode.unitId)}>PLAY!</button>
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
  return unitNodeState(unit, quarterOpen(profile, content.units, node.quarter, node.subject), unitOpen(content.units, unit, profile.units), profile.units[unit.id]?.passed === true);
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

function placeCard(node: UnitNode, height: number) {
  const width = 250;
  const pointer = 16;
  const heroH = 92;
  const flipped = node.y - heroH < height + pointer + 28;
  const x = Math.max(16, Math.min(WORLD_W - width - 16, node.x - width / 2));
  const y = flipped
    ? Math.min(WORLD_H - height - 16, node.y + 34)
    : Math.max(16, node.y - heroH - pointer - height);
  const pointerX = Math.max(18, Math.min(width - 18, node.x - x));
  return { x, y, flipped, pointerX };
}

function WorldArt({ realm }: { realm: Realm }) {
  return <img className="world-bg" src={realmArtUrl(realm)} alt="" />;
}

export function quarterReadyMessage(content: Content, profile: Profile, quarter: number, realm: QuarterRealm = "Math"): string | null {
  if (!quarterOpen(profile, content.units, quarter, realm)) return "Beat the earlier quarter boss first.";
  if (!quarterModulesComplete(profile, content.units, quarter, realm)) return "Finish this quarter's games first.";
  return null;
}

export function quarterBossTitle(quarter: number, realm: QuarterRealm = "Math"): string {
  return bossFor(realm, quarter).dungeonName;
}
