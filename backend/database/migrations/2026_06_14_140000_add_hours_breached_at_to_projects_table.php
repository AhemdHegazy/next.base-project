<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cycle Craft ERP — Hours-budget breach marker
 *
 * Adds a single nullable timestamp that records WHEN a project's total
 * logged hours (summed across all employees, from all non-rejected
 * timesheets) first crossed its resolved estimate
 * (`estimated_hours_admin ?? estimated_hours_manager`).
 *
 * It exists purely for once-per-breach notification de-duplication: the
 * timesheet bulk-save flow sets it on the under→over transition and
 * clears it if the project drops back at/under estimate, so repeated
 * saves while over budget don't re-spam the employee + project manager.
 *
 * Nullable with no backfill — every existing row predates the concept
 * and "null" correctly reads as "not currently in a notified breach".
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table): void {
            $table->timestamp('hours_breached_at')->nullable()->after('margin_price_piasters');
        });
    }

    public function down(): void
    {
        Schema::table('projects', function (Blueprint $table): void {
            $table->dropColumn('hours_breached_at');
        });
    }
};
