<?php

namespace App\Http\Controllers\Api\Public;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\User;
use App\Models\Area;
use App\Models\School;
use Illuminate\Http\JsonResponse;

class LandingController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        return $this->successResponse([
            'stats' => [
                'students' => User::where('role', 'student')->where('is_active', true)->count(),
                'teachers' => User::where('role', 'teacher')->where('is_active', true)->count(),
                'schools' => School::count(),
                'areas' => Area::count(),
            ],
        ]);
    }
}
