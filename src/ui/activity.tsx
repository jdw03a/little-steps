import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { appendDigit, backspaceDigit } from "../engine/numberPad";
import type { Choice, Item, ResponseBody } from "../engine/items";
import { ChoiceFace, Dots, ObjectGroup, PoolIcon, ShapeFig, TenFrame } from "./visuals";
import { binCeiling } from "../engine/counters";
import { evaluateTrace } from "../engine/trace";
import { Picture } from "./picture";

/** Picture choices keep their drawing. A caption under the picture would name or give away the answer. */
export function pictureChoiceHidesCaption(choice: Pick<Choice, "emoji" | "group" | "shape" | "scene" | "book" | "compose" | "world">): boolean {
  return Boolean(choice.emoji || choice.group || choice.shape || choice.scene || choice.book || choice.compose || choice.world);
}

export function Stimulus({ item, highlight = -1 }: { item: Item; highlight?: number }) {
  const props = item.stimulus.props;
  if (item.answerType === "trace") return null;
  if (item.stimulus.renderer === "object-group") {
    return (
      <ObjectGroup
        count={Number(props.count ?? 0)}
        emoji={String(props.emoji ?? "⭐")}
        layout={String(props.layout ?? "line")}
        positions={props.positions as number[][] | undefined}
        crossed={Number(props.crossed ?? 0)}
        highlight={highlight}
      />
    );
  }
  if (item.stimulus.renderer === "two-groups") {
    const left = props.left as { count: number; emoji: string };
    const right = props.right as { count: number; emoji: string };
    return (
      <div className="two-groups">
        <ObjectGroup count={left.count} emoji={left.emoji} layout="line" />
        <ObjectGroup count={right.count} emoji={right.emoji} layout="circle" />
      </div>
    );
  }
  if (item.stimulus.renderer === "join") {
    const emoji = String(props.emoji ?? "⭐");
    return (
      <div className="join-row">
        <ObjectGroup count={Number(props.a ?? 0)} emoji={emoji} layout="line" />
        <span className="op">+</span>
        <ObjectGroup count={Number(props.b ?? 0)} emoji={emoji} layout="line" />
      </div>
    );
  }
  if (item.stimulus.renderer === "number-strip") {
    const numbers = (props.numbers as (number | null)[]) ?? [];
    return (
      <div className="strip">
        {numbers.map((n, index) => (
          <span key={index} className={n == null ? "strip-cell blank" : "strip-cell"}>
            {n ?? ""}
          </span>
        ))}
      </div>
    );
  }
  if (item.stimulus.renderer === "numeral") return <div className="giant-numeral">{String(props.value ?? "")}</div>;
  if (item.stimulus.renderer === "equation") return <div className="equation">{String(props.text ?? "")}</div>;
  if (item.stimulus.renderer === "listen") {
    return <p className="listen-cue">Listen, then answer.</p>;
  }
  if (item.stimulus.renderer === "flash-dots") return <FlashDots count={Number(props.count ?? 1)} kind={String(props.kind ?? "dots")} />;
  if (item.stimulus.renderer === "pattern") {
    const symbols = (props.symbols as string[]) ?? [];
    return (
      <div className="pattern-row">
        {symbols.map((symbol, index) => (
          <span key={index} className="pattern-cell">
            {symbol === "?" || /[a-z]/i.test(symbol) ? symbol : <Picture emoji={symbol} label={symbol} size={symbol.length > 2 ? 120 : 64} />}
          </span>
        ))}
      </div>
    );
  }
  if (item.stimulus.renderer === "measure-pair") {
    const left = props.left as { emoji: string; label: string; length: number };
    const right = props.right as { emoji: string; label: string; length: number };
    return (
      <div className="measure-pair" data-testid="measure-pair">
        {[left, right].map((item) => (
          <div key={item.label} className="measure-item">
            <Picture emoji={item.emoji} label={item.label} size={56} />
            <span className="measure-bar" style={{ width: `${item.length}%` }} />
            <span>{item.label}</span>
          </div>
        ))}
      </div>
    );
  }
  if (item.stimulus.renderer === "compare") {
    return (
      <div className="compare-row">
        <span>{String(props.left ?? "")}</span>
        <span>{String(props.right ?? "")}</span>
      </div>
    );
  }
  if (item.stimulus.renderer === "ten-frame") {
    return <TenFrame filled={Number(props.filled ?? 0)} ones={Number(props.ones ?? 0)} ghost={Boolean(props.ghost)} />;
  }
  if (item.stimulus.renderer === "dots") return <Dots count={Number(props.count ?? 1)} />;
  if (item.stimulus.renderer === "picture") {
    return (
      <div className="hero-pic">
        <Picture emoji={String(props.emoji ?? "⭐")} label={props.hideWord ? "" : String(props.label ?? "")} size={160} />
        {props.hideWord ? null : <p className="pic-caption">{String(props.label ?? "")}</p>}
      </div>
    );
  }
  if (item.stimulus.renderer === "sentence") {
    const words = (props.words as string[]) ?? [];
    return (
      <p className="sentence">
        {words.map((word, index) => (
          <span key={index}>{word}</span>
        ))}
      </p>
    );
  }
  if (item.stimulus.renderer === "story") {
    const sentences = (props.sentences as string[]) ?? [];
    return (
      <article className="story-card">
        <Picture emoji={String(props.emoji ?? "📖")} label={String(props.title ?? "")} size={88} />
        <h2>{String(props.title ?? "")}</h2>
        {sentences.map((line, index) => (
          <p key={index}>{line}</p>
        ))}
      </article>
    );
  }
  if (item.stimulus.renderer === "parts") {
    const parts = (props.parts as string[]) ?? [];
    return (
      <div className="parts">
        {parts.map((part, index) => (
          <span key={index} className={part ? undefined : "part-blank"}>{part || "＿"}</span>
        ))}
      </div>
    );
  }
  if (item.stimulus.renderer === "bars") {
    return (
      <div className="bars" aria-hidden="true">
        <div className="bar striped" style={{ width: `${Number(props.striped ?? 50)}%` }} />
        <div className="bar dotted" style={{ width: `${Number(props.dotted ?? 50)}%` }} />
      </div>
    );
  }
  if (item.stimulus.renderer === "balance") {
    const tilt = Number(props.striped ?? 50) === Number(props.dotted ?? 50) ? "even" : Number(props.striped) > Number(props.dotted) ? "left" : "right";
    return (
      <div className={`balance tilt-${tilt}`} aria-hidden="true">
        <span className="pan striped">striped</span>
        <span className="fulcrum" />
        <span className="pan dotted">dotted</span>
      </div>
    );
  }
  if (item.stimulus.renderer === "shape-one") {
    return <ShapeFig name={String(props.name ?? "circle")} size={180} color={String(props.color ?? "#3B82F6")} />;
  }
  if (item.stimulus.renderer === "shape-pair") {
    const left = props.left as { name: string; color: string };
    const right = props.right as { name: string; color: string };
    return (
      <div className="shape-pair">
        <ShapeFig name={left.name} color={left.color} size={140} />
        <ShapeFig name={right.name} color={right.color} size={140} />
      </div>
    );
  }
  if (item.stimulus.renderer === "shape-mix") {
    const shapes = (props.shapes as { name: string; color: string }[]) ?? [];
    return (
      <div className="shape-mix">
        {shapes.map((shape, index) => (
          <ShapeFig key={index} name={shape.name} color={shape.color} size={84} rotation={(index * 18) % 50} />
        ))}
      </div>
    );
  }
  if (item.stimulus.renderer === "pair-pictures") {
    const left = props.left as { emoji: string; label: string };
    const right = props.right as { emoji: string; label: string };
    return (
      <div className="pair-pics">
        <Picture emoji={left.emoji} label={left.label} size={120} />
        <Picture emoji={right.emoji} label={right.label} size={120} />
      </div>
    );
  }
  if (item.stimulus.renderer === "word-pair") {
    return (
      <div className="word-pair">
        <span>{String(props.a)}</span>
        <span>{String(props.b)}</span>
      </div>
    );
  }
  if (item.stimulus.renderer === "sound-helper") return null;
  if (item.stimulus.renderer === "plate") return <div className="plate-hint">The plate is waiting.</div>;
  return null;
}

