export interface BattleConfig {
  unitId?: string;
  path?: "number-wilds" | "story-woods" | "puzzle-peaks";
  unitIndex?: number;
  unitCount?: number;
  isLastUnitBeforeBoss?: boolean;
  gear?: "oak_sword" | "hunter_bow" | "crystal_staff" | "flame_blade";
  outcome?: "win" | "lose";
  reducedMotion?: boolean;
  muted?: boolean;
  assetBaseUrl?: string;
  signal?: AbortSignal;
}

export interface BattleEngineResult {
  completed: boolean;
  skipped: boolean;
  outcome: "win" | "lose";
  duration: number;
  fallbackUsed: boolean;
}

export function mountBattle(container: HTMLElement, config?: BattleConfig): Promise<BattleEngineResult>;
export function isWebGLAvailable(): boolean;
export function unlockBattleAudio(): unknown;
export function generateFight(config?: BattleConfig): {
  config: Record<string, unknown> & { variant: string; scale: number; family: string; isLastUnitBeforeBoss: boolean };
  duration: number;
  theme: string;
  evaluate: (t: number) => {
    heroHp: number;
    enemyHp: number;
    enemy: { x: number };
    camera: { shake: number };
    taunt: { text: string } | null;
    shatterTrigger: boolean;
    dissolveTrigger: boolean;
    crumbleTrigger: boolean;
    hero: { pose: Record<string, unknown> };
  };
};
export function selectVariantForUnit(familyId: string, unitIndex?: number, unitCount?: number): string;
