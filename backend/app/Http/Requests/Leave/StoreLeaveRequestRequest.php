<?php

namespace App\Http\Requests\Leave;

use App\Http\Requests\BaseFormRequest;
use App\Models\LeaveRequest;

/**
 * Submit a new leave request. The employee is ALWAYS resolved from the
 * authenticated user in the controller — an employee_id in the body is
 * ignored (never mass-assigned).
 *
 * Cross-field rules that depend on the leave type's config (half-day
 * support, required attachment, balance, overlap) live in
 * LeaveRequestService where they run inside the transaction.
 */
class StoreLeaveRequestRequest extends BaseFormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', LeaveRequest::class) ?? false;
    }

    public function rules(): array
    {
        return [
            'leave_type_id' => ['required', 'uuid', 'exists:leave_types,id'],
            // Retroactive submissions (e.g. sick leave filed afterwards)
            // are allowed up to 90 days back; bookings up to 2 years out.
            'start_date' => [
                'required',
                'date_format:Y-m-d',
                'after_or_equal:'.now()->subDays(90)->toDateString(),
                'before_or_equal:'.now()->addYears(2)->toDateString(),
            ],
            'end_date' => [
                'required',
                'date_format:Y-m-d',
                'after_or_equal:start_date',
                'before_or_equal:'.now()->addYears(2)->addDays(365)->toDateString(),
            ],
            // Multipart form values: send 1 / 0.
            'start_half_day' => ['sometimes', 'boolean'],
            'end_half_day' => ['sometimes', 'boolean'],
            'reason' => ['required', 'string', 'min:3', 'max:2000'],
            'attachment' => ['nullable', 'file', 'max:10240', 'mimes:pdf,png,jpg,jpeg,webp'],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator): void {
            $start = $this->input('start_date');
            $end = $this->input('end_date');

            if ($start && $end && strtotime($end) - strtotime($start) > 365 * 86400) {
                $validator->errors()->add('end_date', 'A leave request cannot span more than 365 days.');
            }
        });
    }
}
