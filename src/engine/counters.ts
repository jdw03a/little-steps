/** How high one bin can go. Always past the target, so plus does not stop on the answer. */
export function binCeiling(target: number): number {
  return Math.max(20, target + 5);
}
