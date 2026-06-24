<?php

namespace App\Services;

use App\Models\Project;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Resolves the set of employees a manager is allowed to see data for.
 *
 * A manager's reach is the union of:
 *   - their own employee row,
 *   - their HR direct reports (transitive via `manager_id`),
 *   - engineers in the `project_employee` pivot for projects they are
 *     the `project_manager_id` of.
 *
 * Centralised here so timesheets, tasks, and reporting all scope a
 * manager identically. Previously this lived privately inside
 * TimesheetController.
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

        $reportIds = $employee->directReports()->pluck('id');

        $managedProjectIds = Project::query()
            ->where('project_manager_id', $employee->id)
            ->pluck('id');

        $memberIds = $managedProjectIds->isEmpty()
            ? collect()
            : DB::table('project_employee')
                ->whereIn('project_id', $managedProjectIds->all())
                ->pluck('employee_id');

        return $reportIds
            ->concat($memberIds)
            ->push($employee->id)
            ->filter()
            ->unique()
            ->values()
            ->all();
    }
}
