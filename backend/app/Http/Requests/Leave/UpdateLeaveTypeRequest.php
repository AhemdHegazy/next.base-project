<?php

namespace App\Http\Requests\Leave;

use App\Http\Requests\BaseFormRequest;
use App\Models\LeaveType;
use Illuminate\Validation\Rule;

/**
 * Config changes only shape FUTURE submissions — historical requests
 * keep their persisted totals and reservations (see days_by_year).
 */
class UpdateLeaveTypeRequest extends BaseFormRequest
{
    public function authorize(): bool
    {
        $leaveType = $this->route('leaveType');

        return $leaveType instanceof LeaveType
            && ($this->user()?->can('update', $leaveType) ?? false);
    }

    public function rules(): array
    {
        /** @var LeaveType $leaveType */
        $leaveType = $this->route('leaveType');

        return [
            'code' => [
                'sometimes',
                'string',
                'alpha_dash',
                'max:32',
                Rule::unique('leave_types', 'code')->ignore($leaveType->id)->whereNull('deleted_at'),
            ],
            'name_en' => ['sometimes', 'string', 'max:64'],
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
