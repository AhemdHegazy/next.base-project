<?php

namespace App\Http\Requests\ProjectKind;

use App\Models\ProjectKind;
use Illuminate\Foundation\Http\FormRequest;

class StoreProjectKindRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', ProjectKind::class) ?? false;
    }

    public function rules(): array
    {
        return [
            // Short machine code that appears on timesheet rows next
            // to the project — uppercase convention matches "C"/"T".
            'code' => ['required', 'string', 'max:8', 'unique:project_kinds,code'],
            'name' => ['required', 'string', 'max:64'],
            'name_ar' => ['nullable', 'string', 'max:64'],
            'is_active' => ['nullable', 'boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:65535'],
        ];
    }
}
