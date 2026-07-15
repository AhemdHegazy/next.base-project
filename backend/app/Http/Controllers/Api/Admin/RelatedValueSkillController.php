<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\RelatedValueSkills\Actions\CreateRelatedValueSkill;
use App\Domain\RelatedValueSkills\Actions\DeleteRelatedValueSkill;
use App\Domain\RelatedValueSkills\Actions\UpdateRelatedValueSkill;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreRelatedValueSkillRequest;
use App\Http\Requests\Admin\UpdateRelatedValueSkillRequest;
use App\Http\Resources\RelatedValueSkillResource;
use App\Http\Traits\ApiResponse;
use App\Models\RelatedValueSkill;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RelatedValueSkillController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        // max(1, …) is the floor the house idiom omits. Without it per_page=-5 stays
        // negative: Eloquent treats it as truthy (so no default kicks in) and the query
        // builder silently drops a negative limit, compiling `offset 0` with NO LIMIT —
        // a 500 on MySQL, and a full unpaginated table dump on drivers that allow it.
        $perPage = max(1, min((int) ($request->per_page ?? 25), 100));

        $query = RelatedValueSkill::query()->with(['category', 'skill']);

        if ($request->category_id) {
            $query->where('category_id', $request->category_id);
        }

        if ($request->skill_id) {
            $query->where('skill_id', $request->skill_id);
        }

        if ($request->search) {
            $query->where('title', 'like', "%{$request->search}%");
        }

        // The id tiebreak is load-bearing: `order` is only sequential within a domain
        // and is not unique across the table, so without it rows could repeat or
        // vanish across page boundaries.
        return $this->paginatedResponse(
            $query->orderBy('order')->orderBy('id')->paginate($perPage),
            RelatedValueSkillResource::class,
        );
    }

    public function store(StoreRelatedValueSkillRequest $request, CreateRelatedValueSkill $action): JsonResponse
    {
        $item = $action->execute($request->validated())->load(['category', 'skill']);

        return response()->json(['success' => true, 'data' => new RelatedValueSkillResource($item)], 201);
    }

    public function show(RelatedValueSkill $relatedValueSkill): JsonResponse
    {
        $relatedValueSkill->load(['category', 'skill']);

        return response()->json(['success' => true, 'data' => new RelatedValueSkillResource($relatedValueSkill)]);
    }

    public function update(UpdateRelatedValueSkillRequest $request, RelatedValueSkill $relatedValueSkill, UpdateRelatedValueSkill $action): JsonResponse
    {
        $item = $action->execute($relatedValueSkill, $request->validated())->load(['category', 'skill']);

        return response()->json(['success' => true, 'data' => new RelatedValueSkillResource($item)]);
    }

    public function destroy(RelatedValueSkill $relatedValueSkill, DeleteRelatedValueSkill $action): JsonResponse
    {
        $action->execute($relatedValueSkill);

        return response()->json(['success' => true, 'data' => null]);
    }
}
