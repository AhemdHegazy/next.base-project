<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * FEAT-005 — collapse the two task due dates into one.
 *
 * Adds a single nullable, indexed `due_date` and backfills it from the old
 * pair: prefer `admin_due_date`, fall back to `engineer_due_date`, else null.
 * A follow-up migration drops the two legacy columns once nothing reads them.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tasks', function (Blueprint $table): void {
            $table->date('due_date')->nullable()->after('description');
            $table->index('due_date');
        });

        // Backfill: admin date wins, else engineer date, else stays null.
        DB::table('tasks')->update([
            'due_date' => DB::raw('COALESCE(admin_due_date, engineer_due_date)'),
        ]);
    }

    public function down(): void
    {
        Schema::table('tasks', function (Blueprint $table): void {
            $table->dropIndex(['due_date']);
            $table->dropColumn('due_date');
        });
    }
};
