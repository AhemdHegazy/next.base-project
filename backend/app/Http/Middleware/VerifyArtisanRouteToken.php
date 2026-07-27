<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class VerifyArtisanRouteToken
{
    /**
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        if (! config('artisan_route.enabled')) {
            return response()->json([
                'success' => false,
                'data' => null,
                'error' => [
                    'code' => 'NOT_FOUND',
                    'message' => 'Route not found.',
                ],
            ], 404);
        }

        $expected = config('artisan_route.token');

        if (! is_string($expected) || $expected === '') {
            return response()->json([
                'success' => false,
                'data' => null,
                'error' => [
                    'code' => 'ARTISAN_ROUTE_DISABLED',
                    'message' => 'Artisan route is not configured.',
                ],
            ], 503);
        }

        $provided = $request->query('token') ?? $request->header('X-Artisan-Token');

        if (! is_string($provided) || ! hash_equals($expected, $provided)) {
            return response()->json([
                'success' => false,
                'data' => null,
                'error' => [
                    'code' => 'UNAUTHORIZED',
                    'message' => 'Invalid or missing artisan route token.',
                ],
            ], 401);
        }

        return $next($request);
    }
}
