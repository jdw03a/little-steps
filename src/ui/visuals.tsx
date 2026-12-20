import { useEffect, useId, useState } from "react";
import type { Choice } from "../engine/items";
import { Picture } from "./picture";

function shade(hex: string, amount: number): string {
  const raw = hex.replace("#", "");
  const full = raw.length === 3 ? raw.split("").map((part) => part + part).join("") : raw;
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return hex;
  const clamp = (value: number) => Math.min(255, Math.max(0, value));
  const r = clamp((num >> 16) + amount);
  const g = clamp(((num >> 8) & 255) + amount);
  const b = clamp((num & 255) + amount);
  return `#${[r, g, b].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

export function ShapeFig({ name, size = 120, rotation = 0, color = "#3B82F6" }: { name: string; size?: number; rotation?: number; color?: string }) {
  const uid = useId().replace(/:/g, "");
  const common = { fill: color, stroke: "#243044", strokeWidth: 3 };
  const solid = name === "sphere" || name === "cone" || name === "cylinder" || name === "cube" || name === "pyramid";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-hidden="true"
      data-shape={name}
      data-solid={solid ? "true" : "false"}
      style={{ transform: `rotate(${rotation}deg)` }}
    >
      {name === "circle" ? <circle cx="50" cy="50" r="34" {...common} /> : null}
      {name === "square" ? <rect x="18" y="18" width="64" height="64" rx="6" {...common} /> : null}
      {name === "rectangle" ? <rect x="10" y="28" width="80" height="44" rx="6" {...common} /> : null}
      {name === "triangle" ? <polygon points="50,12 88,84 12,84" {...common} /> : null}
      {name === "hexagon" ? <polygon points="50,10 84,30 84,70 50,90 16,70 16,30" {...common} /> : null}
      {name === "sphere" ? (
        <g>
          <defs>
            <radialGradient id={`sphere-${uid}`} cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="35%" stopColor={shade(color, 40)} />
              <stop offset="100%" stopColor={shade(color, -50)} />
            </radialGradient>
          </defs>
          <circle cx="50" cy="52" r="34" fill={`url(#sphere-${uid})`} stroke="#243044" strokeWidth="3" />
          <ellipse cx="38" cy="38" rx="9" ry="6" fill="#ffffff" opacity="0.75" />
        </g>
      ) : null}
      {name === "cone" ? (
        <g>
          <defs>
            <linearGradient id={`cone-${uid}`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={shade(color, 45)} />
              <stop offset="55%" stopColor={color} />
              <stop offset="100%" stopColor={shade(color, -45)} />
            </linearGradient>
          </defs>
          <path d="M50 10 L82 72 Q50 86 18 72 Z" fill={`url(#cone-${uid})`} stroke="#243044" strokeWidth="3" strokeLinejoin="round" />
          <ellipse cx="50" cy="72" rx="32" ry="12" fill={shade(color, -20)} stroke="#243044" strokeWidth="3" />
          <path d="M28 70 Q50 80 72 70" fill="none" stroke={shade(color, 50)} strokeWidth="3" opacity="0.7" />
        </g>
      ) : null}
      {name === "cylinder" ? (
        <g>
          <defs>
            <linearGradient id={`cyl-${uid}`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={shade(color, 40)} />
              <stop offset="50%" stopColor={color} />
              <stop offset="100%" stopColor={shade(color, -40)} />
            </linearGradient>
          </defs>
          <path d="M20 28 v44 a30 12 0 0 0 60 0 V28" fill={`url(#cyl-${uid})`} stroke="#243044" strokeWidth="3" />
          <ellipse cx="50" cy="72" rx="30" ry="12" fill={shade(color, -25)} stroke="#243044" strokeWidth="3" />
          <ellipse cx="50" cy="28" rx="30" ry="12" fill={shade(color, 35)} stroke="#243044" strokeWidth="3" />
        </g>
      ) : null}
      {name === "cube" ? (
        <g stroke="#243044" strokeWidth="3" strokeLinejoin="round">
          <polygon points="28,34 58,18 86,32 56,48" fill={shade(color, 45)} />
          <polygon points="28,34 56,48 56,82 28,68" fill={shade(color, -15)} />
          <polygon points="56,48 86,32 86,66 56,82" fill={shade(color, -40)} />
        </g>
      ) : null}
      {name === "pyramid" ? (
        <g stroke="#243044" strokeWidth="3" strokeLinejoin="round">
          <polygon points="50,12 18,78 50,64" fill={shade(color, 30)} />
          <polygon points="50,12 50,64 84,78" fill={shade(color, -35)} />
          <polygon points="18,78 50,64 84,78 50,90" fill={shade(color, -10)} />
        </g>
      ) : null}
    </svg>
  );
}

