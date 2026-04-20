<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\FeatureFlag\ToggleFeatureFlagRequest;
use App\Models\FeatureFlag;
use App\Services\FeatureFlagService;
use Illuminate\Http\JsonResponse;
use RuntimeException;

/**
 * Admin-only feature-flag management.
 *
 * - GET    /api/v1/admin/feature-flags        — full list with metadata
 * - PUT    /api/v1/admin/feature-flags/{key}  — body `{ is_enabled: bool }`
 *
 * Toggling a flag flushes the 60s cache so the change propagates to
 * the frontend on its next bootstrap fetch (typically within 1 nav).
 */
class FeatureFlagController extends Controller
{
    public function __construct(
        private readonly FeatureFlagService $flags,
    ) {
    }

    public function index(): JsonResponse
    {
        return $this->success(
            data: $this->flags->all()->map(fn (FeatureFlag $flag) => [
                'id' => $flag->id,
                'key' => $flag->key,
                'name' => $flag->name,
                'description' => $flag->description,
                'is_enabled' => $flag->is_enabled,
                'is_core' => $flag->is_core,
                'category' => $flag->category,
                'updated_by' => $flag->updated_by,
                'updated_at' => $flag->updated_at?->toIso8601String(),
            ])->all(),
        );
    }

    public function update(ToggleFeatureFlagRequest $request, string $key): JsonResponse
    {
        $admin = $request->user();

        try {
            $flag = $request->boolean('is_enabled')
                ? $this->flags->enable($key, $admin)
                : $this->flags->disable($key, $admin);
        } catch (RuntimeException $e) {
            return $this->error(
                code: 'CORE_FLAG_LOCKED',
                message: $e->getMessage(),
                status: 422,
            );
        }

        return $this->success(
            data: [
                'id' => $flag->id,
                'key' => $flag->key,
                'name' => $flag->name,
                'is_enabled' => $flag->is_enabled,
                'is_core' => $flag->is_core,
            ],
            message: $flag->is_enabled
                ? "Module '{$flag->name}' enabled."
                : "Module '{$flag->name}' disabled.",
        );
    }
}
