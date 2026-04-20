<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\EmployeeType\StoreEmployeeTypeRequest;
use App\Http\Requests\EmployeeType\UpdateEmployeeTypeRequest;
use App\Http\Resources\EmployeeTypeResource;
use App\Http\Traits\HandlesReorder;
use App\Models\EmployeeType;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Schema;

class EmployeeTypeController extends Controller
{
    use HandlesReorder;

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', EmployeeType::class);

        // Defensive guard — schema may lag behind code.
        if (! Schema::hasTable('employee_types')) {
            return $this->paginated(
                new LengthAwarePaginator([], 0, 25, 1),
                EmployeeTypeResource::class,
            );
        }

        $query = EmployeeType::query();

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

        return $this->paginated($query->paginate($perPage), EmployeeTypeResource::class);
    }

    public function store(StoreEmployeeTypeRequest $request): JsonResponse
    {
        $type = EmployeeType::create($request->validated())->fresh();

        return $this->created(
            data: new EmployeeTypeResource($type),
            message: 'Employee type created successfully.',
        );
    }

    public function show(EmployeeType $employeeType): JsonResponse
    {
        $this->authorize('view', $employeeType);

        return $this->success(data: new EmployeeTypeResource($employeeType));
    }

    public function update(UpdateEmployeeTypeRequest $request, EmployeeType $employeeType): JsonResponse
    {
        $employeeType->update($request->validated());

        return $this->success(
            data: new EmployeeTypeResource($employeeType->fresh()),
            message: 'Employee type updated successfully.',
        );
    }

    public function destroy(EmployeeType $employeeType): JsonResponse
    {
        $this->authorize('delete', $employeeType);

        $employeeType->delete();

        return $this->success(
            data: null,
            message: 'Employee type deleted successfully.',
        );
    }

    /** POST /api/v1/employee-types/reorder — bulk sort_order update. Admin-only. */
    public function reorder(Request $request): JsonResponse
    {
        $this->authorize('create', EmployeeType::class);

        return $this->handleReorder($request, EmployeeType::class);
    }
}
