<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\TaskStatusResource;
use App\Services\TaskStatusService;
use Illuminate\Http\JsonResponse;

class TaskStatusController extends Controller
{
    public function __construct(
        private readonly TaskStatusService $service,
    ) {}

    public function index(): JsonResponse
    {
        $statuses = $this->service->list();

        return $this->success(data: TaskStatusResource::collection($statuses));
    }
}
