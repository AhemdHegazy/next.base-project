<?php

namespace App\Http\Requests\Admin\Concerns;

use App\Models\Skill;
use Illuminate\Contracts\Validation\Validator;

/**
 * A قيمة مرتبطة may only link a skill from its own domain.
 *
 * `category_id` and `skill_id` are validated independently, so nothing stops a
 * value filed under المهارات الاجتماعية from pointing at a skill in المهارات
 * الذهنية. The student worksheet scopes strictly by domain, so such a row is
 * invisible everywhere — it just sits in the table looking configured.
 *
 * The admin panel already restricts its dropdown to the current domain's
 * skills; this closes the same gap on the API.
 */
trait ChecksRelatedValueDomain
{
    /**
     * Both ids are the *effective* ones: on a PATCH that sends only one half,
     * the caller falls the other back to what the row already holds. Checking
     * only the submitted keys would let "move this value to another domain"
     * through, since such a request carries no skill_id at all.
     */
    protected function failWhenSkillIsOutsideDomain(Validator $validator, ?int $categoryId, ?int $skillId): void
    {
        // A skill-less value is domain-wide by design, and a missing domain is
        // the `required`/`exists` rules' error to report rather than ours.
        if ($skillId === null || $categoryId === null) {
            return;
        }

        $skillCategoryId = Skill::whereKey($skillId)->value('category_id');

        if ($skillCategoryId === null || (int) $skillCategoryId === (int) $categoryId) {
            return;
        }

        $validator->errors()->add('skill_id', 'المهارة المختارة لا تتبع المجال المحدد.');
    }
}
