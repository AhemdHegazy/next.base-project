<?php

namespace App\Console\Commands;

use App\Models\Timesheet;
use App\Services\TimesheetService;
use Illuminate\Console\Command;

/**
 * Collapse any stored overtime split back into `hours`.
 *
 * Overtime is no longer a property of a stored row — it is classified at
 * read time against the employee's calendar-month commitment
 * (MonthlyCompensationService::classifyTimesheetHours). Sheets written
 * under the old daily/weekend split still carry it; this folds the two
 * columns back into the logged total without a grid re-save. The
 * collapse migration does the same thing, so this is only needed for a
 * database that drifted.
 */
class RecomputeTimesheetOvertime extends Command
{
    protected $signature = 'timesheets:recompute-overtime
                            {--dry-run : Report how many sheets would change without writing}';

    protected $description = 'Collapse stored timesheet overtime back into logged hours';

    public function handle(TimesheetService $timesheets): int
    {
        $dryRun = (bool) $this->option('dry-run');
        $updated = 0;
        $scanned = 0;

        Timesheet::query()
            ->orderBy('id')
            ->chunkById(50, function ($chunk) use ($timesheets, $dryRun, &$updated, &$scanned): void {
                foreach ($chunk as $timesheet) {
                    $scanned++;
                    $timesheet->load(['entries']);

                    $changed = abs((float) $timesheet->total_overtime) > 0.001
                        || $timesheet->entries->contains(
                            fn ($entry): bool => abs((float) $entry->overtime_hours) > 0.001,
                        );

                    if (! $changed) {
                        continue;
                    }

                    $updated++;
                    if (! $dryRun) {
                        $timesheets->collapseStoredSplit($timesheet);
                    }
                }
            });

        if ($dryRun) {
            $this->info("Scanned {$scanned} timesheet(s); {$updated} still carry a stored split. Re-run without --dry-run to collapse.");
        } else {
            $this->info("Scanned {$scanned} timesheet(s); collapsed {$updated}.");
        }

        return self::SUCCESS;
    }
}
