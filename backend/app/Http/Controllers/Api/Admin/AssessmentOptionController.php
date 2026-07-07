<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreOptionRequest;
use App\Http\Requests\Admin\UpdateOptionRequest;
use App\Http\Resources\OptionResource;
use App\Http\Traits\ApiResponse;
use App\Models\Assessment;
use App\Models\Option;
use Illuminate\Http\JsonResponse;

class AssessmentOptionController extends Controller
{
    use ApiResponse;

    public function index(Assessment $assessment): JsonResponse
    {
        $options = $assessment->options()->get();
        return $this->successResponse(OptionResource::collection($options));
    }

    public function store(StoreOptionRequest $request, Assessment $assessment): JsonResponse
    {
        $data = array_merge($request->validated(), [
            'assessment_id' => $assessment->id,
            'order'         => $assessment->options()
                ->where('type', $request->type)
                ->max('order') + 1,
        ]);

        $option = Option::create($data);
        return response()->json(['success' => true, 'data' => new OptionResource($option)], 201);
    }

    public function update(UpdateOptionRequest $request, Assessment $assessment, Option $option): JsonResponse
    {
        abort_if($option->assessment_id !== $assessment->id, 404);
        $option->update($request->validated());
        return response()->json(['success' => true, 'data' => new OptionResource($option->fresh())]);
    }

    public function destroy(Assessment $assessment, Option $option): JsonResponse
    {
        abort_if($option->assessment_id !== $assessment->id, 404);
        $option->delete();
        return response()->json(['success' => true, 'data' => null]);
    }
}
