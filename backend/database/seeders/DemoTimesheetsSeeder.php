<?php

namespace Database\Seeders;

use App\Models\Employee;
use App\Models\Project;
use App\Models\Task;
use App\Models\Timesheet;
use App\Models\TimesheetEntry;
use App\Models\TimesheetEntryTaskAllocation;
use App\Models\User;
use App\Services\TimesheetService;
use App\Services\TimesheetWeekSegment;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;

/**
 * ~4 months of weekly timesheets, created THROUGH TimesheetService so the
 * regular/overtime split and the denormalised totals are computed exactly
 * as production does (commitment-based OT, plus every hour on a working-day
 * public holiday). We never hand-set totals.
 *
 * Day offsets within a Sun→Sat week: 0=Sun .. 6=Sat. Weekend days are
 * regular until the month commitment is filled; they are not OT by type.
 *
 * A plan describes one WEEK, but a timesheet row is a week clipped to a
 * calendar month, so a plan landing on a month end seeds two sheets — the days
 * are grouped by the segment that owns them.
 *
 * The approved hours here are what make the breach projects actually breach
 * (ProjectMetricsService counts APPROVED timesheets only). The arithmetic
 * for each breach lives in DemoProjectsSeeder; the matching logged hours are
 * produced below and cross-checked in DemoSeedDataTest.
 *
 * Idempotent: a (employee, week) timesheet that already has entries is
 * skipped, so re-running never throws on an already-approved (locked) sheet.
 */
class DemoTimesheetsSeeder extends Seeder
{
    public function run(): void
    {
        /** @var TimesheetService $service */
        $service = app(TimesheetService::class);
        $approver = User::where('email', 'admin@regd.local')->first();

        // Anchor weeks to the Sunday of the current (seed-reference) week.
        $baseSunday = Carbon::parse('2026-06-14')->startOfWeek(Carbon::SUNDAY);

        foreach ($this->plans() as $plan) {
            $this->processPlan($service, $approver, $baseSunday, $plan);
        }

        $this->allocateTaskHours();
    }

    /**
     * Each plan produces exactly one weekly timesheet.
     *
     * @return array<int, array{emp:string,project:?string,nb:?string,week:int,days:array<int,float>,status:string}>
     */
    private function plans(): array
    {
        return [
            // BREACH 1 (DEMO-OH1): DEMO-E02 logs 56h approved regular > 40h est.
            ['emp' => 'DEMO-E02', 'project' => 'DEMO-OH1', 'nb' => null, 'week' => 13,
                'days' => [0 => 8, 1 => 8, 2 => 8, 3 => 8, 4 => 8], 'status' => 'approved'], // 40h
            ['emp' => 'DEMO-E02', 'project' => 'DEMO-OH1', 'nb' => null, 'week' => 12,
                'days' => [0 => 8, 1 => 8], 'status' => 'approved'], // +16h = 56h total

            // BREACH 2 (DEMO-EP1): DEMO-E03 logs 80h on working-day public
            // holidays (always overtime; weekends no longer are). 16h × 5
            // days = 80h, still under the 100h hours estimate.
            // Full-timer: holiday hours fill the month base AND earn the
            // 1.5× premium, so cost exceeds est_price 1_500_000.
            // Dates (2026, week = Sundays before 2026-06-14):
            //   Jan 25 / Mar 22 / Apr 13 / May 27 / May 28.
            ['emp' => 'DEMO-E03', 'project' => 'DEMO-EP1', 'nb' => null, 'week' => 20,
                'days' => [0 => 16], 'status' => 'approved'], // Sun 25 Jan
            ['emp' => 'DEMO-E03', 'project' => 'DEMO-EP1', 'nb' => null, 'week' => 12,
                'days' => [0 => 16], 'status' => 'approved'], // Sun 22 Mar (Eid)
            ['emp' => 'DEMO-E03', 'project' => 'DEMO-EP1', 'nb' => null, 'week' => 9,
                'days' => [1 => 16], 'status' => 'approved'], // Mon 13 Apr (Sham)
            ['emp' => 'DEMO-E03', 'project' => 'DEMO-EP1', 'nb' => null, 'week' => 3,
                'days' => [3 => 16, 4 => 16], 'status' => 'approved'], // Wed–Thu 27–28 May (Adha)

            // NEAR MARGIN (DEMO-NR1): DEMO-E04 logs 85h approved regular.
            // cost = 85 × 12_000 = 1_020_000 = 85% of 1_200_000 margin.
            ['emp' => 'DEMO-E04', 'project' => 'DEMO-NR1', 'nb' => null, 'week' => 10,
                'days' => [0 => 8, 1 => 8, 2 => 8, 3 => 8, 4 => 8], 'status' => 'approved'], // 40h
            ['emp' => 'DEMO-E04', 'project' => 'DEMO-NR1', 'nb' => null, 'week' => 9,
                'days' => [0 => 8, 1 => 8, 2 => 8, 3 => 8, 4 => 8], 'status' => 'approved'], // 40h
            ['emp' => 'DEMO-E04', 'project' => 'DEMO-NR1', 'nb' => null, 'week' => 8,
                'days' => [0 => 5], 'status' => 'approved'], // +5h = 85h total

            // HEALTHY (DEMO-HL1): E05 30h + E06 20h approved (well under).
            ['emp' => 'DEMO-E05', 'project' => 'DEMO-HL1', 'nb' => null, 'week' => 16,
                'days' => [0 => 6, 1 => 6, 2 => 6, 3 => 6, 4 => 6], 'status' => 'approved'], // 30h
            ['emp' => 'DEMO-E06', 'project' => 'DEMO-HL1', 'nb' => null, 'week' => 15,
                'days' => [0 => 5, 1 => 5, 2 => 5, 3 => 5], 'status' => 'approved'], // 20h

            // COMPLETED (DEMO-CP1): historical approved hours for reports.
            ['emp' => 'DEMO-E06', 'project' => 'DEMO-CP1', 'nb' => null, 'week' => 14,
                'days' => [0 => 8, 1 => 8, 2 => 8], 'status' => 'approved'], // 24h
            ['emp' => 'DEMO-E10', 'project' => 'DEMO-CP1', 'nb' => null, 'week' => 14,
                'days' => [0 => 8, 1 => 8], 'status' => 'approved'], // 16h

            // OVER CONTRACT (DEMO-OC1): tiny approved activity + a non-billable day.
            ['emp' => 'DEMO-E09', 'project' => 'DEMO-OC1', 'nb' => null, 'week' => 6,
                'days' => [0 => 8], 'status' => 'approved'],
            ['emp' => 'DEMO-E09', 'project' => null, 'nb' => 'vacation', 'week' => 6,
                'days' => [1 => 8], 'status' => 'approved'],

            // MIXED STATES (recent weeks) to exercise draft / submitted / rejected.
            ['emp' => 'DEMO-E07', 'project' => null, 'nb' => 'general_office', 'week' => 1,
                'days' => [0 => 8, 1 => 8], 'status' => 'draft'],
            ['emp' => 'DEMO-E05', 'project' => 'DEMO-HL1', 'nb' => null, 'week' => 2,
                'days' => [0 => 8], 'status' => 'submitted'],
            ['emp' => 'DEMO-E04', 'project' => 'DEMO-NR1', 'nb' => null, 'week' => 1,
                'days' => [0 => 8, 1 => 8], 'status' => 'rejected'],
        ];
    }

