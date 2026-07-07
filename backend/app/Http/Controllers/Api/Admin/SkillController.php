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
use App\Models\Skill;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SkillController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $query = Skill::withCount('questions');

        if ($request->search) {
            $query->where(fn ($q) =>
                $q->where('name_ar', 'like', "%{$request->search}%")
                  ->orWhere('name_en', 'like', "%{$request->search}%")
            );
        }

        return $this->successResponse(SkillResource::collection($query->orderBy('name_en')->get()));
    }

    public function store(StoreSkillRequest $request, CreateSkill $action): JsonResponse
    {
        $skill = $action->execute($request->validated());
        $skill->loadCount('questions');
        return response()->json(['success' => true, 'data' => new SkillResource($skill)], 201);
    }

    public function show(Skill $skill): JsonResponse
    {
        $skill->loadCount('questions');
        return response()->json(['success' => true, 'data' => new SkillResource($skill)]);
    }

    public function update(UpdateSkillRequest $request, Skill $skill, UpdateSkill $action): JsonResponse
    {
        $skill = $action->execute($skill, $request->validated());
        $skill->loadCount('questions');
        return response()->json(['success' => true, 'data' => new SkillResource($skill)]);
    }

    public function destroy(Skill $skill, DeleteSkill $action): JsonResponse
    {
        $action->execute($skill);
        return response()->json(['success' => true, 'data' => null]);
    }
}
