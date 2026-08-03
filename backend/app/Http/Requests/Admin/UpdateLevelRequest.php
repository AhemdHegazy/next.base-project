<?php

namespace App\Http\Requests\Admin;

use App\Http\Traits\ScopesLevelBands;
use App\Models\Level;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UpdateLevelRequest extends FormRequest
{
    use ScopesLevelBands;

    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'name_ar'       => 'sometimes|string|max:100',
            'name_en'       => 'sometimes|nullable|string|max:100',
            'description_ar' => 'nullable|string',
            'description_en' => 'nullable|string',
            // Raw points, not percent — see StoreLevelRequest.
            'min_score'     => 'sometimes|integer|min:0|max:5000',
            'max_score'     => 'sometimes|integer|min:0|max:5000|gte:min_score',
            'color'         => ['nullable', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'order'         => 'sometimes|integer|min:0',
            'type'          => ['sometimes', Rule::in(Level::TYPES)],
            'assessment_id' => 'nullable|required_if:type,assessment|integer|exists:assessments,id',
            'category_id'   => 'nullable|required_if:type,category|integer|exists:categories,id',
            'skill_id'      => 'nullable|required_if:type,skill|integer|exists:skills,id',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v) {
            $level = $this->route('level');
            $min   = (int) $this->input('min_score', $level->min_score);
            $max   = (int) $this->input('max_score', $level->max_score);

            $overlap = $this->overlappingBands($min, $max)
                ->where('id', '!=', $level->id)
                ->exists();

            if ($overlap) {
                $v->errors()->add('min_score', 'Score range overlaps with an existing level in the same scope.');
            }
        });
    }
}
