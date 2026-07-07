<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreOptionRequest;
use App\Http\Requests\Admin\UpdateOptionRequest;
use App\Http\Resources\OptionResource;
use App\Http\Traits\ApiResponse;
use App\Models\Category;
use App\Models\Option;
use Illuminate\Http\JsonResponse;

class CategoryOptionController extends Controller
{
    use ApiResponse;

    public function index(Category $category): JsonResponse
    {
        $options = $category->options()->get();
        return $this->successResponse(OptionResource::collection($options));
    }

    public function store(StoreOptionRequest $request, Category $category): JsonResponse
    {
        $category->load('assessment.options');

        if ($category->assessment?->options->isNotEmpty()) {
            abort(422, 'هذا الاختبار يحتوي على خيارات عامة. أزلها أولاً قبل إضافة خيارات للفئة.');
        }

        $data = array_merge($request->validated(), [
            'category_id' => $category->id,
            'order'       => $category->options()
                ->where('type', $request->type)
                ->max('order') + 1,
        ]);

        $option = Option::create($data);
        return response()->json(['success' => true, 'data' => new OptionResource($option)], 201);
    }

    public function update(UpdateOptionRequest $request, Category $category, Option $option): JsonResponse
    {
        abort_if($option->category_id !== $category->id, 404);
        $option->update($request->validated());
        return response()->json(['success' => true, 'data' => new OptionResource($option->fresh())]);
    }

    public function destroy(Category $category, Option $option): JsonResponse
    {
        abort_if($option->category_id !== $category->id, 404);
        $option->delete();
        return response()->json(['success' => true, 'data' => null]);
    }
}