function NumberPad({
  item,
  disabled,
  showCorrect,
  onAnswer,
}: {
  item: Item;
  disabled?: boolean;
  showCorrect?: boolean;
  onAnswer: (response: ResponseBody) => void;
}) {
  const maxDigits = item.maxDigits ?? 2;
  const [digits, setDigits] = useState("");
  const digitsRef = useRef("");
  const shown = showCorrect && item.numericAnswer != null ? String(item.numericAnswer) : digits;

  function push(digit: string) {
    if (disabled || showCorrect) return;
    const next = appendDigit(digitsRef.current, digit, maxDigits);
    digitsRef.current = next;
    setDigits(next);
  }
  function back() {
    if (disabled || showCorrect) return;
    const next = backspaceDigit(digitsRef.current);
    digitsRef.current = next;
    setDigits(next);
  }
  function submit() {
    if (disabled || showCorrect || digitsRef.current.length === 0) return;
    onAnswer({ value: digitsRef.current });
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key >= "0" && event.key <= "9") {
        event.preventDefault();
        push(event.key);
      } else if (event.key === "Backspace") {
        event.preventDefault();
        back();
      } else if (event.key === "Enter") {
        event.preventDefault();
        submit();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "←", "0", "✓"];
  return (
    <div className="number-pad" data-testid="number-pad">
      <div className={`answer-box${showCorrect ? " correct-show" : ""}`} data-testid="answer-box" aria-label="Your number">
        {shown || "?"}
      </div>
      <div className="keypad">
        {keys.map((key) => (
          <button
            key={key}
            type="button"
            className={key === "✓" ? "key check" : "key"}
            disabled={disabled || !!showCorrect}
            onClick={() => {
              if (key === "←") back();
              else if (key === "✓") submit();
              else push(key);
            }}
          >
            {key}
          </button>
        ))}
      </div>
    </div>
  );
}

