<?php

namespace App\Services;

use App\Enums\LeaveRequestStatus;
use App\Models\LeaveRequest;
use App\Models\PublicHoliday;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;

/**
 * Team leave calendar feed.
 *
 * Privacy model:
 *  - admin: everyone; approved + in-flight statuses.
 *  - manager: only employees in their ManagerScopeService reach;
 *    approved + in-flight statuses.
 *  - user (engineer): their own requests (any active status) plus
 *    APPROVED-only leave of colleagues in the same department.
 *
 * The payload NEVER carries reasons, attachments, or review messages —
 * only availability facts (who, which type, which dates). Anything
 * richer must go through the request detail endpoint where the policy
 * decides.
 */
class LeaveCalendarService
{
    public function __construct(
        private readonly ManagerScopeService $managerScope,
    ) {}

    /**
     * @param array{
     *     start: string,
     *     end: string,
     *     department?: string|null,
     *     leave_type_id?: string|null,
     *     employee_id?: string|null,
     *     status?: string|null,
     * } $filters
     * @return array{entries: array<int, array<string, mixed>>, holidays: array<int, array<string, mixed>>}
     */
    public function entries(User $user, array $filters): array
    {
        $start = $filters['start'];
        $end = $filters['end'];

        $query = LeaveRequest::query()
            ->with([
                'employee:id,full_name_en,full_name_ar,department,avatar_path',
                'leaveType:id,code,name_en,name_ar,color',
            ])
            ->where('start_date', '<=', $end)
            ->where('end_date', '>=', $start);

        $this->applyRoleScope($query, $user);

        $query
            ->when($filters['department'] ?? null, fn (Builder $q, string $dept) => $q->whereHas(
                'employee',
                fn (Builder $e) => $e->where('department', $dept)
            ))
            ->when($filters['leave_type_id'] ?? null, fn (Builder $q, string $typeId) => $q->where('leave_type_id', $typeId))
            ->when($filters['employee_id'] ?? null, fn (Builder $q, string $employeeId) => $q->where('employee_id', $employeeId))
            ->when($filters['status'] ?? null, fn (Builder $q, string $status) => $q->where('status', $status));

        $entries = $query
            ->orderBy('start_date')
            ->get()
            ->map(fn (LeaveRequest $request) => [
                'id' => $request->id,
                'employee' => [
                    'id' => $request->employee->id,
                    'name' => $request->employee->display_name,
                    'department' => $request->employee->department,
                ],
                'leave_type' => [
                    'id' => $request->leaveType->id,
                    'code' => $request->leaveType->code,
                    'name' => $request->leaveType->name_en,
                    'color' => $request->leaveType->color,
                ],
                'start_date' => $request->start_date->toDateString(),
                'end_date' => $request->end_date->toDateString(),
                'start_half_day' => $request->start_half_day,
                'end_half_day' => $request->end_half_day,
                'total_days' => $request->total_days,
                'status' => $request->status->value,
            ])
            ->values()
            ->all();

        $holidays = PublicHoliday::query()
            ->between($start, $end)
            ->orderBy('date')
            ->get()
            ->map(fn (PublicHoliday $holiday) => [
                'id' => $holiday->id,
                'name' => $holiday->name,
                'date' => $holiday->date->toDateString(),
            ])
            ->values()
            ->all();

        return ['entries' => $entries, 'holidays' => $holidays];
    }

    private function applyRoleScope(Builder $query, User $user): void
    {
        $visibleStatuses = [
            LeaveRequestStatus::Approved->value,
            LeaveRequestStatus::Pending->value,
            LeaveRequestStatus::Resubmitted->value,
            LeaveRequestStatus::CancellationRequested->value,
        ];

        if ($user->isAdmin()) {
            $query->whereIn('status', $visibleStatuses);

            return;
        }

        if ($user->isManager()) {
            $query
                ->whereIn('employee_id', $this->managerScope->scopedEmployeeIds($user))
                ->whereIn('status', $visibleStatuses);

            return;
        }

        // Engineers (and any other role with an employee record): own
        // requests in any active status + department colleagues'
        // APPROVED leave only. Users without an employee row see nothing.
        $employee = $user->employee;
        if (! $employee) {
            $query->whereRaw('1 = 0');

            return;
        }

        $query->where(function (Builder $q) use ($employee) {
            $q->where(function (Builder $own) use ($employee) {
                $own->where('employee_id', $employee->id)
                    ->whereIn('status', LeaveRequestStatus::activeValues());
            })->orWhere(function (Builder $team) use ($employee) {
                $team->where('status', LeaveRequestStatus::Approved->value)
                    ->whereHas('employee', fn (Builder $e) => $e->where('department', $employee->department));
            });
        });
    }
}
