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
use App\Models\Assessment;
use App\Models\Category;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CategoryController extends Controller
{
    use ApiResponse;

    public function index(Assessment $assessment): JsonResponse
    {
        $categories = $assessment->categories()->withCount('questions')->get();
        return response()->json(['success' => true, 'data' => CategoryResource::collection($categories)]);
    }

    public function show(Category $category): JsonResponse
    {
        $category->loadCount('questions')->load('assessment');
        return response()->json(['success' => true, 'data' => new CategoryResource($category)]);
    }

    public function store(StoreCategoryRequest $request, Assessment $assessment, CreateCategory $action): JsonResponse
    {
        $data = array_merge($request->validated(), ['assessment_id' => $assessment->id]);
        $category = $action->execute($data);
        $category->loadCount('questions')->load('assessment');
        return response()->json(['success' => true, 'data' => new CategoryResource($category)], 201);
    }

    public function update(UpdateCategoryRequest $request, Assessment $assessment, Category $category, UpdateCategory $action): JsonResponse
    {
        abort_if($category->assessment_id !== $assessment->id, 404);
        $category = $action->execute($category, $request->validated());
        $category->loadCount('questions');
        return response()->json(['success' => true, 'data' => new CategoryResource($category)]);
    }

    public function destroy(Assessment $assessment, Category $category): JsonResponse
    {
        abort_if($category->assessment_id !== $assessment->id, 404);
        $category->delete();
        return response()->json(['success' => true, 'data' => null]);
    }

    public function reorder(Request $request, Assessment $assessment, ReorderCategories $action): JsonResponse
    {
        $request->validate(['items' => 'required|array', 'items.*.id' => 'required|integer', 'items.*.order' => 'required|integer']);
        $action->execute($request->input('items'));
        return response()->json(['success' => true, 'data' => null]);
    }
}