function DoneButton({ onClick, label = "Done", testId }: { onClick: () => void; label?: string; testId?: string }) {
  return (
    <button type="button" className="done" data-testid={testId} onClick={onClick}>
      {label}
    </button>
  );
}

export function AnswerArea({
  item,
  disabled,
  showCorrect,
  hinted,
  onAnswer,
  onMiss,
  missCount,
  onActive,
  cueReady,
}: {
  item: Item;
  disabled?: boolean;
  showCorrect?: boolean;
  hinted?: boolean;
  onAnswer: (response: ResponseBody) => void;
  onMiss?: () => void;
  missCount?: number;
  onActive?: (text: string) => void;
  cueReady?: boolean;
}) {
  if (item.answerType === "tap-choice") {
    return (
      <div className={`choice-grid cols-${Math.min(4, item.choices.length)}`}>
        {item.choices.map((choice) => (
          <button
            key={choice.id}
            type="button"
            className={showCorrect && item.correctIds.includes(choice.id) ? "choice correct-show" : "choice"}
            disabled={disabled}
            onClick={() => onAnswer({ choice_id: choice.id })}
          >
            <ChoiceFace choice={choice} />
          </button>
        ))}
      </div>
    );
  }
  if (item.answerType === "tap-multi") return <Multi item={item} disabled={disabled} onAnswer={onAnswer} showCorrect={showCorrect} />;
  if (item.answerType === "tap-each") return <TapEach item={item} disabled={disabled} onAnswer={onAnswer} />;
  if (item.answerType === "drag-order") return <OrderBoard item={item} disabled={disabled} onAnswer={onAnswer} showCorrect={showCorrect} />;
  if (item.answerType === "drag-count") return <CountBoard item={item} disabled={disabled} onAnswer={onAnswer} />;
  if (item.answerType === "match-pairs") return <Pairs item={item} disabled={disabled} onAnswer={onAnswer} onMiss={onMiss} missCount={missCount} onActive={onActive} cueReady={cueReady} />;
  if (item.answerType === "drag-to-slot") return <Slots item={item} disabled={disabled} onAnswer={onAnswer} />;
  if (item.answerType === "trace") return <TracePad item={item} disabled={disabled} onAnswer={onAnswer} />;
  if (item.answerType === "number-pad") return <NumberPad item={item} disabled={disabled} showCorrect={showCorrect} onAnswer={onAnswer} />;
  if (item.answerType === "build-sentence") return <BuildSentence item={item} disabled={disabled} showCorrect={showCorrect} hinted={hinted} onAnswer={onAnswer} />;
  return <p>This answer type is not ready yet.</p>;
}

