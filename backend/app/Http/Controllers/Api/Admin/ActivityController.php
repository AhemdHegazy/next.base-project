<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Activity;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ActivityController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        return $this->successResponse(Activity::orderBy('station')->orderBy('order')->get());
    }

    public function show(Activity $activity): JsonResponse
    {
        return $this->successResponse($activity);
    }

    public function update(Request $request, Activity $activity): JsonResponse
    {
        $data = $request->validate([
            'min_score'  => 'sometimes|integer|min:1|max:10',
            'max_score'  => 'sometimes|integer|min:1|max:10',
            'rubric_json'=> 'sometimes|array',
            'title_ar'   => 'sometimes|string|max:255',
            'title_en'   => 'sometimes|nullable|string|max:255',
        ]);

        $minScore = $data['min_score'] ?? $activity->min_score;
        $maxScore = $data['max_score'] ?? $activity->max_score;

        if ($minScore >= $maxScore) {
            return $this->errorResponse('الحد الأدنى للدرجة يجب أن يكون أقل من الحد الأعلى', 'INVALID_SCORE_RANGE', null, 422);
        }

        $activity->update($data);

        return $this->successResponse($activity);
    }
}
