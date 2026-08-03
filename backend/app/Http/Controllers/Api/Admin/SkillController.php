<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Skills\Actions\CreateSkill;
use App\Domain\Skills\Actions\DeleteSkill;
use App\Domain\Skills\Actions\UpdateSkill;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreSkillRequest;
use App\Http\Requests\Admin\UpdateSkillRequest;
use App\Http\Resources\SkillResource;
use App\Http\Traits\ApiResponse;
use App\Models\Category;
use App\Models\Skill;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SkillController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $query = Skill::with('category:id,name_ar,name_en,color')->withCount('questions');

        if ($request->search) {
            $query->where(fn ($q) =>
                $q->where('name_ar', 'like', "%{$request->search}%")
                  ->orWhere('name_en', 'like', "%{$request->search}%")
            );
        }

        // Lets every category -> skill dropdown fetch just that domain's skills.
        if ($request->category_id) {
            $query->where('category_id', (int) $request->category_id);
        }

        // Group by domain (in the domains' own display order), then by the name
        // the UI actually shows. name_en is nullable, so it cannot drive sorting.
        $query->orderBy(Category::select('order')->whereColumn('categories.id', 'skills.category_id'))
              ->orderBy('name_ar');

        return $this->successResponse(SkillResource::collection($query->get()));
    }

    public function store(StoreSkillRequest $request, CreateSkill $action): JsonResponse
    {
        $skill = $action->execute($request->validated());
        $skill->loadCount('questions')->load('category:id,name_ar,name_en,color');
        return response()->json(['success' => true, 'data' => new SkillResource($skill)], 201);
    }

    public function show(Skill $skill): JsonResponse
    {
        $skill->loadCount('questions')->load('category:id,name_ar,name_en,color');
        return response()->json(['success' => true, 'data' => new SkillResource($skill)]);
    }

    public function update(UpdateSkillRequest $request, Skill $skill, UpdateSkill $action): JsonResponse
    {
        $skill = $action->execute($skill, $request->validated());
        $skill->loadCount('questions')->load('category:id,name_ar,name_en,color');
        return response()->json(['success' => true, 'data' => new SkillResource($skill)]);
    }

    public function destroy(Skill $skill, DeleteSkill $action): JsonResponse
    {
        $action->execute($skill);
        return response()->json(['success' => true, 'data' => null]);
    }
}
