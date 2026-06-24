<?php

namespace App\Exports;

use App\Models\SalarySlip;
use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithEvents;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithTitle;
use Maatwebsite\Excel\Events\AfterSheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Fill;

class PayrollSlipExport implements FromArray, WithHeadings, WithTitle, ShouldAutoSize, WithEvents
{
    public function __construct(private readonly SalarySlip $slip)
    {
    }

    public function array(): array
    {
        $rows = [];

        foreach ($this->slip->lines as $line) {
            $rows[] = [
                $line->project_name ?? '— Non-Billable —',
                $line->project_code ?? '',
                $line->client_name ?? '',
                round($line->regular_hours, 2),
                round($line->overtime_hours, 2),
                round($line->regular_hours + $line->overtime_hours, 2),
                round($line->regular_pay_piasters / 100, 2),
                round($line->overtime_pay_piasters / 100, 2),
                round($line->total_pay_piasters / 100, 2),
            ];
        }

        // Grand total row.
        $rows[] = [
            'Grand Total',
            '',
            '',
            round($this->slip->regular_hours, 2),
            round($this->slip->overtime_hours, 2),
            round($this->slip->regular_hours + $this->slip->overtime_hours, 2),
            round($this->slip->regular_pay_piasters / 100, 2),
            round($this->slip->overtime_pay_piasters / 100, 2),
            round($this->slip->total_pay_piasters / 100, 2),
        ];

        return $rows;
    }

    public function headings(): array
    {
        return [
            'Project Name',
            'Project Code',
            'Client',
            'Regular Hours',
            'Overtime Hours',
            'Total Hours',
            'Regular Pay (EGP)',
            'Overtime Pay (EGP)',
            'Total Pay (EGP)',
        ];
    }

    public function title(): string
    {
        $employee = $this->slip->employee;
        $name = $employee?->display_name
            ?? $employee?->full_name_en
            ?? $employee?->employee_code
            ?? $this->slip->employee_id;

        return substr("Slip - {$name}", 0, 31);
    }

    public function registerEvents(): array
    {
        return [
            AfterSheet::class => function (AfterSheet $event): void {
                $sheet = $event->sheet->getDelegate();
                $highestColumn = $sheet->getHighestColumn();
                $highestRow = $sheet->getHighestRow();

                $sheet->getStyle("A1:{$highestColumn}1")->applyFromArray([
                    'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
                    'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => '1E3A5F']],
                    'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER],
                ]);

                if ($highestRow > 1) {
                    $sheet->getStyle("A{$highestRow}:{$highestColumn}{$highestRow}")->applyFromArray([
                        'font' => ['bold' => true],
                        'borders' => ['top' => ['borderStyle' => Border::BORDER_MEDIUM]],
                    ]);
                }

                $sheet->getStyle("A1:{$highestColumn}{$highestRow}")
                    ->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);

                $sheet->setShowGridlines(false);
            },
        ];
    }
}
