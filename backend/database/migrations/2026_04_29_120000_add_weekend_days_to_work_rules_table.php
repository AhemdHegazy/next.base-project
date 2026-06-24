<?php

use App\Enums\TimesheetStatus;
use Carbon\Carbon;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Adds `weekend_days` to `work_rules` so admins can declare which days of
 * the week are weekend. Hours logged on a weekend day count entirely as
 * overtime; on a weekday, anything above `standard_hours_per_day` spills
 * into overtime. The split is computed by TimesheetService on save —
 * `weekend_days` is the only setting that drives it from the admin side.
 *
 * Stored as JSON of integers 0..6 (Carbon dayOfWeek: 0=Sunday … 6=Saturday).
 * Kept nullable so the model can fall back to [5, 6] if it's ever missing —
 * MySQL JSON column defaults are awkward in Laravel migrations.
 *
 * The same migration backfills already-stored draft/rejected timesheet
 * entries to the new split rule. Submitted/approved entries are locked
 * and stay as-is to preserve approval history.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('work_rules', function (Blueprint $table): void {
            $table->json('weekend_days')->nullable()->after('overtime_multiplier');
        });

        // Set the Egyptian default on every existing row.
        DB::table('work_rules')->update([
            'weekend_days' => json_encode([5, 6]),
        ]);

        $this->backfillDraftAndRejectedEntries();
    }

    public function down(): void
    {
        Schema::table('work_rules', function (Blueprint $table): void {
            $table->dropColumn('weekend_days');
        });
    }

    /**
     * Recompute regular vs overtime hours for every entry whose parent
     * timesheet is still editable (draft or rejected). Uses the same
     * split logic the service will apply going forward.
     */
    private function backfillDraftAndRejectedEntries(): void
    {
        $rule = DB::table('work_rules')->first();
        if (! $rule) {
            return;
        }

        $standard = (float) $rule->standard_hours_per_day;
        $weekendDays = json_decode($rule->weekend_days ?? '[5, 6]', true) ?: [5, 6];

        DB::transaction(function () use ($standard, $weekendDays): void {
            $editable = [TimesheetStatus::Draft->value, TimesheetStatus::Rejected->value];

            $timesheetIds = DB::table('timesheets')
                ->whereIn('status', $editable)
                ->pluck('id');

            foreach ($timesheetIds as $timesheetId) {
                $entries = DB::table('timesheet_entries')
                    ->where('timesheet_id', $timesheetId)
                    ->get();

                $totalHours = 0.0;
                $totalOvertime = 0.0;

                foreach ($entries as $entry) {
                    $combined = (float) $entry->hours + (float) $entry->overtime_hours;
                    $isWeekend = in_array(
                        (int) Carbon::parse($entry->work_date)->dayOfWeek,
                        $weekendDays,
                        true,
                    );

                    if ($isWeekend) {
                        $regular = 0.0;
                        $overtime = $combined;
                    } else {
                        $regular = min($combined, $standard);
                        $overtime = max(0.0, $combined - $regular);
                    }

                    DB::table('timesheet_entries')
                        ->where('id', $entry->id)
                        ->update([
                            'hours' => round($regular, 2),
                            'overtime_hours' => round($overtime, 2),
                        ]);

                    $totalHours += $regular;
                    $totalOvertime += $overtime;
                }

                DB::table('timesheets')
                    ->where('id', $timesheetId)
                    ->update([
                        'total_hours' => round($totalHours, 2),
                        'total_overtime' => round($totalOvertime, 2),
                    ]);
            }
        });
    }
};
