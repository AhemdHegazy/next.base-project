<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreOptionRequest;
use App\Http\Requests\Admin\UpdateOptionRequest;
use App\Http\Resources\OptionResource;
use App\Http\Traits\ApiResponse;
use App\Models\Option;
use App\Models\Question;
use Illuminate\Http\JsonResponse;

class OptionController extends Controller
{
    use ApiResponse;

    public function index(Question $question): JsonResponse
    {
        return response()->json(['success' => true, 'data' => OptionResource::collection($question->options)]);
    }

    public function store(StoreOptionRequest $request, Question $question): JsonResponse
    {
        $question->load('category.options', 'category.assessment.options');
        $cat = $question->category;

        if ($cat?->options->isNotEmpty()) {
            abort(422, 'الفئة تحتوي على خيارات. لا يمكن إضافة خيارات مخصصة للسؤال.');
        }

        if ($cat?->assessment?->options->isNotEmpty()) {
            abort(422, 'الاختبار يحتوي على خيارات عامة. لا يمكن إضافة خيارات مخصصة للسؤال.');
        }

        $data = array_merge($request->validated(), [
            'question_id' => $question->id,
            'order'       => $question->options()->max('order') + 1,
        ]);

        $option = Option::create($data);
        return response()->json(['success' => true, 'data' => new OptionResource($option)], 201);
    }

    public function update(UpdateOptionRequest $request, Question $question, Option $option): JsonResponse
    {
        abort_if($option->question_id !== $question->id, 404);
        $option->update($request->validated());
        return response()->json(['success' => true, 'data' => new OptionResource($option->fresh())]);
    }

    public function destroy(Question $question, Option $option): JsonResponse
    {
        abort_if($option->question_id !== $question->id, 404);
        $option->delete();
        return response()->json(['success' => true, 'data' => null]);
    }
}
