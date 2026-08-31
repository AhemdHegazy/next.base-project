<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Project\ChangeProjectStatusRequest;
use App\Http\Requests\Project\StoreProjectRequest;
use App\Http\Requests\Project\SyncProjectMembersRequest;
use App\Http\Requests\Project\UpdateProjectRequest;
use App\Http\Resources\EmployeeResource;
use App\Http\Resources\ProjectOptionResource;
use App\Http\Resources\ProjectResource;
use App\Models\Project;
use App\Services\ProjectHoursBreakdownService;
use App\Services\ProjectHoursBudgetService;
use App\Services\ProjectMetricsService;
use App\Services\ProjectService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

/**
 * Project Management — Phase 1 minimum CRUD.
 *
 * Mirrors `EmployeeController` 1:1: thin controller, FormRequest in,
 * Service in the middle, Resource out. All authorization lives in
 * `ProjectPolicy`. The whole route group is gated by `feature:projects`
 * so admins can disable the module from Settings → Modules without a
 * deploy.
 *
 * Phase 6 will replace this with a heavier controller that also
 * manages engineer assignments, client/service FKs, and hour rollups.
 */
class ProjectController extends Controller
{
    public function __construct(
        private readonly ProjectService $projects,
        private readonly ProjectMetricsService $metrics,
        private readonly ProjectHoursBreakdownService $hoursBreakdown,
        private readonly ProjectHoursBudgetService $hoursBudget,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Project::class);

        $filters = $request->only([
            'search', 'project_status_id', 'project_kind_id', 'client_id', 'service_id',
            'project_manager_id', 'project_manager_ids', 'sort', 'direction', 'per_page',
        ]);

        // Role-based list scoping. Admins see everything (and may
        // optionally filter by `?project_manager_id=` or
        // `?project_manager_ids[]=`); accountants are forced to projects
        // they're assigned to via the `project_accountant` pivot;
        // managers are forced to projects they lead; engineers are
        // forced to projects they're assigned to. The forced filters
        // override anything the client tried to pass.
        //
        // Accountant scope is checked BEFORE the employee?->id branch
        // because accountants don't have an Employee record at all.
        $user = $request->user();
        if ($user && ! $user->isAdmin()) {
            // Extra PM multi-select is admin-only — a manager must not
            // widen (or accidentally empty) their forced self-scope.
            unset($filters['project_manager_ids']);

            if ($user->isAccountant()) {
                $filters['accountant_id'] = $user->id;
            } else {
                $employeeId = $user->employee?->id;
                if (! $employeeId) {
                    // Unprovisioned account — no employee record means no
                    // projects are visible. Return an empty paginator-shaped
                    // response so the frontend renders a clean empty state.
                    return $this->success(
                        data: [],
                        meta: ['page' => 1, 'per_page' => 25, 'total' => 0, 'last_page' => 1],
                    );
                }

                if ($user->isManager()) {
                    $filters['project_manager_id'] = $employeeId;
                } else {
                    $filters['for_engineer_employee_id'] = $employeeId;
                }
            }
        }

        $paginator = $this->projects->list($filters);

        // Batch-hydrate the all-non-rejected hours rollup so each row can
        // render its over-budget state without an N+1 per project.
        $this->hoursBudget->hydrate($paginator->getCollection());

