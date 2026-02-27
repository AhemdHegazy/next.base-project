<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;

class AnalyticsController extends Controller
{
    /**
     * @OA\Get(
     *   path="/api/v1/admin/analytics/overview",
     *   summary="Get admin analytics overview",
     *   description="Retrieves high-level analytics metrics for the admin dashboard, including total counts for users and admins. Results are cached for 5 minutes for performance.",
     *   tags={"Admin", "Analytics"},
     *   security={{"bearerAuth":{}}},
     *
     *   @OA\Response(
     *     response=200,
     *     description="Analytics overview retrieved successfully",
     *     @OA\JsonContent(
     *       @OA\Property(property="success", type="boolean", example=true),
     *       @OA\Property(property="data", type="object",
     *         @OA\Property(property="totalUsers", type="integer", description="Total number of users"),
     *         @OA\Property(property="totalAdmins", type="integer", description="Total number of admin users"),
     *         @OA\Property(property="usersToday", type="integer", description="Users created today"),
     *         @OA\Property(property="usersThisWeek", type="integer", description="Users created this week")
     *       )
     *     )
     *   ),
     *   @OA\Response(
     *     response=403,
     *     description="User is not an admin",
     *     @OA\JsonContent(ref="#/components/schemas/ErrorResponse")
     *   )
     * )
     */
    public function overview(): JsonResponse
    {
        // Cache key
        $cacheKey = 'admin:analytics:overview';
        
        // Cache for 5 minutes
        $analytics = Cache::remember($cacheKey, 300, function () {
            $now = now();
            $startOfToday = $now->copy()->startOfDay();
            $startOfWeek = $now->copy()->startOfWeek();
            
            // Optimize: Use single query with conditional aggregation
            $stats = User::selectRaw('
                COUNT(*) as total_users,
                SUM(CASE WHEN role = ? THEN 1 ELSE 0 END) as total_admins,
                SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) as users_today,
                SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) as users_this_week
            ', ['admin', $startOfToday->toDateTimeString(), $startOfWeek->toDateTimeString()])->first();
            
            return [
                'totalUsers' => (int) $stats->total_users,
                'totalAdmins' => (int) $stats->total_admins,
                'usersToday' => (int) $stats->users_today,
                'usersThisWeek' => (int) $stats->users_this_week,
            ];
        });

        return $this->successResponse($analytics, 'Analytics overview retrieved successfully');
    }
}