    /**
     * @param  array{emp:string,project:?string,nb:?string,week:int,days:array<int,float>,status:string}  $plan
     */
    private function processPlan(TimesheetService $service, ?User $approver, Carbon $baseSunday, array $plan): void
    {
        $employee = Employee::where('employee_code', $plan['emp'])->first();
        if ($employee === null) {
            return;
        }

        $weekStart = $baseSunday->copy()->subWeeks($plan['week']);

        $projectId = $plan['project'] !== null
            ? Project::where('code', $plan['project'])->value('id')
            : null;

        // A sheet is a week clipped to a calendar month, so a plan whose week
        // straddles a month end produces TWO sheets. Group the day offsets by
        // the segment that owns them and seed each sheet with its own days —
        // sending all seven to one sheet would fail validation on the days
        // that fall outside it.
        $rowsBySegment = [];
        foreach ($plan['days'] as $offset => $hours) {
            $day = $weekStart->copy()->addDays($offset);
            $segmentStart = TimesheetWeekSegment::containing($day)->startDate();

            $rowsBySegment[$segmentStart][] = [
                'project_id' => $projectId,
                'non_billable_category' => $projectId === null ? $plan['nb'] : null,
                'work_date' => $day->toDateString(),
                'hours' => (float) $hours,
            ];
        }

        foreach ($rowsBySegment as $segmentStart => $rows) {
            // Idempotency: skip a sheet that already carries entries (it may be
            // approved/locked, and bulkSaveEntries would throw on a locked sheet).
            $existing = Timesheet::where('employee_id', $employee->id)
                ->where('week_start_date', $segmentStart)
                ->first();
            if ($existing && $existing->entries()->exists()) {
                continue;
            }

            $timesheet = $service->createOrGetForWeek($employee, Carbon::parse($segmentStart));
            // actor = null → no task allocations ride along here (we seed those
            // separately, below), which also keeps RACI validation out of the way.
            $service->bulkSaveEntries($timesheet, $rows, null);

            match ($plan['status']) {
                'approved' => $approver !== null
                    ? $service->approve($service->submit($timesheet), $approver)
                    : null,
                'submitted' => $service->submit($timesheet),
                'rejected' => $approver !== null
                    ? $service->reject($service->submit($timesheet), $approver, 'Demo: please correct the Tuesday entry.')
                    : null,
                default => null, // draft — leave as-is
            };
        }
    }

    /**
     * Allocate a slice of the over-hours project's approved entries to its
     * tasks so task "logged hours" is non-zero. Direct insert (the service
     * path is gated behind RACI/actor scope); hours mirror the entry's
     * regular hours, never exceeding them.
     */
    private function allocateTaskHours(): void
    {
        $projectId = Project::where('code', 'DEMO-OH1')->value('id');
        $task = Task::where('project_id', $projectId)
            ->where('title', 'Steel connection detailing')
            ->first();

        if ($projectId === null || $task === null) {
            return;
        }

        $entries = TimesheetEntry::where('project_id', $projectId)
            ->where('hours', '>', 0)
            ->orderBy('work_date')
            ->limit(2)
            ->get();

        foreach ($entries as $entry) {
            TimesheetEntryTaskAllocation::firstOrCreate(
                ['timesheet_entry_id' => $entry->id, 'task_id' => $task->id],
                ['hours' => $entry->hours],
            );
        }
    }
}
