<?php

namespace App\Http\Requests\Leave;

use App\Http\Requests\BaseFormRequest;
use App\Models\LeaveRequest;

/**
 * Owner edit of a still-pending request (JSON body; attachment changes
 * go through the dedicated attachment endpoints).
 */
class UpdateLeaveRequestRequest extends BaseFormRequest
{
    public function authorize(): bool
    {
        $leaveRequest = $this->route('leaveRequest');

        return $leaveRequest instanceof LeaveRequest
            && ($this->user()?->can('update', $leaveRequest) ?? false);
    }

    public function rules(): array
    {
        return [
            'leave_type_id' => ['sometimes', 'uuid', 'exists:leave_types,id'],
            'start_date' => [
                'sometimes',
                'date_format:Y-m-d',
                'after_or_equal:'.now()->subDays(90)->toDateString(),
                'before_or_equal:'.now()->addYears(2)->toDateString(),
            ],
            'end_date' => ['sometimes', 'date_format:Y-m-d', 'required_with:start_date', 'after_or_equal:start_date'],
            'start_half_day' => ['sometimes', 'boolean'],
            'end_half_day' => ['sometimes', 'boolean'],
            'reason' => ['sometimes', 'string', 'min:3', 'max:2000'],
        ];
    }
}
