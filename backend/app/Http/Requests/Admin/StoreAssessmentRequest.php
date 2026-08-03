<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class StoreAssessmentRequest extends FormRequest
{
    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'title_ar'         => 'required|string|max:255',
            'title_en'         => 'nullable|string|max:255',
            'description_ar'   => 'nullable|string',
            'description_en'   => 'nullable|string',
            'duration_minutes' => 'nullable|integer|min:1|max:480',
            'pass_score'       => 'required|integer|min:0|max:100',
            'is_active'        => 'sometimes|boolean',
        ];
    }
}
