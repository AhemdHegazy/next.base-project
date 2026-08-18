<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\SiteConfig\Actions\CreatePartner;
use App\Domain\SiteConfig\Actions\DeletePartner;
use App\Domain\SiteConfig\Actions\UpdatePartner;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StorePartnerRequest;
use App\Http\Requests\Admin\UpdatePartnerRequest;
use App\Http\Resources\PartnerResource;
use App\Http\Traits\ApiResponse;
use App\Models\Partner;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PartnerController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $perPage = max(1, min((int) ($request->per_page ?? 25), 100));

        $query = Partner::query();

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('name_ar', 'like', "%{$search}%")
                    ->orWhere('name_en', 'like', "%{$search}%");
            });
        }

        if ($request->filled('is_active')) {
            $query->where('is_active', filter_var($request->is_active, FILTER_VALIDATE_BOOLEAN));
        }

        // `order` is admin-authored and not unique, so the id tiebreak keeps rows
        // from repeating or vanishing across page boundaries.
        return $this->paginatedResponse(
            $query->orderBy('order')->orderBy('id')->paginate($perPage),
            PartnerResource::class,
        );
    }

    public function store(StorePartnerRequest $request, CreatePartner $action): JsonResponse
    {
        $partner = $action->execute(
            $this->fields($request),
            $request->file('logo'),
        );

        return response()->json(['success' => true, 'data' => new PartnerResource($partner)], 201);
    }

    public function show(Partner $partner): JsonResponse
    {
        return response()->json(['success' => true, 'data' => new PartnerResource($partner)]);
    }

    public function update(UpdatePartnerRequest $request, Partner $partner, UpdatePartner $action): JsonResponse
    {
        $partner = $action->execute(
            $partner,
            $this->fields($request),
            $request->file('logo'),
        );

        return response()->json(['success' => true, 'data' => new PartnerResource($partner)]);
    }

    public function destroy(Partner $partner, DeletePartner $action): JsonResponse
    {
        $action->execute($partner);

        return response()->json(['success' => true, 'data' => null]);
    }

    /**
     * Validated scalars only. The logo is handled by the action, and booleans go
     * through `boolean()` because multipart sends them as the strings "0"/"false",
     * both of which cast to true.
     *
     * @return array<string, mixed>
     */
    private function fields(StorePartnerRequest|UpdatePartnerRequest $request): array
    {
        $fields = collect($request->validated())->except(['logo', 'is_active'])->all();

        if ($request->has('is_active')) {
            $fields['is_active'] = $request->boolean('is_active');
        }

        return $fields;
    }
}
