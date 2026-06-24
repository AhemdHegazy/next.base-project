<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\TaskAttachmentResource;
use App\Models\Task;
use App\Models\TaskAttachment;
use App\Services\TaskAttachmentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TaskAttachmentController extends Controller
{
    public function __construct(
        private readonly TaskAttachmentService $service,
    ) {}

    public function store(Request $request, Task $task): JsonResponse
    {
        $this->authorize('update', $task);

        $request->validate([
            'file' => ['required', 'file', 'max:20480'],
        ]);

        $attachment = $this->service->upload($task, $request->file('file'), $request->user());

        return $this->created(data: new TaskAttachmentResource($attachment));
    }

    public function destroy(Task $task, TaskAttachment $attachment): JsonResponse
    {
        $this->authorize('update', $task);

        if ($attachment->task_id !== $task->id) {
            abort(404);
        }

        $this->service->delete($attachment);

        return $this->noContent();
    }
}
