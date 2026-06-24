<?php

namespace App\Exports;

use App\Exports\Concerns\StylesPayrollSheet;
use App\Models\PayrollPeriod;
use Illuminate\Support\Collection;
use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithEvents;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithTitle;

/**
 * Per-project payroll cost breakdown for a period — one row per project
 * (SalarySlipLine rows summed by project). Used standalone and as the
 * "Projects" sheet of the multi-sheet bulk workbook.
 *
 * Rows come from PayrollService::clientProjectBreakdown().
 */
class PayrollProjectsSheet implements FromArray, WithHeadings, WithTitle, ShouldAutoSize, WithEvents
{
    use StylesPayrollSheet;

    /**
     * @param  Collection<int, array<string, mixed>>  $rows
     */
    public function __construct(
        private readonly PayrollPeriod $period,
        private readonly Collection $rows,
    ) {
    }

    public function array(): array
    {
        $out = [];

        $totalRegular = 0.0;
        $totalOvertime = 0.0;
        $totalRegularPay = 0.0;
        $totalOvertimePay = 0.0;
        $totalPay = 0.0;

        foreach ($this->rows as $row) {
            $regular = round((float) $row['regular_hours'], 2);
            $overtime = round((float) $row['overtime_hours'], 2);
            $regularPay = round((int) $row['regular_pay_piasters'] / 100, 2);
            $overtimePay = round((int) $row['overtime_pay_piasters'] / 100, 2);
            $total = round((int) $row['total_pay_piasters'] / 100, 2);

            $out[] = [
                $row['project_name'] ?? '— Non-Billable —',
                $row['project_code'] ?? '',
                $row['client_name'] ?? '',
                $regular,
                $overtime,
                $regularPay,
                $overtimePay,
                $total,
            ];

            $totalRegular += $regular;
            $totalOvertime += $overtime;
            $totalRegularPay += $regularPay;
            $totalOvertimePay += $overtimePay;
            $totalPay += $total;
        }

        $out[] = [
            'Grand Total',
            '',
            '',
            round($totalRegular, 2),
            round($totalOvertime, 2),
            round($totalRegularPay, 2),
            round($totalOvertimePay, 2),
            round($totalPay, 2),
        ];

        return $out;
    }

    public function headings(): array
    {
        return [
            'Project Name',
            'Project Code',
            'Client',
            'Regular Hours',
            'Overtime Hours',
            'Regular Pay (EGP)',
            'Overtime Pay (EGP)',
            'Total Pay (EGP)',
        ];
    }

    public function title(): string
    {
        return 'Projects';
    }
}
