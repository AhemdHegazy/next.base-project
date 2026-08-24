<?php

use App\Enums\TimesheetStatus;
use Illuminate\Support\Facades\DB;

$approved = TimesheetStatus::Approved->value;

function slice(string $from, string $to, string $approved): array
{
    $q = fn () => DB::table('timesheet_entries as te')
        ->join('timesheets as t', 't.id', '=', 'te.timesheet_id')
        ->leftJoin('projects as p', 'p.id', '=', 'te.project_id')
        ->leftJoin('clients as c', 'c.id', '=', 'p.client_id')
        ->leftJoin('services as s', 's.id', '=', 'p.service_id')
        ->leftJoin('project_kinds as pk', 'pk.id', '=', 'p.project_kind_id')
        ->where('t.status', $approved)
        ->whereBetween('te.work_date', [$from, $to]);

    $kpis = $q()->selectRaw('SUM(te.hours) regular, SUM(te.overtime_hours) ot, SUM(CASE WHEN te.is_billable=1 THEN te.hours ELSE 0 END) billable, COUNT(DISTINCT te.project_id) projects, COUNT(DISTINCT t.employee_id) employees')->first();

    $allStatuses = DB::table('timesheet_entries as te')
        ->join('timesheets as t', 't.id', '=', 'te.timesheet_id')
        ->whereBetween('te.work_date', [$from, $to])
        ->selectRaw('t.status, COUNT(DISTINCT t.id) sheets, COUNT(DISTINCT t.employee_id) employees, COUNT(DISTINCT te.project_id) projects, SUM(te.hours) regular, SUM(te.overtime_hours) ot')
        ->groupBy('t.status')
        ->get();

    $byClient = $q()->selectRaw("COALESCE(c.name_en,'Unassigned') name, SUM(te.hours) hours, SUM(te.overtime_hours) ot")->groupBy('c.id', 'c.name_en')->orderByDesc('hours')->get();
    $byProject = $q()->selectRaw("COALESCE(p.name,'Non-billable') name, p.code, SUM(te.hours) hours, SUM(te.overtime_hours) ot")->groupBy('p.id', 'p.code', 'p.name')->orderByDesc(DB::raw('SUM(te.hours)+SUM(te.overtime_hours)'))->get();
    $bySector = $q()->selectRaw("COALESCE(pk.name,'Unassigned') name, SUM(te.hours) hours")->groupBy('pk.id', 'pk.name')->orderByDesc('hours')->get();
    $byService = $q()->selectRaw("COALESCE(s.name_en,'Unassigned') name, SUM(te.hours) hours")->groupBy('s.id', 's.name_en')->orderByDesc('hours')->get();
    $byMonth = $q()->selectRaw("DATE_FORMAT(te.work_date,'%Y-%m') month, SUM(te.hours) regular, SUM(te.overtime_hours) ot")->groupBy(DB::raw("DATE_FORMAT(te.work_date,'%Y-%m')"))->orderBy('month')->get();

    return [
        'range' => [$from, $to],
        'approved_kpis' => $kpis,
        'all_statuses' => $allStatuses,
        'by_client' => $byClient,
        'by_project' => $byProject,
        'by_sector' => $bySector,
        'by_service' => $byService,
        'by_month' => $byMonth,
        'client_sum' => $byClient->sum('hours'),
        'project_sum' => $byProject->sum('hours'),
        'sector_sum' => $bySector->sum('hours'),
        'service_sum' => $byService->sum('hours'),
        'month_reg' => $byMonth->sum('regular'),
        'month_ot' => $byMonth->sum('ot'),
    ];
}

echo json_encode([
    'aug' => slice('2026-08-01', '2026-08-31', $approved),
    'year' => slice('2026-01-01', '2026-12-31', $approved),
    'wide' => slice('2025-11-01', '2026-12-31', $approved),
], JSON_PRETTY_PRINT);
