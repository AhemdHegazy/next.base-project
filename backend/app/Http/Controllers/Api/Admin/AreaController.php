<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Geography\Actions\CreateArea;
use App\Domain\Geography\Actions\DeleteArea;
use App\Domain\Geography\Actions\UpdateArea;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreAreaRequest;
use App\Http\Requests\Admin\UpdateAreaRequest;
use App\Http\Resources\AreaResource;
use App\Http\Traits\ApiResponse;
use App\Models\Area;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AreaController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $perPage = min((int) ($request->per_page ?? 25), 100);

        $query = Area::withCount('departments');

        if ($request->search) {
            $query->where(fn ($q) =>
                $q->where('name_ar', 'like', "%{$request->search}%")
                  ->orWhere('name_en', 'like', "%{$request->search}%")
            );
        }

        return $this->paginatedResponse($query->paginate($perPage), AreaResource::class);
    }

    public function store(StoreAreaRequest $request, CreateArea $action): JsonResponse
    {
        $area = $action->execute($request->validated());
        return response()->json(['success' => true, 'data' => new AreaResource($area)], 201);
    }

    public function show(Area $area): JsonResponse
    {
        $area->loadCount('departments');
        return response()->json(['success' => true, 'data' => new AreaResource($area)]);
    }

    public function update(UpdateAreaRequest $request, Area $area, UpdateArea $action): JsonResponse
    {
        $area = $action->execute($area, $request->validated());
        $area->loadCount('departments');
        return response()->json(['success' => true, 'data' => new AreaResource($area)]);
    }

    public function destroy(Area $area, DeleteArea $action): JsonResponse
    {
        $action->execute($area);
        return response()->json(['success' => true, 'data' => null]);
    }
}
