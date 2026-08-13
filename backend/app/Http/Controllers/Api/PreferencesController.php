<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Role-agnostic per-account preferences.
 *
 * "Mute all sounds" is one flag for the whole app — notification ding and chat
 * pop alike — and every role owns one, so it lives here rather than behind any
 * role prefix. Stored server-side so muting on a phone also mutes on a laptop.
 */
class PreferencesController extends Controller
{
    use ApiResponse;

    /** Current user's mute flag. A NULL column (never set) reads as unmuted. */
    public function showSound(Request $request): JsonResponse
    {
        return $this->successResponse(['muted' => (bool) $request->user()->sound_muted]);
    }

    public function updateSound(Request $request): JsonResponse
    {
        $data = $request->validate(['muted' => ['required', 'boolean']]);

        $request->user()->update(['sound_muted' => $data['muted']]);

        return $this->successResponse(['muted' => (bool) $data['muted']], 'تم حفظ إعداد الصوت');
    }
}
