<?php

namespace App\Http\Requests\Leave;

use App\Http\Requests\BaseFormRequest;
use App\Models\LeaveRequest;

/** Reviewer sends the request back — must say what should change. */
class RequestLeaveModificationRequest extends BaseFormRequest
{
    public function authorize(): bool
    {
        $leaveRequest = $this->route('leaveRequest');

        return $leaveRequest instanceof LeaveRequest
            && ($this->user()?->can('review', $leaveRequest) ?? false);
    }

    public function rules(): array
    {
        return [
            'modification_message' => ['required', 'string', 'min:3', 'max:2000'],
        ];
    }
}
