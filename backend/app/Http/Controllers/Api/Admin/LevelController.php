<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Levels\Actions\CreateLevel;
use App\Domain\Levels\Actions\DeleteLevel;
use App\Domain\Levels\Actions\UpdateLevel;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreLevelRequest;
use App\Http\Requests\Admin\UpdateLevelRequest;
use App\Http\Resources\LevelResource;
use App\Http\Traits\ApiResponse;
use App\Models\Level;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class LevelController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $levels = Level::with('assessment:id,title_ar', 'category:id,name_ar', 'skill:id,name_ar')
            ->when(
                in_array($request->query('type'), Level::TYPES, true),
                fn ($q) => $q->where('type', $request->query('type')),
            )
            ->orderBy('min_score')
            ->get();

        return $this->successResponse(LevelResource::collection($levels));
    }

    public function store(StoreLevelRequest $request, CreateLevel $action): JsonResponse
    {
        $level = $action->execute($request->validated());
        return response()->json(['success' => true, 'data' => new LevelResource($level)], 201);
    }

    public function update(UpdateLevelRequest $request, Level $level, UpdateLevel $action): JsonResponse
    {
        $level = $action->execute($level, $request->validated());
        return response()->json(['success' => true, 'data' => new LevelResource($level)]);
    }

    public function destroy(Level $level, DeleteLevel $action): JsonResponse
    {
        $action->execute($level);
        return response()->json(['success' => true, 'data' => null]);
    }

    public function reorder(Request $request): JsonResponse
    {
        $request->validate(['items' => 'required|array', 'items.*.id' => 'required|integer', 'items.*.order' => 'required|integer']);
        foreach ($request->input('items') as $item) {
            Level::where('id', $item['id'])->update(['order' => $item['order']]);
        }
        return response()->json(['success' => true, 'data' => null]);
    }
}
