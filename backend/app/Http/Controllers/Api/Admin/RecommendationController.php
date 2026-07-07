<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Recommendations\Actions\CreateRecommendation;
use App\Domain\Recommendations\Actions\DeleteRecommendation;
use App\Domain\Recommendations\Actions\UpdateRecommendation;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreRecommendationRequest;
use App\Http\Requests\Admin\UpdateRecommendationRequest;
use App\Http\Resources\RecommendationResource;
use App\Http\Traits\ApiResponse;
use App\Models\Recommendation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RecommendationController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $perPage = min((int) ($request->per_page ?? 20), 100);

        $query = Recommendation::with(['assessment', 'category', 'skill', 'level']);

        if ($request->assessment_id) $query->where('assessment_id', $request->assessment_id);
        if ($request->category_id)   $query->where('category_id', $request->category_id);
        if ($request->skill_id)      $query->where('skill_id', $request->skill_id);
        if ($request->level_id)      $query->where('level_id', $request->level_id);
        if ($request->type)          $query->where('type', $request->type);
        if ($request->has('is_active')) $query->where('is_active', (bool) $request->is_active);

        return $this->paginatedResponse($query->latest()->paginate($perPage), RecommendationResource::class);
    }

    public function store(StoreRecommendationRequest $request, CreateRecommendation $action): JsonResponse
    {
        $recommendation = $action->execute($request->validated());
        $recommendation->load(['assessment', 'category', 'skill', 'level']);
        return response()->json(['success' => true, 'data' => new RecommendationResource($recommendation)], 201);
    }

    public function show(Recommendation $recommendation): JsonResponse
    {
        $recommendation->load(['assessment', 'category', 'skill', 'level']);
        return response()->json(['success' => true, 'data' => new RecommendationResource($recommendation)]);
    }

    public function update(UpdateRecommendationRequest $request, Recommendation $recommendation, UpdateRecommendation $action): JsonResponse
    {
        $recommendation = $action->execute($recommendation, $request->validated());
        $recommendation->load(['assessment', 'category', 'skill', 'level']);
        return response()->json(['success' => true, 'data' => new RecommendationResource($recommendation)]);
    }

    public function destroy(Recommendation $recommendation, DeleteRecommendation $action): JsonResponse
    {
        $action->execute($recommendation);
        return response()->json(['success' => true, 'data' => null]);
    }

    public function activate(Recommendation $recommendation): JsonResponse
    {
        $recommendation->update(['is_active' => true]);
        return response()->json(['success' => true, 'data' => new RecommendationResource($recommendation->fresh())]);
    }

    public function deactivate(Recommendation $recommendation): JsonResponse
    {
        $recommendation->update(['is_active' => false]);
        return response()->json(['success' => true, 'data' => new RecommendationResource($recommendation->fresh())]);
    }
}
