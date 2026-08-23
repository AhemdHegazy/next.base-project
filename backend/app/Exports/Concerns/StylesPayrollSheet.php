<?php

namespace App\Exports\Concerns;

use Maatwebsite\Excel\Events\AfterSheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Fill;

/**
 * Shared sheet styling for every payroll export sheet — Rigid-blue header
 * row, bold bordered grand-total row, thin grid, gridlines off. Used by
 * the standalone exports and by every sheet of the multi-sheet workbook
 * so all payroll spreadsheets look identical.
 */
trait StylesPayrollSheet
{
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
                    'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER],
                ]);

                if ($highestRow > 1 && $this->hasGrandTotalRow()) {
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

    /**
     * Sheets that end with a grand-total row return true so the styling
     * emboldens it. The summary sheet overrides this to false.
     */
    protected function hasGrandTotalRow(): bool
    {
        return true;
    }
}
