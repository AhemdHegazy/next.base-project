<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\LeaveRequestStatus;
use App\Exports\LeaveRequestsExport;
use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Maatwebsite\Excel\Facades\Excel;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Admin leave report export. Route is gated by role:admin plus BOTH
 * `feature:leave` and `feature:reports` (same pattern as the timesheet
 * exports — disabling Reports hides exports without breaking Leave).
 */
class LeaveReportController extends Controller
{
    public function exportExcel(Request $request): BinaryFileResponse
    {
        $filters = $request->validate([
            'year' => ['sometimes', 'nullable', 'integer', 'min:2000', 'max:2100'],
            'status' => ['sometimes', 'nullable', Rule::in(LeaveRequestStatus::values())],
            'leave_type_id' => ['sometimes', 'nullable', 'uuid'],
            'department' => ['sometimes', 'nullable', 'string', 'max:64'],
            'from' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'to' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
        ]);

        $filename = sprintf('leave-requests-%s.xlsx', now()->format('Y-m-d'));

        return Excel::download(new LeaveRequestsExport($filters), $filename);
    }
}
