/**
 * Which القيم المرتبطة a knowledge_map worksheet may offer for a chosen skill.
 *
 * A related value is always filed under a skill domain (`category_id`, required)
 * and optionally under one skill (`skill_id`, nullable). A row with no skill is
 * a domain-wide value: offered for every skill in that domain — and only that
 * domain.
 *
 * knowledge_map renders through two mutually exclusive paths (the standard
 * worksheet and the visual canvas), each with its own filter and its own reset.
 * Four copies of this rule is how they drifted apart, so it lives here once.
 */

/** The subset of a skill option this rule needs. */
export interface SkillDomainRef {
  id: number;
  category_id: number;
}

/** The subset of a related-value option this rule needs. */
export interface RelatedValueDomainRef {
  id: number;
  /** null ⇒ a domain-wide value, offered for every skill in `category_id`. */
  skill_id: number | null;
  category_id: number;
}

function categoryOfSkill(skills: readonly SkillDomainRef[], skillId: number | null): number | null {
  if (skillId == null) return null;
  return skills.find((skill) => skill.id === skillId)?.category_id ?? null;
}

/**
 * True when `value` may be offered for `skillId`.
 *
 * Both arms are scoped to the skill's domain, so a value filed under one domain
 * never surfaces under another — including the case where a value points at a
 * skill from a different domain than the one it is filed under.
 */
export function relatedValueMatchesSkill(
  value: RelatedValueDomainRef,
  skills: readonly SkillDomainRef[],
  skillId: number | null,
): boolean {
  const categoryId = categoryOfSkill(skills, skillId);
  if (categoryId == null) return false;
  if (value.category_id !== categoryId) return false;

  return value.skill_id === skillId || value.skill_id == null;
}

/**
 * The values offered for the chosen skill: that skill's own, plus the
 * domain-wide ones from the same domain.
 *
 * Returns an empty list when no skill is chosen — without a skill there is no
 * domain to scope by, and showing every domain-wide value across all four
 * domains is exactly the bug this replaces.
 */
export function relatedValuesForSkill<T extends RelatedValueDomainRef>(
  values: readonly T[],
  skills: readonly SkillDomainRef[],
  skillId: number | null,
): T[] {
  if (skillId == null) return [];
  return values.filter((value) => relatedValueMatchesSkill(value, skills, skillId));
}

/**
 * Whether an already-chosen value survives a change of skill.
 *
 * Nothing chosen survives trivially; anything else has to satisfy the same rule
 * against the new skill, otherwise the student keeps a selection they can no
 * longer see in the list.
 */
export function relatedValueStillValid(
  values: readonly RelatedValueDomainRef[],
  skills: readonly SkillDomainRef[],
  chosenValueId: string | number | null | undefined,
  nextSkillId: number | null,
): boolean {
  if (chosenValueId === '' || chosenValueId == null) return true;

  const chosen = values.find((value) => String(value.id) === String(chosenValueId));
  if (!chosen) return true;

  return relatedValueMatchesSkill(chosen, skills, nextSkillId);
}
