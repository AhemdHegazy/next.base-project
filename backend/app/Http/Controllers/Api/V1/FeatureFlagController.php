<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\FeatureFlagService;
use Illuminate\Http\JsonResponse;

/**
 * Public-ish read endpoint used by the React bootstrap to learn which
 * modules are enabled. Auth-required (no anonymous access) but
 * available to every role — the frontend needs to know what to render.
 *
 * Returns the minimum payload — `key + is_enabled` — and nothing else.
 * The richer admin view lives in Admin\FeatureFlagController.
 */
class FeatureFlagController extends Controller
{
    public function __construct(
        private readonly FeatureFlagService $flags,
    ) {
    }

    /**
     * GET /api/v1/feature-flags
     */
    public function index(): JsonResponse
    {
        $map = $this->flags->map();

        $payload = [];
        foreach ($map as $key => $isEnabled) {
            $payload[] = [
                'key' => $key,
                'is_enabled' => $isEnabled,
            ];
        }

        return $this->success(data: $payload);
    }
}
