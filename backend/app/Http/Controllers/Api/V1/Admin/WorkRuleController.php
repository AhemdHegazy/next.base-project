<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\WorkRule\UpdateWorkRuleRequest;
use App\Http\Resources\WorkRuleResource;
use App\Services\WorkRuleService;
use Illuminate\Http\JsonResponse;

/**
 * Work rules management.
 *
 * - GET /api/v1/work-rules       — current settings row. Read-only and
 *                                  open to every authenticated user; the
 *                                  timesheet grid needs weekend days and
 *                                  standard hours/day for OT preview.
 * - PUT /api/v1/admin/work-rules — update hours-per-day, days-per-month,
 *                                  and/or overtime multiplier. Admin only.
 *
 * The `work_rules` table is a singleton; there's no routing by id.
 * Updating flushes the 60 s `work_rules:current` cache so the employee
 * form picks up the new values on its next render.
 */
class WorkRuleController extends Controller
{
    public function __construct(
        private readonly WorkRuleService $workRules,
    ) {
    }

    public function show(): JsonResponse
    {
        return $this->success(
            data: new WorkRuleResource($this->workRules->current()),
        );
    }

    public function update(UpdateWorkRuleRequest $request): JsonResponse
    {
        $rule = $this->workRules->update(
            data: $request->validated(),
            admin: $request->user(),
        );

        return $this->success(
            data: new WorkRuleResource($rule),
            message: 'Work rules updated.',
        );
    }
}
