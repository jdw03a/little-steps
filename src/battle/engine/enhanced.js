// Feature gate: scope hand-tuned battle engine enhancements to specific paths.
// Story Woods and Puzzle Peaks continue running the live e72cc88 engine until added here.
// Remove this gate (or add paths) when ready to roll out globally.
export const ENHANCED_PATHS = ["number-wilds"];

export function isEnhancedPath(pathId, forceEnhanced = false) {
  if (forceEnhanced) return true;
  return ENHANCED_PATHS.includes(pathId);
}
