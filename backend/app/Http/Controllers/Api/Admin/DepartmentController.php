<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Department;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DepartmentController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $query = Department::with('area')->withCount('schools');

        if ($request->area_id) {
            $query->where('area_id', $request->area_id);
        }

        return $this->successResponse($query->get());
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'area_id' => 'required|exists:areas,id',
            'name_ar' => 'required|string|max:255',
            'name_en' => 'required|string|max:255',
        ]);

        return $this->successResponse(Department::create($data), null, 201);
    }

    public function show(Department $department): JsonResponse
    {
        return $this->successResponse($department->load(['area', 'schools']));
    }

    public function update(Request $request, Department $department): JsonResponse
    {
        $data = $request->validate([
            'area_id' => 'sometimes|exists:areas,id',
            'name_ar' => 'sometimes|string|max:255',
            'name_en' => 'sometimes|string|max:255',
        ]);

        $department->update($data);

        return $this->successResponse($department);
    }

    public function destroy(Department $department): JsonResponse
    {
        $department->delete();

        return $this->successResponse(null, 'Department deleted');
    }
}
