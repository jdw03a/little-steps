import emojiMap from "../../content/emoji-map.json";

const map = emojiMap as Record<string, string>;

/** First user-perceived character, without splitting a surrogate pair. */
export function firstGlyph(text: string): string {
  const glyphs = Array.from(text);
  return glyphs[0] ?? "?";
}

/** Split a repeated picture string such as "🔴🔴" into mapped icons. */
export function pictureParts(text: string): string[] | null {
  if (!text) return null;
  if (map[text]) return [text];
  const parts = Array.from(text);
  if (parts.length > 1 && parts.every((part) => map[part])) return parts;
  return null;
}

export function Picture({ emoji, label, size = 96 }: { emoji?: string; label?: string; size?: number }) {
  const key = emoji ?? "";
  const parts = pictureParts(key);
  if (parts && parts.length > 1) {
    const each = Math.max(28, Math.floor(size / Math.min(parts.length, 4)));
    return (
      <span className="pic-row" aria-hidden="true">
        {parts.map((part, index) => (
          <Picture key={`${part}-${index}`} emoji={part} size={each} />
        ))}
      </span>
    );
  }
  const file = key ? map[key] : undefined;
  if (!file) {
    return (
      <span className="pic-fallback" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">
        {firstGlyph(label || key || "?").toUpperCase()}
      </span>
    );
  }
  return <img className="pic" src={`${import.meta.env.BASE_URL}${file}`} alt={label ?? ""} width={size} height={size} draggable={false} />;
}
