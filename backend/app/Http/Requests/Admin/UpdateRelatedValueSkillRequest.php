<?php

namespace App\Http\Requests\Admin;

use App\Http\Requests\Admin\Concerns\ChecksRelatedValueDomain;
use App\Models\RelatedValueSkill;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;

class UpdateRelatedValueSkillRequest extends FormRequest
{
    use ChecksRelatedValueDomain;

    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'category_id' => 'sometimes|required|exists:categories,id',
            'skill_id'    => 'nullable|exists:skills,id',
            'title'       => 'sometimes|required|string|max:255',
            'icon'        => 'nullable|string|max:100',
            'type'        => 'sometimes|required|string|max:100',
            'order'       => 'sometimes|integer|min:0',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            // A PATCH may send either half, so each effective value is the
            // submitted one falling back to what the row already holds.
            // `has`, not `filled`: an explicit skill_id:null means "clear it".
            $current = $this->route('related_value_skill');
            $current = $current instanceof RelatedValueSkill ? $current : null;

            $categoryId = $this->filled('category_id')
                ? (int) $this->input('category_id')
                : $current?->category_id;

            $skillId = $this->has('skill_id')
                ? ($this->filled('skill_id') ? (int) $this->input('skill_id') : null)
                : $current?->skill_id;

            $this->failWhenSkillIsOutsideDomain($validator, $categoryId, $skillId === null ? null : (int) $skillId);
        });
    }
}
