import type { Content } from "../content/types";
import type { PlannedItem, Profile } from "../model/types";
import { dayIndex } from "./dates";

export function shouldOfferBreak(consecutiveMisses: number): boolean {
  return consecutiveMisses >= 3;
}

/** A mash before the prompt has been heard is not scored. */
export function isTooFast(responseMs: number, audioFinished: boolean): boolean {
  return responseMs < 450 && !audioFinished;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function planSession(content: Content, profile: Profile, today: string, sessionItems: number, focusSkillId?: string | null): PlannedItem[] {
  if (focusSkillId && content.skillById[focusSkillId]) {
    const easier = !!profile.skills[focusSkillId]?.step_back;
    return Array.from({ length: 8 }, (_, index) => ({
      skill_id: focusSkillId,
      tier: easier || index % 3 === 2 ? 1 : 2,
      easier,
      reason: "focus" as const,
    }));
  }
  const [minItems, maxItems] = content.rules.session.items_range;
  const total = clamp(sessionItems, minItems, maxItems);
  const order = dayIndex(today) % 2 === 0 ? ["Reading", "Math"] : ["Math", "Reading"];
  const firstCount = Math.ceil(total / 2);
  const counts: Record<string, number> = { [order[0]!]: firstCount, [order[1]!]: total - firstCount };
  const items = order.flatMap((subject) => planBlock(content, profile, today, subject, counts[subject] ?? 0));
  return applyEasyFinish(items);
}

function planBlock(content: Content, profile: Profile, today: string, subject: string, count: number): PlannedItem[] {
  if (count <= 0) return [];
  const inSubject = content.skills.filter((skill) => skill.subject === subject);
  const due = inSubject.filter((skill) => {
    const state = profile.skills[skill.id];
    return state?.state === "mastered" && !!state.review && state.review.next_due <= today;
  });
  const practicing = inSubject.filter((skill) => profile.skills[skill.id]?.state === "practicing");
  const reviewSlots: PlannedItem[] = [];
  for (const skill of due) {
    for (let i = 0; i < content.rules.spaced_review.items_per_review; i++) {
      reviewSlots.push({ skill_id: skill.id, tier: 2, easier: false, reason: "review", review: true });
    }
  }
  const keepPractice = Math.min(4, Math.max(practicing.length, due.length === 0 ? count : 0));
  const reviewBudget = Math.min(reviewSlots.length, Math.max(0, count - Math.min(keepPractice, count)));
  const chosenReview = reviewSlots.slice(0, reviewBudget);
  const practiceCount = count - chosenReview.length;
  const practice: PlannedItem[] = [];
  const source = practicing.length > 0 ? practicing : due;
  if (source.length === 0 && inSubject.length > 0) {
    const fallback = inSubject[0]!;
    for (let i = 0; i < practiceCount; i++) {
      practice.push({ skill_id: fallback.id, tier: 1, easier: true, reason: "practice" });
    }
  } else {
    for (let i = 0; i < practiceCount; i++) {
      const skill = source[i % source.length]!;
      const easier = !!profile.skills[skill.id]?.step_back || practicing.length === 0;
      practice.push({
        skill_id: skill.id,
        tier: easier ? 1 : 2,
        easier,
        reason: practicing.length === 0 ? "easy-finish" : "practice",
      });
    }
  }
  const out: PlannedItem[] = [];
  const reviews = chosenReview.slice();
  const practices = practice.slice();
  while (reviews.length > 0 || practices.length > 0) {
    if (practices.length > 0) out.push(practices.shift()!);
    if (reviews.length > 0) out.push(reviews.shift()!);
  }
  return out.slice(0, count);
}

function applyEasyFinish(items: PlannedItem[]): PlannedItem[] {
  if (items.length < 4) return items;
  return items.map((item, index) => {
    if (index < items.length - 2 || item.review) return item;
    return { ...item, tier: 1, easier: true, reason: "easy-finish" };
  });
}

export function firstSubject(content: Content, profile: Profile, today: string, sessionItems: number): string | null {
  const plan = planSession(content, profile, today, sessionItems);
  const skill = plan[0] ? content.skillById[plan[0].skill_id] : undefined;
  return skill?.subject ?? null;
}
