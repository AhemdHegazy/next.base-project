<?php

namespace App\Http\Controllers\Api\Manager;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Department;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ManagerDepartmentController extends Controller
{
    use ApiResponse;

    private function areaId(): int
    {
        return auth()->user()->area_id;
    }

    public function index(): JsonResponse
    {
        return $this->successResponse(
            Department::where('area_id', $this->areaId())->withCount('schools')->get()
        );
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name_ar' => 'required|string|max:255',
            'name_en' => 'required|string|max:255',
        ]);

        $data['area_id'] = $this->areaId();

        return $this->successResponse(Department::create($data), null, 201);
    }

    public function show(Department $department): JsonResponse
    {
        abort_unless($department->area_id === $this->areaId(), 403);

        return $this->successResponse($department->load('schools'));
    }

    public function update(Request $request, Department $department): JsonResponse
    {
        abort_unless($department->area_id === $this->areaId(), 403);

        $data = $request->validate([
            'name_ar' => 'sometimes|string|max:255',
            'name_en' => 'sometimes|string|max:255',
        ]);

        $department->update($data);

        return $this->successResponse($department);
    }

    public function destroy(Department $department): JsonResponse
    {
        abort_unless($department->area_id === $this->areaId(), 403);
        $department->delete();

        return $this->successResponse(null, 'Department deleted');
    }
}
