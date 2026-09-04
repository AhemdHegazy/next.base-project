<?php

namespace App\Services;

use App\Enums\TimesheetStatus;
use App\Models\Project;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Hours-budget breach detection for projects.
 *
 * This is deliberately SEPARATE from {@see ProjectMetricsService}. That
 * service powers the financial / profitability rollup and sums hours
 * from APPROVED timesheets only — the same approved-only basis used by
 * payroll and the reporting stack. Do not change it.
 *
 * The budget breach check needs a different basis: it must fire LIVE
 * while an engineer is still entering hours, so it sums across ALL
 * non-rejected timesheets (`draft` + `submitted` + `approved`) for the
 * whole team, and compares that running total against the project's
 * resolved estimate (`estimated_hours_admin ?? estimated_hours_manager`).
 *
 * Every public method is built around ONE grouped query so the list
 * table, the dashboard and the per-save check never go N+1.
 */
class ProjectHoursBudgetService
{
    /**
     * Resolved budget estimate for a project: admin estimate first, then
     * the manager estimate as a fallback. Null when BOTH are unset — such
     * a project has no budget and is never flagged.
     */
    public function estimateFor(Project $project): ?float
    {
        if ($project->estimated_hours_admin !== null) {
            return (float) $project->estimated_hours_admin;
        }

        if ($project->estimated_hours_manager !== null) {
            return (float) $project->estimated_hours_manager;
        }

        return null;
    }

    /**
     * Total logged hours for a single project, summed across all
     * employees from all non-rejected timesheets.
     */
    public function totalLoggedHours(Project $project): float
    {
        return $this->loggedHoursForProjects([$project->id])[$project->id] ?? 0.0;
    }

    public function isOverEstimate(Project $project, ?float $loggedHours = null): bool
    {
        $estimate = $this->estimateFor($project);
        if ($estimate === null) {
            return false;
        }

        $logged = $loggedHours ?? $this->totalLoggedHours($project);

        return $logged > $estimate;
    }

    /**
     * Hours over the estimate, clamped at 0. Returns 0 for projects with
     * no estimate or that are at/under budget.
     */
    public function overBy(Project $project, ?float $loggedHours = null): float
    {
        $estimate = $this->estimateFor($project);
        if ($estimate === null) {
            return 0.0;
        }

        $logged = $loggedHours ?? $this->totalLoggedHours($project);

        return max(0.0, round($logged - $estimate, 2));
    }

    /**
     * The breach snapshot for one project given its already-computed
     * logged-hours total. Pure — no DB access — so the bulk-save flow can
     * call it inside its transaction after a single batch query.
     *
     * @return array{estimated_hours: ?float, actual_hours: float, is_over: bool, over_by: float}
     */
    public function snapshot(Project $project, float $loggedHours): array
    {
        $estimate = $this->estimateFor($project);
        $isOver = $estimate !== null && $loggedHours > $estimate;

        return [
            'estimated_hours' => $estimate,
            'actual_hours' => round($loggedHours, 2),
            'is_over' => $isOver,
            'over_by' => $isOver ? round($loggedHours - $estimate, 2) : 0.0,
        ];
    }

    /**
     * Batch logged-hours lookup — ONE grouped query for the whole set.
     * Returns a map of project_id => total hours (regular + overtime)
     * across every non-rejected timesheet. Projects with no entries are
     * absent from the map (callers default to 0).
     *
     * @param  array<int, string>  $projectIds
     * @return array<string, float>
     */
    public function loggedHoursForProjects(array $projectIds): array
    {
        $projectIds = array_values(array_unique(array_filter($projectIds)));
        if ($projectIds === []) {
            return [];
        }

        return DB::table('timesheet_entries as te')
            ->join('timesheets as t', 't.id', '=', 'te.timesheet_id')
            ->whereIn('te.project_id', $projectIds)
            // Everything not sent back, PLUS the approved prefix of a
            // sheet that was: those hours are approved and spent, even
            // though the tail of the week was rejected.
            ->where(fn ($q) => $q
                ->where('t.status', '!=', TimesheetStatus::Rejected->value)
                ->orWhereColumn('te.work_date', '<=', 't.approved_through'))
            ->groupBy('te.project_id')
            ->selectRaw('te.project_id as project_id, SUM(te.hours + te.overtime_hours) as total_hours')
            ->pluck('total_hours', 'project_id')
            ->map(fn ($hours) => (float) $hours)
            ->all();
    }

    /**
     * Hydrate a set of project models with the breach fields the
     * frontend reads off list / show / my-projects responses, in a
     * single batch query. Sets transient (non-persisted) attributes:
     *   - budget_estimated_hours  resolved threshold (or null)
     *   - budget_actual_hours     all-non-rejected total
     *   - budget_is_over          bool
     *   - budget_over_by          hours over, ≥ 0
     *
     * {@see \App\Http\Resources\ProjectResource} reads these.
     *
     * @param  iterable<int, Project>  $projects
     */
    public function hydrate(iterable $projects): void
    {
        $projects = $projects instanceof Collection ? $projects : collect($projects);
        if ($projects->isEmpty()) {
            return;
        }

        $logged = $this->loggedHoursForProjects($projects->pluck('id')->all());

        foreach ($projects as $project) {
            $hours = $logged[$project->id] ?? 0.0;
            $snapshot = $this->snapshot($project, $hours);

            $project->setAttribute('budget_estimated_hours', $snapshot['estimated_hours']);
            $project->setAttribute('budget_actual_hours', $snapshot['actual_hours']);
            $project->setAttribute('budget_is_over', $snapshot['is_over']);
            $project->setAttribute('budget_over_by', $snapshot['over_by']);
        }
    }

    /**
     * The "Projects Exceed Estimated Hours" list for the admin + manager
     * dashboards. Ordered by hours-over descending.
     *
     * `$managerEmployeeId`, when non-null, scopes to projects that employee
     * leads via `Project::scopeManagedBy()` (the `project_manager` pivot —
     * NOT the `project_manager_id` mirror column) — the manager view. Null
     * means "every project" (the admin view).
     *
     * @return array<int, array{
     *     id: string, code: string, name: string,
     *     estimated_hours: float, actual_hours: float, over_by: float,
     *     manager: ?array{id: string, display_name: string}
     * }>
     */
    public function overEstimateList(?string $managerEmployeeId = null): array
    {
        $query = Project::query()
            ->with('projectManager')
            // Only projects that actually carry a budget can be over it.
            ->where(function ($q): void {
                $q->whereNotNull('estimated_hours_admin')
                    ->orWhereNotNull('estimated_hours_manager');
            });

        if ($managerEmployeeId !== null) {
            $query->managedBy($managerEmployeeId);
        }

        $projects = $query->get();
        if ($projects->isEmpty()) {
            return [];
        }

        $logged = $this->loggedHoursForProjects($projects->pluck('id')->all());

        $items = [];
        foreach ($projects as $project) {
            $hours = $logged[$project->id] ?? 0.0;
            $snapshot = $this->snapshot($project, $hours);

            if (! $snapshot['is_over']) {
                continue;
            }

            $items[] = [
                'id' => $project->id,
                'code' => $project->code,
                'name' => $project->name,
                'estimated_hours' => $snapshot['estimated_hours'],
                'actual_hours' => $snapshot['actual_hours'],
                'over_by' => $snapshot['over_by'],
                'manager' => $project->projectManager ? [
                    'id' => $project->projectManager->id,
                    'display_name' => $project->projectManager->display_name,
                ] : null,
            ];
        }

        usort($items, fn ($a, $b) => $b['over_by'] <=> $a['over_by']);

        return $items;
    }
}
