import { useEffect, useRef, useState } from "react";
import { playSfx, unlockSfx } from "../audio/sfx";
import type { BattleLoadout, MonsterConfig } from "../battle/catalog";
import type { BattleOutcome } from "../battle/outcome";
import { evaluateChoreography, STAGE } from "../battle/rig/choreography.js";
import { renderBattleFrame } from "../battle/rig/rig-renderer.js";
import { rigArtUrl, rigCaptions, rigDurationMs, rigModeForOutcome, rigSfxCues } from "../battle/rig/rigBattle";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${src}`));
    img.src = src;
  });
}

export function RigBattleStage({
  outcome,
  sound,
  runId,
  onFinished,
  onLoadFailed,
}: {
  monster?: MonsterConfig;
  loadout?: BattleLoadout;
  outcome: BattleOutcome;
  sound: boolean;
  runId: number;
  onFinished?: () => void;
  onLoadFailed?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const finishedRef = useRef(onFinished);
  finishedRef.current = onFinished;
  const failedRef = useRef(onLoadFailed);
  failedRef.current = onLoadFailed;
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const outcomeRef = useRef(outcome);
  outcomeRef.current = outcome;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    unlockSfx();
    let cancelled = false;
    let raf = 0;
    const mode = rigModeForOutcome(outcome);
    const duration = rigDurationMs(outcome) / 1000;
    const cues = rigSfxCues(outcome);
    const played = new Set<number>();

    void Promise.all([loadImage(rigArtUrl("hero-atlas.png")), loadImage(rigArtUrl("skel-atlas.png"))])
      .then(([heroAtlas, skelAtlas]) => {
        if (cancelled) return;
        setReady(true);
        const start = performance.now();
        const step = (now: number) => {
          if (cancelled) return;
          const t = Math.min(duration, (now - start) / 1000);
          const state = evaluateChoreography(mode, t);
          const labels = rigCaptions(mode, t, outcomeRef.current);
          state.caption = labels.caption;
          state.styleNote = labels.styleNote;
          cues.forEach((cue, index) => {
            if (t >= cue.t && !played.has(index)) {
              played.add(index);
              for (const name of cue.sfx) playSfx(name, soundRef.current);
            }
          });
          renderBattleFrame(ctx, state, heroAtlas, skelAtlas, false);
          if (t >= duration) {
            finishedRef.current?.();
            return;
          }
          raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      })
      .catch(() => {
        if (!cancelled) failedRef.current?.();
      });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [outcome.result, outcome.threeStar, runId]);

  return (
    <canvas
      ref={canvasRef}
      className="battle-canvas rig-battle"
      width={STAGE.W}
      height={STAGE.H}
      data-testid="battle-canvas"
      data-rig={ready ? "ready" : "loading"}
      data-rig-mode={rigModeForOutcome(outcome)}
    />
  );
}
