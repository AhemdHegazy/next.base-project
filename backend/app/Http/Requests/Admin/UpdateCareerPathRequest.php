<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class UpdateCareerPathRequest extends FormRequest
{
    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'category_id' => 'sometimes|required|exists:categories,id',
            'name'        => 'sometimes|required|string|max:255',
            'icon'        => 'nullable|string|max:100',
            'type'        => 'sometimes|required|in:path,role',
            'order'       => 'sometimes|integer|min:0',
        ];
    }
}