function FlashDots({ count, kind }: { count: number; kind: string }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), 1600);
    return () => window.clearTimeout(timer);
  }, [count, kind]);
  if (!visible) return <p className="listen-cue">How many did you see?</p>;
  if (kind === "ten") return <TenFrame filled={count} />;
  return (
    <div className="pattern-row" aria-label={`${count} dots`}>
      {Array.from({ length: count }, (_, index) => (
        <span key={index} className="flash-dot" />
      ))}
    </div>
  );
}

function BuildSentence({
  item,
  disabled,
  showCorrect,
  hinted,
  onAnswer,
}: {
  item: Item;
  disabled?: boolean;
  showCorrect?: boolean;
  hinted?: boolean;
  onAnswer: (response: ResponseBody) => void;
}) {
  const correct = item.sequence ?? [];
  const [placed, setPlaced] = useState<string[]>(hinted && correct[0] ? [correct[0]] : []);
  useEffect(() => {
    if (hinted && correct[0] && !placed.includes(correct[0])) setPlaced((current) => [correct[0]!, ...current.filter((id) => id !== correct[0])]);
  }, [hinted, correct, placed]);
  const used = new Set(showCorrect ? correct : placed);
  const slots = showCorrect ? correct : placed;
  function place(id: string) {
    if (disabled || showCorrect || used.has(id)) return;
    setPlaced((current) => [...current, id]);
  }
  function lift(id: string) {
    if (disabled || showCorrect) return;
    if (hinted && id === correct[0]) return;
    setPlaced((current) => current.filter((tile) => tile !== id));
  }
  return (
    <div className="sentence-builder" data-testid="sentence-builder">
      <div className="sentence-slots" data-testid="sentence-slots">
        {slots.length === 0 ? <span className="slot empty">tap words here</span> : null}
        {slots.map((id) => {
          const tile = item.choices.find((choice) => choice.id === id);
          return (
            <button key={id} type="button" className="slot filled" onClick={() => lift(id)}>
              {tile?.label}
            </button>
          );
        })}
      </div>
      <div className="choice-grid">
        {item.choices.map((choice) => (
          <button key={choice.id} type="button" className="choice" disabled={disabled || showCorrect || used.has(choice.id)} onClick={() => place(choice.id)}>
            {choice.label}
          </button>
        ))}
      </div>
      {showCorrect ? null : (
        <DoneButton
          onClick={() => {
            if (placed.length === 0) return;
            onAnswer({ order: placed });
          }}
        />
      )}
    </div>
  );
}

function Multi({ item, disabled, onAnswer, showCorrect }: { item: Item; disabled?: boolean; onAnswer: (r: ResponseBody) => void; showCorrect?: boolean }) {
  const [picked, setPicked] = useState<string[]>([]);
  return (
    <div>
      <div className="choice-grid cols-2">
        {item.choices.map((choice) => {
          const on = picked.includes(choice.id);
          return (
            <button
              key={choice.id}
              type="button"
              className={on || (showCorrect && item.correctIds.includes(choice.id)) ? "choice selected" : "choice"}
              disabled={disabled}
              onClick={() => setPicked((current) => (current.includes(choice.id) ? current.filter((id) => id !== choice.id) : [...current, choice.id]))}
            >
              <ChoiceFace choice={choice} size={84} />
              {pictureChoiceHidesCaption(choice) ? null : <span className="choice-caption">{choice.label}</span>}
            </button>
          );
        })}
      </div>
      <DoneButton onClick={() => onAnswer({ choice_ids: picked })} />
    </div>
  );
}

