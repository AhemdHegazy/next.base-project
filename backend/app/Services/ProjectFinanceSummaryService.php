<?php

namespace App\Services;

use App\Models\Project;
use App\Models\User;

/**
 * Composes the finance summary for a project by combining payment
 * data with hours from the reporting module.
 */
class ProjectFinanceSummaryService
{
    public function __construct(
        private readonly ProjectPaymentService $payments,
        private readonly ReportingService $reporting,
        private readonly AccessService $access,
    ) {
    }

    public function summarize(Project $project, ?User $actor = null): array
    {
        $paymentSummary = $this->payments->summarize($project);

        $totalHours = 0.0;
        try {
            $report = $this->reporting->timeTrackingReport(
                now()->subYears(10),
                now()->addYears(10),
                ['project_ids' => [$project->id]]
            );
            $totalHours = (float) ($report['kpis']['total_hours'] ?? 0);
        } catch (\Throwable) {
            // Reporting may fail if timesheet tables are empty or
            // feature flags are off — degrade gracefully.
        }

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
