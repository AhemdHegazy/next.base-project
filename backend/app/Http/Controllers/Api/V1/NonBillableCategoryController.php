<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\NonBillableCategory\StoreNonBillableCategoryRequest;
use App\Http\Requests\NonBillableCategory\UpdateNonBillableCategoryRequest;
use App\Http\Resources\NonBillableCategoryResource;
use App\Http\Traits\HandlesReorder;
use App\Models\NonBillableCategory;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class NonBillableCategoryController extends Controller
{
    use HandlesReorder;

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', NonBillableCategory::class);

        if (! Schema::hasTable('non_billable_categories')) {
            return $this->paginated(
                new LengthAwarePaginator([], 0, 25, 1),
                NonBillableCategoryResource::class,
            );
        }

        $query = NonBillableCategory::query();

        $query->when(
            $request->input('search'),
            function ($q, string $term): void {
                $needle = '%' . trim($term) . '%';
                $q->where(function ($inner) use ($needle): void {
                    $inner->where('name_en', 'like', $needle)
                        ->orWhere('name_ar', 'like', $needle)
                        ->orWhere('key', 'like', $needle);
                });
            },
        );

        $query->when(
            $request->has('is_active'),
            fn ($q) => $q->where('is_active', $request->boolean('is_active')),
        );

        $query->orderBy('sort_order')->orderBy('name_en');

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);

        return $this->paginated($query->paginate($perPage), NonBillableCategoryResource::class);
    }

    public function store(StoreNonBillableCategoryRequest $request): JsonResponse
    {
        $data = $request->validated();

        // Auto-generate key slug from name_en if not provided.
        if (empty($data['key'])) {
            $data['key'] = Str::slug($data['name_en'], '_');
        }

        $category = NonBillableCategory::create($data)->fresh();

        return $this->created(
            data: new NonBillableCategoryResource($category),
            message: 'Category created successfully.',
        );
    }

    public function show(NonBillableCategory $nonBillableCategory): JsonResponse
    {
        $this->authorize('view', $nonBillableCategory);

        return $this->success(data: new NonBillableCategoryResource($nonBillableCategory));
    }

    public function update(UpdateNonBillableCategoryRequest $request, NonBillableCategory $nonBillableCategory): JsonResponse
    {
        $nonBillableCategory->update($request->validated());

        return $this->success(
            data: new NonBillableCategoryResource($nonBillableCategory->fresh()),
            message: 'Category updated successfully.',
        );
    }

    public function destroy(NonBillableCategory $nonBillableCategory): JsonResponse
    {
        $this->authorize('delete', $nonBillableCategory);

        $nonBillableCategory->delete();

        return $this->success(
            data: null,
            message: 'Category deleted successfully.',
        );
    }

    public function reorder(Request $request): JsonResponse
    {
        $this->authorize('create', NonBillableCategory::class);

        return $this->handleReorder($request, NonBillableCategory::class);
    }
}
