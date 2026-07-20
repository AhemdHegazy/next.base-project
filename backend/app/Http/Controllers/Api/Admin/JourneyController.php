<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Http\Traits\BuildsJourneyMap;
use App\Models\Journey;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class JourneyController extends Controller
{
    use ApiResponse;
    use BuildsJourneyMap;

    public function index(): JsonResponse
    {
        $journeys = Journey::withCount('phases')->orderByDesc('id')->get();
        return $this->successResponse($journeys);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'title_ar'            => 'required|string|max:200',
            'title_en'            => 'required|string|max:200',
            'description_ar'      => 'nullable|string',
            'description_en'      => 'nullable|string',
            'passport_threshold'  => 'nullable|integer|min:0',
            'badge_threshold'     => 'nullable|integer|min:0|gte:passport_threshold',
        ], [
            'badge_threshold.gte' => 'عتبة البادج لازم تكون أكبر من أو تساوي عتبة الجواز',
        ]);

        $journey = Journey::create(array_merge($data, ['is_active' => false]));
        return $this->successResponse($journey, null, 201);
    }

    public function show(Journey $journey): JsonResponse
    {
        $journey->load(['phases' => function ($q) {
            $q->orderBy('order')->with(['stations' => function ($q) {
                $q->orderBy('order')->with(['steps' => function ($q) {
                    $q->orderBy('order');
                }]);
            }]);
        }]);
        return $this->successResponse($journey);
    }

    /**
     * The whole journey structure, normalized for the roadmap preview.
     *
     * `show()` omits the phase-direct activities (station_id null), which the roadmap
     * must render as steps — hence a dedicated endpoint rather than widening `show()`.
     * The shape mirrors the student `GET /student/journey` payload so one component can
     * drive both audiences; external phases are kept, since the admin sees the full
     * structure, and the per-student fields are pinned to their no-progress values.
     */
    public function map(Journey $journey): JsonResponse
    {
        return $this->successResponse($this->journeyMapPayload($journey));
    }

    public function update(Request $request, Journey $journey): JsonResponse
    {
        $data = $request->validate([
            'title_ar'            => 'sometimes|required|string|max:200',
            'title_en'            => 'sometimes|required|string|max:200',
            'description_ar'      => 'nullable|string',
            'description_en'      => 'nullable|string',
            'passport_threshold'  => 'nullable|integer|min:0',
            'badge_threshold'     => 'nullable|integer|min:0|gte:passport_threshold',
        ], [
            'badge_threshold.gte' => 'عتبة البادج لازم تكون أكبر من أو تساوي عتبة الجواز',
        ]);

        $journey->update($data);
        return $this->successResponse($journey);
    }

    public function destroy(Journey $journey): JsonResponse
    {
        $journey->delete();
        return $this->successResponse(null);
    }

    public function activate(Journey $journey): JsonResponse
    {
        // Only one journey active at a time
        Journey::where('id', '!=', $journey->id)->update(['is_active' => false]);
        $journey->update(['is_active' => true]);
        return $this->successResponse($journey);
    }

    public function deactivate(Journey $journey): JsonResponse
    {
        $journey->update(['is_active' => false]);
        return $this->successResponse($journey);
    }
}
