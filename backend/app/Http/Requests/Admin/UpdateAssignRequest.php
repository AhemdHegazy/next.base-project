<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class UpdateAssignRequest extends FormRequest
{
    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'starts_at' => 'nullable|date',
            'ends_at'   => 'nullable|date|after:starts_at',
            'is_active' => 'sometimes|boolean',
        ];
    }
}
