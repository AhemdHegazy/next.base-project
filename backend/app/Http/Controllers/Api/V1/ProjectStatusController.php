<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\ProjectStatusResource;
use App\Services\ProjectStatusService;
use Illuminate\Http\JsonResponse;

class ProjectStatusController extends Controller
{
    public function __construct(
        private readonly ProjectStatusService $service,
    ) {}

    public function index(): JsonResponse
    {
        $statuses = $this->service->list();

        return $this->success(data: ProjectStatusResource::collection($statuses));
    }
}
