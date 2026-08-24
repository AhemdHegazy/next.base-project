<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Task\StoreTaskCommentRequest;
use App\Http\Resources\TaskCommentResource;
use App\Models\Task;
use App\Models\TaskComment;
use App\Services\TaskCommentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TaskCommentController extends Controller
{
    public function __construct(
        private readonly TaskCommentService $comments,
    ) {}

    public function index(Request $request, Task $task): JsonResponse
    {
        $this->authorize('view', $task);

        $perPage   = min((int) $request->query('per_page', 25), 100);
        $paginator = $task->comments()
            ->with('user')
            ->orderBy('created_at', 'asc')
            ->paginate($perPage);

        return $this->paginated($paginator, TaskCommentResource::class);
    }

    public function store(StoreTaskCommentRequest $request, Task $task): JsonResponse
    {
        $comment = $this->comments->create(
            $task,
            $request->validated('comment'),
            $request->user(),
        );

        return $this->created(data: new TaskCommentResource($comment));
    }

    public function destroy(Request $request, Task $task, TaskComment $comment): JsonResponse
    {
        $this->authorize('view', $task);

        if ($comment->task_id !== $task->id) {
            abort(404);
        }

        $isOwn  = $comment->user_id === $request->user()->id;
        $isAdmin = $request->user()->isAdmin();

        if (!$isOwn && !$isAdmin) {
            return $this->error('UNAUTHORIZED', 'You can only delete your own comments.', status: 403);
        }

        $comment->delete();

        return $this->noContent();
    }
}
