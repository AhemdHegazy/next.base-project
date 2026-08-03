<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class UpdateDepartmentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'area_id' => 'sometimes|exists:areas,id',
            'name_ar' => 'sometimes|string|max:255',
            'name_en' => 'sometimes|nullable|string|max:255',
        ];
    }
}
