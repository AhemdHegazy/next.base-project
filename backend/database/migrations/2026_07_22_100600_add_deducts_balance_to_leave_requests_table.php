<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Phase 4 — Leave Management (hardening).
 *
 * Snapshot of the leave type's `deduct_from_balance` at submission
 * time. Every balance movement (release on reject/cancel/edit, commit
 * on approve) consults THIS flag, not the live type config — so an
 * admin toggling a type's deduction setting can never strand a
 * pending reservation or deduct for a request that never reserved
 * (edge case: "historical requests must remain valid when leave type
 * settings change").
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('leave_requests', function (Blueprint $table) {
            $table->boolean('deducts_balance')->default(true)->after('days_by_year');
        });

        // Backfill from the current type config — correct for any rows
        // created before this column existed.
        DB::statement('
            UPDATE leave_requests
            JOIN leave_types ON leave_types.id = leave_requests.leave_type_id
            SET leave_requests.deducts_balance = leave_types.deduct_from_balance
        ');
    }

    public function down(): void
    {
        Schema::table('leave_requests', function (Blueprint $table) {
            $table->dropColumn('deducts_balance');
        });
    }
};
