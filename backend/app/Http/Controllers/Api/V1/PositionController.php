<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Position\StorePositionRequest;
use App\Http\Requests\Position\UpdatePositionRequest;
use App\Http\Resources\PositionResource;
use App\Http\Traits\HandlesReorder;
use App\Models\Position;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Schema;

class PositionController extends Controller
{
    use HandlesReorder;

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Position::class);

        // Defensive guard — schema may lag behind code.
        if (! Schema::hasTable('positions')) {
            return $this->paginated(
                new LengthAwarePaginator([], 0, 25, 1),
                PositionResource::class,
            );
        }

        $query = Position::query();

        $query->when(
            $request->input('search'),
            function ($q, string $term): void {
                $needle = '%' . trim($term) . '%';
                $q->where('name', 'like', $needle);
            },
        );

        $query->when(
            $request->has('is_active'),
            fn ($q) => $q->where('is_active', $request->boolean('is_active')),
        );

        $query->orderBy('sort_order')->orderBy('name');

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);

        return $this->paginated($query->paginate($perPage), PositionResource::class);
    }

    public function store(StorePositionRequest $request): JsonResponse
    {
        $position = Position::create($request->validated())->fresh();

        return $this->created(
            data: new PositionResource($position),
            message: 'Position created successfully.',
        );
    }

    public function show(Position $position): JsonResponse
    {
        $this->authorize('view', $position);

        return $this->success(data: new PositionResource($position));
    }

    public function update(UpdatePositionRequest $request, Position $position): JsonResponse
    {
        $position->update($request->validated());

        return $this->success(
            data: new PositionResource($position->fresh()),
            message: 'Position updated successfully.',
        );
    }

    public function destroy(Position $position): JsonResponse
    {
        $this->authorize('delete', $position);

        $position->delete();

        return $this->success(
            data: null,
            message: 'Position deleted successfully.',
        );
    }

    /** POST /api/v1/positions/reorder — bulk sort_order update. Admin-only. */
    public function reorder(Request $request): JsonResponse
    {
        $this->authorize('create', Position::class);

        return $this->handleReorder($request, Position::class);
    }
}
