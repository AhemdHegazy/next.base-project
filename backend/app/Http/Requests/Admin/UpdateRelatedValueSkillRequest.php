<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class UpdateRelatedValueSkillRequest extends FormRequest
{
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
}
