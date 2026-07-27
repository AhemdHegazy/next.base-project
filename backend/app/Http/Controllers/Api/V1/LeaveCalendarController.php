<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\LeaveRequestStatus;
use App\Http\Controllers\Controller;
use App\Models\LeaveRequest;
use App\Services\LeaveCalendarService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Team leave calendar. Role scoping + privacy trimming live in
 * LeaveCalendarService — the payload never contains reasons,
 * attachments or review messages.
 */
class LeaveCalendarController extends Controller
{
    public function __construct(
        private readonly LeaveCalendarService $calendar,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', LeaveRequest::class);

        $validated = $request->validate([
            'start' => ['required', 'date_format:Y-m-d'],
            'end' => ['required', 'date_format:Y-m-d', 'after_or_equal:start'],
            'department' => ['sometimes', 'nullable', 'string', 'max:64'],
            'leave_type_id' => ['sometimes', 'nullable', 'uuid'],
            'employee_id' => ['sometimes', 'nullable', 'uuid'],
            'status' => ['sometimes', 'nullable', Rule::in(LeaveRequestStatus::values())],
        ]);

        // Keep the scan window bounded — the UI paginates by month.
        if (strtotime($validated['end']) - strtotime($validated['start']) > 190 * 86400) {
            return $this->error(
                code: 'RANGE_TOO_WIDE',
                message: 'The calendar window may not exceed 190 days.',
                status: 422,
            );
        }

        // Events within a ≤190-day window — bounded, not a paginated
        // list (calendar aggregation exception per CLAUDE.md).
        return $this->success(data: $this->calendar->entries($request->user(), $validated));
    }
}
