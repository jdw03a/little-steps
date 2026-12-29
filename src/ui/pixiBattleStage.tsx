import { useEffect, useRef, useState } from "react";
import { unlockSfx } from "../audio/sfx";
import type { UnitBattleSpec } from "../battle/engineBattle";

export function PixiBattleStage({
  spec,
  sound,
  runId,
  onFinished,
  onLoadFailed,
}: {
  spec: UnitBattleSpec;
  sound: boolean;
  runId: number;
  onFinished?: () => void;
  onLoadFailed?: () => void;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const finishedRef = useRef(onFinished);
  finishedRef.current = onFinished;
  const failedRef = useRef(onLoadFailed);
  failedRef.current = onLoadFailed;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    unlockSfx();
    const abort = new AbortController();
    let cancelled = false;
    setReady(false);

    void (async () => {
      try {
        const engine = await import("../battle/engine/index.js");
        engine.unlockBattleAudio();
        if (cancelled) return;
        setReady(true);
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const result = await engine.mountBattle(host, {
          unitId: spec.unitId,
          path: spec.path,
          unitIndex: spec.unitIndex,
          unitCount: spec.unitCount,
          isLastUnitBeforeBoss: spec.isLastUnitBeforeBoss,
          gear: spec.gear,
          outcome: spec.outcome,
          reducedMotion,
          muted: !sound,
          assetBaseUrl: import.meta.env.BASE_URL,
          signal: abort.signal,
        });
        if (cancelled) return;
        if (result.fallbackUsed) {
          failedRef.current?.();
          return;
        }
        finishedRef.current?.();
      } catch {
        if (!cancelled) failedRef.current?.();
      }
    })();

    return () => {
      cancelled = true;
      abort.abort();
    };
  }, [runId, sound, spec.gear, spec.isLastUnitBeforeBoss, spec.outcome, spec.path, spec.unitCount, spec.unitId, spec.unitIndex]);

  return (
    <div
      ref={hostRef}
      className="pixi-battle-stage"
      data-testid="battle-canvas"
      data-engine={ready ? "ready" : "loading"}
      data-engine-path={spec.path}
      data-engine-gear={spec.gear}
      data-engine-outcome={spec.outcome}
      data-engine-ending={spec.isLastUnitBeforeBoss ? "destroy" : "flee"}
    />
  );
}
