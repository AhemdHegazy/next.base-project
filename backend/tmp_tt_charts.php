<?php

use App\Enums\TimesheetStatus;
use Illuminate\Support\Facades\DB;

$from = '2026-08-01';
$to = '2026-08-31';
$approved = TimesheetStatus::Approved->value;

$base = fn () => DB::table('timesheet_entries as te')
    ->join('timesheets as t', 't.id', '=', 'te.timesheet_id')
    ->leftJoin('projects as p', 'p.id', '=', 'te.project_id')
    ->leftJoin('clients as c', 'c.id', '=', 'p.client_id')
    ->leftJoin('services as s', 's.id', '=', 'p.service_id')
    ->leftJoin('project_kinds as pk', 'pk.id', '=', 'p.project_kind_id')
    ->where('t.status', $approved)
    ->whereBetween('te.work_date', [$from, $to]);

$byClient = $base()->selectRaw("COALESCE(c.name_en,'Unassigned') as name, SUM(te.hours) as hours, SUM(te.overtime_hours) as ot")->groupBy('c.id', 'c.name_en')->orderByDesc('hours')->get();
$byProject = $base()->selectRaw("COALESCE(p.name,'Non-billable') as name, p.code, SUM(te.hours) as hours, SUM(te.overtime_hours) as ot")->groupBy('p.id', 'p.code', 'p.name')->orderByDesc('hours')->get();
$bySector = $base()->selectRaw("COALESCE(pk.name,'Unassigned') as name, SUM(te.hours) as hours")->groupBy('pk.id', 'pk.name')->orderByDesc('hours')->get();
$byService = $base()->selectRaw("COALESCE(s.name_en,'Unassigned') as name, SUM(te.hours) as hours")->groupBy('s.id', 's.name_en')->orderByDesc('hours')->get();
$byMonth = $base()->selectRaw("DATE_FORMAT(te.work_date,'%Y-%m') as month, SUM(te.hours) as regular, SUM(te.overtime_hours) as ot")->groupBy(DB::raw("DATE_FORMAT(te.work_date,'%Y-%m')"))->orderBy('month')->get();

$who = $base()->selectRaw('t.employee_id, te.project_id, p.name, te.hours, te.overtime_hours, te.work_date')->get();

echo json_encode([
    'by_client' => $byClient,
    'by_project' => $byProject,
    'by_sector' => $bySector,
    'by_service' => $byService,
    'by_month' => $byMonth,
    'entries' => $who,
    'sum_client' => $byClient->sum('hours'),
    'sum_project' => $byProject->sum('hours'),
    'sum_sector' => $bySector->sum('hours'),
    'sum_service' => $byService->sum('hours'),
], JSON_PRETTY_PRINT);
