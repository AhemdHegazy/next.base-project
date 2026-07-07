<?php

namespace App\Http\Controllers\Api\Student;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\GroupPost;
use App\Models\GroupReaction;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class GroupReactionController extends Controller
{
    use ApiResponse;

    public function toggle(Request $request, int $postId): JsonResponse
    {
        $request->validate(['type' => 'required|in:like,helpful,inspired']);

        $user = auth()->user();
        $post = GroupPost::findOrFail($postId);

        $existing = GroupReaction::where([
            'post_id' => $post->id,
            'user_id' => $user->id,
            'type'    => $request->type,
        ])->first();

        if ($existing) {
            $existing->delete();
            $added = false;
        } else {
            GroupReaction::create([
                'post_id'    => $post->id,
                'user_id'    => $user->id,
                'type'       => $request->type,
                'created_at' => now(),
            ]);
            $added = true;
        }

        $counts = GroupReaction::where('post_id', $post->id)
            ->selectRaw('type, count(*) as count')
            ->groupBy('type')
            ->pluck('count', 'type');

        return $this->successResponse(['added' => $added, 'reactions' => $counts]);
    }
}
