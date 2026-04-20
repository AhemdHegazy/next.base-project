<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Project\StoreProjectRequest;
use App\Http\Requests\Project\UpdateProjectRequest;
use App\Http\Resources\ProjectResource;
use App\Models\Project;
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
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Project::class);

        $paginator = $this->projects->list($request->only([
            'search', 'status', 'project_kind_id', 'client_id', 'service_id',
            'sort', 'direction', 'per_page',
        ]));

        return $this->paginated($paginator, ProjectResource::class);
    }

    public function store(StoreProjectRequest $request): JsonResponse
    {
        $project = $this->projects->createProject($request->validated());

        return $this->created(
            data: new ProjectResource($project),
            message: 'Project created successfully.',
        );
    }

    public function show(Project $project): JsonResponse
    {
        $this->authorize('view', $project);

        $project->load(['client', 'service', 'projectKind', 'country']);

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
     * POST /api/v1/projects/{project}/toggle-status
     *
     * Convenience endpoint for the list row action menu — flips
     * `active` ↔ `archived` without loading the edit form.
     */
    public function toggleStatus(Project $project): JsonResponse
    {
        $this->authorize('update', $project);

        $project = $this->projects->toggleStatus($project);

        return $this->success(
            data: new ProjectResource($project),
            message: "Project marked as {$project->status?->value}.",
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

        $project->load(['client', 'service', 'projectKind', 'country']);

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

        $project->load(['client', 'service', 'projectKind', 'country']);

        return $this->success(
            data: new ProjectResource($project),
            message: 'Project image removed.',
        );
    }
}