        return $this->paginated($paginator, ProjectResource::class);
    }

    /**
     * GET /api/v1/projects/options — unscoped picker for New/Edit Task.
     *
     * Managers' `/projects` index is forced to projects they lead, so the
     * client dropdown (company-wide) could pick a client whose projects
     * they don't lead and the Project field went empty. This endpoint is
     * the employees/options equivalent: name + code + client only.
     */
    public function options(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Project::class);

        $filters = $request->validate([
            'client_id' => ['nullable', 'uuid', 'exists:clients,id'],
            'search' => ['nullable', 'string', 'max:255'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:200'],
        ]);

        return $this->paginated(
            $this->projects->options($filters),
            ProjectOptionResource::class,
        );
    }

    public function store(StoreProjectRequest $request): JsonResponse
    {
        $data = $request->validated();
        $user = $request->user();

        // Managers always become the PM on projects they create — strip
        // admin-only finance fields they must not set via the API.
        //
        // `accountant_id` / `accountant_ids` are NOT stripped: a manager
        // picks the accountants when they create the project (the values
        // are role-checked in StoreProjectRequest). Reassigning afterwards
        // stays admin-only — UpdateProjectRequest still rejects the fields
        // for non-admins, so a PM can't quietly swap the finance owners.
        if ($user->isManager()) {
            $employeeId = $user->employee?->id;
            abort_if(
                $employeeId === null,
                422,
                'Your account is not linked to an employee record.',
            );
            $data['manager_ids'] = [$employeeId];
            $data['project_manager_id'] = $employeeId;
            unset(
                $data['estimated_hours_admin'],
                $data['contract_price_piasters'],
                $data['margin_price_piasters'],
            );
        }

        $project = $this->projects->createProject($data);

        return $this->created(
            data: new ProjectResource($project),
            message: 'Project created successfully.',
        );
    }

    public function show(Project $project): JsonResponse
    {
        $this->authorize('view', $project);

        $project->load(['client', 'service', 'services', 'projectKind', 'country', 'projectManager', 'managers', 'accountant', 'accountants', 'employees', 'projectStatus']);
        $this->hoursBudget->hydrate([$project]);

        return $this->success(
            data: new ProjectResource($project),
        );
    }

    public function update(UpdateProjectRequest $request, Project $project): JsonResponse
    {
        $project = $this->projects->updateProject($project, $request->validated());

        return $this->success(
            data: new ProjectResource($project),
            message: 'Project updated successfully.',
        );
    }

    public function destroy(Project $project): JsonResponse
    {
        $this->authorize('delete', $project);

        // Project uses SoftDeletes so this is recoverable — existing
        // timesheet entries keep their project_id FK pointing to the
        // soft-deleted row and render normally.
        $project->delete();

        return $this->success(
            data: null,
            message: 'Project archived successfully.',
        );
    }

    /**
     * GET /api/v1/projects/{project}/members
     *
     * Paginated list of engineers assigned to the project via the
     * `project_employee` pivot. Used by the project edit page's "Team"
     * card and the project detail page.
     */
    public function members(Request $request, Project $project): JsonResponse
    {
        // Managers create tasks on any client project and need the roster
        // for RACI even when they neither lead nor sit on that project.
        // Engineers still go through ProjectPolicy::view().
        $user = $request->user();
        if (! $user?->isAdmin() && ! $user?->isManager()) {
            $this->authorize('view', $project);
        }

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);

        $paginator = $project->employees()
            ->with(['user', 'position'])
            ->orderBy('employees.full_name_en')
            ->paginate($perPage);

        return $this->paginated($paginator, EmployeeResource::class);
    }

    /**
     * PUT /api/v1/projects/{project}/members
     *
     * Body: { employee_ids: ["uuid", "uuid", ...] }
     *
     * Full-replace sync of the engineer roster. Authorization comes
     * from the FormRequest, which calls `update` on the project — so
     * the project's manager (in addition to admins) can update the team.
     */
    public function syncMembers(SyncProjectMembersRequest $request, Project $project): JsonResponse
    {
        $project = $this->projects->syncMembers(
            $project,
            $request->validated('employee_ids', []),
        );

        return $this->success(
            data: new ProjectResource($project),
            message: 'Project team updated.',
        );
    }

    /**
     * GET /api/v1/projects/{project}/metrics
     *
     * Profitability rollup — hours from submitted + approved
     * timesheets, cost from approved only, paired with the planner
     * inputs (estimated hours, contract & margin price). Lives on its
     * own endpoint so the project list/show paths stay cheap.
     */
    public function metrics(Request $request, Project $project): JsonResponse
    {
        $this->authorize('view', $project);

        return $this->success(
            data: $this->metrics->computeForProject($project, $request->user()),
        );
    }

    /**
     * GET /api/v1/projects/{project}/hours-breakdown?from=YYYY-MM-DD&to=YYYY-MM-DD
     *
     * Hours rollup for the project-detail Hours tab — planner estimate
     * vs. submitted + approved actuals plus a per-engineer / status
     * breakdown. Both date params are optional; omitting them returns
     * the project's lifetime total.
     */
    public function hoursBreakdown(Request $request, Project $project): JsonResponse
    {
        $this->authorize('view', $project);

        $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
        ]);

        return $this->success(
            data: $this->hoursBreakdown->compute(
                $project,
                $request->input('from'),
                $request->input('to'),
            ),
        );
    }

    /**
     * PATCH /api/v1/projects/{project}/status
     *
     * Set the project's status to an explicit `project_statuses` row.
     * Authorized via ProjectPolicy (admin always; the project's manager
     * for projects they lead). Idempotent — re-sending the same status
     * is a no-op.
     */
    public function changeStatus(ChangeProjectStatusRequest $request, Project $project): JsonResponse
    {
        $project = $this->projects->changeStatus(
            $project,
            $request->validated('project_status_id'),
        );

        return $this->success(
            data: new ProjectResource($project),
            message: "Project marked as {$project->projectStatus?->name}.",
        );
    }

    /**
     * POST /api/v1/projects/{project}/toggle-status
     *
     * @deprecated Use {@see changeStatus()} (PATCH /projects/{project}/status).
     * Kept as a backward-compatible alias for older clients — flips the
     * project between its default (active) status and the "Archived"
     * terminal status.
     */
    public function toggleStatus(Project $project): JsonResponse
    {
        $this->authorize('update', $project);

        $project = $this->projects->toggleStatus($project);

        return $this->success(
            data: new ProjectResource($project),
            message: "Project marked as {$project->projectStatus?->name}.",
        );
    }

    /**
     * POST /api/v1/projects/{project}/image
     *
     * Upload or replace the project's hero image. Accepts
     * `multipart/form-data` with a single `image` file field.
     *
     * The file is stored on the `public` disk under `projects/` and
     * served via `Storage::url(...)` — so `php artisan storage:link`
     * must have been run once to create the `public/storage` symlink.
     *
     * Replacing an existing image also deletes the old file from disk
     * so we don't accumulate orphaned uploads.
     */
    public function uploadImage(Request $request, Project $project): JsonResponse
    {
        $this->authorize('update', $project);

        $request->validate([
            'image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:4096'],
        ]);

        $oldPath = $project->image_path;

        // Store under `projects/` on the `public` disk. Laravel
        // generates a hashed filename so two uploads with the same
        // original name don't collide.
        $newPath = $request->file('image')->store('projects', 'public');

        $project->update(['image_path' => $newPath]);

        // Clean up the previous file if one existed.
        if ($oldPath && $oldPath !== $newPath) {
            Storage::disk('public')->delete($oldPath);
        }

        $project->load(['client', 'service', 'services', 'projectKind', 'country', 'projectManager', 'managers', 'accountant', 'accountants', 'employees', 'projectStatus']);

        return $this->success(
            data: new ProjectResource($project),
            message: 'Project image uploaded successfully.',
        );
    }

    /**
     * DELETE /api/v1/projects/{project}/image
     *
     * Clear the project's hero image. Deletes the underlying file and
     * nulls out `image_path`.
     */
    public function deleteImage(Project $project): JsonResponse
    {
        $this->authorize('update', $project);

        if ($project->image_path) {
            Storage::disk('public')->delete($project->image_path);
            $project->update(['image_path' => null]);
        }

        $project->load(['client', 'service', 'services', 'projectKind', 'country', 'projectManager', 'managers', 'accountant', 'accountants', 'employees', 'projectStatus']);

        return $this->success(
            data: new ProjectResource($project),
            message: 'Project image removed.',
        );
    }
}
