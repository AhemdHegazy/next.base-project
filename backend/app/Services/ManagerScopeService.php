<?php

namespace App\Services;

use App\Models\Employee;
use App\Models\Project;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Resolves the set of employees a manager is allowed to see data for.
 *
 * A manager's reach is the union of:
 *   - their own employee row,
 *   - engineers in the `project_employee` pivot for projects they lead
 *     (the `project_manager` pivot, via Project::scopeManagedBy).
 *
 * HR direct reports (`employees.manager_id`) are deliberately NOT part of
 * the reach: a manager's authority here follows project leadership, not the
 * org chart. Centralised so timesheets, tasks, and reporting scope a
 * manager identically.
 *
 * `reviewingManagersFor()` is the reverse lookup — given an employee,
 * which managers' reach includes them — used to route leave-review
 * notifications (see `LeaveRequestService::reviewersFor()`).
 */
class ManagerScopeService
{
    /**
     * Employee IDs the given manager may see. Returns an empty array if
     * the user has no employee record (e.g. an accountant).
     *
     * @return array<int, string>
     */
    public function scopedEmployeeIds(User $user): array
    {
        $employee = $user->employee;
        if (! $employee) {
            return [];
        }

        $managedProjectIds = Project::query()
            ->managedBy($employee->id)
            ->pluck('id');

        $memberIds = $managedProjectIds->isEmpty()
            ? collect()
            : DB::table('project_employee')
                ->whereIn('project_id', $managedProjectIds->all())
                ->pluck('employee_id');

        return $memberIds
            ->push($employee->id)
            ->filter()
            ->unique()
            ->values()
            ->all();
    }

    /**
     * The reviewer-side mirror of `scopedEmployeeIds()`: managers who lead
     * a project the given employee is staffed on (the `project_manager`
     * pivot for projects in the employee's `project_employee` rows) —
     * i.e. the managers whose reach, per `scopedEmployeeIds()`, includes
     * this employee. Used to route leave-review notifications to a PM who
     * can actually open the request, instead of the removed HR
     * `manager_id` relation.
     *
     * @return Collection<int, User>
     */
    public function reviewingManagersFor(Employee $employee): Collection
    {
        $projectIds = DB::table('project_employee')
            ->where('employee_id', $employee->id)
            ->pluck('project_id');

        if ($projectIds->isEmpty()) {
            return collect();
        }

        $managerEmployeeIds = DB::table('project_manager')
            ->whereIn('project_id', $projectIds->all())
            ->pluck('employee_id')
            ->unique()
            ->values();

        if ($managerEmployeeIds->isEmpty()) {
            return collect();
        }

        return User::query()
            ->where('role', 'manager')
            ->whereNull('suspended_at')
            ->whereHas('employee', fn ($query) => $query->whereIn('id', $managerEmployeeIds->all()))
            ->get();
    }
}
