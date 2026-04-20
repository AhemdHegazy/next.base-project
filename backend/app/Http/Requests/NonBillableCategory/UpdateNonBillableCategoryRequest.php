<?php

namespace App\Http\Requests\NonBillableCategory;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateNonBillableCategoryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('update', $this->route('non_billable_category')) ?? false;
    }

    public function rules(): array
    {
        $id = $this->route('non_billable_category')?->id;

        return [
            'name_en' => ['sometimes', 'required', 'string', 'max:64'],
            'name_ar' => ['sometimes', 'nullable', 'string', 'max:64'],
            'key' => ['sometimes', 'string', 'max:32', Rule::unique('non_billable_categories', 'key')->ignore($id)],
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:65535'],
        ];
    }
}
