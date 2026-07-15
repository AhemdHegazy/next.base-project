<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AttachCategoriesRequest;
use App\Http\Resources\CategoryResource;
use App\Http\Traits\ApiResponse;
use App\Models\Assessment;
use App\Models\Category;
use App\Models\Question;
use Illuminate\Http\JsonResponse;

/**
 * Links global skill domains to an assessment.
 *
 * An assessment tests a subset of the domains; the domains themselves are
 * created and edited globally in CategoryController.
 */
class AssessmentCategoryController extends Controller
{
    use ApiResponse;

    /** The domains this assessment tests, each with ITS OWN question count. */
    public function index(Assessment $assessment): JsonResponse
    {
        $categories = $assessment->categories()
            ->withCount(['allQuestions as questions_count' => fn ($q) => $q->where('assessment_id', $assessment->id)])
            ->get();

        return response()->json(['success' => true, 'data' => CategoryResource::collection($categories)]);
    }

    public function attach(AttachCategoriesRequest $request, Assessment $assessment): JsonResponse
    {
        $assessment->categories()->syncWithoutDetaching($request->validated()['category_ids']);

        return $this->index($assessment);
    }

    /**
     * Refused while this assessment still has questions in the domain — they would
     * survive the unlink (they carry their own assessment_id) but become
     * unreachable, scoring nothing and showing nowhere.
     */
    public function detach(Assessment $assessment, Category $category): JsonResponse
    {
        $questions = Question::where('assessment_id', $assessment->id)
            ->where('category_id', $category->id)
            ->count();

        if ($questions > 0) {
            abort(422, "لا يمكن إلغاء ربط المجال: يحتوي على {$questions} سؤال في هذا الاختبار. احذف الأسئلة أولاً.");
        }

        $assessment->categories()->detach($category->id);

        return response()->json(['success' => true, 'data' => null]);
    }
}
