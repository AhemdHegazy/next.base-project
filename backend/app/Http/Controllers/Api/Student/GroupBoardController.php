<?php

namespace App\Http\Controllers\Api\Student;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Activity;
use App\Models\Category;
use App\Models\GroupPost;
use App\Models\TeacherStudent;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class GroupBoardController extends Controller
{
    use ApiResponse;

    public function index(int $stepId): JsonResponse
    {
        $student = auth()->user();
        $step = Activity::findOrFail($stepId);

        $cohortStudentIds = $this->cohortStudentIds($student->id);

        $posts = GroupPost::where('step_id', $step->id)
            ->whereIn('author_id', $cohortStudentIds)
            ->with(['author:id,name', 'category:id,name_ar,name_en', 'reactions'])
            ->orderByDesc('is_pinned')
            ->orderByDesc('created_at')
            ->get()
            ->map(fn ($p) => $this->postData($p, $student->id));

        // Available categories from the journey's pre-assessment
        $categories = $this->journeyCategories($step);

        return $this->successResponse([
            'posts'      => $posts,
            'categories' => $categories,
        ]);
    }

    public function store(Request $request, int $stepId): JsonResponse
    {
        $student = auth()->user();
        $step = Activity::findOrFail($stepId);

        $data = $request->validate([
            'category_id'  => 'required|integer|exists:categories,id',
            'content_json' => 'required|array',
        ]);

        // One post per student per category per step
        $existing = GroupPost::where('step_id', $step->id)
            ->where('author_id', $student->id)
            ->where('category_id', $data['category_id'])
            ->first();

        if ($existing) {
            $existing->update(['content_json' => $data['content_json']]);
            return $this->successResponse($this->postData($existing->fresh()->load(['author:id,name', 'category:id,name_ar,name_en', 'reactions']), $student->id));
        }

        $post = GroupPost::create([
            'step_id'      => $step->id,
            'category_id'  => $data['category_id'],
            'author_id'    => $student->id,
            'content_json' => $data['content_json'],
        ]);

        return $this->successResponse(
            $this->postData($post->load(['author:id,name', 'category:id,name_ar,name_en', 'reactions']), $student->id),
            null, 201
        );
    }

    private function journeyCategories(Activity $step): array
    {
        $preStep = Activity::where('journey_id', $step->journey_id)
            ->where('type', 'assessment')
            ->whereJsonContains('config_json->assessment_type', 'pre')
            ->first();

        if (!$preStep || empty($preStep->config_json['assessment_id'])) {
            return [];
        }

        return Category::where('assessment_id', $preStep->config_json['assessment_id'])
            ->orderBy('order')
            ->get(['id', 'name_ar', 'name_en'])
            ->toArray();
    }

    private function cohortStudentIds(int $studentId): array
    {
        $teacherAssignment = TeacherStudent::where('student_id', $studentId)->first();
        if (!$teacherAssignment) return [$studentId];

        $teacherId = $teacherAssignment->teacher_id;
        $ids = TeacherStudent::where('teacher_id', $teacherId)->pluck('student_id')->toArray();
        return array_merge($ids, [$teacherId]); // teacher's own posts also visible
    }

    private function postData(GroupPost $post, int $currentUserId): array
    {
        $reactionCounts = $post->reactions->groupBy('type')
            ->map(fn ($g) => $g->count());

        $myReactions = $post->reactions
            ->where('user_id', $currentUserId)
            ->pluck('type')
            ->values();

        return [
            'id'           => $post->id,
            'step_id'      => $post->step_id,
            'category_id'  => $post->category_id,
            'category'     => $post->category ? ['id' => $post->category->id, 'name_ar' => $post->category->name_ar] : null,
            'author'       => $post->author ? ['id' => $post->author->id, 'name' => $post->author->name] : null,
            'content_json' => $post->content_json,
            'is_pinned'    => $post->is_pinned,
            'is_nominated' => $post->is_nominated,
            'reactions'    => $reactionCounts,
            'my_reactions' => $myReactions,
            'is_mine'      => $post->author_id === $currentUserId,
            'created_at'   => $post->created_at?->toISOString(),
        ];
    }
}
