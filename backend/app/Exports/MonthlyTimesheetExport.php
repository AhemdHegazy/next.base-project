<?php

namespace App\Exports;

use App\Services\TimesheetService;
use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithEvents;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithTitle;
use Maatwebsite\Excel\Events\AfterSheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Fill;

/**
 * Phase 2 Task 02-06 — Monthly time-sheet summary export.
 *
 * Mirrors the layout of the customer's existing
 * `25-08 Time Sheets Summary.xlsx` "Time Sheet Summary" tab:
 *
 *   Year | Month | Client | Service | Project Name | Project Code |
 *   Total Hours | Engineers | Overtime | <one column per employee...>
 *
 * The pivot is built in PHP from the flat rows produced by
 * `TimesheetService::monthlySummary()`. We compute the employee list
 * once so the headings and the row data agree on column order.
 *
 * Implements the minimum set of Maatwebsite\Excel concerns needed to
 * produce a clean, readable file: data, headings, sheet title, auto-
 * sized columns, and a header-row formatting event.
 */
class MonthlyTimesheetExport implements FromArray, WithHeadings, WithTitle, ShouldAutoSize, WithEvents
{
    /** @var array<int, string>|null Cached list of employee names. */
    private ?array $employees = null;

    /** @var \Illuminate\Support\Collection<int, array<string, mixed>>|null Cached flat rows. */
    private $rows = null;

    /**
     * @param  array<int, string>|null  $employeeIds  Restricts the export to these employees (manager view); null means all employees (admin view).
     * @param  array<int, string>|null  $projectIds   Restricts rows to these projects (manager view); null means every project.
     */
    public function __construct(
        private readonly int $year,
        private readonly int $month,
        private readonly TimesheetService $timesheets,
        private readonly ?array $employeeIds = null,
        private readonly ?array $projectIds = null,
    ) {
    }

    public function array(): array
    {
        $rows = $this->getRows();
        $employees = $this->getEmployees();

        // Group flat rows by project so each output row is "one project,
        // hours per employee".
        $byProject = $rows->groupBy('project_id');

        $output = [];
        foreach ($byProject as $projectId => $projectRows) {
            $first = $projectRows->first();
            $totalHours = (float) $projectRows->sum('total_hours');
            $totalOvertime = (float) $projectRows->sum('total_overtime');

            $row = [
                $this->year,
                $this->month,
                $first['client_name'] ?? '—',
                $first['service_name'] ?? '—',
                $first['project_name'] ?? '—',
                $first['project_code'] ?? '—',
                round($totalHours, 2),
                $projectRows->count(), // distinct engineers on this project
                round($totalOvertime, 2),
            ];

            // One hours cell per employee in deterministic order.
            foreach ($employees as $employeeName) {
                $employeeRow = $projectRows->firstWhere('employee_name', $employeeName);
                $row[] = $employeeRow ? round((float) $employeeRow['total_hours'], 2) : 0;
            }

            $output[] = $row;
        }

        // Grand-total row at the bottom — matches the customer's existing format.
        if (! empty($output)) {
            $totalRow = ['', '', '', '', '', 'Grand Total', 0, 0, 0];
            $output[] = $totalRow; // placeholder; we mutate it below

            $lastIndex = array_key_last($output);
            $output[$lastIndex][6] = round($rows->sum('total_hours'), 2);
            $output[$lastIndex][8] = round($rows->sum('total_overtime'), 2);

            // Per-employee totals
            foreach ($employees as $employeeName) {
                $output[$lastIndex][] = round(
                    (float) $rows->where('employee_name', $employeeName)->sum('total_hours'),
                    2,
                );
            }
        }

        return $output;
    }

    public function headings(): array
    {
        return array_merge(
            [
                'Year',
                'Month',
                'Client',
                'Service',
                'Project Name',
                'Project Code',
                'Total Hours',
                'Engineers',
                'Overtime',
            ],
            $this->getEmployees(),
        );
    }

    public function title(): string
    {
        return sprintf('Time Sheet Summary %04d-%02d', $this->year, $this->month);
    }

    /**
     * Style the header row + grand-total row so the export looks like
     * something the customer will actually print.
     */
    public function registerEvents(): array
    {
        return [
            AfterSheet::class => function (AfterSheet $event): void {
                $sheet = $event->sheet->getDelegate();
                $highestColumn = $sheet->getHighestColumn();
                $highestRow = $sheet->getHighestRow();

                // Header row — bold, blue background, white text, centered.
                $headerRange = "A1:{$highestColumn}1";
                $sheet->getStyle($headerRange)->applyFromArray([
                    'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
                    'fill' => [
                        'fillType' => Fill::FILL_SOLID,
                        'startColor' => ['rgb' => '1E3A5F'],
                    ],
                    'alignment' => [
                        'horizontal' => Alignment::HORIZONTAL_CENTER,
                        'vertical' => Alignment::VERTICAL_CENTER,
                    ],
                ]);

                // Grand-total row — bold with a top border.
                if ($highestRow > 1) {
                    $totalRange = "A{$highestRow}:{$highestColumn}{$highestRow}";
                    $sheet->getStyle($totalRange)->applyFromArray([
                        'font' => ['bold' => true],
                        'borders' => [
                            'top' => ['borderStyle' => Border::BORDER_MEDIUM],
                        ],
                    ]);
                }

                // Whole-sheet thin borders for readability.
                $sheet->getStyle("A1:{$highestColumn}{$highestRow}")
                    ->getBorders()
                    ->getAllBorders()
                    ->setBorderStyle(Border::BORDER_THIN);

                $sheet->setShowGridlines(false);
            },
        ];
    }

    /** @return \Illuminate\Support\Collection<int, array<string, mixed>> */
    private function getRows()
    {
        return $this->rows ??= $this->timesheets->monthlySummary($this->year, $this->month, $this->employeeIds, $this->projectIds);
    }

    /** @return array<int, string> */
    private function getEmployees(): array
    {
        if ($this->employees !== null) {
            return $this->employees;
        }

        return $this->employees = $this->getRows()
            ->pluck('employee_name')
            ->unique()
            ->sort()
            ->values()
            ->all();
    }
}
