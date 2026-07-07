<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Geography\Actions\CreateDepartment;
use App\Domain\Geography\Actions\DeleteDepartment;
use App\Domain\Geography\Actions\UpdateDepartment;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreDepartmentRequest;
use App\Http\Requests\Admin\UpdateDepartmentRequest;
use App\Http\Resources\DepartmentResource;
use App\Http\Traits\ApiResponse;
use App\Models\Department;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DepartmentController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $perPage = min((int) ($request->per_page ?? 25), 100);

        $query = Department::with('area')->withCount([
            'schools',
            'users as managers_count' => fn ($q) => $q->where('role', 'manager'),
            'users as teachers_count' => fn ($q) => $q->where('role', 'teacher'),
            'users as students_count' => fn ($q) => $q->where('role', 'student'),
        ]);

        if ($request->area_id) {
            $query->where('area_id', $request->area_id);
        }

        if ($request->search) {
            $query->where(fn ($q) =>
                $q->where('name_ar', 'like', "%{$request->search}%")
                  ->orWhere('name_en', 'like', "%{$request->search}%")
            );
        }

        return $this->paginatedResponse($query->paginate($perPage), DepartmentResource::class);
    }

    public function store(StoreDepartmentRequest $request, CreateDepartment $action): JsonResponse
    {
        $dept = $action->execute($request->validated());
        $dept->load('area');
        return response()->json(['success' => true, 'data' => new DepartmentResource($dept)], 201);
    }

    public function show(Department $department): JsonResponse
    {
        $department->load('area')->loadCount('schools');
        return response()->json(['success' => true, 'data' => new DepartmentResource($department)]);
    }

    public function update(UpdateDepartmentRequest $request, Department $department, UpdateDepartment $action): JsonResponse
    {
        $department = $action->execute($department, $request->validated());
        $department->load('area')->loadCount('schools');
        return response()->json(['success' => true, 'data' => new DepartmentResource($department)]);
    }

    public function destroy(Department $department, DeleteDepartment $action): JsonResponse
    {
        $action->execute($department);
        return response()->json(['success' => true, 'data' => null]);
    }

    public function activate(Department $department): JsonResponse
    {
        $department->update(['is_active' => true]);
        return response()->json(['success' => true, 'data' => new DepartmentResource($department)]);
    }

    public function deactivate(Department $department): JsonResponse
    {
        $department->update(['is_active' => false]);
        return response()->json(['success' => true, 'data' => new DepartmentResource($department)]);
    }
}
