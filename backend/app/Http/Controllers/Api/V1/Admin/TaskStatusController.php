<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\TaskStatus\ReorderTaskStatusRequest;
use App\Http\Requests\TaskStatus\StoreTaskStatusRequest;
use App\Http\Requests\TaskStatus\UpdateTaskStatusRequest;
use App\Http\Resources\TaskStatusResource;
use App\Models\TaskStatus;
use App\Services\TaskStatusService;
use Illuminate\Http\JsonResponse;

class TaskStatusController extends Controller
{
    public function __construct(
        private readonly TaskStatusService $service,
    ) {}

    public function store(StoreTaskStatusRequest $request): JsonResponse
    {
        $status = $this->service->create($request->validated());

        return $this->created(data: new TaskStatusResource($status));
    }

    public function update(UpdateTaskStatusRequest $request, TaskStatus $taskStatus): JsonResponse
    {
        $status = $this->service->update($taskStatus, $request->validated());

        return $this->success(data: new TaskStatusResource($status));
    }

    public function destroy(TaskStatus $taskStatus): JsonResponse
    {
        try {
            $this->service->delete($taskStatus);
        } catch (\RuntimeException $e) {
            return $this->error('STATUS_IN_USE', $e->getMessage(), status: 422);
        }

        return $this->noContent();
    }

    public function reorder(ReorderTaskStatusRequest $request): JsonResponse
    {
        $this->service->reorder($request->validated('ids'));

        return $this->success(message: 'Statuses reordered.');
    }
}
