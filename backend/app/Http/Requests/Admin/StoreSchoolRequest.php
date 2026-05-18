<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class StoreSchoolRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'department_id' => 'required|exists:departments,id',
            'area_id'       => 'required|exists:areas,id',
            'name_ar'       => 'required|string|max:255',
            'name_en'       => 'required|string|max:255',
            'address'       => 'nullable|string|max:500',
        ];
    }
}
