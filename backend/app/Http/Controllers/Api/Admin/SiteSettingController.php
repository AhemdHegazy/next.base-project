<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\SiteConfig\Actions\UpdateSiteSettings;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UpdateSiteSettingsRequest;
use App\Http\Resources\SiteSettingResource;
use App\Http\Traits\ApiResponse;
use App\Models\SiteSetting;
use Illuminate\Http\JsonResponse;

class SiteSettingController extends Controller
{
    use ApiResponse;

    public function show(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data'    => new SiteSettingResource(SiteSetting::current()),
        ]);
    }

    public function update(UpdateSiteSettingsRequest $request, UpdateSiteSettings $action): JsonResponse
    {
        $settings = $action->execute($request->validated());

        return response()->json([
            'success' => true,
            'data'    => new SiteSettingResource($settings),
        ]);
    }
}
