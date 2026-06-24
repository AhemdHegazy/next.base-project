<?php

namespace App\Exports;

use App\Models\PayrollPeriod;
use Illuminate\Support\Collection;
use Maatwebsite\Excel\Concerns\WithMultipleSheets;

/**
 * Multi-sheet payroll workbook for a period:
 *   - Summary   — period meta + headline totals
 *   - Employees — one row per employee (with the real name, see
 *                 PayrollEmployeesSheet)
 *   - Projects  — per-project cost breakdown
 *   - Clients   — per-client cost breakdown
 *
 * The controller pre-computes the project / client breakdown rows from
 * PayrollService so this class stays a pure presenter.
 */
class PayrollBulkExport implements WithMultipleSheets
{
    /**
     * @param  Collection<int, \App\Models\SalarySlip>  $slips
     * @param  Collection<int, array<string, mixed>>    $projectRows
     * @param  Collection<int, array<string, mixed>>    $clientRows
     */
    public function __construct(
        private readonly PayrollPeriod $period,
        private readonly Collection $slips,
        private readonly Collection $projectRows,
        private readonly Collection $clientRows,
    ) {
    }

    /**
     * @return array<int, object>
     */
    public function sheets(): array
    {
        return [
            new PayrollSummarySheet($this->period, $this->slips),
            new PayrollEmployeesSheet($this->period, $this->slips),
            new PayrollProjectsSheet($this->period, $this->projectRows),
            new PayrollClientsSheet($this->period, $this->clientRows),
        ];
    }
}
