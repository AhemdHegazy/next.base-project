<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Activity;
use App\Models\Journey;
use App\Models\JourneyPhase;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Activities attached directly to a phase (station_id = null).
 *
 * These are admin-only/documentation activities — they are NOT shown to the
 * student and do NOT count toward journey progress (the student side only
 * tracks station steps). See Api\Student\JourneyController.
 */
class JourneyPhaseActivityController extends Controller
{
    use ApiResponse;

    private const STEP_TYPES = [
        'step',
        'attendance', 'attendance_workshop', 'reflection', 'reflection_ambassador', 'reflection_space',
        'guided_reading', 'skill_plan', 'community_forum', 'knowledge_map',
        'compass', 'assessment', 'assessment_pre', 'assessment_post',
        'passport', 'badge', 'progress_report', 'nominations_view', 'final_report',
    ];

    public function index(Journey $journey, JourneyPhase $phase): JsonResponse
    {
        $activities = $phase->activities()
            ->withCount('submissions')
            ->get();

        return $this->successResponse($activities);
    }

    public function store(Request $request, Journey $journey, JourneyPhase $phase): JsonResponse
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

        $maxOrder = $phase->activities()->whereNull('station_id')->max('order') ?? 0;

        $activity = Activity::create(array_merge($data, [
            'journey_id' => $phase->journey_id,
            'phase_id'   => $phase->id,
            'station_id' => null,
            'order'      => $maxOrder + 1,
            'is_active'  => true,
        ]));

        return $this->successResponse($activity, null, 201);
    }

    public function update(Request $request, Journey $journey, JourneyPhase $phase, Activity $activity): JsonResponse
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

        $activity->update($data);
        return $this->successResponse($activity);
    }

    public function destroy(Journey $journey, JourneyPhase $phase, Activity $activity): JsonResponse
    {
        $activity->delete();
        return $this->successResponse(null);
    }

    public function reorder(Request $request, Journey $journey, JourneyPhase $phase): JsonResponse
    {
        $request->validate(['ids' => 'required|array', 'ids.*' => 'integer']);

        foreach ($request->ids as $index => $id) {
            $phase->activities()->whereNull('station_id')->where('id', $id)->update(['order' => $index + 1]);
        }

        return $this->successResponse(null);
    }
}
