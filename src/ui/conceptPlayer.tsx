import { useEffect, useRef, useState } from "react";
import { speakParts, stopSpeech } from "../audio/player";
import type { Content } from "../content/types";
import {
  answerTurn,
  beatPlayMs,
  checkItem,
  finished,
  frameAt,
  initialPlayhead,
  isPhonicsBeat,
  playAbsoluteMs,
  playTotalMs,
  releaseTurn,
  seekPlay,
  type ConceptLesson,
  type Playhead,
} from "../engine/conceptLesson";
import type { ResponseBody } from "../engine/items";
import { grade } from "../engine/grade";
import type { Settings } from "../model/types";
import { AnswerArea } from "./activity";
import { Picture } from "./picture";
import { TenFrame } from "./visuals";

export function ConceptPlayer({
  lesson,
  content,
  settings,
  onClose,
  onWatched,
}: {
  lesson: ConceptLesson;
  content: Content;
  settings: Settings;
  onClose: () => void;
  onWatched: () => void;
}) {
  const [head, setHead] = useState<Playhead>({ ...initialPlayhead(), playing: true });
  const [replay, setReplay] = useState(0);
  const frame = frameAt(lesson, head);
  const length = playTotalMs(lesson);
  const at = playAbsoluteMs(lesson, head);
  const beat = lesson.beats[head.beat];
  const watched = useRef(false);

  useEffect(() => {
    if (watched.current || !finished(lesson, head)) return;
    watched.current = true;
    onWatched();
  }, [head, lesson, onWatched]);

  useEffect(() => {
    if (!head.playing || head.holding) return;
    const line = lesson.beats[head.beat];
    const beatIndex = head.beat;
    if (!line) return;
    let cancel = false;
    const estimate = beatPlayMs(lesson, line);
    const started = performance.now();
    const clock = window.setInterval(() => {
      const elapsed = performance.now() - started;
      const span = Math.max(estimate - 300, elapsed, 1);
      const ms = Math.min(line.duration_ms, (elapsed / span) * line.duration_ms);
      setHead((current) => (current.beat === beatIndex && current.playing && !current.holding ? { ...current, ms } : current));
    }, 80);
    void (async () => {
      const startedSpeech = performance.now();
      if (settings.sound) {
        await speakParts(
          [{ text: line.narration.text, clipId: line.narration.clip_id }],
          content.audioById,
          isPhonicsBeat(lesson, line) ? 0.85 : 1,
        );
      }
      const took = performance.now() - startedSpeech;
      const speechTarget = Math.max(400, estimate - 300);
      if (took < speechTarget * 0.45) await wait(speechTarget - took);
      await wait(300);
      if (cancel) return;
      setHead((current) => {
        if (current.beat !== beatIndex || !current.playing || current.holding) return current;
        if (line.kind === "your-turn") return { ...current, ms: line.duration_ms, playing: false, holding: true };
        if (beatIndex >= lesson.beats.length - 1) return { ...current, ms: line.duration_ms, playing: false };
        return { beat: beatIndex + 1, ms: 0, playing: true, holding: false, feedback: null };
      });
    })();
    return () => {
      cancel = true;
      window.clearInterval(clock);
      stopSpeech();
    };
  }, [content.audioById, head.beat, head.holding, head.playing, lesson, replay, settings.sound]);

  function toggle() {
    if (head.holding) return;
    stopSpeech();
    setHead((current) => ({ ...current, playing: !current.playing }));
  }

  function onScrub(value: number) {
    stopSpeech();
    setHead(seekPlay(lesson, value));
    setReplay((count) => count + 1);
  }

  function replayLine() {
    stopSpeech();
    setHead((current) => ({ ...current, ms: 0, playing: true, holding: false, feedback: null }));
    setReplay((count) => count + 1);
  }

  function backOne() {
    stopSpeech();
    setHead((current) => ({ beat: Math.max(0, current.beat - 1), ms: 0, playing: true, holding: false, feedback: null }));
    setReplay((count) => count + 1);
  }

  function onAnswer(response: ResponseBody) {
    if (!beat?.check || !head.holding) return;
    const correct = grade(checkItem(lesson, beat), response);
    setHead((current) => answerTurn(lesson, current, correct));
    window.setTimeout(() => setHead((current) => releaseTurn(lesson, current)), 1400);
  }

  const clock = `${format(at)} / ${format(length)}`;
  return (
    <div className="screen concept-player" data-testid="concept-player">
      <header className="topbar">
        <button type="button" className="texty" data-testid="lesson-close" onClick={onClose}>
          Close
        </button>
        <h1>{lesson.title}</h1>
        <span>{clock}</span>
      </header>
      <div className="stage" data-testid="lesson-stage">
        {frame.actors.map((actor) => (
          <div
            key={actor.id}
            className={`actor${actor.highlight ? " lit" : ""}`}
            style={{ left: `${actor.x}%`, top: `${actor.y}%`, opacity: actor.opacity, transform: `translate(-50%, -50%) scale(${actor.scale})` }}
          >
            {actor.kind === "emoji" ? <Picture emoji={actor.emoji} label={actor.emoji} size={72} /> : null}
            {actor.kind === "shape" && actor.shape === "plate" ? <span className="plate" /> : null}
            {actor.kind === "shape" && actor.shape === "circle" ? <span className="shape-circle" /> : null}
            {actor.kind === "shape" && actor.shape === "square" ? <span className="shape-square" /> : null}
            {actor.kind === "shape" && actor.shape === "triangle" ? <span className="shape-tri" /> : null}
            {actor.kind === "text" ? <strong className="stage-text">{actor.text}</strong> : null}
            {actor.countLabel ? <span className="count-badge">{actor.countLabel}</span> : null}
          </div>
        ))}
        {frame.numberLine ? (
          <div className="hop-line" data-testid="number-line">
            {Array.from({ length: frame.numberLine.max - frame.numberLine.min + 1 }, (_, index) => frame.numberLine!.min + index).map((n) => (
              <span key={n} className="hop-num">
                {n}
              </span>
            ))}
            {frame.numberLine.marker != null ? (
              <span
                className="hopper"
                style={{ left: `${((frame.numberLine.marker - frame.numberLine.min) / Math.max(1, frame.numberLine.max - frame.numberLine.min)) * 100}%` }}
              >
                ★
              </span>
            ) : null}
          </div>
        ) : null}
        {frame.tenFrame ? (
          <div className="stage-ten" data-testid="lesson-ten">
            <TenFrame filled={frame.tenFrame.filled + frame.tenFrame.added} ghost={frame.tenFrame.added > 0} />
          </div>
        ) : null}
        {frame.equation ? (
          <p className="stage-equation" data-testid="lesson-equation">
            {frame.equation.parts.map((part, index) => (
              <span key={`${part}-${index}`} className={index < frame.equation!.shown ? "shown" : "pending"}>
                {part}
              </span>
            ))}
          </p>
        ) : null}
        {frame.tiles ? (
          <div className={`letter-tiles${frame.tiles.joined ? " joined" : ""}`} data-testid="letter-tiles">
            {frame.tiles.letters.map((letter, index) => (
              <span key={`${letter}-${index}`}>{letter}</span>
            ))}
          </div>
        ) : null}
        {frame.pairs ? (
          <div className="pair-board" data-testid="pair-board">
            {frame.pairs.left.map((word, index) => (
              <div key={word} className={index < frame.pairs!.links ? "pair linked" : "pair"}>
                <span>{word}</span>
                <span>{frame.pairs!.right[index] ?? ""}</span>
              </div>
            ))}
          </div>
        ) : null}
        {frame.book ? (
          <article className="story-page" data-testid="story-page">
            <h2>{frame.book.title}</h2>
            {frame.book.lines.slice(0, frame.book.shown).map((line) => (
              <p key={line}>{line}</p>
            ))}
          </article>
        ) : null}
        {frame.sort ? (
          <div className="sort-board" data-testid="sort-board">
            {frame.sort.item ? <p className="sort-item">{frame.sort.item}</p> : null}
            <div className="sort-bins">
              {frame.sort.bins.map((bin) => (
                <span key={bin} className={bin === frame.sort!.bin ? "bin chosen" : "bin"}>
                  {bin}
                </span>
              ))}
            </div>
          </div>
        ) : null}
        {frame.compare ? (
          <div className="compare-board" data-testid="compare-board">
            <span className={frame.compare.mark === "left" ? "chosen" : ""}>{frame.compare.left}</span>
            <span className={frame.compare.mark === "right" ? "chosen" : ""}>{frame.compare.right}</span>
          </div>
        ) : null}
        {frame.axes ? (
          <svg className="stage-axes" viewBox="0 0 100 100" aria-hidden="true">
            <line x1="12" y1="88" x2="96" y2="88" />
            <line x1="12" y1="88" x2="12" y2="8" />
            {frame.axes.points.map((point, index) => (
              <circle key={index} cx={12 + (point.x / frame.axes!.max) * 80} cy={88 - (point.y / frame.axes!.max) * 76} r="3" />
            ))}
          </svg>
        ) : null}
      </div>
      <p className="lesson-caption" data-testid="lesson-caption">
        {frame.caption}
      </p>
      {head.feedback && beat?.check ? <p className={`feedback ${head.feedback === "good" ? "good" : "retry"}`}>{head.feedback === "good" ? beat.check.praise : beat.check.gently}</p> : null}
      {head.holding && beat?.check ? (
        <div data-testid="your-turn">
          <AnswerArea item={checkItem(lesson, beat)} onAnswer={onAnswer} />
        </div>
      ) : null}
      <div className="lesson-controls">
        <button type="button" className="primary" data-testid="lesson-play-toggle" onClick={toggle} disabled={head.holding}>
          {head.playing ? "Pause" : "Play"}
        </button>
        <input
          className="lesson-scrub"
          data-testid="lesson-scrub"
          type="range"
          min={0}
          max={length}
          value={at}
          aria-label="Lesson progress"
          onChange={(event) => onScrub(Number(event.target.value))}
        />
        <button type="button" className="secondary" data-testid="replay-line" onClick={replayLine}>
          Replay line
        </button>
        <button type="button" className="secondary" data-testid="lesson-back" onClick={backOne}>
          Back
        </button>
        <button type="button" className="secondary" data-testid="replay-lesson" onClick={() => onScrub(0)}>
          Replay lesson
        </button>
      </div>
    </div>
  );
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function format(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function ModuleChoice({
  title,
  conceptTitle,
  quickTip,
  onWatch,
  onTip,
  onPlay,
  onBack,
}: {
  title: string;
  conceptTitle?: string;
  quickTip: boolean;
  onWatch?: () => void;
  onTip?: () => void;
  onPlay: () => void;
  onBack: () => void;
}) {
  return (
    <div className="screen" data-testid="module-choice">
      <button type="button" className="texty" onClick={onBack}>
        Back
      </button>
      <h1>{title}</h1>
      <div className="path-pick">
        <button type="button" className="path-button math" data-testid="start-playing" onClick={onPlay}>
          Start playing
        </button>
        {onWatch ? (
          <button type="button" className="watch-link" data-testid="watch-lesson" onClick={onWatch}>
            Watch the lesson{conceptTitle ? `: ${conceptTitle}` : ""}
          </button>
        ) : null}
        {quickTip && onTip ? (
          <button type="button" className={onWatch ? "secondary" : "path-button reading"} data-testid="quick-tip" onClick={onTip}>
            Quick tip
          </button>
        ) : null}
      </div>
    </div>
  );
}
