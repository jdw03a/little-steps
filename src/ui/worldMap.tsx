import { useEffect, useMemo, useRef, useState } from "react";
import type { Content } from "../content/types";
import { moduleMapState, starsFor } from "../engine/path";
import { bossByQuarter, quarterForModule, quarterModulesComplete, quarterOpen, QUARTER_BOSSES } from "../engine/quarters";
import type { Profile, Settings } from "../model/types";
import { battleArtUrl, battleLoadout, heroPoseFile } from "../battle/catalog";

type Subject = "Math" | "Reading" | "Logic";

interface MapNode {
  id: string;
  title: string;
  subject: Subject;
  x: number;
  y: number;
  quarter: number;
}

const WORLD_W = 2800;
const WORLD_H = 1500;
const PATH_Y: Record<Subject, number> = { Reading: 340, Math: 760, Logic: 1160 };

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
  focusSubject?: Subject;
  onBack: () => void;
  onChoose: (moduleId: string) => void;
  onBoss: (quarter: number) => void;
  onShop: () => void;
  onParent: () => void;
}) {
  const nodes = useMemo(() => layoutNodes(content), [content]);
  const [zoom, setZoom] = useState<"path" | "world">("path");
  const [selected, setSelected] = useState<string | null>(null);
  const [heroAt, setHeroAt] = useState(() => activeNodeId(content, profile, nodes));
  const scroller = useRef<HTMLDivElement | null>(null);
  const [fit, setFit] = useState(0.42);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const loadout = battleLoadout(profile.quest);
  const hero = nodes.find((node) => node.id === heroAt) ?? nodes[0];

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
    const node = nodes.find((item) => item.id === heroAt);
    if (!box || !node) return;
    if (zoom === "world") {
      box.scrollTo({ left: 0, top: 0 });
      return;
    }
    box.scrollTo({ left: Math.max(0, node.x - box.clientWidth / 2), top: Math.max(0, node.y - box.clientHeight / 2), behavior: "smooth" });
  }, [heroAt, nodes, zoom]);

  useEffect(() => {
    if (!focusSubject) return;
    const first = nodes.find((node) => node.subject === focusSubject && nodeState(content, profile, node).state !== "locked");
    if (first) setHeroAt(first.id);
    // Focus the chosen realm once when the map opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusSubject]);

  const selectedNode = nodes.find((node) => node.id === selected) ?? null;
  const selectedState = selectedNode ? nodeState(content, profile, selectedNode) : null;
  const stars = selectedNode ? starsFor(profile.modules[selectedNode.id]?.best_score ?? 0, content.rules) : 0;

  return (
    <div className="world-map" data-testid="world-map">
      <header className="world-hud">
        <button type="button" className="secondary" onClick={onBack}>Home</button>
        <button type="button" className="secondary" data-testid="zoom-toggle" onClick={() => setZoom((value) => (value === "path" ? "world" : "path"))}>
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
          {nodes.map((node) => {
            const state = nodeState(content, profile, node);
            return (
              <button
                key={node.id}
                type="button"
                className={`world-node node-${state.state}`}
                data-testid={`world-node-${state.state}`}
                data-module={node.id}
                style={{ left: node.x, top: node.y }}
                aria-label={node.title}
                onClick={() => {
                  setSelected(node.id);
                  if (state.state !== "locked") setHeroAt(node.id);
                }}
              >
                {state.state === "locked" ? "🔒" : state.state === "completed" ? "★" : ""}
              </button>
            );
          })}
          {QUARTER_BOSSES.map((boss) => {
            const open = quarterOpen(profile, content.units, boss.quarter);
            const done = profile.quest?.quarterBosses?.[boss.id]?.defeated;
            return (
              <button
                key={boss.id}
                type="button"
                className={`boss-landmark${done ? " done" : ""}${open ? "" : " locked"}`}
                data-testid={`boss-landmark-${boss.quarter}`}
                style={{ left: boss.quarter * 680 - 80, top: 700 }}
                onClick={() => onBoss(boss.quarter)}
              >
                <span>{done ? "👑" : "🏰"}</span>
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
              style={{ left: hero.x - 42, top: hero.y - 92 }}
            />
          ) : null}
          {selectedNode && selectedState ? (
            <div className="node-card" data-testid="node-card" style={{ left: Math.min(selectedNode.x + 36, WORLD_W - 280), top: Math.max(24, selectedNode.y - 150) }}>
              <strong>{selectedNode.title}</strong>
              <span data-testid="node-card-stars">{"★".repeat(stars)}{"☆".repeat(3 - stars)}</span>
              <span>+{content.rules.quest?.firstPassGold ?? 100} Gold</span>
              {selectedState.state === "locked" ? (
                <em>Locked</em>
              ) : (
                <button type="button" className="primary" data-testid="node-play" onClick={() => onChoose(selectedNode.id)}>Play</button>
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

function layoutNodes(content: Content): MapNode[] {
  const nodes: MapNode[] = [];
  for (const subject of ["Reading", "Math", "Logic"] as Subject[]) {
    const modules = content.units
      .filter((unit) => unit.subject === subject)
      .sort((a, b) => a.order - b.order)
      .flatMap((unit) => unit.modules);
    modules.forEach((id) => {
      const quarter = quarterForModule(content.units, id);
      const inQuarter = modules.filter((moduleId) => quarterForModule(content.units, moduleId) === quarter);
      const slot = inQuarter.indexOf(id);
      const span = Math.max(1, inQuarter.length - 1);
      const x = (quarter - 1) * 680 + 70 + (slot / span) * 500;
      const wave = Math.sin((slot / Math.max(1, span)) * Math.PI) * 70;
      nodes.push({
        id,
        title: content.moduleById[id]?.name ?? id,
        subject,
        x,
        y: PATH_Y[subject] + (subject === "Math" ? wave : subject === "Reading" ? -wave : wave * 0.6),
        quarter,
      });
    });
  }
  return nodes;
}

function nodeState(content: Content, profile: Profile, node: MapNode) {
  if (!quarterOpen(profile, content.units, node.quarter)) return { state: "locked" as const };
  const unit = content.units.find((item) => item.modules.includes(node.id));
  if (!unit) return { state: "locked" as const };
  return moduleMapState(content.units, unit, node.id, profile.modules, profile.units);
}

function activeNodeId(content: Content, profile: Profile, nodes: MapNode[]): string {
  const open = nodes.find((node) => nodeState(content, profile, node).state === "available");
  return open?.id ?? nodes[0]?.id ?? "";
}

function WorldArt() {
  return (
    <svg className="world-art" viewBox={`0 0 ${WORLD_W} ${WORLD_H}`} aria-hidden="true">
      <rect width={WORLD_W} height={WORLD_H} fill="#1d6f9a" />
      <ellipse cx="1400" cy="760" rx="1280" ry="640" fill="#3f8f4a" />
      <path d="M80 340 C 400 180, 900 220, 1400 340 S 2300 520, 2720 300" fill="none" stroke="#1f7a62" strokeWidth="86" />
      <path d="M80 760 C 420 640, 980 900, 1500 760 S 2300 620, 2720 780" fill="none" stroke="#d9852b" strokeWidth="92" />
      <path d="M80 1160 C 460 1280, 980 1040, 1500 1160 S 2280 1320, 2720 1120" fill="none" stroke="#5b4b8a" strokeWidth="86" />
      <path d="M80 340 C 400 180, 900 220, 1400 340 S 2300 520, 2720 300" fill="none" stroke="#f4e2b8" strokeWidth="18" />
      <path d="M80 760 C 420 640, 980 900, 1500 760 S 2300 620, 2720 780" fill="none" stroke="#f6d7a1" strokeWidth="18" />
      <path d="M80 1160 C 460 1280, 980 1040, 1500 1160 S 2280 1320, 2720 1120" fill="none" stroke="#efe6ff" strokeWidth="18" />
      <text x="180" y="250" fill="#e7fff6" fontSize="42" fontWeight="800">Story Woods</text>
      <text x="180" y="700" fill="#fff4d6" fontSize="42" fontWeight="800">Number Wilds</text>
      <text x="180" y="1100" fill="#f3e9ff" fontSize="42" fontWeight="800">Puzzle Peaks</text>
    </svg>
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
