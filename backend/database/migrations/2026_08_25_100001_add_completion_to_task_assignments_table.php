<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Per-assignment completion. This is what makes the "every holder of a role
 * must finish before the task hands off" rule possible — a per-role flag
 * could not express "1 of 2 Responsibles are done".
 *
 * `completed_by_user_id` records who stamped it: normally the holder, but an
 * admin or PM force-closing a stage stamps every row in it.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('task_assignments', function (Blueprint $table): void {
            $table->timestamp('completed_at')->nullable()->after('raci_role');
            $table->uuid('completed_by_user_id')->nullable()->after('completed_at');

            $table->foreign('completed_by_user_id')
                ->references('id')->on('users')
                ->nullOnDelete();

            $table->index(['task_id', 'raci_role', 'completed_at'], 'task_assignments_stage_idx');
        });
    }

    public function down(): void
    {
        Schema::table('task_assignments', function (Blueprint $table): void {
            // The FK must go before the column it constrains, or MySQL
            // refuses the drop and the rollback fails halfway.
            $table->dropForeign(['completed_by_user_id']);
            $table->dropIndex('task_assignments_stage_idx');
            $table->dropColumn(['completed_at', 'completed_by_user_id']);
        });
    }
};
