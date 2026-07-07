<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Geography\Actions\CreateDistrict;
use App\Domain\Geography\Actions\DeleteDistrict;
use App\Domain\Geography\Actions\UpdateDistrict;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreDistrictRequest;
use App\Http\Requests\Admin\UpdateDistrictRequest;
use App\Http\Traits\ApiResponse;
use App\Models\District;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DistrictController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $perPage = min((int) ($request->per_page ?? 25), 100);

        $query = District::with('area');

        if ($request->area_id) {
            $query->where('area_id', $request->area_id);
        }

        if ($request->search) {
            $query->where(fn ($q) =>
                $q->where('name_ar', 'like', "%{$request->search}%")
                  ->orWhere('name_en', 'like', "%{$request->search}%")
            );
        }

        $districts = $query->paginate($perPage);

        return response()->json([
            'success' => true,
            'data'    => [
                'data' => $districts->items(),
                'meta' => [
                    'current_page' => $districts->currentPage(),
                    'per_page'     => $districts->perPage(),
                    'total'        => $districts->total(),
                    'last_page'    => $districts->lastPage(),
                ],
            ],
        ]);
    }

    public function store(StoreDistrictRequest $request, CreateDistrict $action): JsonResponse
    {
        $district = $action->execute($request->validated());
        $district->load('area');
        return response()->json(['success' => true, 'data' => $district], 201);
    }

    public function show(District $district): JsonResponse
    {
        $district->load('area');
        return response()->json(['success' => true, 'data' => $district]);
    }

    public function update(UpdateDistrictRequest $request, District $district, UpdateDistrict $action): JsonResponse
    {
        $district = $action->execute($district, $request->validated());
        $district->load('area');
        return response()->json(['success' => true, 'data' => $district]);
    }

    public function destroy(District $district, DeleteDistrict $action): JsonResponse
    {
        $action->execute($district);
        return response()->json(['success' => true, 'data' => null]);
    }
}
