<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Area;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AreaController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        return $this->successResponse(Area::withCount('departments')->get());
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name_ar' => 'required|string|max:255',
            'name_en' => 'required|string|max:255',
        ]);

        return $this->successResponse(Area::create($data), null, 201);
    }

    public function show(Area $area): JsonResponse
    {
        return $this->successResponse($area->load('departments'));
    }

    public function update(Request $request, Area $area): JsonResponse
    {
        $data = $request->validate([
            'name_ar' => 'sometimes|string|max:255',
            'name_en' => 'sometimes|string|max:255',
        ]);

        $area->update($data);

        return $this->successResponse($area);
    }

    public function destroy(Area $area): JsonResponse
    {
        $area->delete();

        return $this->successResponse(null, 'Area deleted');
    }
}
