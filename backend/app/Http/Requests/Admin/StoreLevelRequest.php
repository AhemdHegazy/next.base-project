<?php

namespace App\Http\Requests\Admin;

use App\Http\Traits\ScopesLevelBands;
use App\Models\Level;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StoreLevelRequest extends FormRequest
{
    use ScopesLevelBands;

    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'name_ar'       => 'required|string|max:100',
            'name_en'       => 'nullable|string|max:100',
            'description_ar' => 'nullable|string',
            'description_en' => 'nullable|string',
            // Raw points, not percent: a 40-item assessment tops out at 200 and
            // the ceiling scales with question count. 5000 is 1000 items × 5.
            'min_score'     => 'required|integer|min:0|max:5000',
            'max_score'     => 'required|integer|min:0|max:5000|gte:min_score',
            'color'         => ['nullable', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'order'         => 'required|integer|min:0',
            'type'          => ['required', Rule::in(Level::TYPES)],
            'assessment_id' => 'nullable|required_if:type,assessment|integer|exists:assessments,id',
            'category_id'   => 'nullable|required_if:type,category|integer|exists:categories,id',
            'skill_id'      => 'nullable|required_if:type,skill|integer|exists:skills,id',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v) {
            $min = (int) $this->input('min_score');
            $max = (int) $this->input('max_score');

            if ($this->overlappingBands($min, $max)->exists()) {
                $v->errors()->add('min_score', 'Score range overlaps with an existing level in the same scope.');
            }
        });
    }
}
