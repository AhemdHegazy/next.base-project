<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Department\StoreDepartmentRequest;
use App\Http\Requests\Department\UpdateDepartmentRequest;
use App\Http\Resources\DepartmentResource;
use App\Http\Traits\HandlesReorder;
use App\Models\Department;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Schema;

class DepartmentController extends Controller
{
    use HandlesReorder;

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Department::class);

        // Defensive guard — schema may lag behind code.
        if (! Schema::hasTable('departments')) {
            return $this->paginated(
                new LengthAwarePaginator([], 0, 25, 1),
                DepartmentResource::class,
            );
        }

        $query = Department::query();

        $query->when(
            $request->input('search'),
            function ($q, string $term): void {
                $needle = '%' . trim($term) . '%';
                $q->where(function ($inner) use ($needle): void {
                    $inner->where('name', 'like', $needle)
                        ->orWhere('code', 'like', $needle);
                });
            },
        );

        $query->when(
            $request->has('is_active'),
            fn ($q) => $q->where('is_active', $request->boolean('is_active')),
        );

        $query->orderBy('sort_order')->orderBy('name');

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);

        return $this->paginated($query->paginate($perPage), DepartmentResource::class);
    }

    public function store(StoreDepartmentRequest $request): JsonResponse
    {
        $department = Department::create($request->validated())->fresh();

        return $this->created(
            data: new DepartmentResource($department),
            message: 'Department created successfully.',
        );
    }

    public function show(Department $department): JsonResponse
    {
        $this->authorize('view', $department);

        return $this->success(data: new DepartmentResource($department));
    }

    public function update(UpdateDepartmentRequest $request, Department $department): JsonResponse
    {
        $department->update($request->validated());

        return $this->success(
            data: new DepartmentResource($department->fresh()),
            message: 'Department updated successfully.',
        );
    }

    public function destroy(Department $department): JsonResponse
    {
        $this->authorize('delete', $department);

        $department->delete();

        return $this->success(
            data: null,
            message: 'Department deleted successfully.',
        );
    }

    /** POST /api/v1/departments/reorder — bulk sort_order update. Admin-only. */
    public function reorder(Request $request): JsonResponse
    {
        $this->authorize('create', Department::class);

        return $this->handleReorder($request, Department::class);
    }
}
