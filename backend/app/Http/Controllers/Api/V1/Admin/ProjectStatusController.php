<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\ProjectStatus\ReorderProjectStatusRequest;
use App\Http\Requests\ProjectStatus\StoreProjectStatusRequest;
use App\Http\Requests\ProjectStatus\UpdateProjectStatusRequest;
use App\Http\Resources\ProjectStatusResource;
use App\Models\ProjectStatus;
use App\Services\ProjectStatusService;
use Illuminate\Http\JsonResponse;

class ProjectStatusController extends Controller
{
    public function __construct(
        private readonly ProjectStatusService $service,
    ) {}

    public function store(StoreProjectStatusRequest $request): JsonResponse
    {
        $status = $this->service->create($request->validated());

        return $this->created(data: new ProjectStatusResource($status));
    }

    public function update(UpdateProjectStatusRequest $request, ProjectStatus $projectStatus): JsonResponse
    {
        $status = $this->service->update($projectStatus, $request->validated());

        return $this->success(data: new ProjectStatusResource($status));
    }

    public function destroy(ProjectStatus $projectStatus): JsonResponse
    {
        try {
            $this->service->delete($projectStatus);
        } catch (\RuntimeException $e) {
            return $this->error('STATUS_IN_USE', $e->getMessage(), status: 422);
        }

        return $this->noContent();
    }

    public function reorder(ReorderProjectStatusRequest $request): JsonResponse
    {
        $this->service->reorder($request->validated('ids'));

        return $this->success(message: 'Statuses reordered.');
    }
}
