<?php

namespace App\Http\Controllers\Api\Public;

use App\Domain\SiteConfig\Services\SiteConfigService;
use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\User;
use App\Models\Area;
use App\Models\School;
use Illuminate\Http\JsonResponse;

class LandingController extends Controller
{
    use ApiResponse;

    /**
     * Raw live counts. Superseded by `siteConfig()` for the landing page, but
     * kept addressable on its own.
     */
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

    /** Everything the landing page renders: stats, partners, contact, social. */
    public function siteConfig(SiteConfigService $service): JsonResponse
    {
        return $this->successResponse($service->publicConfig());
    }
}
