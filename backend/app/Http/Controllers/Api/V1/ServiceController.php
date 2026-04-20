<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Service\StoreServiceRequest;
use App\Http\Requests\Service\UpdateServiceRequest;
use App\Http\Resources\ServiceResource;
use App\Http\Traits\HandlesReorder;
use App\Models\Service;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Schema;

/**
 * Service catalog CRUD — simple reference-table controller.
 *
 * No dedicated Service class: there's no transactional work and no
 * events, so the queries live here. Admin writes, everyone reads.
 */
class ServiceController extends Controller
{
    use HandlesReorder;

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Service::class);

        // Defensive guard — schema may lag behind code.
        if (! Schema::hasTable('services')) {
            return $this->paginated(
                new LengthAwarePaginator([], 0, 25, 1),
                ServiceResource::class,
            );
        }

        $query = Service::query();

        $query->when(
            $request->input('search'),
            function ($q, string $term): void {
                $needle = '%' . trim($term) . '%';
                $q->where(function ($inner) use ($needle): void {
                    $inner->where('name_en', 'like', $needle)
                        ->orWhere('name_ar', 'like', $needle);
                });
            },
        );

        $query->when(
            $request->has('is_active'),
            fn ($q) => $q->where('is_active', $request->boolean('is_active')),
        );

        $query->orderBy('sort_order')->orderBy('name_en');

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);

        return $this->paginated($query->paginate($perPage), ServiceResource::class);
    }

    public function store(StoreServiceRequest $request): JsonResponse
    {
        $service = Service::create($request->validated())->fresh();

        return $this->created(
            data: new ServiceResource($service),
            message: 'Service created successfully.',
        );
    }

    public function show(Service $service): JsonResponse
    {
        $this->authorize('view', $service);

        return $this->success(data: new ServiceResource($service));
    }

    public function update(UpdateServiceRequest $request, Service $service): JsonResponse
    {
        $service->update($request->validated());

        return $this->success(
            data: new ServiceResource($service->fresh()),
            message: 'Service updated successfully.',
        );
    }

    public function destroy(Service $service): JsonResponse
    {
        $this->authorize('delete', $service);

        $service->delete();

        return $this->success(
            data: null,
            message: 'Service deleted successfully.',
        );
    }

    /**
     * POST /api/v1/services/reorder — bulk update sort_order for
     * drag-and-drop reordering in the admin UI. Admin-only.
     */
    public function reorder(Request $request): JsonResponse
    {
        $this->authorize('create', Service::class);

        return $this->handleReorder($request, Service::class);
    }
}
