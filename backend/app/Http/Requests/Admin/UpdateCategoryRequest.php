<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class UpdateCategoryRequest extends FormRequest
{
    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'name_ar'       => 'sometimes|string|max:255',
            'name_en'       => 'sometimes|nullable|string|max:255',
            'description_ar' => 'nullable|string',
            'description_en' => 'nullable|string',
            'color'         => 'nullable|string|max:9',
            'weight'        => 'sometimes|integer|min:1|max:255',
            'order'         => 'sometimes|integer|min:0',
        ];
    }
}
