<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\ProjectFinanceSummaryResource;
use App\Models\Project;
use App\Services\ProjectFinanceSummaryService;
use Illuminate\Http\JsonResponse;

/**
 * Single-action controller that returns the finance summary for a project.
 *
 * Composes payment data + hours from the reporting module into one DTO
 * so the frontend can render KPI tiles and a progress bar in one call.
 */
class ProjectFinanceController extends Controller
{
    public function __construct(
        private readonly ProjectFinanceSummaryService $finance,
    ) {
    }

    public function summary(Project $project): JsonResponse
    {
        $this->authorize('view', $project);

        $summary = $this->finance->summarize($project);

        return $this->success(
            data: new ProjectFinanceSummaryResource($summary),
        );
    }
}
