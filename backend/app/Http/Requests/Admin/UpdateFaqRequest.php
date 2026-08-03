<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class UpdateFaqRequest extends FormRequest
{
    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'question_ar' => 'sometimes|required|string|max:255',
            'question_en' => 'nullable|string|max:255',
            'answer_ar'   => 'sometimes|required|string|max:5000',
            'answer_en'   => 'nullable|string|max:5000',
            'order'       => 'sometimes|integer|min:0',
            'is_active'   => 'sometimes|boolean',
        ];
    }
}
