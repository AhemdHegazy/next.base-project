<?php

namespace App\Services;

use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\ProjectStatus;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\QueryException;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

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
     * Kept in sync with the same message in `StoreProjectRequest` and
     * `UpdateProjectRequest` — the request-level check and this service
     * guard are two layers over one rule and must read identically.
     */
    private const DUPLICATE_COMBINATION_MESSAGE = 'A project with this sector, version and year already exists for the selected client.';

    public function __construct(private readonly ProjectCodeGenerator $codeGenerator)
    {
    }

    /**
     * @param  array{search?: string, project_status_id?: string, project_kind_id?: string, client_id?: string, service_id?: string, project_manager_id?: string, project_manager_ids?: list<string>|string, accountant_id?: string, for_engineer_employee_id?: string, sort?: string, direction?: string, per_page?: int}  $filters
     */
    public function list(array $filters = []): LengthAwarePaginator
    {
        $query = Project::query()
            ->with(['client', 'service', 'services', 'projectKind', 'country', 'projectManager', 'managers', 'accountant', 'accountants', 'projectStatus']);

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
                        ->orWhereHas('services', fn (Builder $s) => $s->where('name_en', 'like', $needle))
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
            fn (Builder $q, string $serviceId) => $q->where(
                fn (Builder $inner) => $inner
                    ->whereHas('services', fn (Builder $services) => $services->where('services.id', $serviceId))
                    ->orWhere('projects.service_id', $serviceId),
            ),
        );

        // Multi-select (OR): any selected employee on the `project_manager`
        // pivot. Takes precedence over the single `project_manager_id`
        // (used to force-scope managers to themselves).
        $managerIds = $this->normalizeIdList($filters['project_manager_ids'] ?? null);
        if ($managerIds !== []) {
            $query->managedByAny($managerIds);
        } else {
            $query->when(
                $filters['project_manager_id'] ?? null,
                fn (Builder $q, string $managerEmployeeId) => $q->managedBy($managerEmployeeId),
            );
        }

        // Accountant scope — used by the controller to force-narrow the
        // list to projects assigned to the calling accountant. Reads the
        // `project_accountant` pivot (not the legacy `accountant_id`
        // mirror) so a second accountant is not invisible. Also available
        // as an admin-side filter (e.g. "show me everything owned by
        // accountant X").
        $query->when(
            $filters['accountant_id'] ?? null,
            fn (Builder $q, string $accountantUserId) => $q->accountedBy($accountantUserId),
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

    /**
     * Unscoped picker list for the task form — admin and manager see every
     * project (optionally for one client). The regular `list()` index stays
     * role-scoped so /manager/projects is unchanged.
     *
     * @param  array{client_id?: string, search?: string, per_page?: int}  $filters
     */
    public function options(array $filters = []): LengthAwarePaginator
    {
        $query = Project::query()->with('client');

        $query->when(
            $filters['client_id'] ?? null,
            fn (Builder $q, string $clientId) => $q->where('projects.client_id', $clientId),
        );

        $query->when(
            $filters['search'] ?? null,
            function (Builder $q, string $term): void {
                $needle = '%' . trim($term) . '%';
                $q->where(function (Builder $inner) use ($needle): void {
                    $inner->where('projects.code', 'like', $needle)
                        ->orWhere('projects.name', 'like', $needle);
                });
            },
        );

        $query->orderBy('projects.code');

        $perPage = min(max((int) ($filters['per_page'] ?? 100), 1), 200);

        return $query->paginate($perPage);
    }

    public function createProject(array $data): Project
    {
        $accountantIds = $this->accountantIdsForCreate($data);

        $kind = ProjectKind::query()->findOrFail($data['project_kind_id']);
        $data['code'] = $this->codeGenerator->build(
            $data['year'] ?? null,
            $kind->code,
            $data['version'],
            $data['name'],
        );
        $this->assertProjectIsUnique($data);

        $serviceIds = $this->serviceIdsForCreate($data);
        $managerIds = $this->managerIdsForCreate($data);
        if ($managerIds === []) {
            throw ValidationException::withMessages([
                'manager_ids' => ['At least one project manager is required.'],
            ]);
        }

        $project = $this->withDuplicateKeyHandling(fn () => DB::transaction(function () use ($data, $accountantIds, $serviceIds, $managerIds): Project {
            $project = Project::create([
                'code' => $data['code'],
                'year' => $data['year'] ?? null,
                'version' => $data['version'],
                'name' => $data['name'],
                'client_id' => $data['client_id'] ?? null,
                // Temporary compatibility field for legacy reports and
                // exports. The project_service pivot is the source of truth.
                'service_id' => $serviceIds[0] ?? null,
                'project_kind_id' => $data['project_kind_id'],
                'country_id' => $data['country_id'] ?? null,
                // Temporary compatibility mirror. The project_manager
                // pivot is the source of truth for all new code.
                'project_manager_id' => $managerIds[0] ?? null,
                // Temporary compatibility mirror. The project_accountant
                // pivot is the source of truth for all new code.
                'accountant_id' => $accountantIds[0] ?? null,
                'description' => $data['description'] ?? null,
                'address' => $data['address'] ?? null,
                'contact_person_name' => $data['contact_person_name'] ?? null,
                'contact_person_email' => $data['contact_person_email'] ?? null,
                'contact_person_phone' => $data['contact_person_phone'] ?? null,
                // Default to the admin-configured default status when the
                // caller doesn't pick one.
                'project_status_id' => $data['project_status_id'] ?? $this->defaultStatusId(),
            ]);

            $project->services()->sync($serviceIds);
            $project->managers()->sync($this->managerSyncPayload($managerIds, $data, null, true));
            $project->accountants()->sync($this->accountantSyncPayload($accountantIds, $data, null, true));

            return $project;
        }));

        return $project->fresh(['client', 'service', 'services', 'projectKind', 'country', 'projectManager', 'managers', 'accountant', 'accountants', 'employees', 'projectStatus']);
    }

    public function updateProject(Project $project, array $data): Project
    {
        $project->loadMissing('projectKind');

        $nextKind = array_key_exists('project_kind_id', $data)
            ? ProjectKind::query()->findOrFail($data['project_kind_id'])
            : $project->projectKind;

        $next = array_merge($project->only([
            'year',
            'version',
            'name',
            'project_kind_id',
            'client_id',
        ]), $data);

        $data['code'] = $this->codeGenerator->build(
            $next['year'] ?? null,
            $nextKind?->code,
            $next['version'] ?? null,
            $next['name'] ?? null,
        );
        $next['code'] = $data['code'];
        $this->assertProjectIsUnique($next, $project);

        $shouldSyncServices = array_key_exists('service_ids', $data) || array_key_exists('service_id', $data);
        $serviceIds = $shouldSyncServices ? $this->serviceIdsForUpdate($data) : null;
        unset($data['service_ids']);

        if ($shouldSyncServices) {
            $data['service_id'] = $serviceIds[0] ?? null;
        }

        $shouldSyncManagers = array_key_exists('manager_ids', $data) || array_key_exists('project_manager_id', $data);
        $managerIds = $shouldSyncManagers ? $this->managerIdsForUpdate($data) : null;
        if ($shouldSyncManagers && $managerIds === []) {
            throw ValidationException::withMessages([
                'manager_ids' => ['At least one project manager is required.'],
            ]);
        }
        unset($data['manager_ids']);

        if ($shouldSyncManagers) {
            $data['project_manager_id'] = $managerIds[0] ?? null;
        }

        $shouldSyncAccountants = array_key_exists('accountant_ids', $data) || array_key_exists('accountant_id', $data);
        $accountantIds = $shouldSyncAccountants ? $this->accountantIdsForUpdate($data) : null;
        unset($data['accountant_ids']);

        if ($shouldSyncAccountants) {
            $data['accountant_id'] = $accountantIds[0] ?? null;
        }

        $fileUploaderManagerIds = array_key_exists('file_uploader_manager_ids', $data)
            ? $data['file_uploader_manager_ids']
            : null;
        $fileUploaderAccountantIds = array_key_exists('file_uploader_accountant_ids', $data)
            ? $data['file_uploader_accountant_ids']
            : null;
        unset($data['file_uploader_manager_ids'], $data['file_uploader_accountant_ids']);

        $this->withDuplicateKeyHandling(fn () => DB::transaction(function () use ($project, $data, $serviceIds, $managerIds, $accountantIds, $fileUploaderManagerIds, $fileUploaderAccountantIds): void {
            $project->update($data);

            if ($serviceIds !== null) {
                $project->services()->sync($serviceIds);
            }

            if ($managerIds !== null) {
                $syncData = [];
                if ($fileUploaderManagerIds !== null) {
                    $syncData['file_uploader_manager_ids'] = $fileUploaderManagerIds;
                }
                $project->managers()->sync($this->managerSyncPayload($managerIds, $syncData, $project, false));
            } elseif ($fileUploaderManagerIds !== null) {
                $this->applyFileUploaderFlags(
                    $project->managers(),
                    $this->uniqueManagerIds(is_array($fileUploaderManagerIds) ? $fileUploaderManagerIds : []),
                );
            }

            if ($accountantIds !== null) {
                $syncData = [];
                if ($fileUploaderAccountantIds !== null) {
                    $syncData['file_uploader_accountant_ids'] = $fileUploaderAccountantIds;
                }
                $project->accountants()->sync($this->accountantSyncPayload($accountantIds, $syncData, $project, false));
            } elseif ($fileUploaderAccountantIds !== null) {
                $this->applyFileUploaderFlags(
                    $project->accountants(),
                    $this->uniqueAccountantIds(is_array($fileUploaderAccountantIds) ? $fileUploaderAccountantIds : []),
                );
            }
        }));

        return $project->fresh(['client', 'service', 'services', 'projectKind', 'country', 'projectManager', 'managers', 'accountant', 'accountants', 'employees', 'projectStatus']);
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

            return $project->fresh(['client', 'service', 'services', 'projectKind', 'country', 'projectManager', 'managers', 'accountant', 'accountants', 'employees', 'projectStatus']);
        });
    }

    /**
     * Set the project's status to an explicit `project_statuses` row.
     * Used by `PATCH /projects/{project}/status`.
     */
    public function changeStatus(Project $project, string $projectStatusId): Project
    {
        $project->update(['project_status_id' => $projectStatusId]);

        return $project->fresh(['client', 'service', 'services', 'projectKind', 'country', 'projectManager', 'managers', 'accountant', 'accountants', 'employees', 'projectStatus']);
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

        return $project->fresh(['client', 'service', 'services', 'projectKind', 'country', 'projectManager', 'managers', 'accountant', 'accountants', 'employees', 'projectStatus']);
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

    /** @return array<int, string> */
    private function serviceIdsForCreate(array $data): array
    {
        if (array_key_exists('service_ids', $data)) {
            return $this->uniqueServiceIds($data['service_ids'] ?? []);
        }

        return empty($data['service_id']) ? [] : [(string) $data['service_id']];
    }

    /** @return array<int, string> */
    private function serviceIdsForUpdate(array $data): array
    {
        if (array_key_exists('service_ids', $data)) {
            return $this->uniqueServiceIds($data['service_ids'] ?? []);
        }

        return empty($data['service_id']) ? [] : [(string) $data['service_id']];
    }

    /** @return array<int, string> */
    private function uniqueServiceIds(array $ids): array
    {
        return array_values(array_unique(array_map('strval', $ids)));
    }

    /** @return array<int, string> */
    private function managerIdsForCreate(array $data): array
    {
        if (array_key_exists('manager_ids', $data)) {
            return $this->uniqueManagerIds($data['manager_ids'] ?? []);
        }

        return empty($data['project_manager_id']) ? [] : [(string) $data['project_manager_id']];
    }

    /** @return array<int, string> */
    private function managerIdsForUpdate(array $data): array
    {
        if (array_key_exists('manager_ids', $data)) {
            return $this->uniqueManagerIds($data['manager_ids'] ?? []);
        }

        return empty($data['project_manager_id']) ? [] : [(string) $data['project_manager_id']];
    }

    /** @return array<int, string> */
    private function uniqueManagerIds(array $ids): array
    {
        return array_values(array_unique(array_map('strval', $ids)));
    }

    /**
     * Resolve the accountant user ids for create. `accountant_ids` wins
     * over the legacy scalar. Omitting both keys defaults to the oldest
     * accountant user (null when none exist yet). Sending an explicit
     * empty list / null `accountant_id` means "no accountant".
     *
     * @return array<int, string>
     */
    private function accountantIdsForCreate(array $data): array
    {
        if (array_key_exists('accountant_ids', $data)) {
            return $this->uniqueAccountantIds($data['accountant_ids'] ?? []);
        }

        if (array_key_exists('accountant_id', $data)) {
            return empty($data['accountant_id']) ? [] : [(string) $data['accountant_id']];
        }

        $default = User::where('role', 'accountant')
            ->orderBy('created_at')
            ->value('id');

        return $default ? [(string) $default] : [];
    }

    /**
     * Resolve accountant user ids for update. Empty list is allowed and
     * clears the assignment (same as today's nullable FK).
     *
     * @return array<int, string>
     */
    private function accountantIdsForUpdate(array $data): array
    {
        if (array_key_exists('accountant_ids', $data)) {
            return $this->uniqueAccountantIds($data['accountant_ids'] ?? []);
        }

        return empty($data['accountant_id']) ? [] : [(string) $data['accountant_id']];
    }

    /** @return array<int, string> */
    private function uniqueAccountantIds(array $ids): array
    {
        return array_values(array_unique(array_filter(
            array_map('strval', $ids),
            fn (string $id): bool => $id !== '',
        )));
    }

    /**
     * Pivot payload for `project_manager.can_add_files`. Omitted uploader
     * ids mean everyone on create, and preserve existing flags (new people
     * default true) on update.
     *
     * @param  list<string>  $managerIds
     * @param  array<string, mixed>  $data
     * @return array<string, array{can_add_files: bool}>
     */
    private function managerSyncPayload(array $managerIds, array $data, ?Project $project, bool $creating): array
    {
        return $this->fileAccessSyncPayload(
            $managerIds,
            $data,
            'file_uploader_manager_ids',
            $creating ? [] : $this->existingFileAccessFlags($project?->managers()),
        );
    }

    /**
     * @param  list<string>  $accountantIds
     * @param  array<string, mixed>  $data
     * @return array<string, array{can_add_files: bool}>
     */
    private function accountantSyncPayload(array $accountantIds, array $data, ?Project $project, bool $creating): array
    {
        return $this->fileAccessSyncPayload(
            $accountantIds,
            $data,
            'file_uploader_accountant_ids',
            $creating ? [] : $this->existingFileAccessFlags($project?->accountants()),
        );
    }

    /**
     * @param  list<string>  $ids
     * @param  array<string, mixed>  $data
     * @param  array<string, bool>  $existingFlags
     * @return array<string, array{can_add_files: bool}>
     */
    private function fileAccessSyncPayload(array $ids, array $data, string $uploaderKey, array $existingFlags): array
    {
        $explicit = array_key_exists($uploaderKey, $data);
        $uploaderSet = $explicit
            ? array_flip($this->uniqueManagerIds(is_array($data[$uploaderKey] ?? []) ? $data[$uploaderKey] : []))
            : null;

        $payload = [];
        foreach ($ids as $id) {
            if ($explicit) {
                $payload[$id] = ['can_add_files' => isset($uploaderSet[$id])];
            } else {
                $payload[$id] = ['can_add_files' => $existingFlags[$id] ?? true];
            }
        }

        return $payload;
    }

    /**
     * @param  \Illuminate\Database\Eloquent\Relations\BelongsToMany<\Illuminate\Database\Eloquent\Model, Project>|null  $relation
     * @return array<string, bool>
     */
    private function existingFileAccessFlags($relation): array
    {
        if ($relation === null) {
            return [];
        }

        $flags = [];
        foreach ($relation->get() as $related) {
            $flags[(string) $related->getKey()] = (bool) ($related->pivot->can_add_files ?? true);
        }

        return $flags;
    }

    /**
     * Update `can_add_files` on the current pivot rows without changing membership.
     *
     * @param  \Illuminate\Database\Eloquent\Relations\BelongsToMany<\Illuminate\Database\Eloquent\Model, Project>  $relation
     * @param  list<string>  $uploaderIds
     */
    private function applyFileUploaderFlags($relation, array $uploaderIds): void
    {
        $uploaderSet = array_flip($uploaderIds);

        foreach ($relation->get() as $related) {
            $relation->updateExistingPivot($related->getKey(), [
                'can_add_files' => isset($uploaderSet[(string) $related->getKey()]),
            ]);
        }
    }

    /**
     * Query-string arrays arrive as `string[]`; a single value may arrive
     * as a bare string. Empty / non-string entries are dropped.
     *
     * @return list<string>
     */
    private function normalizeIdList(mixed $value): array
    {
        if (is_string($value) && $value !== '') {
            return [$value];
        }

        if (! is_array($value)) {
            return [];
        }

        return array_values(array_unique(array_filter(
            $value,
            fn (mixed $id): bool => is_string($id) && $id !== '',
        )));
    }

    /**
     * Database unique indexes are the concurrency backstop. Convert their
     * duplicate-key failures into the same 422 field errors as validation.
     */
    private function withDuplicateKeyHandling(callable $callback): mixed
    {
        try {
            return $callback();
        } catch (QueryException $e) {
            $message = $e->getMessage();

            if (str_contains($message, 'projects_code_unique') || str_contains($message, 'projects.code')) {
                throw ValidationException::withMessages([
                    'code' => ['This project code is already in use.'],
                ]);
            }

            if (str_contains($message, 'projects_client_kind_version_unique')) {
                throw ValidationException::withMessages([
                    'client_id' => [self::DUPLICATE_COMBINATION_MESSAGE],
                    'project_kind_id' => [self::DUPLICATE_COMBINATION_MESSAGE],
                    'version' => [self::DUPLICATE_COMBINATION_MESSAGE],
                    'year' => [self::DUPLICATE_COMBINATION_MESSAGE],
                ]);
            }

            throw $e;
        }
    }

    /**
     * Soft-deleted projects do not reserve code / client+sector+version+year.
     * When restore ships, restore must re-run this check and refuse (or
     * require the conflicting fields to be changed) if an active row
     * already owns them.
     *
     * Year is part of the combination — re-running the same sector and
     * version for a client in a later year is a legitimate new project.
     */
    private function assertProjectIsUnique(array $data, ?Project $ignore = null): void
    {
        $codeExists = Project::query()
            ->where('code', $data['code'])
            ->when($ignore, fn (Builder $query) => $query->whereKeyNot($ignore->id))
            ->exists();

        if ($codeExists) {
            throw ValidationException::withMessages([
                'code' => ['This project code is already in use.'],
            ]);
        }

        if (($data['version'] ?? null) === null) {
            return;
        }

        $combinationExists = Project::query()
            ->where('project_kind_id', $data['project_kind_id'] ?? null)
            ->where('version', $data['version'] ?? null)
            ->where(function (Builder $query) use ($data): void {
                $clientId = $data['client_id'] ?? null;

                if ($clientId === null || $clientId === '') {
                    $query->whereNull('client_id');
                } else {
                    $query->where('client_id', $clientId);
                }
            })
            ->where(function (Builder $query) use ($data): void {
                $year = $data['year'] ?? null;

                if ($year === null || $year === '') {
                    $query->whereNull('year');
                } else {
                    $query->where('year', $year);
                }
            })
            ->when($ignore, fn (Builder $query) => $query->whereKeyNot($ignore->id))
            ->exists();

        if ($combinationExists) {
            throw ValidationException::withMessages([
                'client_id' => [self::DUPLICATE_COMBINATION_MESSAGE],
                'project_kind_id' => [self::DUPLICATE_COMBINATION_MESSAGE],
                'version' => [self::DUPLICATE_COMBINATION_MESSAGE],
                'year' => [self::DUPLICATE_COMBINATION_MESSAGE],
            ]);
        }
    }
}
