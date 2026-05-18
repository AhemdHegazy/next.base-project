<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\School;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SchoolController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $query = School::with(['area', 'department']);

        if ($request->area_id) $query->where('area_id', $request->area_id);
        if ($request->department_id) $query->where('department_id', $request->department_id);

        return $this->successResponse($query->get());
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'department_id' => 'required|exists:departments,id',
            'area_id' => 'required|exists:areas,id',
            'name_ar' => 'required|string|max:255',
            'name_en' => 'required|string|max:255',
            'address' => 'nullable|string|max:500',
        ]);

        return $this->successResponse(School::create($data), null, 201);
    }

    public function show(School $school): JsonResponse
    {
        return $this->successResponse($school->load(['area', 'department']));
    }

    public function update(Request $request, School $school): JsonResponse
    {
        $data = $request->validate([
            'department_id' => 'sometimes|exists:departments,id',
            'area_id' => 'sometimes|exists:areas,id',
            'name_ar' => 'sometimes|string|max:255',
            'name_en' => 'sometimes|string|max:255',
            'address' => 'nullable|string|max:500',
        ]);

        $school->update($data);

        return $this->successResponse($school);
    }

    public function destroy(School $school): JsonResponse
    {
        $school->delete();

        return $this->successResponse(null, 'School deleted');
    }
}
