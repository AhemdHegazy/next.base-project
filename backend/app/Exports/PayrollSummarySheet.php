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
 * Workbook cover sheet — period meta plus headline totals. Two-column
 * Metric/Value layout, no grand-total row.
 */
class PayrollSummarySheet implements FromArray, WithHeadings, WithTitle, ShouldAutoSize, WithEvents
{
    use StylesPayrollSheet;

    public function __construct(
        private readonly PayrollPeriod $period,
        private readonly Collection $slips,
    ) {
    }

    public function array(): array
    {
        $totalPay = $this->slips->sum('total_pay_piasters');
        $regularPay = $this->slips->sum('regular_pay_piasters');
        $overtimePay = $this->slips->sum('overtime_pay_piasters');
        $regularHours = $this->slips->sum('regular_hours');
        $overtimeHours = $this->slips->sum('overtime_hours');

        return [
            ['Period Start', $this->period->period_start->format('Y-m-d')],
            ['Period End', $this->period->period_end->format('Y-m-d')],
            ['Pay Day', (string) $this->period->payday],
            ['Status', ucfirst($this->period->status?->value ?? '')],
            ['Employees', (string) $this->slips->count()],
            ['Total Regular Hours', round((float) $regularHours, 2)],
            ['Total Overtime Hours', round((float) $overtimeHours, 2)],
            ['Total Regular Pay (EGP)', round((int) $regularPay / 100, 2)],
            ['Total Overtime Pay (EGP)', round((int) $overtimePay / 100, 2)],
            ['Total Pay (EGP)', round((int) $totalPay / 100, 2)],
        ];
    }

    public function headings(): array
    {
        return ['Metric', 'Value'];
    }

    public function title(): string
    {
        return 'Summary';
    }

    protected function hasGrandTotalRow(): bool
    {
        return false;
    }
}
