<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cycle Craft ERP — Phase 6 pull-forward
 *
 * Adds the lead Project Manager FK to `projects`. The 2026_04_11
 * migration that created the table left a comment that "Phase 6 will
 * extend this further with project_manager_id, …" — this migration
 * delivers that single column ahead of the full Phase 6 work so admins
 * can start designating a PM and managers can scope their dashboards.
 *
 * `nullOnDelete` because losing the manager (employee row deleted)
 * should NOT archive the project — the PM slot just empties and an
 * admin can reassign it.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table): void {
            $table->uuid('project_manager_id')->nullable()->after('country_id');

            $table->foreign('project_manager_id')
                ->references('id')->on('employees')
                ->nullOnDelete();

            $table->index('project_manager_id');
        });
    }

    public function down(): void
    {
        Schema::table('projects', function (Blueprint $table): void {
            $table->dropForeign(['project_manager_id']);
            $table->dropIndex(['project_manager_id']);
            $table->dropColumn('project_manager_id');
        });
    }
};
