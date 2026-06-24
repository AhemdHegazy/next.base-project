<?php

use App\Models\ProjectStatus;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Converts `projects.status` from the two-value enum ('active','archived')
 * into a FK to the admin-managed `project_statuses` table.
 *
 * The active/archived semantics are preserved through `is_terminal`:
 *   - old 'active'   → the default status   (non-terminal)
 *   - old 'archived' → the "Archived" status (terminal)
 *
 * Fully reversible: down() rebuilds the enum column and backfills it
 * from the linked status's `is_terminal` flag.
 */
return new class extends Migration
{
    public function up(): void
    {
        // 1. Add the nullable FK column (nullable first so backfill can run).
        Schema::table('projects', function (Blueprint $table): void {
            $table->uuid('project_status_id')->nullable()->after('image_path');
            $table->index('project_status_id');
            $table->foreign('project_status_id')
                ->references('id')->on('project_statuses')
                ->nullOnDelete();
        });

        // 2. Ensure the default statuses exist (idempotent — mirrors
        //    ProjectStatusSeeder so backfill has targets even on a DB
        //    that hasn't been seeded).
        $this->seedDefaultStatuses();

        $defaultId = ProjectStatus::where('is_default', true)->value('id')
            ?? ProjectStatus::orderBy('order')->value('id');
        // Old 'archived' maps to the "Archived" status specifically; fall
        // back to any terminal status, then the default, so the backfill
        // never leaves a row null.
        $archivedId = ProjectStatus::where('name', 'Archived')->value('id')
            ?? ProjectStatus::where('is_terminal', true)->orderBy('order')->value('id')
            ?? $defaultId;

        // 3. Backfill existing rows from the old enum value.
        if ($defaultId !== null) {
            DB::table('projects')->where('status', 'archived')->update(['project_status_id' => $archivedId]);
            DB::table('projects')->where('status', '!=', 'archived')->update(['project_status_id' => $defaultId]);
            DB::table('projects')->whereNull('project_status_id')->update(['project_status_id' => $defaultId]);
        }

        // 4. Drop the old enum column (and its index).
        Schema::table('projects', function (Blueprint $table): void {
            $table->dropIndex('projects_status_index');
            $table->dropColumn('status');
        });
    }

    public function down(): void
    {
        // 1. Re-add the enum column.
        Schema::table('projects', function (Blueprint $table): void {
            $table->enum('status', ['active', 'archived'])->default('active')->after('image_path');
            $table->index('status');
        });

        // 2. Backfill the enum from the linked status's terminal flag.
        $terminalIds = ProjectStatus::where('is_terminal', true)->pluck('id')->all();
        if (!empty($terminalIds)) {
            DB::table('projects')->whereIn('project_status_id', $terminalIds)->update(['status' => 'archived']);
        }
        DB::table('projects')
            ->where(function ($q) use ($terminalIds): void {
                $q->whereNotIn('project_status_id', $terminalIds)->orWhereNull('project_status_id');
            })
            ->update(['status' => 'active']);

        // 3. Drop the FK column.
        Schema::table('projects', function (Blueprint $table): void {
            $table->dropForeign(['project_status_id']);
            $table->dropIndex('projects_project_status_id_index');
            $table->dropColumn('project_status_id');
        });
    }

    private function seedDefaultStatuses(): void
    {
        $statuses = [
            ['name' => 'Active',    'color' => '#2563eb', 'order' => 1, 'is_default' => true,  'is_terminal' => false],
            ['name' => 'On Hold',   'color' => '#f59e0b', 'order' => 2, 'is_default' => false, 'is_terminal' => false],
            ['name' => 'Completed', 'color' => '#16a34a', 'order' => 3, 'is_default' => false, 'is_terminal' => true],
            ['name' => 'Archived',  'color' => '#6b7280', 'order' => 4, 'is_default' => false, 'is_terminal' => true],
        ];

        foreach ($statuses as $status) {
            ProjectStatus::firstOrCreate(['name' => $status['name']], $status);
        }
    }
};
