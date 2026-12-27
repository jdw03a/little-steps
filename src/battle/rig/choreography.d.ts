export const STAGE: { W: number; H: number; GROUND: number };

export function evaluateChoreography(mode: string, rawT: number): RigBattleState;

export interface RigBattleState {
  t: number;
  duration: number;
  mode: string;
  hero: {
    x: number;
    lift: number;
    rot: number;
    pose: Record<string, number | boolean>;
    hp: number;
    maxHp: number;
    flash: number;
    shieldGlow: number;
  };
  enemy: {
    x: number;
    lift: number;
    rot: number;
    pose: Record<string, number | boolean>;
    weapon: string;
    hp: number;
    maxHp: number;
    flash: number;
    alpha: number;
    staffGlow: number;
  };
  caption: string;
  styleNote: string;
  camera: { shake: number; flash: number; scroll: number };
}
