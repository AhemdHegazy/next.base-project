<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\ProjectKind\StoreProjectKindRequest;
use App\Http\Requests\ProjectKind\UpdateProjectKindRequest;
use App\Http\Resources\ProjectKindResource;
use App\Http\Traits\HandlesReorder;
use App\Models\ProjectKind;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Schema;

/**
 * ProjectKind reference-table CRUD — same shape as ServiceController.
 * Admin writes, everyone reads.
 */
class ProjectKindController extends Controller
{
    use HandlesReorder;

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', ProjectKind::class);

        // Defensive guard: if the admin hasn't run `migrate:fresh --seed`
        // yet, the underlying table doesn't exist. Return an empty
        // paginator instead of a 500 so the UI renders its empty state.
        if (! Schema::hasTable('project_kinds')) {
            return $this->paginated(
                new LengthAwarePaginator([], 0, 25, 1),
                ProjectKindResource::class,
            );
        }

        $query = ProjectKind::query();

        $query->when(
            $request->input('search'),
            function ($q, string $term): void {
                $needle = '%' . trim($term) . '%';
                $q->where(function ($inner) use ($needle): void {
                    $inner->where('code', 'like', $needle)
                        ->orWhere('name', 'like', $needle);
                });
            },
        );

        $query->when(
            $request->has('is_active'),
            fn ($q) => $q->where('is_active', $request->boolean('is_active')),
        );

        $query->orderBy('sort_order')->orderBy('name');

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);

        return $this->paginated($query->paginate($perPage), ProjectKindResource::class);
    }

    public function store(StoreProjectKindRequest $request): JsonResponse
    {
        $kind = ProjectKind::create($request->validated())->fresh();

        return $this->created(
            data: new ProjectKindResource($kind),
            message: 'Project kind created successfully.',
        );
    }

    public function show(ProjectKind $projectKind): JsonResponse
    {
        $this->authorize('view', $projectKind);

        return $this->success(data: new ProjectKindResource($projectKind));
    }

    public function update(UpdateProjectKindRequest $request, ProjectKind $projectKind): JsonResponse
    {
        $projectKind->update($request->validated());

        return $this->success(
            data: new ProjectKindResource($projectKind->fresh()),
            message: 'Project kind updated successfully.',
        );
    }

    public function destroy(ProjectKind $projectKind): JsonResponse
    {
        $this->authorize('delete', $projectKind);

        // project_kinds.project_kind_id has RESTRICT on delete, so the
        // DB itself protects us from orphaning projects. Surface a
        // friendly message if the FK blocks the delete.
        if ($projectKind->projects()->exists()) {
            return $this->error(
                code: 'PROJECT_KIND_IN_USE',
                message: 'This project kind is assigned to one or more projects. Reassign them first.',
                status: 409,
            );
        }

        $projectKind->delete();

        return $this->success(
            data: null,
            message: 'Project kind deleted successfully.',
        );
    }

    /**
     * POST /api/v1/project-kinds/reorder — bulk update sort_order
     * for drag-and-drop reordering. Admin-only.
     */
    public function reorder(Request $request): JsonResponse
    {
        $this->authorize('create', ProjectKind::class);

        return $this->handleReorder($request, ProjectKind::class);
    }
}
