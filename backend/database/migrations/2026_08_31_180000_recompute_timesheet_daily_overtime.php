<?php

use App\Models\Timesheet;
use App\Services\TimesheetService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Backfill daily/weekend overtime on timesheets saved while cell totals
 * were stored entirely on `hours` (overtime deferred to payroll).
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! class_exists(TimesheetService::class) || ! class_exists(Timesheet::class)) {
            return;
        }

        if (! Schema::hasTable('timesheets') || ! Schema::hasTable('timesheet_entries')) {
            return;
        }

        /** @var TimesheetService $timesheets */
        $timesheets = app(TimesheetService::class);

        Timesheet::query()
            ->orderBy('id')
            ->chunkById(50, function ($chunk) use ($timesheets): void {
                foreach ($chunk as $timesheet) {
                    $timesheets->recomputeStoredSplit($timesheet);
                }
            });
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
