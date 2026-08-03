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
 *   - engineers in the `project_employee` pivot for projects they lead
 *     (the `project_manager` pivot, via Project::scopeManagedBy).
 *
 * HR direct reports (`employees.manager_id`) are deliberately NOT part of
 * the reach: a manager's authority here follows project leadership, not the
 * org chart. Centralised so timesheets, tasks, and reporting scope a
 * manager identically.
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
}
