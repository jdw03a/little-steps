import emojiMap from "../../content/emoji-map.json";

const map = emojiMap as Record<string, string>;

export function Picture({ emoji, label, size = 96 }: { emoji?: string; label?: string; size?: number }) {
  const file = emoji ? map[emoji] : undefined;
  if (!file) {
    return (
      <span className="pic-fallback" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">
        {(label ?? "?").slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return <img className="pic" src={`${import.meta.env.BASE_URL}${file}`} alt={label ?? ""} width={size} height={size} draggable={false} />;
}
