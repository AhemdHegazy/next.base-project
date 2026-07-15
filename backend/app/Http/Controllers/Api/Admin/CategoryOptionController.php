<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreOptionRequest;
use App\Http\Requests\Admin\UpdateOptionRequest;
use App\Http\Resources\OptionResource;
use App\Http\Traits\ApiResponse;
use App\Models\Assessment;
use App\Models\Category;
use App\Models\Option;
use Illuminate\Http\JsonResponse;

/**
 * Answer options shared by one assessment's questions within one skill domain.
 *
 * Domains are global, so these rows carry BOTH assessment_id and category_id —
 * without the assessment, one assessment's scale would apply to every other
 * assessment testing the same domain.
 */
class CategoryOptionController extends Controller
{
    use ApiResponse;

    public function index(Assessment $assessment, Category $category): JsonResponse
    {
        $options = $this->scoped($assessment, $category)->get();

        return $this->successResponse(OptionResource::collection($options));
    }

    public function store(StoreOptionRequest $request, Assessment $assessment, Category $category): JsonResponse
    {
        $assessment->load('options');

        if ($assessment->options->isNotEmpty()) {
            abort(422, 'هذا الاختبار يحتوي على خيارات عامة. أزلها أولاً قبل إضافة خيارات للمجال.');
        }

        $data = array_merge($request->validated(), [
            'assessment_id' => $assessment->id,
            'category_id'   => $category->id,
            'order'         => $this->scoped($assessment, $category)
                ->where('type', $request->type)
                ->max('order') + 1,
        ]);

        $option = Option::create($data);

        return response()->json(['success' => true, 'data' => new OptionResource($option)], 201);
    }

    public function update(UpdateOptionRequest $request, Assessment $assessment, Category $category, Option $option): JsonResponse
    {
        $this->assertOwnership($assessment, $category, $option);
        $option->update($request->validated());

        return response()->json(['success' => true, 'data' => new OptionResource($option->fresh())]);
    }

    public function destroy(Assessment $assessment, Category $category, Option $option): JsonResponse
    {
        $this->assertOwnership($assessment, $category, $option);
        $option->delete();

        return response()->json(['success' => true, 'data' => null]);
    }

    private function scoped(Assessment $assessment, Category $category)
    {
        return $category->allOptions()->where('assessment_id', $assessment->id);
    }

    private function assertOwnership(Assessment $assessment, Category $category, Option $option): void
    {
        abort_if($option->category_id !== $category->id, 404);
        abort_if($option->assessment_id !== $assessment->id, 404);
    }
}
