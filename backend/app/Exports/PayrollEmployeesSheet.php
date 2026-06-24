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
 * Per-employee payroll rows for a period. Used both standalone and as the
 * "Employees" sheet of the multi-sheet bulk workbook.
 *
 * The employee name is resolved from the `employees` table
 * (display_name → full_name_en) so unlinked / demo employees (no user)
 * still show their real name instead of falling back to the code.
 *
 * @phpstan-import-type SalarySlip from \App\Models\SalarySlip
 */
class PayrollEmployeesSheet implements FromArray, WithHeadings, WithTitle, ShouldAutoSize, WithEvents
{
    use StylesPayrollSheet;

    public function __construct(
        private readonly PayrollPeriod $period,
        private readonly Collection $slips,
    ) {
    }

    public function array(): array
    {
        $rows = [];

        $totalRegular = 0.0;
        $totalOvertime = 0.0;
        $totalRegularPay = 0.0;
        $totalOvertimePay = 0.0;
        $totalPay = 0.0;

        foreach ($this->slips as $slip) {
            $employee = $slip->employee;
            $name = $employee?->display_name
                ?? $employee?->full_name_en
                ?? $employee?->employee_code
                ?? $slip->employee_id;

            $regular = round($slip->regular_hours, 2);
            $overtime = round($slip->overtime_hours, 2);
            $regularPay = round($slip->regular_pay_piasters / 100, 2);
            $overtimePay = round($slip->overtime_pay_piasters / 100, 2);
            $total = round($slip->total_pay_piasters / 100, 2);

            $rows[] = [
                $employee?->employee_code ?? '',
                $name,
                $regular,
                $overtime,
                $regularPay,
                $overtimePay,
                $total,
                ucfirst($slip->status?->value ?? ''),
            ];

            $totalRegular += $regular;
            $totalOvertime += $overtime;
            $totalRegularPay += $regularPay;
            $totalOvertimePay += $overtimePay;
            $totalPay += $total;
        }

        $rows[] = [
            '',
            'Grand Total',
            round($totalRegular, 2),
            round($totalOvertime, 2),
            round($totalRegularPay, 2),
            round($totalOvertimePay, 2),
            round($totalPay, 2),
            '',
        ];

        return $rows;
    }

    public function headings(): array
    {
        return [
            'Employee Code',
            'Employee Name',
            'Regular Hours',
            'Overtime Hours',
            'Regular Pay (EGP)',
            'Overtime Pay (EGP)',
            'Total Pay (EGP)',
            'Status',
        ];
    }

    public function title(): string
    {
        return 'Employees';
    }
}
