<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Task\ListTasksRequest;
use App\Http\Requests\Task\StoreTaskRequest;
use App\Http\Requests\Task\UpdateTaskRequest;
use App\Http\Resources\TaskResource;
use App\Http\Resources\TaskTimeAllocationResource;
use App\Models\Project;
use App\Models\Task;
use App\Services\TaskService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TaskController extends Controller
{
    public function __construct(
        private readonly TaskService $service,
    ) {}

    public function index(ListTasksRequest $request): JsonResponse
    {
        $this->authorize('viewAny', Task::class);

        $paginator = $this->service->list($request->user(), $request->validated());

        return $this->paginated($paginator, TaskResource::class);
    }

    public function indexByProject(ListTasksRequest $request, Project $project): JsonResponse
    {
        $this->authorize('view', $project);

        $paginator = $this->service->listByProject($request->user(), $project->id, $request->validated());

        return $this->paginated($paginator, TaskResource::class);
    }

    public function store(StoreTaskRequest $request): JsonResponse
    {
        $task = $this->service->createTask($request->validated(), $request->user());

        return $this->created(data: new TaskResource($task));
    }

    public function show(Task $task): JsonResponse
    {
        $this->authorize('view', $task);

        $task->load(['status', 'reporter', 'assignments.employee', 'attachments.uploadedBy', 'comments.user', 'project.client', 'project.projectManager', 'project.managers'])
            ->loadSum('timeAllocations as logged_hours', 'hours');

        return $this->success(data: new TaskResource($task));
    }

    /**
     * GET /api/v1/tasks/{task}/time-allocations
     *
     * Per-task timesheet hours rollup — every day-cell slice logged
     * against this task, newest first, with the employee + date so the
     * Task Detail "Logged hours" panel can show a breakdown. Authorized
     * by TaskPolicy@view (admin: all; manager: managed project; engineer:
     * assigned / own). Optional `employee_id` filter. Paginated.
     */
    public function timeAllocations(Request $request, Task $task): JsonResponse
    {
        $this->authorize('view', $task);

        $paginator = $this->service->timeAllocations($task, $request->query());

        return $this->paginated($paginator, TaskTimeAllocationResource::class);
    }

    public function update(UpdateTaskRequest $request, Task $task): JsonResponse
    {
        $task = $this->service->updateTask($task, $request->validated(), $request->user());

        return $this->success(data: new TaskResource($task));
    }

    public function destroy(Task $task): JsonResponse
    {
        $this->authorize('delete', $task);

        $task->delete();

        return $this->noContent();
    }

    public function changeStatus(Request $request, Task $task): JsonResponse
    {
        $this->authorize('changeStatus', $task);

        $request->validate([
            'task_status_id' => ['required', 'uuid', 'exists:task_statuses,id'],
        ]);

        $task = $this->service->changeStatus($task, $request->input('task_status_id'));
        $task->load('status');

        return $this->success(data: new TaskResource($task));
    }

    public function reorder(Request $request, Task $task): JsonResponse
    {
        $this->authorize('update', $task);

        $request->validate([
            'order' => ['required', 'integer', 'min:0'],
        ]);

        $task = $this->service->reorder($task, $request->input('order'));

        return $this->success(data: new TaskResource($task));
    }
}