export function TenFrame({ filled, ones = 0, ghost = false }: { filled: number; ones?: number; ghost?: boolean }) {
  return (
    <div className="ten-wrap">
      <div className="ten-frame" aria-label={`ten frame with ${filled} filled`}>
        {Array.from({ length: 10 }, (_, index) => (
          <div key={index} className={index < filled ? "cell full" : ghost ? "cell ghost" : "cell"} />
        ))}
      </div>
      {ones > 0 ? (
        <div className="ones-row">
          {Array.from({ length: ones }, (_, index) => (
            <span key={index} className="dot" />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function SceneCard({ relation }: { relation: string }) {
  return (
    <div className={`scene rel-${relation.replace(/\s+/g, "-")}`}>
      <Picture emoji="🐱" label="cat" size={72} />
      <div className="scene-box" aria-hidden="true" />
    </div>
  );
}

export function BookCard({ part }: { part: "front" | "back" | "title" }) {
  return (
    <div className={`book book-${part}`}>
      <div className="book-page">
        {part === "front" ? <strong>My Book</strong> : null}
        {part === "back" ? <span className="book-blurb">The end</span> : null}
        {part === "title" ? (
          <>
            <strong>Mia's Kite</strong>
            <small>by Ana</small>
          </>
        ) : null}
      </div>
    </div>
  );
}

export function ComposeFig({ kind }: { kind: string }) {
  if (kind === "tri-rect") {
    // Two right triangles share the diagonal and fill a true rectangle.
    return (
      <svg width="140" height="80" viewBox="0 0 140 80" aria-hidden="true" data-compose="tri-rect">
        <polygon points="12,12 128,12 12,68" fill="#7C5CFF" stroke="#243044" strokeWidth="3" />
        <polygon points="128,12 128,68 12,68" fill="#FF8A34" stroke="#243044" strokeWidth="3" />
      </svg>
    );
  }
  if (kind === "two-circles") {
    return (
      <svg width="140" height="80" viewBox="0 0 140 80" aria-hidden="true">
        <circle cx="45" cy="40" r="26" fill="#3B82F6" stroke="#243044" strokeWidth="3" />
        <circle cx="95" cy="40" r="26" fill="#22A06B" stroke="#243044" strokeWidth="3" />
      </svg>
    );
  }
  return (
    <svg width="140" height="80" viewBox="0 0 140 80" aria-hidden="true">
      <polygon points="30,68 58,16 86,68" fill="#FF6B9A" stroke="#243044" strokeWidth="3" />
      <circle cx="108" cy="42" r="22" fill="#F2B705" stroke="#243044" strokeWidth="3" />
    </svg>
  );
}

export function ObjectGroup({
  count,
  emoji,
  layout = "line",
  positions,
  crossed = 0,
  highlight = -1,
}: {
  count: number;
  emoji: string;
  layout?: string;
  positions?: number[][];
  crossed?: number;
  highlight?: number;
}) {
  if (layout === "scatter" || layout === "circle") {
    return (
      <div className="scatter" aria-label={`${count}`}>
        {(positions ?? []).slice(0, count).map((point, index) => (
          <span
            key={index}
            className={index < crossed ? "obj crossed" : index === highlight ? "obj pulse" : "obj"}
            style={layout === "circle" ? { left: `${50 + (point[0] ?? 0) * 36}%`, top: `${50 + (point[1] ?? 0) * 36}%` } : { left: `${point[0]}%`, top: `${point[1]}%` }}
          >
            <Picture emoji={emoji} size={64} />
          </span>
        ))}
      </div>
    );
  }
  const cols = layout === "line" ? Math.min(count, 10) : Math.max(1, Math.ceil(Math.sqrt(count)));
  return (
    <div className="obj-grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(56px, 1fr))` }} aria-label={`${count}`}>
      {Array.from({ length: count }, (_, index) => (
        <span key={index} className={index < crossed ? "obj crossed" : index === highlight ? "obj pulse" : "obj"}>
          <Picture emoji={emoji} size={layout === "line" && count > 8 ? 56 : 72} />
        </span>
      ))}
    </div>
  );
}

export function Dots({ count }: { count: number }) {
  const [show, setShow] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setShow(false), 1500);
    return () => window.clearTimeout(timer);
  }, [count, show]);
  return (
    <div className="dots-box">
      {show ? (
        <div className="dot-pattern">
          {Array.from({ length: count }, (_, index) => (
            <span key={index} className="dot big" />
          ))}
        </div>
      ) : (
        <button type="button" className="secondary" onClick={() => setShow(true)}>
          See the dots again
        </button>
      )}
    </div>
  );
}

export function ChoiceFace({ choice, size = 96 }: { choice: Choice; size?: number }) {
  if (choice.group) {
    return (
      <span className="choice-face">
        <ObjectGroup count={choice.group.count} emoji={choice.group.emoji} layout="line" />
      </span>
    );
  }
  if (choice.shape) return <ShapeFig name={choice.shape.name} size={size} rotation={choice.shape.rotation} color={choice.shape.color} />;
  if (choice.world) return <WorldFig kind={choice.world} size={size} />;
  if (choice.scene) return <SceneCard relation={choice.scene.relation} />;
  if (choice.book) return <BookCard part={choice.book} />;
  if (choice.compose) return <ComposeFig kind={choice.compose} />;
  if (choice.emoji) return <Picture emoji={choice.emoji} label={choice.label} size={size} />;
  return <span className={choice.numeral != null || choice.letter ? "giant" : "choice-label"}>{choice.label}</span>;
}

export function PoolIcon({ kind, size = 64 }: { kind: string; size?: number }) {
  if (kind === "dot") return <span className="dot big" style={{ width: size * 0.55, height: size * 0.55 }} />;
  if (kind === "stick") return <span className="stick" style={{ width: size * 0.28, height: size }} />;
  return <Picture emoji={kind} size={size} />;
}

const WORLD_STROKE = { stroke: "#243044", strokeWidth: 3, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

export function WorldFig({ kind, size = 96 }: { kind: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" data-world={kind} className="world-fig">
      {kind === "clock" ? (
        <g {...WORLD_STROKE}>
          <circle cx="50" cy="52" r="34" fill="#FFF7E8" />
          <circle cx="50" cy="52" r="3" fill="#243044" stroke="none" />
          <path d="M50 52 V32 M50 52 L66 60" fill="none" />
          <path d="M50 18 v-6 M50 86 v6 M16 52 h-6 M84 52 h6" fill="none" />
        </g>
      ) : null}
      {kind === "wheel" ? (
        <g {...WORLD_STROKE}>
          <circle cx="50" cy="50" r="34" fill="#4B5563" />
          <circle cx="50" cy="50" r="20" fill="#E5E7EB" />
          <circle cx="50" cy="50" r="7" fill="#9CA3AF" />
          <path d="M50 30 V16 M50 70 V84 M30 50 H16 M70 50 H84" fill="none" />
        </g>
      ) : null}
      {kind === "cookie" ? (
        <g {...WORLD_STROKE}>
          <circle cx="50" cy="50" r="34" fill="#E0A15A" />
          <circle cx="38" cy="40" r="4" fill="#6B3F1D" stroke="none" />
          <circle cx="58" cy="36" r="3.5" fill="#6B3F1D" stroke="none" />
          <circle cx="48" cy="58" r="4" fill="#6B3F1D" stroke="none" />
          <circle cx="64" cy="56" r="3" fill="#6B3F1D" stroke="none" />
        </g>
      ) : null}
      {kind === "plate" ? (
        <g {...WORLD_STROKE}>
          <circle cx="50" cy="50" r="36" fill="#F8FAFC" />
          <circle cx="50" cy="50" r="24" fill="#E0F2FE" />
        </g>
      ) : null}
      {kind === "window" ? (
        <g {...WORLD_STROKE}>
          <rect x="18" y="18" width="64" height="64" rx="4" fill="#BFDBFE" />
          <path d="M50 18 V82 M18 50 H82" fill="none" />
        </g>
      ) : null}
      {kind === "cracker" ? (
        <g {...WORLD_STROKE}>
          <rect x="20" y="20" width="60" height="60" rx="6" fill="#F6D48A" />
          <circle cx="36" cy="36" r="2.5" fill="#C48A3A" stroke="none" />
          <circle cx="64" cy="36" r="2.5" fill="#C48A3A" stroke="none" />
          <circle cx="36" cy="64" r="2.5" fill="#C48A3A" stroke="none" />
          <circle cx="64" cy="64" r="2.5" fill="#C48A3A" stroke="none" />
          <circle cx="50" cy="50" r="2.5" fill="#C48A3A" stroke="none" />
        </g>
      ) : null}
      {kind === "tile" ? (
        <g {...WORLD_STROKE}>
          <rect x="18" y="18" width="64" height="64" fill="#FDE68A" />
          <rect x="28" y="28" width="44" height="44" fill="#F59E0B" />
        </g>
      ) : null}
      {kind === "door" ? (
        <g {...WORLD_STROKE}>
          <rect x="28" y="10" width="44" height="80" rx="3" fill="#B45309" />
          <circle cx="62" cy="52" r="3.5" fill="#FDE68A" />
          <rect x="36" y="20" width="28" height="22" fill="#FDE68A" />
        </g>
      ) : null}
      {kind === "book" ? (
        <g {...WORLD_STROKE}>
          <rect x="18" y="22" width="64" height="56" rx="3" fill="#2563EB" />
          <path d="M50 22 V78" fill="none" stroke="#DBEAFE" />
          <path d="M28 36 H44 M56 36 H72 M28 48 H44" fill="none" stroke="#DBEAFE" />
        </g>
      ) : null}
      {kind === "envelope" ? (
        <g {...WORLD_STROKE}>
          <rect x="12" y="28" width="76" height="46" rx="3" fill="#FEF3C7" />
          <path d="M12 30 L50 56 L88 30" fill="none" />
        </g>
      ) : null}
      {kind === "pizza-slice" ? (
        <g {...WORLD_STROKE}>
          <path d="M50 12 L86 82 H14 Z" fill="#F6C453" />
          <path d="M22 74 H78" fill="none" stroke="#E07A3D" strokeWidth="6" />
          <circle cx="46" cy="48" r="4" fill="#DC2626" stroke="none" />
          <circle cx="58" cy="60" r="3.5" fill="#DC2626" stroke="none" />
        </g>
      ) : null}
      {kind === "yield-sign" ? (
        <g {...WORLD_STROKE}>
          <path d="M50 14 L88 82 H12 Z" fill="#F8FAFC" />
          <path d="M50 28 L74 74 H26 Z" fill="#EF4444" />
        </g>
      ) : null}
      {kind === "pennant" ? (
        <g {...WORLD_STROKE}>
          <path d="M22 16 V86" fill="none" />
          <path d="M22 18 L84 40 L22 62 Z" fill="#7C3AED" />
        </g>
      ) : null}
      {kind === "die" ? (
        <g {...WORLD_STROKE}>
          <polygon points="28,34 58,18 86,32 56,48" fill="#F8FAFC" />
          <polygon points="28,34 56,48 56,82 28,68" fill="#E5E7EB" />
          <polygon points="56,48 86,32 86,66 56,82" fill="#D1D5DB" />
          <circle cx="42" cy="58" r="3" fill="#243044" stroke="none" />
          <circle cx="70" cy="48" r="3" fill="#243044" stroke="none" />
          <circle cx="56" cy="32" r="3" fill="#243044" stroke="none" />
        </g>
      ) : null}
      {kind === "gift" ? (
        <g {...WORLD_STROKE}>
          <polygon points="26,36 56,20 84,34 54,50" fill="#FCA5A5" />
          <polygon points="26,36 54,50 54,84 26,70" fill="#EF4444" />
          <polygon points="54,50 84,34 84,68 54,84" fill="#DC2626" />
          <path d="M40 28 L68 42 M54 50 V84" fill="none" stroke="#FDE68A" strokeWidth="4" />
        </g>
      ) : null}
      {kind === "block" ? (
        <g {...WORLD_STROKE}>
          <polygon points="28,34 58,18 86,32 56,48" fill="#93C5FD" />
          <polygon points="28,34 56,48 56,82 28,68" fill="#3B82F6" />
          <polygon points="56,48 86,32 86,66 56,82" fill="#1D4ED8" />
        </g>
      ) : null}
      {kind === "basketball" ? (
        <g {...WORLD_STROKE}>
          <circle cx="50" cy="50" r="34" fill="#F97316" />
          <path d="M16 50 H84 M50 16 V84 M28 28 Q50 50 28 72 M72 28 Q50 50 72 72" fill="none" />
        </g>
      ) : null}
      {kind === "globe" ? (
        <g {...WORLD_STROKE}>
          <circle cx="50" cy="48" r="32" fill="#38BDF8" />
          <path d="M28 40 Q40 28 52 42 Q62 30 74 44 Q60 58 46 50 Q36 62 28 52 Z" fill="#22C55E" stroke="none" />
          <path d="M50 80 V90 M38 90 H62" fill="none" />
        </g>
      ) : null}
      {kind === "orange" ? (
        <g {...WORLD_STROKE}>
          <circle cx="50" cy="54" r="32" fill="#FB923C" />
          <path d="M50 22 Q58 10 68 18" fill="none" stroke="#15803D" />
          <ellipse cx="40" cy="42" rx="7" ry="5" fill="#FDBA74" stroke="none" />
        </g>
      ) : null}
      {kind === "party-hat" ? (
        <g {...WORLD_STROKE}>
          <path d="M50 10 L78 78 Q50 90 22 78 Z" fill="#A78BFA" />
          <ellipse cx="50" cy="78" rx="28" ry="10" fill="#7C3AED" />
          <circle cx="50" cy="12" r="5" fill="#F472B6" />
          <path d="M34 48 H66 M30 62 H70" fill="none" stroke="#FDE68A" />
        </g>
      ) : null}
      {kind === "ice-cream" ? (
        <g {...WORLD_STROKE}>
          <path d="M32 48 L50 90 L68 48 Z" fill="#E8B86D" />
          <circle cx="50" cy="36" r="20" fill="#F9A8D4" />
          <circle cx="50" cy="24" r="12" fill="#FDE68A" />
        </g>
      ) : null}
      {kind === "traffic-cone" ? (
        <g {...WORLD_STROKE}>
          <path d="M50 12 L74 78 H26 Z" fill="#F97316" />
          <path d="M36 46 H64 M32 60 H68" fill="none" stroke="#FFF7ED" strokeWidth="5" />
          <rect x="18" y="78" width="64" height="10" rx="2" fill="#EA580C" />
        </g>
      ) : null}
      {kind === "soup-can" ? (
        <g {...WORLD_STROKE}>
          <path d="M24 28 v44 a26 10 0 0 0 52 0 V28" fill="#DC2626" />
          <ellipse cx="50" cy="72" rx="26" ry="10" fill="#991B1B" />
          <ellipse cx="50" cy="28" rx="26" ry="10" fill="#FECACA" />
          <rect x="30" y="42" width="40" height="16" fill="#FEF3C7" stroke="none" />
        </g>
      ) : null}
      {kind === "drum" ? (
        <g {...WORLD_STROKE}>
          <path d="M22 32 v36 a28 12 0 0 0 56 0 V32" fill="#B45309" />
          <ellipse cx="50" cy="68" rx="28" ry="12" fill="#92400E" />
          <ellipse cx="50" cy="32" rx="28" ry="12" fill="#FDE68A" />
          <path d="M28 40 L72 60 M72 40 L28 60" fill="none" />
        </g>
      ) : null}
      {kind === "cup" ? (
        <g {...WORLD_STROKE}>
          <path d="M28 30 v40 a22 10 0 0 0 44 0 V30" fill="#60A5FA" />
          <ellipse cx="50" cy="70" rx="22" ry="9" fill="#2563EB" />
          <ellipse cx="50" cy="30" rx="22" ry="9" fill="#DBEAFE" />
          <path d="M72 40 Q88 50 72 62" fill="none" />
        </g>
      ) : null}
    </svg>
  );
}
