<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * FEAT-005 — follow-up: drop the legacy `admin_due_date` / `engineer_due_date`
 * columns now that everything reads the single `due_date`. The down migration
 * re-adds the columns (structurally reversible) and best-effort backfills both
 * from `due_date`.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tasks', function (Blueprint $table): void {
            $table->dropColumn(['admin_due_date', 'engineer_due_date']);
        });
    }

    public function down(): void
    {
        Schema::table('tasks', function (Blueprint $table): void {
            $table->date('admin_due_date')->nullable()->after('description');
            $table->date('engineer_due_date')->nullable()->after('admin_due_date');
        });

        DB::table('tasks')->update([
            'admin_due_date' => DB::raw('due_date'),
            'engineer_due_date' => DB::raw('due_date'),
        ]);
    }
};
