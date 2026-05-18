<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Geography\Actions\CreateSchool;
use App\Domain\Geography\Actions\DeleteSchool;
use App\Domain\Geography\Actions\UpdateSchool;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreSchoolRequest;
use App\Http\Requests\Admin\UpdateSchoolRequest;
use App\Http\Resources\SchoolResource;
use App\Http\Traits\ApiResponse;
use App\Models\School;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SchoolController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $perPage = min((int) ($request->per_page ?? 25), 100);

        $query = School::with(['area', 'department']);

        if ($request->area_id) $query->where('area_id', $request->area_id);
        if ($request->department_id) $query->where('department_id', $request->department_id);

        if ($request->search) {
            $query->where(fn ($q) =>
                $q->where('name_ar', 'like', "%{$request->search}%")
                  ->orWhere('name_en', 'like', "%{$request->search}%")
            );
        }

        return $this->paginatedResponse($query->paginate($perPage), SchoolResource::class);
    }

    public function store(StoreSchoolRequest $request, CreateSchool $action): JsonResponse
    {
        $school = $action->execute($request->validated());
        $school->load(['area', 'department']);
        return response()->json(['success' => true, 'data' => new SchoolResource($school)], 201);
    }

    public function show(School $school): JsonResponse
    {
        $school->load(['area', 'department']);
        return response()->json(['success' => true, 'data' => new SchoolResource($school)]);
    }

    public function update(UpdateSchoolRequest $request, School $school, UpdateSchool $action): JsonResponse
    {
        $school = $action->execute($school, $request->validated());
        $school->load(['area', 'department']);
        return response()->json(['success' => true, 'data' => new SchoolResource($school)]);
    }

    public function destroy(School $school, DeleteSchool $action): JsonResponse
    {
        $action->execute($school);
        return response()->json(['success' => true, 'data' => null]);
    }
}
