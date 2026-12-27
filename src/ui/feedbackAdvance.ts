export const FEEDBACK_ADVANCE_MS = { good: 1000, show: 1650 } as const;

export function feedbackAdvanceMs(feedback: "good" | "retry" | "show" | null): number | null {
  if (feedback === "good") return FEEDBACK_ADVANCE_MS.good;
  if (feedback === "show") return FEEDBACK_ADVANCE_MS.show;
  return null;
}
