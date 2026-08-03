<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateQuestionRequest extends FormRequest
{
    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'text_ar'           => 'sometimes|string',
            'text_en'           => 'sometimes|nullable|string',
            'points'            => 'sometimes|integer|min:1|max:10',
            // Must stay within the route domain — see StoreQuestionRequest.
            'skill_id'          => [
                'required',
                Rule::exists('skills', 'id')->where(
                    fn ($q) => $q->where('category_id', $this->route('category')?->id)
                ),
            ],
            'level_id'          => 'nullable|exists:levels,id',
            'explanation_ar'    => 'nullable|string',
            'explanation_en'    => 'nullable|string',
            'is_active'         => 'sometimes|boolean',
            'options'           => 'nullable|array',
            'options.*.text_ar' => 'required_with:options|string',
            'options.*.text_en' => 'nullable|string',
            'options.*.weight'  => 'sometimes|integer|min:0|max:10',
            'options.*.type'    => 'sometimes|nullable|in:positive,negative',
        ];
    }

    public function messages(): array
    {
        return [
            'skill_id.exists' => 'المهارة المختارة لا تنتمي إلى هذا المجال.',
        ];
    }
}
