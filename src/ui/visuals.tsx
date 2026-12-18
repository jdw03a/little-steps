import { useEffect, useState } from "react";
import type { Choice } from "../engine/items";
import { Picture } from "./picture";

export function ShapeFig({ name, size = 120, rotation = 0, color = "#3B82F6" }: { name: string; size?: number; rotation?: number; color?: string }) {
  const common = { fill: color, stroke: "#243044", strokeWidth: 3 };
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" style={{ transform: `rotate(${rotation}deg)` }}>
      {name === "circle" || name === "sphere" ? <circle cx="50" cy="50" r="34" {...common} /> : null}
      {name === "square" ? <rect x="18" y="18" width="64" height="64" rx="6" {...common} /> : null}
      {name === "rectangle" ? <rect x="10" y="28" width="80" height="44" rx="6" {...common} /> : null}
      {name === "triangle" || name === "cone" ? <polygon points="50,12 88,84 12,84" {...common} /> : null}
      {name === "hexagon" ? <polygon points="50,10 84,30 84,70 50,90 16,70 16,30" {...common} /> : null}
      {name === "cube" ? (
        <g {...common}>
          <polygon points="30,28 62,16 86,30 54,42" />
          <polygon points="30,28 54,42 54,78 30,64" />
          <polygon points="54,42 86,30 86,66 54,78" />
        </g>
      ) : null}
      {name === "cylinder" ? (
        <g>
          <ellipse cx="50" cy="28" rx="28" ry="12" {...common} />
          <path d="M22 28 v44 a28 12 0 0 0 56 0 V28" fill={color} stroke="#243044" strokeWidth="3" />
          <ellipse cx="50" cy="72" rx="28" ry="12" fill={color} stroke="#243044" strokeWidth="3" />
        </g>
      ) : null}
      {name === "sphere" ? <ellipse cx="36" cy="38" rx="10" ry="6" fill="white" opacity="0.55" /> : null}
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
    return (
      <svg width="140" height="80" viewBox="0 0 140 80" aria-hidden="true">
        <polygon points="8,70 70,70 70,10" fill="#7C5CFF" stroke="#243044" strokeWidth="3" />
        <polygon points="70,10 132,10 70,70" fill="#FF8A34" stroke="#243044" strokeWidth="3" />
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
