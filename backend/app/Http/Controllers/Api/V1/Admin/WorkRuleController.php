<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\WorkRule\UpdateWorkRuleRequest;
use App\Http\Resources\WorkingMonthResource;
use App\Http\Resources\WorkRuleResource;
use App\Services\WorkingMonthCalculator;
use App\Services\WorkRuleService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Work rules management.
 *
 * - GET /api/v1/work-rules       — current settings row. Read-only and
 *                                  open to every authenticated user; the
 *                                  timesheet grid needs weekend days and
 *                                  standard hours/day for weekend
 *                                  highlighting.
 * - GET /api/v1/work-rules/months — every calendar month of a year as a
 *                                  payroll period (working days + the
 *                                  hour commitment they imply).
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
        private readonly WorkingMonthCalculator $monthCalculator,
    ) {
    }

    public function show(): JsonResponse
    {
        return $this->success(
            data: new WorkRuleResource($this->workRules->current()),
        );
    }

    /**
     * GET /api/v1/work-rules/months?year=YYYY
     *
     * Twelve rows, one per calendar month, so an admin can see the
     * commitment any month carries — not only the current one. Working
     * days come from WorkingMonthCalculator, the same source payroll and
     * the overtime classification use, so weekends and public holidays
     * are already excluded.
     *
     * Fixed at 12 rows by definition, so it does not paginate.
     */
    public function months(Request $request): JsonResponse
    {
        $year = (int) $request->input('year', now()->year);

        if ($year < 2000 || $year > 2100) {
            return $this->error(
                code: 'VALIDATION_FAILED',
                message: 'Year must be between 2000 and 2100.',
                details: ['year' => ['Year must be between 2000 and 2100.']],
                status: 422,
            );
        }

        return $this->success(
            data: WorkingMonthResource::collection(
                $this->monthCalculator->yearSummary($year),
            ),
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
