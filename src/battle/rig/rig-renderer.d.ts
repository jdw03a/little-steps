import type { RigBattleState } from "./choreography";

export function renderBattleFrame(
  ctx: CanvasRenderingContext2D,
  state: RigBattleState,
  heroImg: CanvasImageSource,
  skelImg: CanvasImageSource,
  showPivots?: boolean,
): void;
