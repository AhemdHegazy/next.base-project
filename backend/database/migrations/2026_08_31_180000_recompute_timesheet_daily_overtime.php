<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Backfilled daily/weekend overtime onto stored entries.
 *
 * Superseded: overtime is no longer a stored property of a row. It is
 * classified at read time against the employee's calendar-month
 * commitment (MonthlyCompensationService::classifyTimesheetHours), so
 * the daily split this migration wrote is undone by
 * 2026_09_02_120000_collapse_timesheet_overtime_split. `up()` is left
 * inert so a fresh migrate doesn't write a split only to erase it;
 * `down()` still collapses, which is what the next migration does too.
 */
return new class extends Migration
{
    public function up(): void
    {
        // Intentionally a no-op — see the class docblock.
    }

    public function down(): void
    {
        if (! Schema::hasTable('timesheet_entries')) {
            return;
        }

        DB::table('timesheet_entries')->orderBy('id')->chunkById(200, function ($entries): void {
            foreach ($entries as $entry) {
                $total = round((float) $entry->hours + (float) $entry->overtime_hours, 2);
                DB::table('timesheet_entries')->where('id', $entry->id)->update([
                    'hours' => $total,
                    'overtime_hours' => 0,
                ]);
            }
        });

        if (! Schema::hasTable('timesheets')) {
            return;
        }

        DB::table('timesheets')->orderBy('id')->chunkById(50, function ($sheets): void {
            foreach ($sheets as $sheet) {
                $hours = (float) DB::table('timesheet_entries')->where('timesheet_id', $sheet->id)->sum('hours');
                DB::table('timesheets')->where('id', $sheet->id)->update([
                    'total_hours' => round($hours, 2),
                    'total_overtime' => 0,
                ]);
            }
        });
    }
};
