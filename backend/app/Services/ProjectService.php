<?php

namespace App\Services;

use App\Models\Project;
use App\Models\ProjectStatus;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;

/**
 * Business logic for the Project module.
 *
 * As of Phase 1 the projects table uses FKs (`client_id`,
 * `service_id`, `project_kind_id`) to the new reference tables — the
 * old free-text columns are gone. This service:
 *   - eagerly loads client / service / projectKind on every list
 *     response so `ProjectResource::whenLoaded(...)` always has data
 *   - joins those tables into the search so admins can still find a
 *     project by typing part of the client or service name
 */
class ProjectService
{
    /**
     * @param  array{search?: string, project_status_id?: string, project_kind_id?: string, client_id?: string, service_id?: string, project_manager_id?: string, accountant_id?: string, for_engineer_employee_id?: string, sort?: string, direction?: string, per_page?: int}  $filters
     */
    public function list(array $filters = []): LengthAwarePaginator
    {
        $query = Project::query()
            ->with(['client', 'service', 'projectKind', 'country', 'projectManager', 'accountant', 'projectStatus']);

        // Cross-table search: match on project fields AND the joined
        // client/service name. Uses subquery whereHas so it survives
        // pagination correctly without duplicating rows.
        $query->when(
            $filters['search'] ?? null,
            function (Builder $q, string $term): void {
                $needle = '%' . trim($term) . '%';
                $q->where(function (Builder $inner) use ($needle): void {
                    $inner->where('projects.code', 'like', $needle)
                        ->orWhere('projects.name', 'like', $needle)
                        ->orWhereHas('client', fn (Builder $c) => $c->where('name_en', 'like', $needle))
                        ->orWhereHas('service', fn (Builder $s) => $s->where('name_en', 'like', $needle));
                });
            },
        );

        $query->when(
            $filters['project_status_id'] ?? null,
            fn (Builder $q, string $statusId) => $q->where('projects.project_status_id', $statusId),
        );

        $query->when(
            $filters['project_kind_id'] ?? null,
            fn (Builder $q, string $kindId) => $q->where('projects.project_kind_id', $kindId),
        );

        $query->when(
            $filters['client_id'] ?? null,
            fn (Builder $q, string $clientId) => $q->where('projects.client_id', $clientId),
        );

        $query->when(
            $filters['service_id'] ?? null,
            fn (Builder $q, string $serviceId) => $q->where('projects.service_id', $serviceId),
        );

        $query->when(
            $filters['project_manager_id'] ?? null,
            fn (Builder $q, string $managerEmployeeId) => $q->where('projects.project_manager_id', $managerEmployeeId),
        );

        // Accountant scope — used by the controller to force-narrow the
        // list to projects assigned to the calling accountant. Also
        // available as an admin-side filter (e.g. "show me everything
        // owned by accountant X").
        $query->when(
            $filters['accountant_id'] ?? null,
            fn (Builder $q, string $accountantUserId) => $q->where('projects.accountant_id', $accountantUserId),
        );

        // Engineer-scoped list: only projects this employee is
        // assigned to via the `project_employee` pivot. Used by the
        // engineer's own projects view.
        $query->when(
            $filters['for_engineer_employee_id'] ?? null,
            fn (Builder $q, string $employeeId) => $q->whereHas(
                'employees',
                fn (Builder $e) => $e->where('employees.id', $employeeId),
            ),
        );

        $allowedSorts = ['code', 'name', 'status', 'created_at'];
        $sort = in_array($filters['sort'] ?? null, $allowedSorts, true)
            ? $filters['sort']
            : 'created_at';
        $direction = strtolower($filters['direction'] ?? 'desc') === 'asc' ? 'asc' : 'desc';

        if ($sort === 'status') {
            // `status` is no longer a column — sort by the linked status's
            // display order via a left join, keeping projects without a
            // status at the end. Select projects.* so the join doesn't
            // pollute the model's attributes.
            $query->leftJoin('project_statuses', 'project_statuses.id', '=', 'projects.project_status_id')
                ->orderBy('project_statuses.order', $direction)
                ->select('projects.*');
        } else {
            $query->orderBy("projects.{$sort}", $direction);
        }

        $perPage = min(max((int) ($filters['per_page'] ?? 25), 1), 100);

        return $query->paginate($perPage);
    }

