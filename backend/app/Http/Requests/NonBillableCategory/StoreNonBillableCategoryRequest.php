<?php

namespace App\Http\Requests\NonBillableCategory;

use App\Models\NonBillableCategory;
use Illuminate\Foundation\Http\FormRequest;

class StoreNonBillableCategoryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', NonBillableCategory::class) ?? false;
    }

    public function rules(): array
    {
        return [
            'name_en' => ['required', 'string', 'max:64'],
            'name_ar' => ['nullable', 'string', 'max:64'],
            'key' => ['nullable', 'string', 'max:32', 'unique:non_billable_categories,key'],
            'is_active' => ['nullable', 'boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:65535'],
        ];
    }
}
