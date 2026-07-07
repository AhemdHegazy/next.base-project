<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Journey;
use App\Models\JourneyPhase;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class JourneyPhaseController extends Controller
{
    use ApiResponse;

    public function index(Journey $journey): JsonResponse
    {
        $phases = $journey->phases()->withCount('stations')->get();
        return $this->successResponse($phases);
    }

    public function store(Request $request, Journey $journey): JsonResponse
    {
        $data = $request->validate([
            'title_ar'       => 'required|string|max:200',
            'title_en'       => 'required|string|max:200',
            'duration_hours' => 'nullable|numeric|min:0',
            'is_external'    => 'boolean',
        ]);

        $maxOrder = $journey->phases()->max('order') ?? 0;
        $phase = $journey->phases()->create(array_merge($data, ['order' => $maxOrder + 1]));
        return $this->successResponse($phase, null, 201);
    }

    public function update(Request $request, Journey $journey, JourneyPhase $phase): JsonResponse
    {
        $data = $request->validate([
            'title_ar'       => 'sometimes|required|string|max:200',
            'title_en'       => 'sometimes|required|string|max:200',
            'duration_hours' => 'nullable|numeric|min:0',
            'is_external'    => 'boolean',
        ]);

        $phase->update($data);
        return $this->successResponse($phase);
    }

    public function destroy(Journey $journey, JourneyPhase $phase): JsonResponse
    {
        $phase->delete();
        return $this->successResponse(null);
    }

    public function reorder(Request $request, Journey $journey): JsonResponse
    {
        $request->validate(['ids' => 'required|array', 'ids.*' => 'integer']);

        foreach ($request->ids as $index => $id) {
            $journey->phases()->where('id', $id)->update(['order' => $index + 1]);
        }

        return $this->successResponse(null);
    }
}
