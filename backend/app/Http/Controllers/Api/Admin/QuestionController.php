<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Questions\Actions\CreateQuestion;
use App\Domain\Questions\Actions\DuplicateQuestion;
use App\Domain\Questions\Actions\UpdateQuestion;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreQuestionRequest;
use App\Http\Requests\Admin\UpdateQuestionRequest;
use App\Http\Resources\QuestionResource;
use App\Http\Traits\ApiResponse;
use App\Models\Assessment;
use App\Models\Category;
use App\Models\Question;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Questions of one assessment within one (global) skill domain.
 *
 * The assessment in the route is load-bearing: a domain is shared, so scoping by
 * domain alone would mix every assessment's questions together.
 */
class QuestionController extends Controller
{
    use ApiResponse;

    public function index(Request $request, Assessment $assessment, Category $category): JsonResponse
    {
        $perPage = min((int) ($request->per_page ?? 25), 100);

        $query = $category->allQuestions()
            ->where('assessment_id', $assessment->id)
            ->with(['skill', 'level']);

        if ($request->has('is_active')) {
            $query->where('is_active', (bool) $request->is_active);
        }

        return $this->paginatedResponse($query->paginate($perPage), QuestionResource::class);
    }

    public function show(Assessment $assessment, Category $category, Question $question): JsonResponse
    {
        $this->assertOwnership($assessment, $category, $question);

        $question->load([
            'options', 'skill', 'level',
            // The domain's options, scoped to this assessment — a shared domain's
            // options otherwise span every assessment using it.
            'category.allOptions' => fn ($q) => $q->where('assessment_id', $assessment->id),
            'assessment.options',
        ]);

        return response()->json(['success' => true, 'data' => new QuestionResource($question)]);
    }

    public function store(StoreQuestionRequest $request, Assessment $assessment, Category $category, CreateQuestion $action): JsonResponse
    {
        $data = array_merge($request->validated(), [
            'assessment_id' => $assessment->id,
            'category_id'   => $category->id,
        ]);

        $question = $action->execute($data);

        return response()->json(['success' => true, 'data' => new QuestionResource($question)], 201);
    }

    public function update(UpdateQuestionRequest $request, Assessment $assessment, Category $category, Question $question, UpdateQuestion $action): JsonResponse
    {
        $this->assertOwnership($assessment, $category, $question);
        $question = $action->execute($question, $request->validated());

        return response()->json(['success' => true, 'data' => new QuestionResource($question)]);
    }

    public function destroy(Assessment $assessment, Category $category, Question $question): JsonResponse
    {
        $this->assertOwnership($assessment, $category, $question);
        $question->delete();

        return response()->json(['success' => true, 'data' => null]);
    }

    public function duplicate(Assessment $assessment, Category $category, Question $question, DuplicateQuestion $action): JsonResponse
    {
        $this->assertOwnership($assessment, $category, $question);
        $question->load('options');
        $clone = $action->execute($question);

        return response()->json(['success' => true, 'data' => new QuestionResource($clone)], 201);
    }

    /** Both must match: the domain alone no longer identifies an assessment. */
    private function assertOwnership(Assessment $assessment, Category $category, Question $question): void
    {
        abort_if($question->category_id !== $category->id, 404);
        abort_if($question->assessment_id !== $assessment->id, 404);
    }
}
