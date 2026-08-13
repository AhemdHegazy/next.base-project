<?php

namespace App\Http\Requests\Journey;

use App\Domain\Journey\ActivityConfig;
use App\Models\Activity;
use App\Models\RelatedValueSkill;
use App\Models\Skill;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * One polymorphic request for the student's step write endpoints. It resolves the
 * step's type and delegates to the matching rule set, in either `submit` (strict —
 * all required) or `draft` (lenient — everything nullable) mode. The mode is read
 * from the route so a single class serves both `/submit` and `/save`.
 *
 * `knowledge_map` needs seven fields; `attendance` needs nothing — so the rules
 * are intentionally NOT unified into one shape.
 *
 * Staged rollout: `knowledge_map` is the reference branch and is fully specified.
 * Types not yet migrated fall through to an empty rule set here and keep their
 * existing inline validation in StepController; each is moved into this class as
 * its component is migrated to the ActivityRenderer contract.
 */
class StepContentRequest extends FormRequest
{
    public function authorize(): bool
    {
        // Route is already behind auth:api + student middleware; ownership of the
        // submission is enforced in the controller.
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return match ($this->stepType()) {
            'knowledge_map' => $this->knowledgeMapRules($this->isStrict()),
            'reflection', 'reflection_space', 'reflection_ambassador' => $this->reflectionRules($this->isStrict()),
            default         => [], // handled by StepController until migrated
        };
    }

    /** Submit requires every field; draft (autosave) accepts partial content. */
    protected function isStrict(): bool
    {
        return str_ends_with(rtrim($this->path(), '/'), 'submit');
    }

    protected function stepType(): ?string
    {
        return Activity::whereKey($this->route('step'))->value('type');
    }

    /**
     * @return array<string, mixed>
     */
    private function knowledgeMapRules(bool $strict): array
    {
        $req = $strict ? 'required' : 'nullable';
        $textMin = $strict ? '|min:3' : '';

        return [
            'expectations'               => "{$req}|string{$textMin}|max:50000",
            'skill_id'                   => "{$req}|integer|exists:skills,id",
            'definition_and_goal'        => "{$req}|string{$textMin}|max:50000",
            'related_value_id'           => ['nullable', 'integer', 'exists:related_value_skills,id', $this->relatedValueBelongsToSkill()],
            'governing_principles'       => "{$req}|string{$textMin}|max:50000",
            'mature_behaviors'           => "{$req}|string{$textMin}|max:50000",
            'applied_contexts'           => $strict ? 'required|array|min:1' : 'nullable|array',
            'applied_contexts.*'         => ['string', Rule::in(ActivityConfig::KNOWLEDGE_MAP_CONTEXTS)],
            'improvement_after_applying' => "{$req}|string{$textMin}|max:50000",
        ];
    }

    /**
     * The chosen قيمة مرتبطة has to be one the chosen skill actually offers.
     *
     * A related value is filed under a skill domain (`category_id`) and
     * optionally under one skill. The worksheet offers the skill's own values
     * plus the domain-wide ones from that same domain — this closes the gap
     * where a crafted request stores a value from another skill or domain,
     * which `exists:` alone allows.
     */
    private function relatedValueBelongsToSkill(): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail): void {
            if (blank($value)) {
                return;
            }

            $skillId = $this->input('skill_id');

            // No skill chosen yet (a draft can be partial): nothing to check
            // against, and strict mode already rejects a missing skill_id.
            if (blank($skillId)) {
                return;
            }

            $skillCategoryId = Skill::whereKey($skillId)->value('category_id');
            $related = RelatedValueSkill::whereKey($value)->first(['skill_id', 'category_id']);

            // A missing row is the `exists` rule's error to report, not ours.
            if ($related === null || $skillCategoryId === null) {
                return;
            }

            $sameDomain = (int) $related->category_id === (int) $skillCategoryId;
            $forThisSkill = $related->skill_id === null || (int) $related->skill_id === (int) $skillId;

            if (! $sameDomain || ! $forThisSkill) {
                $fail('القيمة المرتبطة المختارة لا تتبع المهارة المختارة أو مجالها.');
            }
        };
    }

    /**
     * @return array<string, mixed>
     */
    private function reflectionRules(bool $strict): array
    {
        return [
            'text' => $strict
                ? 'required|string|min:10'
                : 'nullable|string|max:50000',
        ];
    }
}
