<?php

namespace App\Http\Requests\Leave;

use App\Http\Requests\BaseFormRequest;
use App\Models\LeaveType;
use Illuminate\Validation\Rule;

class StoreLeaveTypeRequest extends BaseFormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', LeaveType::class) ?? false;
    }

    public function rules(): array
    {
        return [
            'code' => [
                'required',
                'string',
                'alpha_dash',
                'max:32',
                Rule::unique('leave_types', 'code')->whereNull('deleted_at'),
            ],
            'name_en' => ['required', 'string', 'max:64'],
            'name_ar' => ['sometimes', 'nullable', 'string', 'max:64'],
            'description' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'is_paid' => ['sometimes', 'boolean'],
            'requires_attachment' => ['sometimes', 'boolean'],
            'allow_half_day' => ['sometimes', 'boolean'],
            'allow_negative_balance' => ['sometimes', 'boolean'],
            'deduct_from_balance' => ['sometimes', 'boolean'],
            'default_days_per_year' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:365'],
            'color' => ['sometimes', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:65535'],
        ];
    }
}
