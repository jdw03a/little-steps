import type { Content } from "../content/types";
import type { Profile } from "../model/types";
import type { Item } from "./items";
import { buildChallenge } from "./challenge";
import { mathGenerators } from "./generators/math";
import { readingGenerators } from "./generators/reading";
import { logicGenerators } from "./generators/logic";
import type { GenCtx } from "./generators/shared";
import { mulberry32 } from "./rng";

export const generators: Record<string, (ctx: GenCtx) => Item> = {
  ...mathGenerators,
  ...readingGenerators,
  ...logicGenerators,
};

export function unlockedLetterGroup(content: Content, profile: Profile): number {
  let group = 1;
  for (const template of content.templates) {
    if (template.generator !== "find-letter" && template.generator !== "letter-sound") continue;
    for (const [skillId, params] of Object.entries(template.skill_params ?? {})) {
      if (profile.skills[skillId]?.state === "mastered") group = Math.max(group, Number(params.group ?? 1));
    }
  }
  return group;
}

export function generateItem(
  content: Content,
  profile: Profile,
  request: { skillId: string; tier?: number; easier?: boolean; templateId?: string; challenge?: boolean; slot?: number },
  seed: number,
): Item {
  const skill = content.skillById[request.skillId];
  if (request.challenge && skill) {
    const ctx: GenCtx = {
      content,
      template: content.templatesBySkill[request.skillId]?.[0] ?? content.templates[0]!,
      skill,
      seed,
      tier: 2,
      easier: false,
      rng: mulberry32(seed),
      letterGroup: unlockedLetterGroup(content, profile),
      slot: request.slot,
    };
    return buildChallenge(ctx);
  }
  const options = content.templatesBySkill[request.skillId] ?? [];
  if (!skill || options.length === 0) throw new Error(`No template for ${request.skillId}`);
  const template = request.templateId
    ? options.find((item) => item.template_id === request.templateId) ?? options[seed % options.length]!
    : options[seed % options.length]!;
  const available = (template.tiers ?? [{ tier: 1 }]).map((tier) => tier.tier);
  let tier = request.easier ? Math.min(...available) : request.tier ?? 2;
  if (!available.includes(tier)) tier = available.includes(2) ? 2 : available[0]!;
  const generate = generators[template.generator];
  if (!generate) throw new Error(`No generator ${template.generator}`);
  const ctx: GenCtx = {
    content,
    template,
    skill,
    seed,
    tier,
    easier: !!request.easier,
    rng: mulberry32(seed),
    letterGroup: unlockedLetterGroup(content, profile),
    slot: request.slot,
  };
  const item = generate(ctx);
  item.tier = tier;
  item.easier = !!request.easier;
  return item;
}
