<?php

namespace App\Exports;

use App\Models\LeaveRequest;
use Illuminate\Database\Eloquent\Builder;
use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithTitle;

/**
 * Admin export of (filtered) leave requests — mirrors the admin list
 * screen. Reasons are included: this export is admin-only by route.
 */
class LeaveRequestsExport implements FromArray, ShouldAutoSize, WithHeadings, WithTitle
{
    /** @param array{year?: int|null, status?: string|null, leave_type_id?: string|null, department?: string|null, from?: string|null, to?: string|null} $filters */
    public function __construct(
        private readonly array $filters = [],
    ) {}

    public function title(): string
    {
        return 'Leave Requests';
    }

    public function headings(): array
    {
        return [
            'Request #',
            'Employee',
            'Department',
            'Leave Type',
            'Start Date',
            'End Date',
            'Days',
            'Status',
            'Reason',
            'Reviewer',
            'Reviewed At',
            'Submitted At',
        ];
    }

    public function array(): array
    {
        return $this->query()
            ->get()
            ->map(fn (LeaveRequest $request) => [
                $request->request_number,
                $request->employee?->full_name_en,
                $request->employee?->department,
                $request->leaveType?->name_en,
                $request->start_date?->toDateString(),
                $request->end_date?->toDateString(),
                (float) $request->total_days,
                $request->status->label(),
                $request->reason,
                $request->reviewer?->name,
                $request->reviewed_at?->format('Y-m-d H:i'),
                $request->created_at?->format('Y-m-d H:i'),
            ])
            ->all();
    }

    private function query(): Builder
    {
        return LeaveRequest::query()
            ->with(['employee', 'leaveType', 'reviewer'])
            ->when($this->filters['year'] ?? null, function (Builder $q, int $year) {
                $q->where(fn (Builder $inner) => $inner->whereYear('start_date', $year)->orWhereYear('end_date', $year));
            })
            ->when($this->filters['status'] ?? null, fn (Builder $q, string $status) => $q->where('status', $status))
            ->when($this->filters['leave_type_id'] ?? null, fn (Builder $q, string $typeId) => $q->where('leave_type_id', $typeId))
            ->when($this->filters['department'] ?? null, fn (Builder $q, string $dept) => $q->whereHas('employee', fn ($e) => $e->where('department', $dept)))
            ->when($this->filters['from'] ?? null, fn (Builder $q, string $from) => $q->where('end_date', '>=', $from))
            ->when($this->filters['to'] ?? null, fn (Builder $q, string $to) => $q->where('start_date', '<=', $to))
            ->orderBy('start_date');
    }
}
