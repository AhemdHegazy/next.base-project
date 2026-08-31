<?php

namespace App\Console\Commands;

use App\Models\Timesheet;
use App\Services\TimesheetDailyOvertime;
use App\Services\TimesheetService;
use App\Services\WorkRuleService;
use Illuminate\Console\Command;

/**
 * Recompute daily/weekend overtime on stored timesheet entries.
 *
 * Sheets saved while overtime was deferred to payroll stored every cell
 * on `hours` with `overtime_hours = 0`. This reapplies the work-rules
 * split without requiring a grid re-save.
 */
class RecomputeTimesheetOvertime extends Command
{
    protected $signature = 'timesheets:recompute-overtime
                            {--dry-run : Report how many sheets would change without writing}';

    protected $description = 'Recompute daily/weekend overtime on all timesheet entries';

    public function handle(
        TimesheetService $timesheets,
        TimesheetDailyOvertime $classifier,
        WorkRuleService $workRules,
    ): int {
        $dryRun = (bool) $this->option('dry-run');
        $rule = $workRules->current();
        $hoursPerDay = (float) $rule->standard_hours_per_day;
        $weekendDays = $classifier->weekendDays($rule);
        $updated = 0;
        $scanned = 0;

        Timesheet::query()
            ->orderBy('id')
            ->chunkById(50, function ($chunk) use (
                $timesheets,
                $classifier,
                $hoursPerDay,
                $weekendDays,
                $dryRun,
                &$updated,
                &$scanned,
            ): void {
                foreach ($chunk as $timesheet) {
                    $scanned++;
                    $timesheet->load(['entries' => fn ($q) => $q->orderBy('work_date')->orderBy('id')]);

                    $rows = $timesheet->entries->map(fn ($entry): array => [
                        'work_date' => $entry->work_date->toDateString(),
                        'hours' => (float) $entry->hours,
                        'overtime_hours' => (float) $entry->overtime_hours,
                    ])->all();

                    $splits = $classifier->splitRows($rows, $hoursPerDay, $weekendDays);
                    $newHours = round(array_sum(array_column($splits, 'hours')), 2);
                    $newOt = round(array_sum(array_column($splits, 'overtime_hours')), 2);

                    $changed = abs($newHours - (float) $timesheet->total_hours) > 0.001
                        || abs($newOt - (float) $timesheet->total_overtime) > 0.001;

                    if (! $changed) {
                        foreach ($timesheet->entries as $index => $entry) {
                            if (
                                abs((float) $entry->hours - $splits[$index]['hours']) > 0.001
                                || abs((float) $entry->overtime_hours - $splits[$index]['overtime_hours']) > 0.001
                            ) {
                                $changed = true;
                                break;
                            }
                        }
                    }

                    if (! $changed) {
                        continue;
                    }

                    $updated++;
                    if (! $dryRun) {
                        $timesheets->recomputeStoredSplit($timesheet);
                    }
                }
            });

        if ($dryRun) {
            $this->info("Scanned {$scanned} timesheet(s); {$updated} would change. Re-run without --dry-run to write.");
        } else {
            $this->info("Recomputed overtime on {$scanned} timesheet(s); {$updated} changed.");
        }

        return self::SUCCESS;
    }
}
