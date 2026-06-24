<?php

namespace App\Services;

use App\Enums\PayrollPeriodStatus;
use App\Enums\SalarySlipStatus;
use App\Models\Employee;
use App\Models\PayrollPeriod;
use App\Models\SalarySlip;
use App\Models\SalarySlipLine;
use App\Models\User;
use Carbon\Carbon;
use DomainException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class PayrollService
{
    public function __construct(private readonly WorkRuleService $workRules)
    {
    }

    /**
     * Compute the inclusive period_start and period_end dates for a
     * given payday and reference month/year.
     *
     * e.g. payday=25, year=2026, month=4 → start=2026-04-25, end=2026-05-24
     *
     * @return array{period_start: Carbon, period_end: Carbon}
     */
    public function computePeriodDates(int $payday, int $year, int $month): array
    {
        $start = Carbon::createFromDate($year, $month, 1);
        // Clamp payday to the actual last day of the start month.
        $day = min($payday, $start->daysInMonth);
        $start->setDay($day);

        $end = $start->copy()->addMonthNoOverflow()->subDay();

        return ['period_start' => $start, 'period_end' => $end];
    }

    /**
     * List payroll periods for a year, newest first, paginated.
     */
    public function listPeriods(int $year, int $perPage = 25): LengthAwarePaginator
    {
        return PayrollPeriod::whereYear('period_start', $year)
            ->withCount('slips')
            ->withSum('slips', 'total_pay_piasters')
            ->orderByDesc('period_start')
            ->paginate($perPage);
    }

    /**
     * Build the (un-sorted, un-paginated) query of salary slips for a
     * period with the Employees-tab filters applied. Shared by the slip
     * listing endpoint, the filtered totals, and the Employees-tab + bulk
     * Excel exports so the screen and the file always agree.
     *
     * Every filter is optional and composable:
     *   - search           → employee full_name_en / full_name_ar / code
     *   - status           → salary_slips.status (pending|paid)
     *   - project_id       → slips with at least one line on that project
     *   - client_id        → slips with at least one line on a project of
     *                        that client
     *   - has_overtime     → overtime_hours > 0
     *   - min/max_hours    → regular_hours + overtime_hours range
     *   - min/max_pay_..   → total_pay_piasters range (integer piasters)
     *
     * When `$restrictProjectIds` is non-null the listing is force-narrowed to
     * slips with at least one line on one of those projects (accountant
     * scoping, FEAT-010) — separate from the user-supplied single `project_id`
     * filter. An empty array matches nothing (zero-projects accountant), never
     * everything.
     *
     * @param  array<string, mixed>  $filters
     * @param  list<string>|null  $restrictProjectIds
     * @return Builder<SalarySlip>
     */
    public function slipsQuery(PayrollPeriod $period, array $filters = [], ?array $restrictProjectIds = null): Builder
    {
        $query = SalarySlip::query()
            ->where('payroll_period_id', $period->id)
            ->with('employee');

        if ($restrictProjectIds !== null) {
            $query->whereHas('lines', fn (Builder $q) => $q->whereIn('project_id', $restrictProjectIds));
        }

        if (! empty($filters['search'])) {
            $term = '%'.$filters['search'].'%';
            $query->whereHas('employee', function (Builder $q) use ($term): void {
                $q->where('full_name_en', 'like', $term)
                    ->orWhere('full_name_ar', 'like', $term)
                    ->orWhere('employee_code', 'like', $term);
            });
        }

        if (! empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (! empty($filters['project_id'])) {
            $query->whereHas('lines', fn (Builder $q) => $q->where('project_id', $filters['project_id']));
        }

        if (! empty($filters['client_id'])) {
            $query->whereHas('lines', fn (Builder $q) => $q->whereHas(
                'project',
                fn (Builder $p) => $p->where('client_id', $filters['client_id']),
            ));
        }

        if (! empty($filters['has_overtime'])) {
            $query->where('overtime_hours', '>', 0);
        }

        if (isset($filters['min_hours'])) {
            $query->whereRaw('(regular_hours + overtime_hours) >= ?', [(float) $filters['min_hours']]);
        }

        if (isset($filters['max_hours'])) {
            $query->whereRaw('(regular_hours + overtime_hours) <= ?', [(float) $filters['max_hours']]);
        }

        if (isset($filters['min_pay_piasters'])) {
            $query->where('total_pay_piasters', '>=', (int) $filters['min_pay_piasters']);
        }

        if (isset($filters['max_pay_piasters'])) {
            $query->where('total_pay_piasters', '<=', (int) $filters['max_pay_piasters']);
        }

        return $query;
    }

    /**
     * Apply a whitelisted sort to a salary-slip query (mutates and
     * returns the same builder). Sorting by employee name needs a join
     * onto the employees table; the others sort on the slip itself.
     *
     * @param  Builder<SalarySlip>  $query
     * @return Builder<SalarySlip>
     */
    public function applySlipSort(Builder $query, ?string $sort, string $direction = 'asc'): Builder
    {
        $direction = $direction === 'desc' ? 'desc' : 'asc';

        return match ($sort) {
            'name' => $query
                ->select('salary_slips.*')
                ->leftJoin('employees', 'employees.id', '=', 'salary_slips.employee_id')
                ->orderBy('employees.full_name_en', $direction),
            'total_hours' => $query->orderByRaw('(regular_hours + overtime_hours) '.$direction),
            'total_pay' => $query->orderBy('total_pay_piasters', $direction),
            'status' => $query->orderBy('status', $direction),
            default => $query->orderBy('created_at'),
        };
    }

    /**
     * Sum the slip columns over a filtered query (before sort/pagination)
     * so the UI's Grand-Total row reflects the whole filtered set, not
     * just the page on screen. Clone before sorting to avoid the name-sort
     * join leaking into the aggregate.
     *
     * @param  Builder<SalarySlip>  $query
     * @return array{regular_hours: float, overtime_hours: float, regular_pay_piasters: int, overtime_pay_piasters: int, total_pay_piasters: int, count: int}
     */
    public function slipTotals(Builder $query): array
    {
        $row = (clone $query)->toBase()->selectRaw(
            'COALESCE(SUM(regular_hours), 0) as regular_hours, '.
            'COALESCE(SUM(overtime_hours), 0) as overtime_hours, '.
            'COALESCE(SUM(regular_pay_piasters), 0) as regular_pay_piasters, '.
            'COALESCE(SUM(overtime_pay_piasters), 0) as overtime_pay_piasters, '.
            'COALESCE(SUM(total_pay_piasters), 0) as total_pay_piasters, '.
            'COUNT(*) as count',
        )->first();

        return [
            'regular_hours' => (float) ($row->regular_hours ?? 0),
            'overtime_hours' => (float) ($row->overtime_hours ?? 0),
            'regular_pay_piasters' => (int) ($row->regular_pay_piasters ?? 0),
            'overtime_pay_piasters' => (int) ($row->overtime_pay_piasters ?? 0),
            'total_pay_piasters' => (int) ($row->total_pay_piasters ?? 0),
            'count' => (int) ($row->count ?? 0),
        ];
    }

    /**
     * Sum of salary-slip-LINE pay for a period restricted to the given
     * projects — the accountant-scoped equivalent of the period's company-wide
     * `slips_sum_total_pay_piasters` (FEAT-010). Summed at the line level so a
     * slip spanning the accountant's project plus others contributes only the
     * accountant's share. Empty project set ⇒ 0.
     *
     * @param  list<string>  $projectIds
     */
    public function scopedPeriodTotal(PayrollPeriod $period, array $projectIds): int
    {
        if (empty($projectIds)) {
            return 0;
        }

        return (int) SalarySlipLine::query()
            ->whereHas('slip', fn (Builder $q) => $q->where('payroll_period_id', $period->id))
            ->whereIn('project_id', $projectIds)
            ->sum('total_pay_piasters');
    }

    /**
     * Count of slips in a period the accountant may see (those with ≥1 line on
     * one of their projects). Empty project set ⇒ 0.
     *
     * @param  list<string>  $projectIds
     */
    public function scopedSlipCount(PayrollPeriod $period, array $projectIds): int
    {
        if (empty($projectIds)) {
            return 0;
        }

        return $this->slipsQuery($period, [], $projectIds)->count();
    }

    /**
     * Preview payroll for a date range without persisting anything.
     *
     * Optional scoping filters narrow the preview to specific employees,
     * projects, or clients. When all are null the behaviour is unchanged
     * (all approved hours in the range).
     *
     * @param  list<string>|null  $employeeIds
     * @param  list<string>|null  $projectIds
     * @param  list<string>|null  $clientIds
     * @return Collection<int, array<string, mixed>>
     */
    public function previewPeriod(
        Carbon $start,
        Carbon $end,
        ?array $employeeIds = null,
        ?array $projectIds = null,
        ?array $clientIds = null,
    ): Collection {
        return $this->aggregateEntries($start, $end, $employeeIds, $projectIds, $clientIds);
    }

    /**
     * Read-only "mini payroll" preview for one employee over an arbitrary
     * date range — the data behind the employee profile Salary tab
     * (FEAT-003). Computes the same regular/overtime/total breakdown a real
     * payroll run would, sourced from the employee's approved timesheet
     * entries, WITHOUT touching any PayrollPeriod / SalarySlip rows.
     *
     * @return array<string, mixed>
     */
    public function previewEmployeeSalary(Employee $employee, Carbon $start, Carbon $end): array
    {
        $rows = $this->aggregateEntries($start, $end, [$employee->id]);

        $rate = (int) $employee->hourly_rate_piasters;
        $multiplier = (float) $this->workRules->current()->overtime_multiplier;

        $calc = $this->computeEmployeeSalary($rows, $rate, $multiplier);

        return [
            'employee' => [
                'id' => $employee->id,
                'employee_code' => $employee->employee_code,
                'full_name_en' => $employee->full_name_en,
                'full_name_ar' => $employee->full_name_ar,
                'display_name' => $employee->display_name,
            ],
            'date_from' => $start->toDateString(),
            'date_to' => $end->toDateString(),
            'hourly_rate_piasters' => $rate,
            'overtime_multiplier' => $multiplier,
            'regular_hours' => $calc['regular_hours'],
            'overtime_hours' => $calc['overtime_hours'],
            'regular_pay_piasters' => $calc['regular_pay_piasters'],
            'overtime_pay_piasters' => $calc['overtime_pay_piasters'],
            'total_pay_piasters' => $calc['total_pay_piasters'],
            'lines' => $calc['lines'],
        ];
    }

    /**
     * Pure salary computation for one employee from their aggregated
     * (per-project) timesheet rows — the single source of truth for the pay
     * math, shared by persisted payroll generation (`generatePeriod`) and
     * the read-only Salary-tab preview (`previewEmployeeSalary`). No DB
     * access, no persistence; given the same rows + rate + multiplier it
     * always yields the same numbers the real run would store.
     *
     * Line keys mirror the `salary_slip_lines` columns exactly so a caller
     * can spread a line straight into `SalarySlipLine::create()`.
     *
     * @param  Collection<int, array<string, mixed>>  $rows  aggregateEntries() output for one employee
     * @return array{regular_hours: float, overtime_hours: float, regular_pay_piasters: int, overtime_pay_piasters: int, total_pay_piasters: int, lines: list<array<string, mixed>>}
     */
    public function computeEmployeeSalary(Collection $rows, int $rate, float $multiplier): array
    {
        $regularHours = (float) $rows->sum('regular_hours');
        $overtimeHours = (float) $rows->sum('overtime_hours');
        $regularPay = (int) round($regularHours * $rate);
        $overtimePay = (int) round($overtimeHours * $rate * $multiplier);

        $lines = $rows->map(function ($row) use ($rate, $multiplier): array {
            $row = (array) $row;
            $lineRegular = (int) round((float) $row['regular_hours'] * $rate);
            $lineOvertime = (int) round((float) $row['overtime_hours'] * $rate * $multiplier);

            return [
                'project_id' => $row['project_id'] ?: null,
                'project_name' => $row['project_name'] ?: null,
                'project_code' => $row['project_code'] ?: null,
                'client_name' => $row['client_name'] ?: null,
                'regular_hours' => (float) $row['regular_hours'],
                'overtime_hours' => (float) $row['overtime_hours'],
                'regular_pay_piasters' => $lineRegular,
                'overtime_pay_piasters' => $lineOvertime,
                'total_pay_piasters' => $lineRegular + $lineOvertime,
            ];
        })->values()->all();

        return [
            'regular_hours' => $regularHours,
            'overtime_hours' => $overtimeHours,
            'regular_pay_piasters' => $regularPay,
            'overtime_pay_piasters' => $overtimePay,
            'total_pay_piasters' => $regularPay + $overtimePay,
            'lines' => $lines,
        ];
    }

    /**
     * Generate a PayrollPeriod and all SalarySlip + SalarySlipLine rows
     * for every employee who has approved timesheet entries in the range.
     *
     * Uses te.work_date (NOT t.month/year) so week-spanning periods are
     * counted correctly — each day belongs to exactly one payroll period.
     *
     * @param  list<string>|null  $employeeIds
     * @param  list<string>|null  $projectIds
     * @param  list<string>|null  $clientIds
     *
     * @throws DomainException  When a period for the same date range already exists.
     */
    public function generatePeriod(
        Carbon $start,
        Carbon $end,
        User $generatedBy,
        ?array $employeeIds = null,
        ?array $projectIds = null,
        ?array $clientIds = null,
    ): PayrollPeriod {
        if (PayrollPeriod::where('period_start', $start->toDateString())
            ->where('period_end', $end->toDateString())
            ->exists()
        ) {
            throw new DomainException('A payroll period for this date range already exists.');
        }

        $workRule = $this->workRules->current();
        $rows = $this->aggregateEntries($start, $end, $employeeIds, $projectIds, $clientIds);

        return DB::transaction(function () use ($start, $end, $generatedBy, $workRule, $rows): PayrollPeriod {
            $period = PayrollPeriod::create([
                'period_start' => $start->toDateString(),
                'period_end' => $end->toDateString(),
                'payday' => $workRule->payday,
                'status' => PayrollPeriodStatus::Generated,
                'generated_by' => $generatedBy->id,
            ]);

            // Group flat rows by employee.
            $byEmployee = $rows->groupBy('employee_id');

            foreach ($byEmployee as $employeeId => $employeeRows) {
                $employee = Employee::find($employeeId);
                if (! $employee) {
                    continue;
                }

                $rate = (int) $employee->hourly_rate_piasters;
                $multiplier = (float) $workRule->overtime_multiplier;

                // Single source of truth for the pay math — shared with the
                // read-only Salary-tab preview so the two can never drift.
                $calc = $this->computeEmployeeSalary($employeeRows, $rate, $multiplier);

                $slip = SalarySlip::create([
                    'payroll_period_id' => $period->id,
                    'employee_id' => $employeeId,
                    'hourly_rate_piasters' => $rate,
                    'overtime_multiplier' => $multiplier,
                    'regular_hours' => $calc['regular_hours'],
                    'overtime_hours' => $calc['overtime_hours'],
                    'regular_pay_piasters' => $calc['regular_pay_piasters'],
                    'overtime_pay_piasters' => $calc['overtime_pay_piasters'],
                    'total_pay_piasters' => $calc['total_pay_piasters'],
                    'status' => SalarySlipStatus::Pending,
                ]);

                foreach ($calc['lines'] as $line) {
                    SalarySlipLine::create(['salary_slip_id' => $slip->id, ...$line]);
                }
            }

            return $period->load('slips.lines');
        });
    }

    /**
     * Bulk-mark all slips in a period as paid.
     *
     * @throws DomainException  When period is already paid.
     */
    public function markPeriodPaid(PayrollPeriod $period, User $admin): PayrollPeriod
    {
        if ($period->isPaid()) {
            throw new DomainException('This payroll period is already marked as paid.');
        }

        DB::transaction(function () use ($period, $admin): void {
            $now = now();
            SalarySlip::where('payroll_period_id', $period->id)
                ->where('status', SalarySlipStatus::Pending)
                ->update([
                    'status' => SalarySlipStatus::Paid->value,
                    'paid_at' => $now,
                    'paid_by' => $admin->id,
                ]);

            $period->update([
                'status' => PayrollPeriodStatus::Paid,
                'paid_at' => $now,
                'paid_by' => $admin->id,
            ]);
        });

        return $period->fresh();
    }

    /**
     * Mark a single slip as paid and auto-transition the period if all
     * other slips are also paid.
     *
     * @throws DomainException  When slip is already paid.
     */
    public function markSlipPaid(SalarySlip $slip, User $admin): SalarySlip
    {
        if ($slip->isPaid()) {
            throw new DomainException('This salary slip is already marked as paid.');
        }

        DB::transaction(function () use ($slip, $admin): void {
            $now = now();
            $slip->update([
                'status' => SalarySlipStatus::Paid,
                'paid_at' => $now,
                'paid_by' => $admin->id,
            ]);

            // Auto-transition period when all slips are paid.
            $pendingCount = SalarySlip::where('payroll_period_id', $slip->payroll_period_id)
                ->where('status', SalarySlipStatus::Pending)
                ->count();

            if ($pendingCount === 0) {
                PayrollPeriod::where('id', $slip->payroll_period_id)->update([
                    'status' => PayrollPeriodStatus::Paid->value,
                    'paid_at' => $now,
                    'paid_by' => $admin->id,
                ]);
            }
        });

        return $slip->fresh();
    }

    /**
     * Aggregate timesheet_entries by (employee, project) for the given
     * date range — shared by previewPeriod and generatePeriod.
     *
     * Filters on te.work_date so week-spanning timesheets are handled
     * correctly. Only approved timesheets count.
     *
     * The employee name is resolved from the `employees` table
     * (full_name_en / full_name_ar) — NOT from `users` — because demo /
     * unlinked employees have no user account, which would otherwise
     * leave the name blank. `employee_name` respects the request locale.
     *
     * Optional scoping filters (all composable, all skipped when null):
     *   - $employeeIds → whereIn e.id
     *   - $projectIds  → whereIn te.project_id
     *   - $clientIds   → whereIn p.client_id
     *
     * @param  list<string>|null  $employeeIds
     * @param  list<string>|null  $projectIds
     * @param  list<string>|null  $clientIds
     * @return Collection<int, array<string, mixed>>
     */
    private function aggregateEntries(
        Carbon $start,
        Carbon $end,
        ?array $employeeIds = null,
        ?array $projectIds = null,
        ?array $clientIds = null,
    ): Collection {
        $query = DB::table('timesheet_entries as te')
            ->join('timesheets as t', 't.id', '=', 'te.timesheet_id')
            ->join('employees as e', 'e.id', '=', 't.employee_id')
            ->leftJoin('projects as p', 'p.id', '=', 'te.project_id')
            ->leftJoin('clients as c', 'c.id', '=', 'p.client_id')
            ->select([
                'e.id as employee_id',
                'e.full_name_en as employee_name_en',
                'e.full_name_ar as employee_name_ar',
                'te.project_id',
                'p.name as project_name',
                'p.code as project_code',
                'c.name_en as client_name',
                DB::raw('SUM(te.hours) as regular_hours'),
                DB::raw('SUM(te.overtime_hours) as overtime_hours'),
            ])
            ->whereBetween('te.work_date', [$start->toDateString(), $end->toDateString()])
            ->where('t.status', 'approved')
            ->groupBy('e.id', 'e.full_name_en', 'e.full_name_ar', 'te.project_id', 'p.name', 'p.code', 'c.name_en');

        if (! empty($employeeIds)) {
            $query->whereIn('e.id', $employeeIds);
        }

        if (! empty($projectIds)) {
            $query->whereIn('te.project_id', $projectIds);
        }

        if (! empty($clientIds)) {
            $query->whereIn('p.client_id', $clientIds);
        }

        $preferArabic = app()->getLocale() === 'ar';

        return $query->get()->map(function ($row) use ($preferArabic): array {
            $row = (array) $row;
            $row['employee_name'] = $preferArabic && ! empty($row['employee_name_ar'])
                ? $row['employee_name_ar']
                : ($row['employee_name_en'] ?? '');

            return $row;
        });
    }

    /**
     * Return per-project cost breakdown rows for a period, optionally
     * filtered by project_id or client_id and sorted by hours / total pay.
     *
     * @return Collection<int, array<string, mixed>>
     */
    public function clientProjectBreakdown(
        PayrollPeriod $period,
        ?string $projectId = null,
        ?string $clientId = null,
        ?string $sort = null,
        string $direction = 'asc',
        ?array $restrictProjectIds = null,
    ): Collection {
        $query = SalarySlipLine::query()
            ->whereHas('slip', fn ($q) => $q->where('payroll_period_id', $period->id))
            ->select([
                'project_id',
                'project_name',
                'project_code',
                'client_name',
                DB::raw('SUM(regular_hours) as regular_hours'),
                DB::raw('SUM(overtime_hours) as overtime_hours'),
                DB::raw('SUM(regular_pay_piasters) as regular_pay_piasters'),
                DB::raw('SUM(overtime_pay_piasters) as overtime_pay_piasters'),
                DB::raw('SUM(total_pay_piasters) as total_pay_piasters'),
            ])
            ->groupBy('project_id', 'project_name', 'project_code', 'client_name');

        // Accountant scoping (FEAT-010): only their own project rows. Empty
        // array matches nothing.
        if ($restrictProjectIds !== null) {
            $query->whereIn('project_id', $restrictProjectIds);
        }

        if ($projectId) {
            $query->where('project_id', $projectId);
        }

        if ($clientId) {
            // client_id isn't stored on the line; use the client_name snapshot from
            // the projects table joined at generation time.
            $query->whereHas('project', fn ($q) => $q->where('client_id', $clientId));
        }

        $this->applyBreakdownSort($query, $sort, $direction);

        return $query->get()->map(fn (SalarySlipLine $row): array => [
            'project_id' => $row->project_id,
            'project_name' => $row->project_name,
            'project_code' => $row->project_code,
            'client_name' => $row->client_name,
            'regular_hours' => (float) $row->regular_hours,
            'overtime_hours' => (float) $row->overtime_hours,
            'regular_pay_piasters' => (int) $row->regular_pay_piasters,
            'overtime_pay_piasters' => (int) $row->overtime_pay_piasters,
            'total_pay_piasters' => (int) $row->total_pay_piasters,
        ]);
    }

    /**
     * Return per-client cost breakdown rows for a period — sums every
     * SalarySlipLine across each client's projects. Lines with no client
     * (non-billable / unlinked projects) collapse into a single
     * "Non-Billable" bucket keyed by a null client_name.
     *
     * @return Collection<int, array<string, mixed>>
     */
    public function clientBreakdown(
        PayrollPeriod $period,
        ?string $clientId = null,
        ?string $sort = null,
        string $direction = 'desc',
        ?array $restrictProjectIds = null,
    ): Collection {
        $query = SalarySlipLine::query()
            ->whereHas('slip', fn ($q) => $q->where('payroll_period_id', $period->id))
            ->select([
                'client_name',
                DB::raw('SUM(regular_hours) as regular_hours'),
                DB::raw('SUM(overtime_hours) as overtime_hours'),
                DB::raw('SUM(regular_pay_piasters) as regular_pay_piasters'),
                DB::raw('SUM(overtime_pay_piasters) as overtime_pay_piasters'),
                DB::raw('SUM(total_pay_piasters) as total_pay_piasters'),
            ])
            ->groupBy('client_name');

        // Accountant scoping (FEAT-010): only clients of their own projects.
        // Empty array matches nothing.
        if ($restrictProjectIds !== null) {
            $query->whereIn('project_id', $restrictProjectIds);
        }

        if ($clientId) {
            $query->whereHas('project', fn ($q) => $q->where('client_id', $clientId));
        }

        if ($sort === null) {
            // Default ordering: biggest spenders first (unchanged behaviour).
            $query->orderByDesc(DB::raw('SUM(total_pay_piasters)'));
        } else {
            $this->applyBreakdownSort($query, $sort, $direction);
        }

        return $query
            ->get()
            ->map(fn (SalarySlipLine $row): array => [
                'client_name' => $row->client_name,
                'regular_hours' => (float) $row->regular_hours,
                'overtime_hours' => (float) $row->overtime_hours,
                'regular_pay_piasters' => (int) $row->regular_pay_piasters,
                'overtime_pay_piasters' => (int) $row->overtime_pay_piasters,
                'total_pay_piasters' => (int) $row->total_pay_piasters,
            ]);
    }

    /**
     * Apply a whitelisted sort to a grouped breakdown query (mutates the
     * builder). `hours` orders by the summed regular + overtime hours;
     * `total_pay` by the summed pay. Unknown/empty sorts are a no-op so
     * the caller's own default ordering wins.
     *
     * @param  Builder<SalarySlipLine>  $query
     */
    private function applyBreakdownSort(Builder $query, ?string $sort, string $direction = 'asc'): void
    {
        $direction = $direction === 'desc' ? 'desc' : 'asc';

        match ($sort) {
            'hours' => $query->orderByRaw('SUM(regular_hours + overtime_hours) '.$direction),
            'total_pay' => $query->orderByRaw('SUM(total_pay_piasters) '.$direction),
            default => null,
        };
    }
}