function TapEach({ item, disabled, onAnswer }: { item: Item; disabled?: boolean; onAnswer: (r: ResponseBody) => void }) {
  const [order, setOrder] = useState<string[]>([]);
  const targets = item.targets ?? [];
  return (
    <div>
      <div className={`choice-grid ${targets.length > 8 ? "cols-5" : "cols-4"}`} data-testid="tap-pool">
        {targets.map((target) => {
          const on = order.includes(target.id);
          return (
            <button
              key={target.id}
              type="button"
              className={on ? "choice selected" : "choice"}
              disabled={disabled}
              onClick={() =>
                setOrder((current) => (current.includes(target.id) ? current.filter((id) => id !== target.id) : [...current, target.id]))
              }
            >
              {target.emoji ? <Picture emoji={target.emoji} size={72} /> : <span className="giant">{target.label ?? target.numeral}</span>}
              {on ? <span className="tap-badge">{order.indexOf(target.id) + 1}</span> : null}
            </button>
          );
        })}
      </div>
      <DoneButton onClick={() => onAnswer({ tap_order: order })} />
    </div>
  );
}

function OrderBoard({ item, disabled, onAnswer, showCorrect }: { item: Item; disabled?: boolean; onAnswer: (r: ResponseBody) => void; showCorrect?: boolean }) {
  const [order, setOrder] = useState(item.choices.map((choice) => choice.id));
  const shown = showCorrect && item.sequence ? item.sequence : order;
  function move(index: number, dir: number) {
    const next = shown.slice();
    const j = index + dir;
    if (j < 0 || j >= next.length) return;
    const tmp = next[index]!;
    next[index] = next[j]!;
    next[j] = tmp;
    setOrder(next);
  }
  return (
    <div>
      <div className="order-row">
        {shown.map((id, index) => {
          const choice = item.choices.find((itemChoice) => itemChoice.id === id);
          if (!choice) return null;
          return (
            <div key={id} className="order-card">
              <button type="button" className="nudge" disabled={disabled || !!showCorrect} onClick={() => move(index, -1)} aria-label="Move left">
                ←
              </button>
              <div className="order-face">
                <ChoiceFace choice={choice} size={72} />
                {pictureChoiceHidesCaption(choice) ? null : <span>{choice.label}</span>}
              </div>
              <button type="button" className="nudge" disabled={disabled || !!showCorrect} onClick={() => move(index, 1)} aria-label="Move right">
                →
              </button>
            </div>
          );
        })}
      </div>
      {showCorrect ? null : <DoneButton onClick={() => onAnswer({ order })} />}
    </div>
  );
}

