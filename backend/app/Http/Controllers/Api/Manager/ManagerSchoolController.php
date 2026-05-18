<?php

namespace App\Http\Controllers\Api\Manager;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\School;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ManagerSchoolController extends Controller
{
    use ApiResponse;

    private function areaId(): int
    {
        return auth()->user()->area_id;
    }

    public function index(): JsonResponse
    {
        return $this->successResponse(
            School::where('area_id', $this->areaId())->with('department')->get()
        );
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'department_id' => 'required|exists:departments,id',
            'name_ar' => 'required|string|max:255',
            'name_en' => 'required|string|max:255',
            'address' => 'nullable|string|max:500',
        ]);

        $data['area_id'] = $this->areaId();

        return $this->successResponse(School::create($data), null, 201);
    }

    public function show(School $school): JsonResponse
    {
        abort_unless($school->area_id === $this->areaId(), 403);

        return $this->successResponse($school->load('department'));
    }

    public function update(Request $request, School $school): JsonResponse
    {
        abort_unless($school->area_id === $this->areaId(), 403);

        $data = $request->validate([
            'name_ar' => 'sometimes|string|max:255',
            'name_en' => 'sometimes|string|max:255',
            'address' => 'nullable|string|max:500',
        ]);

        $school->update($data);

        return $this->successResponse($school);
    }

    public function destroy(School $school): JsonResponse
    {
        abort_unless($school->area_id === $this->areaId(), 403);
        $school->delete();

        return $this->successResponse(null, 'School deleted');
    }
}
