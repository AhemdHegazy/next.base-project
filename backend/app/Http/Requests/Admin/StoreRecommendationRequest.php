<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class StoreRecommendationRequest extends FormRequest
{
    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'title_ar'      => 'required|string|max:255',
            'title_en'      => 'nullable|string|max:255',
            'body_ar'       => 'required|string',
            'body_en'       => 'nullable|string',
            'assessment_id' => 'nullable|exists:assessments,id',
            'category_id'   => 'nullable|exists:categories,id',
            'skill_id'      => 'nullable|exists:skills,id',
            'level_id'      => 'nullable|exists:levels,id',
            'min_score'     => 'required|integer|min:0|max:100',
            'max_score'     => 'required|integer|min:0|max:100|gte:min_score',
            'type'          => 'required|in:improvement,maintenance,excellence',
            'is_active'     => 'sometimes|boolean',
        ];
    }
}
