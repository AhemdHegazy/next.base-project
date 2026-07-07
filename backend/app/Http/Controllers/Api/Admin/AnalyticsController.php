<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Http\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;

class AnalyticsController extends Controller
{
    use ApiResponse;

    public function overview(): JsonResponse
    {
        $totalUsers  = User::whereIn('role', ['manager', 'teacher', 'student'])->count();
        $totalAdmins = User::where('role', 'admin')->count();

        $usersToday = User::whereDate('created_at', today())->count();

        $usersThisWeek = User::where('created_at', '>=', now()->startOfWeek())->count();

        return $this->successResponse([
            'totalUsers'    => $totalUsers,
            'totalAdmins'   => $totalAdmins,
            'usersToday'    => $usersToday,
            'usersThisWeek' => $usersThisWeek,
        ]);
    }
}