    public function createProject(array $data): Project
    {
        // Default the accountant to the oldest accountant user when the
        // admin doesn't pick one explicitly. Returns null when no
        // accountant exists yet — admin can reassign later from the
        // project form.
        $accountantId = array_key_exists('accountant_id', $data)
            ? $data['accountant_id']
            : User::where('role', 'accountant')
                ->orderBy('created_at')
                ->value('id');

        $project = Project::create([
            'code' => $data['code'],
            'name' => $data['name'],
            'client_id' => $data['client_id'] ?? null,
            'service_id' => $data['service_id'] ?? null,
            'project_kind_id' => $data['project_kind_id'],
            'country_id' => $data['country_id'] ?? null,
            'project_manager_id' => $data['project_manager_id'] ?? null,
            'accountant_id' => $accountantId,
            'description' => $data['description'] ?? null,
            'address' => $data['address'] ?? null,
            'contact_person_name' => $data['contact_person_name'] ?? null,
            'contact_person_email' => $data['contact_person_email'] ?? null,
            'contact_person_phone' => $data['contact_person_phone'] ?? null,
            // Default to the admin-configured default status when the
            // caller doesn't pick one.
            'project_status_id' => $data['project_status_id'] ?? $this->defaultStatusId(),
        ]);

        return $project->fresh(['client', 'service', 'projectKind', 'country', 'projectManager', 'accountant', 'employees', 'projectStatus']);
    }

    public function updateProject(Project $project, array $data): Project
    {
        $project->update($data);

        return $project->fresh(['client', 'service', 'projectKind', 'country', 'projectManager', 'accountant', 'employees', 'projectStatus']);
    }

    /**
     * Replace the project's engineer roster with the given employee ids.
     *
     * Full-replace sync (not a delta). Wrapped in a transaction. The
     * pivot's `role` defaults to 'member'; if a synced employee equals
     * `project_manager_id`, that pivot row gets `role='lead'` so the
     * "lead engineer" pivot hint stays in sync with the project's PM.
     * PMs not on the team roster aren't auto-added — they monitor, they
     * don't necessarily log time.
     */
    public function syncMembers(Project $project, array $employeeIds): Project
    {
        return DB::transaction(function () use ($project, $employeeIds): Project {
            $today = Carbon::now()->toDateString();
            $leadId = $project->project_manager_id;

            $payload = [];
            foreach ($employeeIds as $id) {
                $payload[$id] = [
                    'role' => $id === $leadId ? 'lead' : 'member',
                    'assigned_at' => $today,
                ];
            }

            $project->employees()->sync($payload);

            return $project->fresh(['client', 'service', 'projectKind', 'country', 'projectManager', 'accountant', 'employees', 'projectStatus']);
        });
    }

    /**
     * Set the project's status to an explicit `project_statuses` row.
     * Used by `PATCH /projects/{project}/status`.
     */
    public function changeStatus(Project $project, string $projectStatusId): Project
    {
        $project->update(['project_status_id' => $projectStatusId]);

        return $project->fresh(['client', 'service', 'projectKind', 'country', 'projectManager', 'accountant', 'employees', 'projectStatus']);
    }

    /**
     * Legacy active ↔ archived flip, preserved as a deprecated alias for
     * the old `POST /projects/{project}/toggle-status` endpoint. Maps the
     * old binary onto the new statuses: a project on a non-terminal status
     * moves to the "Archived" terminal status and vice-versa (back to the
     * default status). Prefer {@see changeStatus()}.
     *
     * @deprecated Use changeStatus() with an explicit project_status_id.
     */
    public function toggleStatus(Project $project): Project
    {
        $project->loadMissing('projectStatus');

        $isTerminal = (bool) $project->projectStatus?->is_terminal;

        $targetId = $isTerminal
            ? $this->defaultStatusId()
            : (ProjectStatus::where('name', 'Archived')->value('id')
                ?? ProjectStatus::where('is_terminal', true)->orderBy('order')->value('id'));

        if ($targetId !== null) {
            $project->update(['project_status_id' => $targetId]);
        }

        return $project->fresh(['client', 'service', 'projectKind', 'country', 'projectManager', 'accountant', 'employees', 'projectStatus']);
    }

    /**
     * The admin-configured default status id, falling back to the lowest
     * ordered status so new projects always land somewhere sensible.
     */
    private function defaultStatusId(): ?string
    {
        return ProjectStatus::where('is_default', true)->value('id')
            ?? ProjectStatus::orderBy('order')->value('id');
    }
}
