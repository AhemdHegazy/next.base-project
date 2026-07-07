<?php

namespace App\Http\Controllers\Api\Public;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Area;
use App\Models\Department;
use App\Models\District;
use App\Models\School;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class LocationController extends Controller
{
    use ApiResponse;

    public function areas(): JsonResponse
    {
        return $this->successResponse(
            Area::orderBy('name_ar')->get(['id', 'name_ar', 'name_en'])
        );
    }

    public function districts(Request $request): JsonResponse
    {
        $request->validate(['area_id' => 'required|integer|exists:areas,id']);

        return $this->successResponse(
            District::where('area_id', $request->area_id)
                ->orderBy('name_ar')
                ->get(['id', 'area_id', 'name_ar', 'name_en'])
        );
    }

    public function departments(Request $request): JsonResponse
    {
        $request->validate(['area_id' => 'required|integer|exists:areas,id']);

        return $this->successResponse(
            Department::where('area_id', $request->area_id)
                ->orderBy('name_ar')
                ->get(['id', 'area_id', 'name_ar', 'name_en'])
        );
    }

    public function schools(Request $request): JsonResponse
    {
        $request->validate(['department_id' => 'required|integer|exists:departments,id']);

        $query = School::where('department_id', $request->department_id);

        if ($request->filled('search')) {
            $term = '%' . $request->search . '%';
            $query->where(function ($q) use ($term) {
                $q->where('name_ar', 'like', $term)
                  ->orWhere('name_en', 'like', $term);
            });
        }

        return $this->successResponse(
            $query->orderBy('name_ar')->limit(30)->get(['id', 'department_id', 'area_id', 'name_ar', 'name_en'])
        );
    }

    public function storeSchool(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name_ar'       => 'required|string|max:255',
            'name_en'       => 'nullable|string|max:255',
            'area_id'       => 'required|integer|exists:areas,id',
            'department_id' => 'required|integer|exists:departments,id',
        ]);

        $school = School::firstOrCreate(
            ['name_ar' => $data['name_ar'], 'department_id' => $data['department_id']],
            array_merge($data, ['name_en' => $data['name_en'] ?? $data['name_ar']])
        );

        return $this->successResponse(
            $school->only(['id', 'department_id', 'area_id', 'name_ar', 'name_en']),
            'تمت إضافة المدرسة بنجاح'
        );
    }
}
