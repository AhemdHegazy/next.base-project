<?php

namespace App\Http\Controllers\Api\Teacher;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Activity;
use App\Models\GroupPost;
use App\Models\StepSubmission;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CommunityController extends Controller
{
    use ApiResponse;

    /**
     * GET /teacher/journey/steps/{step}/engagement
     * Returns per-student engagement stats + all posts for a group step.
     */
    public function engagement(int $stepId): JsonResponse
    {
        $teacher    = auth()->user();
        $step       = Activity::findOrFail($stepId);
        $studentIds = $teacher->students()->pluck('users.id');

        $posts = GroupPost::where('step_id', $step->id)
            ->whereIn('author_id', $studentIds)
            ->with(['author:id,name', 'category:id,name_ar', 'reactions', 'comments'])
            ->orderByDesc('is_pinned')
            ->orderByDesc('created_at')
            ->get();

        // Engagement per student
        $stats = $teacher->students()->get(['users.id', 'name'])->map(function ($s) use ($posts, $step, $studentIds) {
            $myPosts    = $posts->where('author_id', $s->id);
            $sub        = StepSubmission::where('step_id', $step->id)->where('student_id', $s->id)->first();
            $reactionCount = $posts->sum(fn ($p) => $p->reactions->where('user_id', $s->id)->count());
            $commentCount  = $posts->sum(fn ($p) => $p->comments->where('author_id', $s->id)->count());

            return [
                'student_id'      => $s->id,
                'name'            => $s->name,
                'posts_count'     => $myPosts->count(),
                'reactions_count' => $reactionCount,
                'comments_count'  => $commentCount,
                'submission_status' => $sub?->status ?? 'not_started',
                'grade_awarded'     => $sub?->grade_awarded,
            ];
        });

        $postData = $posts->map(fn ($p) => [
            'id'           => $p->id,
            'author'       => $p->author ? ['id' => $p->author->id, 'name' => $p->author->name] : null,
            'category'     => $p->category ? ['id' => $p->category->id, 'name_ar' => $p->category->name_ar] : null,
            'content_json' => $p->content_json,
            'is_pinned'    => $p->is_pinned,
            'is_nominated' => $p->is_nominated,
            'reactions_count' => $p->reactions->count(),
            'comments_count'  => $p->comments->count(),
            'created_at'      => $p->created_at?->toISOString(),
        ]);

        return $this->successResponse([
            'step'       => ['id' => $step->id, 'title_ar' => $step->title_ar, 'type' => $step->type],
            'stats'      => $stats,
            'posts'      => $postData,
        ]);
    }

    /**
     * POST /teacher/journey/posts/{post}/pin
     */
    public function pin(int $postId): JsonResponse
    {
        $post = GroupPost::findOrFail($postId);
        $post->update(['is_pinned' => !$post->is_pinned]);
        return $this->successResponse(['is_pinned' => $post->is_pinned]);
    }

    /**
     * POST /teacher/journey/posts/{post}/nominate
     */
    public function nominate(int $postId): JsonResponse
    {
        $post = GroupPost::findOrFail($postId);
        $post->update(['is_nominated' => !$post->is_nominated]);
        return $this->successResponse(['is_nominated' => $post->is_nominated]);
    }

    /**
     * POST /teacher/journey/steps/{step}/bulk-approve
     * Approve all submitted submissions for a group step at a given tier.
     */
    public function bulkApprove(Request $request, int $stepId): JsonResponse
    {
        $teacher    = auth()->user();
        $step       = Activity::findOrFail($stepId);
        $studentIds = $teacher->students()->pluck('users.id');

        $request->validate(['tier' => 'required|in:upper,lower']);

        $grade = $request->tier === 'upper' ? $step->grade_upper : $step->grade_lower;

        $updated = StepSubmission::where('step_id', $step->id)
            ->whereIn('student_id', $studentIds)
            ->where('status', 'submitted')
            ->update([
                'status'        => 'approved',
                'grade_awarded' => $grade,
                'approved_by'   => $teacher->id,
                'approved_at'   => now(),
            ]);

        return $this->successResponse(['approved' => $updated]);
    }
}
