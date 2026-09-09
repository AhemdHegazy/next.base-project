<?php

namespace Database\Seeders;

use App\Models\Client;
use App\Models\Country;
use App\Models\Employee;
use App\Models\Project;
use App\Models\ProjectKind;
use App\Models\ProjectStatus;
use App\Models\Service;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Demo projects covering every project status plus the deliberately
 * engineered breach scenarios. Each project documents the threshold it is
 * built to cross; the actual approved hours / collected payments that make
 * the breach real are produced by DemoTimesheetsSeeder and
 * DemoInvoicesAndPaymentsSeeder, which key off the SAME project + employee
 * codes used here.
 *
 * Money = integer piasters (EGP × 100). hourly rates come from
 * DemoEmployeesSeeder. Idempotent: projects keyed on `code`, assignments
 * via syncWithoutDetaching (composite-PK safe).
 *
 * Breach metric reference (ProjectMetricsService, near=80% breach=100%):
 *   - hours_breached:            actual_hours / estimated_hours_admin >= 100%
 *   - estimated_price_breached:  actual_cost  / (avg_rate × est_hours_admin) >= 100%
 *   - contract over-collection:  Σ collected payments > contract_price_piasters
 *                                (ProjectPaymentService::summarize)
 */
class DemoProjectsSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function (): void {
            $manager = Employee::where('employee_code', 'RGD-0002')->first();
            $accountant = User::where('email', 'accountant@regd.local')->first();
            $admin = User::where('email', 'admin@regd.local')->first();

