<?php

namespace App\Services;

use App\Models\Project;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Resolves the set of projects (and the employees on them) an accountant is
 * allowed to see data for.
 *
 * An accountant's reach is project-based: the projects whose
 * `project_accountant` pivot lists their user id, plus the employees
 * who worked on those projects (via the `project_employee` pivot).
 * `projects.accountant_id` is a legacy mirror of the first accountant
 * and is not used here. This is the accountant counterpart to
 * ManagerScopeService — which is deliberately employee/reporting-tree
 * based and returns an empty set for accountants.
 *
 * Centralised so payroll (FEAT-010), the projects list (FEAT-009) and the
 * invoicing report (FEAT-011) all scope an accountant identically. An empty
 * result (accountant with no assigned projects) must mean "see nothing",
 * never "no filter = everything".
 */
class AccountantScopeService
{
    /**
     * Project IDs assigned to this accountant via the pivot.
     *
     * @return array<int, string>
     */
    public function scopedProjectIds(User $user): array
    {
        return Project::query()
            ->accountedBy($user->id)
            ->pluck('id')
            ->all();
    }

    /**
     * Employee IDs who worked on the accountant's projects (pivot members).
     *
     * @return array<int, string>
     */
    public function scopedEmployeeIds(User $user): array
    {
        $projectIds = $this->scopedProjectIds($user);

        if (empty($projectIds)) {
            return [];
        }

        return DB::table('project_employee')
            ->whereIn('project_id', $projectIds)
            ->pluck('employee_id')
            ->unique()
            ->values()
            ->all();
    }
}
