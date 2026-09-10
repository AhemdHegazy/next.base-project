<?php

namespace App\Services;

use App\Models\Project;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Composes the finance summary for a project by combining payment
 * data with that project's approved hours.
 */
class ProjectFinanceSummaryService
{
    public function __construct(
        private readonly ProjectPaymentService $payments,
        private readonly AccessService $access,
    ) {
    }

    public function summarize(Project $project, ?User $actor = null): array
    {
        $paymentSummary = $this->payments->summarize($project);

        // Approved hours for this project only. The time-tracking report
        // classifies every entry across a 20-year window — far too heavy
        // for a KPI card.
        $totalHours = (float) DB::table('timesheet_entries as te')
            ->join('timesheets as t', 't.id', '=', 'te.timesheet_id')
            ->where('te.project_id', $project->id)
            ->whereColumn('te.work_date', '<=', 't.approved_through')
            ->sum(DB::raw('te.hours + te.overtime_hours'));

        // Actual price = estimated_hours_admin × avg(hourly_rate_piasters)
        // restricted to engineers (assigned employees whose linked user
        // has role='user'). Mirrors the project-detail "expected price"
        // KPI so finance and project views agree.
        $estimatedHours = $project->estimated_hours_admin !== null
            ? (float) $project->estimated_hours_admin
            : null;

        $avgEngineerRate = $project->employees()
            ->whereHas('user', fn ($q) => $q->where('role', 'user'))
            ->avg('employees.hourly_rate_piasters');

        $actualPrice = ($estimatedHours !== null && $estimatedHours > 0 && $avgEngineerRate !== null)
            ? (int) round((float) $avgEngineerRate * $estimatedHours)
            : null;

        // Same Access grant as the Actual cost card: accountants without
        // projects.view_actual_cost (and engineers/managers) must not see
        // this labour-rate figure. Admins always do.
        if ($actor !== null && ! $this->access->canSeeProjectActualCost($actor)) {
            $actualPrice = null;
        }

        return array_merge($paymentSummary, [
            'total_hours' => round($totalHours, 2),
            'actual_price_piasters' => $actualPrice,
            'next_payment_date' => $project->next_payment_date?->toDateString(),
            'next_payment_value_piasters' => $project->next_payment_value_piasters,
        ]);
    }
}
