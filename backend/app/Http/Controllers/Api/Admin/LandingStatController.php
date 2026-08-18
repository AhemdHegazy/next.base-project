<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\SiteConfig\Actions\UpdateLandingStats;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UpdateLandingStatsRequest;
use App\Http\Resources\LandingStatResource;
use App\Http\Traits\ApiResponse;
use App\Models\LandingStat;
use Illuminate\Http\JsonResponse;

class LandingStatController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        $stats = LandingStat::orderBy('order')->orderBy('id')->get();

        // Everything must live under `data` — the frontend client returns
        // `response.data` verbatim, so a sibling `meta` key never arrives.
        return response()->json([
            'success' => true,
            'data'    => [
                'stats'        => LandingStatResource::collection($stats),
                'icons'        => LandingStat::ICONS,
                'auto_sources' => LandingStat::AUTO_SOURCES,
            ],
        ]);
    }

    public function update(UpdateLandingStatsRequest $request, UpdateLandingStats $action): JsonResponse
    {
        $stats = $action->execute($request->validated()['stats']);

        return response()->json([
            'success' => true,
            'data'    => ['stats' => LandingStatResource::collection($stats)],
        ]);
    }
}
