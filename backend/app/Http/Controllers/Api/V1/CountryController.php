<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Country\StoreCountryRequest;
use App\Http\Requests\Country\UpdateCountryRequest;
use App\Http\Resources\CountryResource;
use App\Http\Traits\HandlesReorder;
use App\Models\Country;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Schema;

class CountryController extends Controller
{
    use HandlesReorder;

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Country::class);

        if (! Schema::hasTable('countries')) {
            return $this->paginated(
                new LengthAwarePaginator([], 0, 25, 1),
                CountryResource::class,
            );
        }

        $query = Country::query();

        $query->when(
            $request->input('search'),
            function ($q, string $term): void {
                $needle = '%' . trim($term) . '%';
                $q->where(function ($inner) use ($needle): void {
                    $inner->where('name_en', 'like', $needle)
                        ->orWhere('name_ar', 'like', $needle)
                        ->orWhere('code', 'like', $needle);
                });
            },
        );

        $query->when(
            $request->has('is_active'),
            fn ($q) => $q->where('is_active', $request->boolean('is_active')),
        );

        $query->orderBy('sort_order')->orderBy('name_en');

        $perPage = min(max((int) $request->input('per_page', 25), 1), 100);

        return $this->paginated($query->paginate($perPage), CountryResource::class);
    }

    public function store(StoreCountryRequest $request): JsonResponse
    {
        $country = Country::create($request->validated())->fresh();

        return $this->created(
            data: new CountryResource($country),
            message: 'Country created successfully.',
        );
    }

    public function show(Country $country): JsonResponse
    {
        $this->authorize('view', $country);

        return $this->success(data: new CountryResource($country));
    }

    public function update(UpdateCountryRequest $request, Country $country): JsonResponse
    {
        $country->update($request->validated());

        return $this->success(
            data: new CountryResource($country->fresh()),
            message: 'Country updated successfully.',
        );
    }

    public function destroy(Country $country): JsonResponse
    {
        $this->authorize('delete', $country);

        $country->delete();

        return $this->success(
            data: null,
            message: 'Country deleted successfully.',
        );
    }

    public function reorder(Request $request): JsonResponse
    {
        $this->authorize('create', Country::class);

        return $this->handleReorder($request, Country::class);
    }
}