function CountBoard({ item, disabled, onAnswer }: { item: Item; disabled?: boolean; onAnswer: (r: ResponseBody) => void }) {
  const bins = item.containers ?? [];
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [active, setActive] = useState(bins[0]?.id ?? "plate");
  const cap = binCeiling(item.countRule?.total ?? 0);
  function add(id: string) {
    setCounts((current) => ((current[id] ?? 0) >= cap ? current : { ...current, [id]: (current[id] ?? 0) + 1 }));
  }
  function sub(id: string) {
    setCounts((current) => ({ ...current, [id]: Math.max(0, (current[id] ?? 0) - 1) }));
  }
  return (
    <div className="count-board" data-testid="count-board">
      <button type="button" className="tray" disabled={disabled || (counts[active] ?? 0) >= cap} onClick={() => add(active)}>
        <PoolIcon kind={item.poolEmoji ?? "⭐"} />
        <span>Tap to add</span>
      </button>
      <div className="bins">
        {bins.map((bin) => (
          <div key={bin.id} className={active === bin.id ? "bin active" : "bin"}>
            <button type="button" className="bin-name" onClick={() => setActive(bin.id)}>
              {bin.label}
            </button>
            <div className="bin-items">
              {Array.from({ length: counts[bin.id] ?? 0 }, (_, index) => (
                <button key={index} type="button" className="mini" onClick={() => sub(bin.id)} aria-label="Take one back">
                  <PoolIcon kind={item.poolEmoji ?? "⭐"} size={48} />
                </button>
              ))}
            </div>
            <div className="plusminus">
              <button type="button" disabled={disabled} onClick={() => sub(bin.id)} aria-label="Minus">
                −
              </button>
              <strong data-testid={`count-${bin.id}`}>{counts[bin.id] ?? 0}</strong>
              <button type="button" disabled={disabled || (counts[bin.id] ?? 0) >= cap} onClick={() => add(bin.id)} aria-label="Plus">
                +
              </button>
            </div>
          </div>
        ))}
      </div>
      <DoneButton testId="check-count" label="Check" onClick={() => onAnswer({ counts })} />
    </div>
  );
}

function pairFits(item: Item, leftId: string, rightId: string): boolean {
  if (item.pairRule?.mode === "any-matching") return item.pairRule.leftIds.includes(leftId) && item.pairRule.rightIds.includes(rightId);
  return (item.pairs ?? []).some((pair) => pair.leftId === leftId && pair.rightId === rightId);
}

function Pairs({
  item,
  disabled,
  onAnswer,
  onMiss,
  missCount,
  onActive,
  cueReady,
}: {
  item: Item;
  disabled?: boolean;
  onAnswer: (r: ResponseBody) => void;
  onMiss?: () => void;
  missCount?: number;
  onActive?: (text: string) => void;
  cueReady?: boolean;
}) {
  const left = item.leftChoices ?? [];
  const right = item.rightChoices ?? [];
  const [pairs, setPairs] = useState<[string, string][]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [wrongId, setWrongId] = useState<string | null>(null);
  const sent = useRef(false);
  const spoke = useRef<string | null>(null);
  const unmatched = left.filter((choice) => !pairs.some(([leftId]) => leftId === choice.id));
  const active = chosen && unmatched.some((choice) => choice.id === chosen) ? chosen : unmatched[0]?.id ?? null;
  const usedRight = new Set(pairs.map(([, rightId]) => rightId));
  useEffect(() => {
    if (!cueReady || !active || !onActive || spoke.current === active) return;
    spoke.current = active;
    const choice = left.find((itemChoice) => itemChoice.id === active);
    if (choice) onActive(choice.speak ?? choice.label);
  }, [active, cueReady, left, onActive]);
  useEffect(() => {
    if (sent.current || disabled || pairs.length === 0 || pairs.length < left.length) return;
    sent.current = true;
    onAnswer({ pairs });
  }, [disabled, left.length, onAnswer, pairs]);
  function pick(rightId: string) {
    if (!active || disabled || usedRight.has(rightId)) return;
    if (!pairFits(item, active, rightId)) {
      setWrongId(rightId);
      window.setTimeout(() => setWrongId((current) => (current === rightId ? null : current)), 450);
      onMiss?.();
      return;
    }
    setPairs((current) => [...current, [active, rightId]]);
    setChosen(null);
    setWrongId(null);
  }
  return (
    <div className="match-board" data-testid="match-board">
      <div className="match-rows">
        {left.map((choice) => {
          const placed = pairs.find(([leftId]) => leftId === choice.id);
          const partner = placed ? right.find((candidate) => candidate.id === placed[1]) : undefined;
          const isActive = choice.id === active;
          return (
            <div key={choice.id} className={`match-row${isActive ? " active" : ""}${placed ? " paired" : ""}`} data-testid={isActive ? "match-active" : "match-row"}>
              <button type="button" className="choice" disabled={disabled || !!placed} onClick={() => setChosen(choice.id)}>
                <ChoiceFace choice={choice} size={72} />
                {pictureChoiceHidesCaption(choice) || choice.letter ? null : <span className="choice-caption">{choice.label}</span>}
              </button>
              <span className="match-arrow" aria-hidden="true">→</span>
              <span className={`match-slot${placed ? " filled" : ""}`} data-testid="match-slot">
                {partner ? (
                  <>
                    <ChoiceFace choice={partner} size={64} />
                    <span className="match-check">✓</span>
                  </>
                ) : (
                  "?"
                )}
              </span>
            </div>
          );
        })}
      </div>
      <div className="choice-grid cols-3">
        {right.filter((choice) => !usedRight.has(choice.id)).map((choice) => (
          <button
            key={choice.id}
            type="button"
            className={`choice${wrongId === choice.id ? " shake" : ""}`}
            disabled={disabled || usedRight.has(choice.id)}
            onClick={() => pick(choice.id)}
          >
            <ChoiceFace choice={choice} size={72} />
            {pictureChoiceHidesCaption(choice) || choice.letter ? null : <span className="choice-caption">{choice.label}</span>}
          </button>
        ))}
      </div>
      {wrongId || (missCount ?? 0) > 0 ? <p className="match-miss" data-testid="match-miss">Not that one. Try another.</p> : null}
    </div>
  );
}

