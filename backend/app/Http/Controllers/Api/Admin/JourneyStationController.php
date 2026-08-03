<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\JourneyPhase;
use App\Models\JourneyStation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class JourneyStationController extends Controller
{
    use ApiResponse;

    public function index(JourneyPhase $phase): JsonResponse
    {
        $stations = $phase->stations()->withCount('steps')->get();
        return $this->successResponse($stations);
    }

    public function store(Request $request, JourneyPhase $phase): JsonResponse
    {
        $data = $request->validate([
            'title_ar'       => 'required|string|max:200',
            'title_en'       => 'nullable|string|max:200',
            'duration_hours' => 'nullable|numeric|min:0',
        ]);

        $maxOrder = $phase->stations()->max('order') ?? 0;
        $station = $phase->stations()->create(array_merge($data, ['order' => $maxOrder + 1]));
        return $this->successResponse($station, null, 201);
    }

    public function update(Request $request, JourneyPhase $phase, JourneyStation $station): JsonResponse
    {
        $data = $request->validate([
            'title_ar'       => 'sometimes|required|string|max:200',
            'title_en'       => 'sometimes|nullable|string|max:200',
            'duration_hours' => 'nullable|numeric|min:0',
        ]);

        $station->update($data);
        return $this->successResponse($station);
    }

    public function destroy(JourneyPhase $phase, JourneyStation $station): JsonResponse
    {
        $station->delete();
        return $this->successResponse(null);
    }

    public function reorder(Request $request, JourneyPhase $phase): JsonResponse
    {
        $request->validate(['ids' => 'required|array', 'ids.*' => 'integer']);

        foreach ($request->ids as $index => $id) {
            $phase->stations()->where('id', $id)->update(['order' => $index + 1]);
        }

        return $this->successResponse(null);
    }
}
