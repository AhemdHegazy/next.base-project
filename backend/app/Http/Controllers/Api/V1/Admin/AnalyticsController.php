<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\Department;
use App\Models\Employee;
use App\Models\EmployeeType;
use App\Models\Position;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\Service;
use App\Models\User;
use App\Services\FeatureFlagService;
use App\Services\ProjectHoursBudgetService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class AnalyticsController extends Controller
{
    public function __construct(
        private readonly ProjectHoursBudgetService $hoursBudget,
        private readonly FeatureFlagService $features,
    ) {
    }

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
        // Cache for 5 minutes — dashboards are read-heavy and counts
        // don't need to be real-time.
        $analytics = Cache::remember('admin:analytics:overview', 300, function () {
            $now = now();
            $startOfToday = $now->copy()->startOfDay();
            $startOfWeek = $now->copy()->startOfWeek();

            // Single-query user aggregation — same pattern as before
            // but adds manager/user role breakdown for the donut chart.
            $userStats = User::selectRaw('
                COUNT(*) as total_users,
                SUM(CASE WHEN role = ? THEN 1 ELSE 0 END) as total_admins,
                SUM(CASE WHEN role = ? THEN 1 ELSE 0 END) as total_managers,
                SUM(CASE WHEN role = ? THEN 1 ELSE 0 END) as total_engineers,
                SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) as users_today,
                SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) as users_this_week
            ', [
                'admin',
                'manager',
                'user',
                $startOfToday->toDateTimeString(),
                $startOfWeek->toDateTimeString(),
            ])->first();

            // Schema-safe helpers: every new reference table is only
            // counted if the underlying MySQL table exists. This lets
            // the dashboard render against an older database that
            // hasn't run `migrate:fresh --seed` for the Phase 1
            // refactor yet — admins see zeroes instead of a 500.
            $safeCount = fn (string $table, callable $query) => Schema::hasTable($table)
                ? (int) $query()
                : 0;

            $hasProjects = Schema::hasTable('projects');
            $hasProjectKinds = Schema::hasTable('project_kinds');

            return [
                // Headline counters
                'totalUsers' => (int) $userStats->total_users,
                'totalAdmins' => (int) $userStats->total_admins,
                'totalManagers' => (int) $userStats->total_managers,
                'totalEngineers' => (int) $userStats->total_engineers,
                'usersToday' => (int) $userStats->users_today,
                'usersThisWeek' => (int) $userStats->users_this_week,

                // Entity totals — everything the sidebar links to
                'totalEmployees' => $safeCount('employees', fn () => Employee::count()),
                'totalProjects' => $safeCount('projects', fn () => Project::count()),
                'totalClients' => $safeCount('clients', fn () => Client::count()),
                'totalServices' => $safeCount('services', fn () => Service::count()),
                'totalProjectKinds' => $safeCount('project_kinds', fn () => ProjectKind::count()),
                'totalDepartments' => $safeCount('departments', fn () => Department::count()),
                'totalPositions' => $safeCount('positions', fn () => Position::count()),
                'totalEmployeeTypes' => $safeCount('employee_types', fn () => EmployeeType::count()),

                // Role breakdown — donut chart on the dashboard.
                'userRoleBreakdown' => [
                    ['role' => 'admin', 'count' => (int) $userStats->total_admins],
                    ['role' => 'manager', 'count' => (int) $userStats->total_managers],
                    ['role' => 'user', 'count' => (int) $userStats->total_engineers],
                ],

                // Project-status breakdown — donut chart. Grouped by the
                // linked status name (status is now a FK, not an enum).
                'projectStatusBreakdown' => $hasProjects
                    ? DB::table('projects')
                        ->leftJoin('project_statuses', 'project_statuses.id', '=', 'projects.project_status_id')
                        ->selectRaw('COALESCE(project_statuses.name, ?) as status, project_statuses.color as color, COUNT(projects.id) as count', ['Unassigned'])
                        ->groupBy('project_statuses.name', 'project_statuses.color')
                        ->get()
                        ->map(fn ($row) => [
                            'status' => $row->status,
                            'color' => $row->color,
                            'count' => (int) $row->count,
                        ])
                        ->all()
                    : [],

                // 6-month user signups — bar chart. Uses a raw monthly
                // aggregate and back-fills missing months with 0 so the
                // chart always has exactly 6 data points.
                'userGrowth6Months' => $this->monthlyUserGrowth(6),

                // Projects per kind — bar chart. Requires both tables.
                'projectsPerKind' => ($hasProjects && $hasProjectKinds)
                    ? DB::table('projects')
                        ->leftJoin('project_kinds', 'project_kinds.id', '=', 'projects.project_kind_id')
                        ->selectRaw('project_kinds.code as code, project_kinds.name as name, COUNT(projects.id) as count')
                        ->groupBy('project_kinds.id', 'project_kinds.code', 'project_kinds.name')
                        ->get()
                        ->map(fn ($row) => [
                            'code' => $row->code ?? '—',
                            'name' => $row->name ?? 'Unassigned',
                            'count' => (int) $row->count,
                        ])
                        ->all()
                    : [],
            ];
        });

        // "Projects Exceed Estimated Hours" — computed LIVE (outside the
        // 5-minute cache) so the over-budget list never lags behind hours
        // being entered. Admins see every project. Gated by both the
        // projects and time_tracking modules: with either off there is no
        // budget data to surface, so the section is empty.
        $analytics['projectsOverEstimate'] = (
            $this->features->isEnabled('projects') && $this->features->isEnabled('time_tracking')
        )
            ? $this->hoursBudget->overEstimateList(null)
            : [];

        return $this->success($analytics, 'Analytics overview retrieved successfully');
    }

    /**
     * Monthly user signups for the last N months, back-filled with 0
     * for any month with no rows so the chart always renders N bars.
     *
     * @return array<int, array{month: string, label: string, count: int}>
     */
    private function monthlyUserGrowth(int $months): array
    {
        $now = now();
        $start = $now->copy()->subMonths($months - 1)->startOfMonth();

        // One query, grouped by YYYY-MM.
        $rows = User::query()
            ->where('created_at', '>=', $start)
            ->selectRaw("DATE_FORMAT(created_at, '%Y-%m') as month, COUNT(*) as count")
            ->groupBy('month')
            ->pluck('count', 'month')
            ->all();

        $series = [];
        for ($i = 0; $i < $months; $i++) {
            $cursor = $start->copy()->addMonths($i);
            $key = $cursor->format('Y-m');
            $series[] = [
                'month' => $key,
                'label' => $cursor->format('M Y'),
                'count' => (int) ($rows[$key] ?? 0),
            ];
        }

        return $series;
    }
}