function Slots({ item, disabled, onAnswer }: { item: Item; disabled?: boolean; onAnswer: (r: ResponseBody) => void }) {
  const [held, setHeld] = useState<string | null>(null);
  const [placements, setPlacements] = useState<Record<string, string>>({});
  const pieces = item.pieces ?? [];
  const slots = item.slots ?? [];
  function place(slotId: string) {
    if (!held) return;
    setPlacements((current) => ({ ...current, [held]: slotId }));
    setHeld(null);
  }
  return (
    <div className="slot-board">
      <div className="piece-tray">
        {pieces.map((piece) => (
          <button key={piece.id} type="button" className={held === piece.id ? "choice selected" : "choice"} disabled={disabled} onClick={() => setHeld(piece.id)}>
            {piece.emoji ? <Picture emoji={piece.emoji} label={piece.label} size={64} /> : piece.shape ? <ShapeFig name={piece.shape} size={72} /> : <span className="giant">{piece.label}</span>}
            {piece.emoji || piece.shape ? null : <span className="choice-caption">{piece.label}</span>}
          </button>
        ))}
      </div>
      <div className="bins">
        {slots.map((slot) => {
          const inside = Object.entries(placements).filter(([, slotId]) => slotId === slot.id);
          return (
            <button key={slot.id} type="button" className="bin" disabled={disabled} onClick={() => place(slot.id)}>
              <span className="bin-name">{slot.emoji ? <Picture emoji={slot.emoji} label={slot.label} size={36} /> : null}{slot.label}</span>
              <span className="bin-count">{inside.length} here</span>
            </button>
          );
        })}
      </div>
      <DoneButton onClick={() => onAnswer({ placements })} />
    </div>
  );
}

function startArrow(stroke: number[][]): string | null {
  const a = stroke[0];
  const b = stroke[1] ?? stroke[0];
  if (!a || !b) return null;
  const dx = b[0]! - a[0]!;
  const dy = b[1]! - a[1]!;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const tip = [a[0]! + ux * 16, a[1]! + uy * 16];
  const left = [a[0]! + ux * 7 + px * 6, a[1]! + uy * 7 + py * 6];
  const right = [a[0]! + ux * 7 - px * 6, a[1]! + uy * 7 - py * 6];
  return `${tip[0]},${tip[1]} ${left[0]},${left[1]} ${right[0]},${right[1]}`;
}

