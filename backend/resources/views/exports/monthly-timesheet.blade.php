{{--
  Phase 2 Task 02-06 — PDF version of the monthly time-sheet summary.
  Rendered by mpdf/mpdf from TimesheetController::exportPdf. mPDF is used
  instead of DomPDF because client / project / employee names may be Arabic
  and mPDF supports RTL + Arabic shaping natively.

  $year, $month       — header
  $rowsByProject      — Collection<projectId, Collection<entryRow>>
  $employees          — array<string> — column order for the per-employee section
  $totalHours         — float — grand total
  $totalOvertime      — float
--}}
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Time Sheet Summary {{ sprintf('%04d-%02d', $year, $month) }}</title>
    <style>
        @page { size: A4 landscape; margin: 1.5cm 1cm; }
        * { box-sizing: border-box; }
        body {
            font-family: 'DejaVu Sans', Arial, sans-serif;
            font-size: 9px;
            color: #1f2937;
        }
        h1 {
            font-size: 16px;
            margin: 0 0 4px 0;
            color: #090C11;
        }
        .subtitle {
            font-size: 10px;
            color: #6b7280;
            margin-bottom: 12px;
        }
        table {
            width: 100%;
            border-collapse: collapse;
        }
        th, td {
            border: 1px solid #d1d5db;
            padding: 4px 6px;
            text-align: left;
            vertical-align: top;
        }
        thead th {
            background-color: #090C11;
            color: #fff;
            font-weight: 600;
            text-align: center;
        }
        td.num, th.num {
            text-align: right;
            font-variant-numeric: tabular-nums;
        }
        tr.total td {
            background-color: #f3f4f6;
            font-weight: 700;
            border-top: 2px solid #090C11;
        }
        .footer {
            margin-top: 16px;
            font-size: 8px;
            color: #9ca3af;
            text-align: center;
        }
        .empty {
            text-align: center;
            color: #9ca3af;
            padding: 24px;
            font-style: italic;
        }
    </style>
</head>
<body>
    <h1>Time Sheet Summary</h1>
    <p class="subtitle">
        {{ \Carbon\Carbon::create($year, $month, 1)->format('F Y') }}
        — {{ config('brand.company') }} — generated {{ now()->format('d M Y, H:i') }}
    </p>

    @if ($rowsByProject->isEmpty())
        <p class="empty">No approved timesheets found for this month.</p>
    @else
        <table>
            <thead>
                <tr>
                    <th>Client</th>
                    <th>Service</th>
                    <th>Project Name</th>
                    <th>Code</th>
                    <th class="num">Hours</th>
                    <th class="num">OT</th>
                    <th class="num">Eng.</th>
                    @foreach ($employees as $employee)
                        <th class="num">{{ $employee }}</th>
                    @endforeach
                </tr>
            </thead>
            <tbody>
                @foreach ($rowsByProject as $projectId => $projectRows)
                    @php
                        $first = $projectRows->first();
                        $projectHours = $projectRows->sum('total_hours');
                        $projectOt = $projectRows->sum('total_overtime');
                    @endphp
                    <tr>
                        <td>{{ $first['client_name'] ?? '—' }}</td>
                        <td>{{ $first['service_name'] ?? '—' }}</td>
                        <td>{{ $first['project_name'] ?? '—' }}</td>
                        <td>{{ $first['project_code'] ?? '—' }}</td>
                        <td class="num">{{ number_format($projectHours, 1) }}</td>
                        <td class="num">{{ number_format($projectOt, 1) }}</td>
                        <td class="num">{{ $projectRows->count() }}</td>
                        @foreach ($employees as $employee)
                            @php
                                $employeeRow = $projectRows->firstWhere('employee_name', $employee);
                                $hours = $employeeRow ? (float) $employeeRow['total_hours'] : 0;
                            @endphp
                            <td class="num">{{ $hours > 0 ? number_format($hours, 1) : '' }}</td>
                        @endforeach
                    </tr>
                @endforeach

                <tr class="total">
                    <td colspan="4">Grand Total</td>
                    <td class="num">{{ number_format($totalHours, 1) }}</td>
                    <td class="num">{{ number_format($totalOvertime, 1) }}</td>
                    <td class="num"></td>
                    @foreach ($employees as $employee)
                        @php
                            $employeeTotal = collect($rowsByProject)
                                ->flatten(1)
                                ->where('employee_name', $employee)
                                ->sum('total_hours');
                        @endphp
                        <td class="num">{{ $employeeTotal > 0 ? number_format($employeeTotal, 1) : '' }}</td>
                    @endforeach
                </tr>
            </tbody>
        </table>
    @endif

    <p class="footer">
        {{ config('app.name') }} — confidential. Generated from approved timesheets only.
    </p>
</body>
</html>
