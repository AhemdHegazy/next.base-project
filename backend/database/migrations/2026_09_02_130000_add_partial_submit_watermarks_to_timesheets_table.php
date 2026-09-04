<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Partial submit: two date watermarks on the weekly timesheet.
 *
 * A timesheet row IS one week (Sunday–Saturday) and `status` used to
 * cover the whole of it, so submitting on Wednesday locked Thursday
 * through Saturday too — and a week straddling a month boundary could
 * never have just its first month's days approved.
 *
 *   submitted_through → last work_date covered by the current submission
 *   approved_through  → last work_date that has been approved (frozen)
 *
 * Invariant: approved_through <= submitted_through <= week_end_date.
 * The locked range is always a PREFIX of the week, so a single date says
 * everything; entries need no lock column of their own.
 *
 * The backfill is what makes a rolling deploy safe: every sheet an old
 * client already treats as read-only gets a full-week watermark, so its
 * whole-week saves can never target a day the new rules would reopen.
 * Deploy the backend before the frontend.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('timesheets', function (Blueprint $table): void {
            $table->date('submitted_through')->nullable()->after('status');
            $table->date('approved_through')->nullable()->after('submitted_through');

            // Every downstream "approved hours" predicate drives from
            // timesheet_entries.work_date and reaches this table by PK,
            // so the single-column index is the one that gets used.
            $table->index('approved_through', 'timesheets_approved_through_index');
        });

        if (! Schema::hasTable('timesheets')) {
            return;
        }

        // Widest first. A submitted sheet is pending through its whole
        // week; an approved one is also approved through its whole week.
        // `rejected` gets neither — it was fully editable before and
        // stays fully editable, which is exactly what null watermarks mean.
        DB::table('timesheets')
            ->whereIn('status', ['submitted', 'approved'])
            ->update(['submitted_through' => DB::raw('week_end_date')]);

        DB::table('timesheets')
            ->where('status', 'approved')
            ->update(['approved_through' => DB::raw('week_end_date')]);
    }

    public function down(): void
    {
        Schema::table('timesheets', function (Blueprint $table): void {
            $table->dropIndex('timesheets_approved_through_index');
        });

        Schema::table('timesheets', function (Blueprint $table): void {
            $table->dropColumn(['submitted_through', 'approved_through']);
        });
    }
};
