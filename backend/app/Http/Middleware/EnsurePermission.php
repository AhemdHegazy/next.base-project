<?php

namespace App\Http\Middleware;

use App\Enums\AccessPermission;
use App\Services\AccessService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Route-level access grant. Used as `permission:payroll.view`.
 *
 * Fail-closed: unknown keys and missing grants return 403. The primary
 * admin is allowed by AccessService without a grant row.
 */
class EnsurePermission
{
    public function __construct(
        private readonly AccessService $access,
    ) {
    }

    public function handle(Request $request, Closure $next, string $permissionKey): Response
    {
        $user = $request->user();
        if (! $user) {
            return response()->json([
                'success' => false,
                'data' => null,
                'error' => [
                    'code' => 'UNAUTHENTICATED',
                    'message' => 'Unauthenticated.',
                ],
            ], 401);
        }

        $permission = AccessPermission::tryFrom($permissionKey);
        if (! $permission || ! $this->access->can($user, $permission)) {
            return response()->json([
                'success' => false,
                'data' => null,
                'error' => [
                    'code' => 'FORBIDDEN',
                    'message' => 'You do not have permission to access this resource.',
                    'details' => ['permission' => $permissionKey],
                ],
            ], 403);
        }

        return $next($request);
    }
}
