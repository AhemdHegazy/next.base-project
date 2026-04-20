<?php

namespace App\Http\Middleware;

use App\Services\FeatureFlagService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Route-level feature gate.
 *
 * Used as `feature:employees` on a route group. If the named flag is
 * disabled (or does not exist), the request is rejected with a 503 in
 * the standard error envelope.
 *
 * Fail-closed: missing flags return 503, never 200.
 */
class EnsureFeatureEnabled
{
    public function __construct(
        private readonly FeatureFlagService $flags,
    ) {
    }

    public function handle(Request $request, Closure $next, string $flagKey): Response
    {
        if (! $this->flags->isEnabled($flagKey)) {
            return response()->json([
                'success' => false,
                'data' => null,
                'error' => [
                    'code' => 'FEATURE_DISABLED',
                    'message' => 'This module is currently disabled by an administrator.',
                    'details' => [
                        'flag' => $flagKey,
                    ],
                ],
            ], 503);
        }

        return $next($request);
    }
}