            foreach ($this->projectSpecs() as $spec) {
                $project = Project::firstOrCreate(
                    ['code' => $spec['code']],
                    [
                        'name' => $spec['name'],
                        'client_id' => $this->clientId($spec['client']),
                        'service_id' => $this->serviceId($spec['service']),
                        'project_kind_id' => $this->projectKindId($spec['kind']),
                        'country_id' => $this->countryId($spec['country']),
                        'project_manager_id' => $manager?->id,
                        'accountant_id' => ($spec['accountant'] === 'accountant' ? $accountant : $admin)?->id,
                        'project_status_id' => $this->statusId($spec['status']),
                        'estimated_hours_admin' => $spec['est_hours_admin'],
                        'estimated_hours_manager' => $spec['est_hours_manager'],
                        'contract_price_piasters' => $spec['contract'],
                        'margin_price_piasters' => $spec['margin'],
                        'next_payment_date' => $spec['next_payment_date'] ?? null,
                        'next_payment_value_piasters' => $spec['next_payment_value'] ?? null,
                        'description' => $spec['description'],
                    ],
                );

                $this->assignEmployees($project, $spec['assignments']);

                $accountantUserId = ($spec['accountant'] === 'accountant' ? $accountant : $admin)?->id;
                if ($accountantUserId) {
                    $project->accountants()->syncWithoutDetaching([$accountantUserId]);
                }
            }
        });
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function projectSpecs(): array
    {
        return [
            // ----------------------------------------------------------------
            // BREACH 1 — OVER ESTIMATED HOURS.
            // est_hours_admin = 40. DemoTimesheetsSeeder logs 56h of APPROVED
            // weekday (regular) time for DEMO-E02 → hours_used = 56/40 = 140%
            // → hours_breached = true. (Single-employee weekday logging also
            // crosses estimated price, since cost/est_price reduces to
            // hours/est_hours; the HEADLINE breach here is hours.)
            // ----------------------------------------------------------------
            [
                'code' => 'DEMO-OH1',
                'name' => 'DEMO — Over Hours (steel detailing)',
                'client' => 'SBG', 'service' => 'Steel Design', 'kind' => 'T',
                'country' => 'EG', 'status' => 'Active', 'accountant' => 'admin',
                'est_hours_admin' => 40, 'est_hours_manager' => 40,
                'contract' => 5_000_000, 'margin' => 4_000_000,
                'assignments' => [['DEMO-E02', 'lead']],
                'description' => 'Breach demo: approved hours exceed the 40h admin estimate.',
            ],

            // ----------------------------------------------------------------
            // BREACH 2 — OVER ESTIMATED PRICE (without breaching hours).
            // est_hours_admin = 100, single assignee DEMO-E03 @ 15_000/hr →
            //   estimated_price = avg_rate × est_hours = 15_000 × 100 = 1_500_000.
            // DemoTimesheetsSeeder logs 80h of APPROVED holiday overtime
            // (working-day public holidays; weekends are no longer OT by type).
            // Full-timer: those hours fill the month base AND earn the 1.5×
            // premium, so actual_cost exceeds estimated_price 1_500_000.
            //   hours_used = 80/100 = 80% → NOT breached (isolates the price breach).
            // margin = 3_000_000 → cost_vs_margin = 60% (clean, no margin alert).
            // ----------------------------------------------------------------
            [
                'code' => 'DEMO-EP1',
                'name' => 'DEMO — Over Estimated Price (overtime heavy)',
                'client' => 'Verde', 'service' => 'Concrete Design', 'kind' => 'C',
                'country' => 'SA', 'status' => 'Active', 'accountant' => 'accountant',
                'est_hours_admin' => 100, 'est_hours_manager' => 100,
                'contract' => 5_000_000, 'margin' => 3_000_000,
                'assignments' => [['DEMO-E03', 'lead']],
                'description' => 'Breach demo: overtime cost exceeds avg_rate × est_hours estimated price.',
            ],

            // ----------------------------------------------------------------
            // BREACH 3 — PAYMENTS EXCEED CONTRACT PRICE.
            // contract = 10_000_000. DemoInvoicesAndPaymentsSeeder records
            // collected payments summing 12_000_000 (> contract by 2_000_000).
            // summarize(): total_paid = 12_000_000, percent_paid capped at 100,
            // remaining = 0, over-collection detectable (total_paid > contract).
            // Low/no approved time keeps hours + cost well under estimate.
            // ----------------------------------------------------------------
            [
                'code' => 'DEMO-OC1',
                'name' => 'DEMO — Over Contract (over-collected)',
                'client' => 'CIB', 'service' => 'Technical Report', 'kind' => 'T',
                'country' => 'AE', 'status' => 'Active', 'accountant' => 'accountant',
                'est_hours_admin' => 200, 'est_hours_manager' => 200,
                'contract' => 10_000_000, 'margin' => 8_000_000,
                'assignments' => [['DEMO-E09', 'lead']],
                'description' => 'Breach demo: collected payments exceed the contract price.',
            ],

            // ----------------------------------------------------------------
            // NEAR THRESHOLD — ~85% of margin (near_margin alert, no breach).
            // margin = 1_200_000, assignee DEMO-E04 @ 12_000/hr. Log 85h
            // approved regular time → cost = 85 × 12_000 = 1_020_000.
            //   cost_vs_margin = 1_020_000 / 1_200_000 = 85% → near_margin = true.
            // est_hours_admin = 300 → hours_used = 85/300 = 28% (no hours alert).
            // ----------------------------------------------------------------
            [
                'code' => 'DEMO-NR1',
                'name' => 'DEMO — Near Margin (85%)',
                'client' => 'AlDAU', 'service' => 'Site Supervision', 'kind' => 'C',
                'country' => 'EG', 'status' => 'Active', 'accountant' => 'accountant',
                'est_hours_admin' => 300, 'est_hours_manager' => 300,
                'contract' => 6_000_000, 'margin' => 1_200_000,
                'next_payment_date' => '2026-07-25', 'next_payment_value' => 1_000_000,
                'assignments' => [['DEMO-E04', 'lead']],
                'description' => 'Near-threshold demo: cost reaches ~85% of margin.',
            ],

            // ----------------------------------------------------------------
            // HEALTHY — well under every threshold.
            // est_hours_admin = 200, assignees E05(18_000)+E06(22_000) avg 20_000
            //   → estimated_price = 4_000_000. ~50h approved → ~25% utilisation.
            // ----------------------------------------------------------------
            [
                'code' => 'DEMO-HL1',
                'name' => 'DEMO — Healthy Alpha',
                'client' => 'TAP', 'service' => 'Concrete Design', 'kind' => 'C',
                'country' => 'EG', 'status' => 'Active', 'accountant' => 'accountant',
                'est_hours_admin' => 200, 'est_hours_manager' => 200,
                'contract' => 8_000_000, 'margin' => 6_000_000,
                'next_payment_date' => '2026-07-10', 'next_payment_value' => 1_500_000,
                'assignments' => [['DEMO-E05', 'lead'], ['DEMO-E06', 'member']],
                'description' => 'Healthy demo: comfortably under hours, cost, margin and contract.',
            ],

            // ---- Status coverage: On Hold / Completed / Archived ----
            [
                'code' => 'DEMO-PH1',
                'name' => 'DEMO — On Hold Survey',
                'client' => 'Verde', 'service' => 'Site Inspection', 'kind' => 'T',
                'country' => 'SA', 'status' => 'On Hold', 'accountant' => 'admin',
                'est_hours_admin' => 80, 'est_hours_manager' => 80,
                'contract' => 3_000_000, 'margin' => 2_000_000,
                'assignments' => [['DEMO-E07', 'lead']],
                'description' => 'Status coverage: a paused project.',
            ],
            [
                'code' => 'DEMO-CP1',
                'name' => 'DEMO — Completed Tower',
                'client' => 'CIB', 'service' => 'Concrete Design', 'kind' => 'C',
                'country' => 'EG', 'status' => 'Completed', 'accountant' => 'accountant',
                'est_hours_admin' => 120, 'est_hours_manager' => 120,
                'contract' => 7_000_000, 'margin' => 5_000_000,
                'assignments' => [['DEMO-E06', 'lead'], ['DEMO-E10', 'member']],
                'description' => 'Status coverage: a finished (terminal) project with paid invoices.',
            ],
            [
                'code' => 'DEMO-AR1',
                'name' => 'DEMO — Archived Annex',
                'client' => 'SBG', 'service' => 'Shop Drawings', 'kind' => 'T',
                'country' => 'AE', 'status' => 'Archived', 'accountant' => 'admin',
                'est_hours_admin' => 60, 'est_hours_manager' => 60,
                'contract' => 2_500_000, 'margin' => 1_800_000,
                'assignments' => [['DEMO-E08', 'member']],
                'description' => 'Status coverage: an archived (terminal) project.',
            ],
        ];
    }

    /**
     * @param  array<int, array{0:string,1:string}>  $assignments  [employee_code, role]
     */
    private function assignEmployees(Project $project, array $assignments): void
    {
        foreach ($assignments as [$code, $role]) {
            $employeeId = Employee::where('employee_code', $code)->value('id');
            if ($employeeId === null) {
                continue;
            }

            // syncWithoutDetaching is composite-PK safe and idempotent.
            $project->employees()->syncWithoutDetaching([
                $employeeId => ['role' => $role, 'assigned_at' => '2026-02-15'],
            ]);
        }
    }

    private function clientId(string $name): ?string
    {
        return Client::where('name_en', $name)->value('id');
    }

    private function serviceId(string $name): ?string
    {
        return Service::where('name_en', $name)->value('id');
    }

    private function projectKindId(string $code): ?string
    {
        return ProjectKind::where('code', $code)->value('id');
    }

    private function countryId(string $code): ?string
    {
        return Country::where('code', $code)->value('id');
    }

    private function statusId(string $name): ?string
    {
        return ProjectStatus::where('name', $name)->value('id');
    }
}
