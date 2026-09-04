<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Fold the stored daily/weekend overtime split back into `hours`.
 *
 * Regular vs overtime is not a property of a logged row — it depends on
 * how much of that employee's calendar-month commitment (working days x
 * hours-per-day, less approved paid leave) is already filled. It is now
 * classified at read time by
 * MonthlyCompensationService::classifyTimesheetHours(), so the stored
 * columns keep the plain logged total and a zero overtime.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('timesheet_entries') || ! Schema::hasTable('timesheets')) {
            return;
        }

        DB::table('timesheet_entries')
            ->where('overtime_hours', '>', 0)
            ->orderBy('id')
            ->chunkById(500, function ($entries): void {
                foreach ($entries as $entry) {
                    DB::table('timesheet_entries')
                        ->where('id', $entry->id)
                        ->update([
                            'hours' => round((float) $entry->hours + (float) $entry->overtime_hours, 2),
                            'overtime_hours' => 0,
                        ]);
                }
            });

        DB::table('timesheets')->orderBy('id')->chunkById(200, function ($sheets): void {
            foreach ($sheets as $sheet) {
                $hours = (float) DB::table('timesheet_entries')
                    ->where('timesheet_id', $sheet->id)
                    ->sum('hours');

                DB::table('timesheets')
                    ->where('id', $sheet->id)
                    ->update([
                        'total_hours' => round($hours, 2),
                        'total_overtime' => 0,
                    ]);
            }
        });
    }

    /**
     * Nothing to restore — the pre-collapse split was derived, and the
     * cell totals it was derived from are preserved on `hours`.
     */
    public function down(): void
    {
    }
};
