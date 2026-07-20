<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;

/**
 * Role-agnostic onboarding walkthrough state.
 *
 * The guided tour spans every main page and runs for students, managers and
 * teachers alike, so "seen" is stored once per account (users.onboarding_tour_seen_at)
 * rather than per-role. Persisting server-side keeps it from re-appearing when the
 * same account signs in from another device.
 */
class TourController extends Controller
{
    use ApiResponse;

    public function status(): JsonResponse
    {
        return $this->successResponse([
            'onboarding_tour_seen' => auth()->user()->onboarding_tour_seen_at !== null,
        ]);
    }

    /**
     * Marks the walkthrough as seen. Idempotent — the stamp is only written once,
     * so a re-call never changes the original timestamp.
     */
    public function markSeen(): JsonResponse
    {
        $user = auth()->user();

        if ($user->onboarding_tour_seen_at === null) {
            $user->forceFill(['onboarding_tour_seen_at' => now()])->save();
        }

        return $this->successResponse(['onboarding_tour_seen' => true]);
    }
}
