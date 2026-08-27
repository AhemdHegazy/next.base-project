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
     * Per-request memo of resolved reach, keyed by user id. The service is
     * bound as a container singleton (see `AppServiceProvider::register()`)
     * so every consumer in a request shares this one instance — a plain
     * array property is enough, there is nothing to expire and nothing
     * that could leak across requests since the container itself is
     * rebuilt fresh per request (no Octane here). Deliberately NOT a
     * cross-request cache (e.g. `Cache::remember`): reach must not survive
     * a roster change, and a manager's project leadership can change
     * between two requests from the same user.
     *
     * @var array<string, array<int, string>>
     */
    private array $scopedEmployeeIdsMemo = [];

    /**
     * Per-request memo of led project ids, keyed by user id.
     *
     * @var array<string, array<int, string>>
     */
    private array $managedProjectIdsMemo = [];

    /**
     * Employee IDs the given manager may see. Returns an empty array if
     * the user has no employee record (e.g. an accountant).
     *
     * Memoized per user id for the lifetime of the request: this method
     * sits on the per-row authorization hot path (e.g. `LeaveRequestResource`
     * calling `can()` per row), so a naive implementation re-runs both
     * queries on every call. Under the old admin-equivalence grant this
     * code path was never reached for a manager at all; it is now reached
     * on every listing a manager loads.
     *
     * @return array<int, string>
     */
    public function scopedEmployeeIds(User $user): array
    {
        if (array_key_exists($user->id, $this->scopedEmployeeIdsMemo)) {
            return $this->scopedEmployeeIdsMemo[$user->id];
        }

        $employee = $user->employee;
        if (! $employee) {
            return $this->scopedEmployeeIdsMemo[$user->id] = [];
        }

        $managedProjectIds = $this->managedProjectIds($user);

        $memberIds = $managedProjectIds === []
            ? collect()
            : DB::table('project_employee')
                ->whereIn('project_id', $managedProjectIds)
                ->pluck('employee_id');

        return $this->scopedEmployeeIdsMemo[$user->id] = $memberIds
            ->push($employee->id)
            ->filter()
            ->unique()
            ->values()
            ->all();
    }

    /**
     * Project IDs this manager leads (`project_manager` pivot via
     * `Project::scopeManagedBy`). Empty when the user has no employee
     * record or leads no projects.
     *
     * @return array<int, string>
     */
    public function managedProjectIds(User $user): array
    {
        if (array_key_exists($user->id, $this->managedProjectIdsMemo)) {
            return $this->managedProjectIdsMemo[$user->id];
        }

        $employee = $user->employee;
        if (! $employee) {
            return $this->managedProjectIdsMemo[$user->id] = [];
        }

        return $this->managedProjectIdsMemo[$user->id] = Project::query()
            ->managedBy($employee->id)
            ->pluck('id')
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

    /**
     * Everyone who may review this employee's submissions: the reviewing
     * managers above, union'd with every active admin.
     *
     * Admins are always included so a submission is never silently
     * unreviewable — an employee staffed on no project, or on projects with
     * no PM, would otherwise submit into a void. If even the active-admin set
     * is empty (a very degenerate deployment), fall back to every admin
     * regardless of suspension so somebody is notified.
     *
     * This is the single definition of "who reviews this person", shared by
     * leave requests and timesheets. Route review notifications through it
     * rather than re-deriving an audience per module — the two would drift,
     * and a recipient whose own reach-scoped inbox cannot open the record is
     * worse than no notification at all.
     *
     * @return Collection<int, User>
     */
    public function reviewersFor(Employee $employee): Collection
    {
        $reviewers = $this->reviewingManagersFor($employee)
            ->merge(User::query()->where('role', 'admin')->whereNull('suspended_at')->get())
            ->unique('id')
            ->values();

        if ($reviewers->isEmpty()) {
            return User::query()->where('role', 'admin')->get();
        }

        return $reviewers;
    }
}
