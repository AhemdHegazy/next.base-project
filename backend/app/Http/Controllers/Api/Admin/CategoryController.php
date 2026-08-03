<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Categories\Actions\CreateCategory;
use App\Domain\Categories\Actions\ReorderCategories;
use App\Domain\Categories\Actions\UpdateCategory;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreCategoryRequest;
use App\Http\Requests\Admin\UpdateCategoryRequest;
use App\Http\Resources\CategoryResource;
use App\Http\Traits\ApiResponse;
use App\Models\AttemptCategoryScore;
use App\Models\Category;
use App\Models\Question;
use App\Models\Skill;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * CRUD for the global skill domains.
 *
 * Domains are shared by every assessment (and by career paths, passport designs
 * and the compass), so they are edited here once rather than per assessment.
 * Linking a domain to an assessment lives in AssessmentCategoryController.
 */
class CategoryController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $categories = Category::query()
            ->withCount(['allQuestions as questions_count', 'careerPaths as career_paths_count', 'levels'])
            ->orderBy('order')
            ->get();

        return response()->json(['success' => true, 'data' => CategoryResource::collection($categories)]);
    }

    public function show(Category $category): JsonResponse
    {
        $category->loadCount(['allQuestions as questions_count', 'careerPaths as career_paths_count'])
            ->load('assessments:id,title_ar');

        return response()->json(['success' => true, 'data' => new CategoryResource($category)]);
    }

    public function store(StoreCategoryRequest $request, CreateCategory $action): JsonResponse
    {
        $category = $action->execute($request->validated());
        $category->loadCount(['allQuestions as questions_count', 'careerPaths as career_paths_count']);

        return response()->json(['success' => true, 'data' => new CategoryResource($category)], 201);
    }

    public function update(UpdateCategoryRequest $request, Category $category, UpdateCategory $action): JsonResponse
    {
        $category = $action->execute($category, $request->validated());
        $category->loadCount(['allQuestions as questions_count', 'careerPaths as career_paths_count']);

        return response()->json(['success' => true, 'data' => new CategoryResource($category)]);
    }

    /**
     * Deleting a domain cascades to EVERY assessment's questions in it and to all
     * historical attempt scores — so it is refused while anything depends on it.
     */
    public function destroy(Category $category): JsonResponse
    {
        $questions = Question::where('category_id', $category->id)->count();
        $scores    = AttemptCategoryScore::where('category_id', $category->id)->count();
        $skills    = Skill::where('category_id', $category->id)->count();

        if ($questions > 0 || $scores > 0 || $skills > 0) {
            abort(422, "لا يمكن حذف المجال: مرتبط بـ {$skills} مهارة و {$questions} سؤال و {$scores} نتيجة اختبار. احذف أو انقل المحتوى أولاً.");
        }

        $category->delete();

        return response()->json(['success' => true, 'data' => null]);
    }

    public function reorder(Request $request, ReorderCategories $action): JsonResponse
    {
        $request->validate([
            'items'         => 'required|array',
            'items.*.id'    => 'required|integer',
            'items.*.order' => 'required|integer',
        ]);

        $action->execute($request->input('items'));

        return response()->json(['success' => true, 'data' => null]);
    }
}
