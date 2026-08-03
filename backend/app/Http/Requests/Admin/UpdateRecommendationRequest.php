<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class UpdateRecommendationRequest extends FormRequest
{
    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'title_ar'      => 'sometimes|string|max:255',
            'title_en'      => 'sometimes|nullable|string|max:255',
            'body_ar'       => 'sometimes|string',
            'body_en'       => 'sometimes|nullable|string',
            'assessment_id' => 'nullable|exists:assessments,id',
            'category_id'   => 'nullable|exists:categories,id',
            'skill_id'      => 'nullable|exists:skills,id',
            'level_id'      => 'nullable|exists:levels,id',
            'min_score'     => 'sometimes|integer|min:0|max:100',
            'max_score'     => 'sometimes|integer|min:0|max:100|gte:min_score',
            'type'          => 'sometimes|in:improvement,maintenance,excellence',
            'is_active'     => 'sometimes|boolean',
        ];
    }
}
