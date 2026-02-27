<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class HealthController extends Controller
{
    /**
     * Health check endpoint
     * Basic liveness check - returns OK if application is running
     *
     * @return JsonResponse
     */
    public function index(): JsonResponse
    {
        return response()->json([
            'status' => 'ok',
            'time' => now()->toIso8601String(),
        ]);
    }

    /**
     * @OA\Get(
     *   path="/api/v1/health/ready",
     *   summary="Readiness check",
     *   description="Readiness check endpoint that verifies the application is ready to serve traffic. Checks database connectivity and migration status. Used by Kubernetes readiness probes and deployment verification. Returns 503 if not ready.",
     *   tags={"System"},
     *
     *   @OA\Response(
     *     response=200,
     *     description="Application is ready",
     *     @OA\JsonContent(
     *       @OA\Property(property="status", type="string", example="ready"),
     *       @OA\Property(property="checks", type="object",
     *         @OA\Property(property="database", type="boolean", example=true),
     *         @OA\Property(property="migrations", type="boolean", example=true)
     *       ),
     *       @OA\Property(property="time", type="string", format="date-time")
     *     )
     *   ),
     *   @OA\Response(
     *     response=503,
     *     description="Application is not ready",
     *     @OA\JsonContent(
     *       @OA\Property(property="status", type="string", example="not_ready"),
     *       @OA\Property(property="checks", type="object",
     *         @OA\Property(property="database", type="boolean", example=false),
     *         @OA\Property(property="migrations", type="boolean", example=false)
     *       ),
     *       @OA\Property(property="error", type="string", description="Error message (only in local environment)")
     *     )
     *   )
     * )
     */
    public function ready(): JsonResponse
    {
        $checks = [
            'database' => false,
            'migrations' => false,
        ];

        try {
            // Check database connectivity
            DB::connection()->getPdo();
            $checks['database'] = true;

            // Check if migrations table exists (indicates migrations have run)
            $checks['migrations'] = Schema::hasTable('migrations');
        } catch (\Exception $e) {
            return response()->json([
                'status' => 'not_ready',
                'checks' => $checks,
                'error' => app()->environment('local') ? $e->getMessage() : 'Database connection failed',
            ], 503);
        }

        $allReady = $checks['database'] && $checks['migrations'];

        return response()->json([
            'status' => $allReady ? 'ready' : 'not_ready',
            'checks' => $checks,
            'time' => now()->toIso8601String(),
        ], $allReady ? 200 : 503);
    }

    /**
     * @OA\Get(
     *   path="/api/v1/health/version",
     *   summary="Get application version",
     *   description="Returns application version information including Laravel version, environment, and git SHA (if available). Used for deployment verification and debugging. Git SHA is retrieved from environment variable or .git directory.",
     *   tags={"System"},
     *
     *   @OA\Response(
     *     response=200,
     *     description="Version information retrieved successfully",
     *     @OA\JsonContent(
     *       @OA\Property(property="success", type="boolean", example=true),
     *       @OA\Property(property="data", type="object",
     *         @OA\Property(property="app_name", type="string", example="BaseProject"),
     *         @OA\Property(property="app_env", type="string", example="production"),
     *         @OA\Property(property="app_debug", type="boolean", example=false),
     *         @OA\Property(property="laravel_version", type="string", example="11.0.0"),
     *         @OA\Property(property="git_sha", type="string", description="Git commit SHA (if available)", nullable=true),
     *         @OA\Property(property="git_sha_short", type="string", description="Short git commit SHA (7 characters)", nullable=true)
     *       )
     *     )
     *   )
     * )
     */
    public function version(): JsonResponse
    {
        $version = [
            'app_name' => config('app.name'),
            'app_env' => config('app.env'),
            'app_debug' => config('app.debug'),
            'laravel_version' => app()->version(),
        ];

        // Try to get git SHA from environment or git command
        $gitSha = env('APP_VERSION') ?: $this->getGitSha();

        if ($gitSha) {
            $version['git_sha'] = $gitSha;
            $version['git_sha_short'] = substr($gitSha, 0, 7);
        }

        return response()->json([
            'success' => true,
            'data' => $version,
        ]);
    }

    /**
     * Get git SHA from .git directory
     *
     * @return string|null
     */
    private function getGitSha(): ?string
    {
        try {
            // Try reading from .git/HEAD or .git/refs/heads/main
            $gitDir = base_path('.git');
            
            if (!is_dir($gitDir)) {
                return null;
            }

            // Try HEAD file first
            $headFile = $gitDir . '/HEAD';
            if (file_exists($headFile)) {
                $headContent = trim(file_get_contents($headFile));
                
                // If HEAD points to a branch, resolve it
                if (preg_match('/^ref: (.+)$/', $headContent, $matches)) {
                    $refFile = $gitDir . '/' . $matches[1];
                    if (file_exists($refFile)) {
                        return trim(file_get_contents($refFile));
                    }
                } else {
                    // HEAD is detached, contains SHA directly
                    return $headContent;
                }
            }
        } catch (\Exception $e) {
            // Silently fail - git info is optional
        }

        return null;
    }
}