function TracePad({ item, disabled, onAnswer }: { item: Item; disabled?: boolean; onAnswer: (r: ResponseBody) => void }) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const drawing = useRef(false);
  const [strokes, setStrokes] = useState<number[][][]>([]);
  const [checked, setChecked] = useState(false);
  const guides = item.trace?.guides ?? [];
  const width = Math.max(220, (item.trace?.glyphs.length ?? 1) * 220);
  const live = evaluateTrace(
    guides.map((stroke) => stroke.map((point) => [point[0] ?? 0, point[1] ?? 0] as [number, number])),
    strokes.map((stroke) => stroke.map((point) => [point[0] ?? 0, point[1] ?? 0] as [number, number])),
  );
  const showMiss = checked && !live.pass;
  const wild = showMiss && (live.onPath < 0.68 || live.lengthRatio > 3);
  function point(event: ReactPointerEvent<SVGSVGElement>): [number, number] | null {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const box = svg.viewBox.baseVal;
    const x = ((event.clientX - rect.left) / Math.max(rect.width, 1)) * (box.width || width);
    const y = ((event.clientY - rect.top) / Math.max(rect.height, 1)) * (box.height || 100);
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  }
  function down(event: ReactPointerEvent<SVGSVGElement>) {
    if (disabled) return;
    const start = point(event);
    if (!start) return;
    drawing.current = true;
    setChecked(false);
    (event.target as Element).setPointerCapture?.(event.pointerId);
    setStrokes((current) => [...current, [start]]);
  }
  function move(event: ReactPointerEvent<SVGSVGElement>) {
    if (disabled || !drawing.current) return;
    const next = point(event);
    if (!next) return;
    setStrokes((current) => {
      if (current.length === 0) return current;
      const copy = current.map((stroke) => stroke.slice());
      const last = copy[copy.length - 1]!;
      const prev = last[last.length - 1];
      if (prev && Math.hypot(prev[0]! - next[0], prev[1]! - next[1]) < 0.8) return current;
      last.push(next);
      return copy;
    });
  }
  function finishDraw() {
    drawing.current = false;
  }
  const guidePoints = guides.map((stroke) => stroke.map((p) => `${p[0]},${p[1]}`).join(" "));
  return (
    <div className="trace-wrap">
      <svg
        ref={svgRef}
        className="trace-pad"
        data-testid="trace-pad"
        viewBox={`0 0 ${Math.max(100, (item.trace?.glyphs.length ?? 1) * 110)} 100`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={finishDraw}
        onPointerCancel={finishDraw}
      >
        {guidePoints.map((points, index) => (
          <polyline key={index} points={points} className="guide" />
        ))}
        {strokes.map((stroke, index) => (
          <polyline key={index} points={stroke.map((p) => p.join(",")).join(" ")} className={wild ? "ink wild" : "ink"} />
        ))}
        {live.checkpoints.map((mark, index) => (
          <circle
            key={index}
            cx={mark.x}
            cy={mark.y}
            r={mark.hit ? 3.4 : 2.6}
            className={showMiss && !mark.hit ? "trace-miss" : mark.hit && !wild ? "trace-hit" : "trace-wait"}
            data-testid={mark.hit ? "trace-hit" : showMiss ? "trace-miss" : "trace-dot"}
          />
        ))}
        {guides.map((stroke, index) => {
          const arrow = startArrow(stroke);
          const start = stroke[0];
          if (!start || !arrow) return null;
          return (
            <g key={`start-${index}`}>
              <polygon points={arrow} className="trace-arrow" />
              <circle cx={start[0]} cy={start[1]} r={5.5} className="trace-start" data-testid="trace-start" />
            </g>
          );
        })}
      </svg>
      {showMiss ? <p className="trace-hint" data-testid="trace-hint">Try tracing right along the dotted line!</p> : null}
      <div className="trace-actions">
        <button
          type="button"
          className="secondary"
          data-testid="clear-trace"
          onClick={() => {
            setStrokes([]);
            setChecked(false);
          }}
        >
          Clear
        </button>
        <DoneButton
          testId="check-trace"
          label="Check"
          onClick={() => {
            if (disabled) return;
            setChecked(true);
            onAnswer({ strokes });
          }}
        />
      </div>
    </div>
  );
}
