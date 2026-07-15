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
        // Both tiers are read for THIS question's assessment: the domain is shared,
        // so its options span every assessment unless scoped.
        $question->load([
            'category.allOptions' => fn ($q) => $q->where('assessment_id', $question->assessment_id),
            'assessment.options',
        ]);

        if ($question->category?->allOptions->isNotEmpty()) {
            abort(422, 'المجال يحتوي على خيارات. لا يمكن إضافة خيارات مخصصة للسؤال.');
        }

        if ($question->assessment?->options->isNotEmpty()) {
            abort(422, 'الاختبار يحتوي على خيارات عامة. لا يمكن إضافة خيارات مخصصة للسؤال.');
        }

        // question_id alone identifies the owner (and through it the assessment),
        // so this stays a pure question-level row.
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
