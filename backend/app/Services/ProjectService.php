<?php

namespace App\Services;

use App\Enums\ProjectStatus;
use App\Models\Project;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;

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
     * @param  array{search?: string, status?: string, project_kind_id?: string, client_id?: string, service_id?: string, sort?: string, direction?: string, per_page?: int}  $filters
     */
    public function list(array $filters = []): LengthAwarePaginator
    {
        $query = Project::query()
            ->with(['client', 'service', 'projectKind', 'country']);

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
            $filters['status'] ?? null,
            fn (Builder $q, string $status) => $q->where('projects.status', $status),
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

        $allowedSorts = ['code', 'name', 'status', 'created_at'];
        $sort = in_array($filters['sort'] ?? null, $allowedSorts, true)
            ? $filters['sort']
            : 'created_at';
        $direction = strtolower($filters['direction'] ?? 'desc') === 'asc' ? 'asc' : 'desc';
        $query->orderBy("projects.{$sort}", $direction);

        $perPage = min(max((int) ($filters['per_page'] ?? 25), 1), 100);

        return $query->paginate($perPage);
    }

    public function createProject(array $data): Project
    {
        $project = Project::create([
            'code' => $data['code'],
            'name' => $data['name'],
            'client_id' => $data['client_id'] ?? null,
            'service_id' => $data['service_id'] ?? null,
            'project_kind_id' => $data['project_kind_id'],
            'country_id' => $data['country_id'] ?? null,
            'description' => $data['description'] ?? null,
            'address' => $data['address'] ?? null,
            'contact_person_name' => $data['contact_person_name'] ?? null,
            'contact_person_email' => $data['contact_person_email'] ?? null,
            'contact_person_phone' => $data['contact_person_phone'] ?? null,
            'status' => $data['status'] ?? ProjectStatus::Active->value,
        ]);

        return $project->fresh(['client', 'service', 'projectKind', 'country']);
    }

    public function updateProject(Project $project, array $data): Project
    {
        $project->update($data);

        return $project->fresh(['client', 'service', 'projectKind', 'country']);
    }

    public function toggleStatus(Project $project): Project
    {
        $project->update([
            'status' => $project->status === ProjectStatus::Active
                ? ProjectStatus::Archived->value
                : ProjectStatus::Active->value,
        ]);

        return $project->fresh(['client', 'service', 'projectKind', 'country']);
    }
}
