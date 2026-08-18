<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Activity;
use App\Models\JourneyStation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class JourneyStepController extends Controller
{
    use ApiResponse;

    private const STEP_TYPES = [
        'step',
        'attendance', 'attendance_workshop', 'reflection', 'reflection_ambassador', 'reflection_space',
        'guided_reading', 'skill_plan', 'community_forum', 'knowledge_map',
        'compass', 'assessment', 'assessment_pre', 'assessment_post',
        'passport', 'badge', 'progress_report', 'nominations_view', 'final_report',
    ];

    public function index(JourneyStation $station): JsonResponse
    {
        $steps = $station->steps()->withCount('submissions')->get();
        return $this->successResponse($steps);
    }

    public function store(Request $request, JourneyStation $station): JsonResponse
    {
        $data = $request->validate([
            'title_ar'           => 'required|string|max:200',
            'title_en'           => 'nullable|string|max:200',
            'type'               => 'required|in:' . implode(',', self::STEP_TYPES),
            'is_primary'         => 'boolean',
            'duration_hours'     => 'nullable|numeric|min:0',
            'grade_upper'        => 'nullable|integer|min:0|max:100',
            'grade_lower'        => 'nullable|integer|min:0|max:100',
            'approval_indicator' => 'nullable|required_unless:type,step|in:facilitator_dropdown,automated',
            'criterion_upper_ar' => 'nullable|string',
            'criterion_lower_ar' => 'nullable|string',
            'config_json'        => 'nullable|array',
        ]);

        $maxOrder = $station->steps()->max('order') ?? 0;

        $phase = $station->phase()->firstOrFail();

        $step = Activity::create(array_merge($data, [
            'journey_id' => $phase->journey_id,
            'phase_id'   => $station->phase_id,
            'station_id' => $station->id,
            'order'      => $maxOrder + 1,
            'is_active'  => true,
        ]));

        return $this->successResponse($step, null, 201);
    }

    public function show(JourneyStation $station, Activity $step): JsonResponse
    {
        return $this->successResponse($step);
    }

    public function update(Request $request, JourneyStation $station, Activity $step): JsonResponse
    {
        $data = $request->validate([
            'title_ar'           => 'sometimes|required|string|max:200',
            'title_en'           => 'sometimes|nullable|string|max:200',
            'type'               => 'sometimes|in:' . implode(',', self::STEP_TYPES),
            'is_primary'         => 'boolean',
            'duration_hours'     => 'nullable|numeric|min:0',
            'grade_upper'        => 'nullable|integer|min:0|max:100',
            'grade_lower'        => 'nullable|integer|min:0|max:100',
            'approval_indicator' => 'sometimes|nullable|in:facilitator_dropdown,automated',
            'criterion_upper_ar' => 'nullable|string',
            'criterion_lower_ar' => 'nullable|string',
            'config_json'        => 'nullable|array',
            'is_active'          => 'boolean',
        ]);

        $step->update($data);
        return $this->successResponse($step);
    }

    public function destroy(JourneyStation $station, Activity $step): JsonResponse
    {
        $step->delete();
        return $this->successResponse(null);
    }

    public function reorder(Request $request, JourneyStation $station): JsonResponse
    {
        $request->validate(['ids' => 'required|array', 'ids.*' => 'integer']);

        foreach ($request->ids as $index => $id) {
            $station->steps()->where('id', $id)->update(['order' => $index + 1]);
        }

        return $this->successResponse(null);
    }
}
