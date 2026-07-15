<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class StoreRelatedValueSkillRequest extends FormRequest
{
    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'category_id' => 'required|exists:categories,id',
            'skill_id'    => 'nullable|exists:skills,id',
            'title'       => 'required|string|max:255',
            'icon'        => 'nullable|string|max:100',
            'type'        => 'required|string|max:100',
            'order'       => 'sometimes|integer|min:0',
        ];
    }
}
