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
use App\Models\Category;
use App\Models\Question;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class QuestionController extends Controller
{
    use ApiResponse;

    public function index(Request $request, Category $category): JsonResponse
    {
        $perPage = min((int) ($request->per_page ?? 25), 100);
        $query = $category->questions()->with(['skill', 'level']);

        if ($request->has('is_active')) {
            $query->where('is_active', (bool) $request->is_active);
        }

        return $this->paginatedResponse($query->paginate($perPage), QuestionResource::class);
    }

    public function show(Category $category, Question $question): JsonResponse
    {
        abort_if($question->category_id !== $category->id, 404);
        $question->load(['options', 'skill', 'level', 'category.options', 'category.assessment.options']);
        return response()->json(['success' => true, 'data' => new QuestionResource($question)]);
    }

    public function store(StoreQuestionRequest $request, Category $category, CreateQuestion $action): JsonResponse
    {
        $data = array_merge($request->validated(), ['category_id' => $category->id]);
        $question = $action->execute($data);
        return response()->json(['success' => true, 'data' => new QuestionResource($question)], 201);
    }

    public function update(UpdateQuestionRequest $request, Category $category, Question $question, UpdateQuestion $action): JsonResponse
    {
        abort_if($question->category_id !== $category->id, 404);
        $question = $action->execute($question, $request->validated());
        return response()->json(['success' => true, 'data' => new QuestionResource($question)]);
    }

    public function destroy(Category $category, Question $question): JsonResponse
    {
        abort_if($question->category_id !== $category->id, 404);
        $question->delete();
        return response()->json(['success' => true, 'data' => null]);
    }

    public function duplicate(Category $category, Question $question, DuplicateQuestion $action): JsonResponse
    {
        abort_if($question->category_id !== $category->id, 404);
        $question->load('options');
        $clone = $action->execute($question);
        return response()->json(['success' => true, 'data' => new QuestionResource($clone)], 201);
    }
}
