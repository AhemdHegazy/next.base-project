import { describe, expect, it } from 'vitest';
import {
  relatedValueMatchesSkill,
  relatedValueStillValid,
  relatedValuesForSkill,
  type RelatedValueDomainRef,
  type SkillDomainRef,
} from '@/lib/knowledge-map-related-values';

// Domain 1 = المهارات الذهنية, domain 2 = المهارات الرقمية.
const skills: SkillDomainRef[] = [
  { id: 3, category_id: 1 }, // الإبداع والابتكار
  { id: 1, category_id: 1 }, // التحليل النقدي
  { id: 5, category_id: 2 }, // التعلم والتفاعل الرقمي
];

const ownValue: RelatedValueDomainRef = { id: 10, skill_id: 3, category_id: 1 };
const siblingSkillValue: RelatedValueDomainRef = { id: 11, skill_id: 1, category_id: 1 };
const sameDomainWide: RelatedValueDomainRef = { id: 12, skill_id: null, category_id: 1 };
const otherDomainWide: RelatedValueDomainRef = { id: 13, skill_id: null, category_id: 2 };
const otherDomainSkill: RelatedValueDomainRef = { id: 14, skill_id: 5, category_id: 2 };
/** Mis-filed row: points at a domain-1 skill but is filed under domain 2. */
const misfiled: RelatedValueDomainRef = { id: 15, skill_id: 3, category_id: 2 };

const all = [ownValue, siblingSkillValue, sameDomainWide, otherDomainWide, otherDomainSkill, misfiled];

describe('relatedValuesForSkill', () => {
  it("offers the skill's own values plus the domain-wide ones from its domain", () => {
    expect(relatedValuesForSkill(all, skills, 3).map((v) => v.id)).toEqual([10, 12]);
  });

  it('excludes values bound to another skill in the same domain', () => {
    expect(relatedValuesForSkill(all, skills, 3)).not.toContain(siblingSkillValue);
  });

  it('excludes domain-wide values belonging to another domain', () => {
    expect(relatedValuesForSkill(all, skills, 3)).not.toContain(otherDomainWide);
  });

  it('excludes everything from another domain', () => {
    expect(relatedValuesForSkill(all, skills, 5).map((v) => v.id)).toEqual([13, 14]);
  });

  it('excludes a value filed under a domain its own skill does not belong to', () => {
    // «أخصائي مواطنه» in the real data: skill_id 3 (domain 1) but category_id 2.
    expect(relatedValuesForSkill(all, skills, 3)).not.toContain(misfiled);
  });

  it('offers nothing until a skill is chosen', () => {
    expect(relatedValuesForSkill(all, skills, null)).toEqual([]);
  });

  it('offers nothing for a skill missing from the options', () => {
    expect(relatedValuesForSkill(all, skills, 999)).toEqual([]);
  });
});

describe('relatedValueStillValid', () => {
  it('keeps a value that is valid for the new skill', () => {
    // Domain-wide in domain 1 survives a move between two domain-1 skills.
    expect(relatedValueStillValid(all, skills, 12, 1)).toBe(true);
  });

  it('drops a domain-wide value when the new skill is in another domain', () => {
    expect(relatedValueStillValid(all, skills, 12, 5)).toBe(false);
  });

  it('drops a skill-specific value when the skill changes', () => {
    expect(relatedValueStillValid(all, skills, 10, 1)).toBe(false);
  });

  it('drops any selection when the skill is cleared', () => {
    expect(relatedValueStillValid(all, skills, 10, null)).toBe(false);
  });

  it('treats an empty or unknown selection as nothing to drop', () => {
    expect(relatedValueStillValid(all, skills, '', 5)).toBe(true);
    expect(relatedValueStillValid(all, skills, null, 5)).toBe(true);
    expect(relatedValueStillValid(all, skills, 9999, 5)).toBe(true);
  });

  it('compares ids across string and number forms', () => {
    // The worksheet keeps related_value_id as a string in form state.
    expect(relatedValueStillValid(all, skills, '12', 1)).toBe(true);
    expect(relatedValueStillValid(all, skills, '12', 5)).toBe(false);
  });
});

describe('relatedValueMatchesSkill', () => {
  it('is false for every value when no skill is chosen', () => {
    for (const value of all) {
      expect(relatedValueMatchesSkill(value, skills, null)).toBe(false);
    }
  });
});
