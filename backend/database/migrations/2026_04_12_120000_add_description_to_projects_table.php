<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Catch-up migration for the `projects.description` column.
 *
 * The original `create_projects_table` file (2026_04_11_130000) was
 * edited in place to add a `description` column after the table had
 * already been created on some developers' databases. That's a normal
 * pattern during early-stage schema iteration, but it means any DB
 * that ran `migrate` before the edit now has a stale schema — the
 * `Schema::create` block no longer matches what's on disk.
 *
 * This migration brings those databases back in sync by adding the
 * column if and only if it's missing. Fresh databases created after
 * the file was edited already have the column, so `hasColumn` short-
 * circuits this migration to a no-op for them.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('projects', 'description')) {
            Schema::table('projects', function (Blueprint $table): void {
                $table->text('description')->nullable()->after('project_kind_id');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('projects', 'description')) {
            Schema::table('projects', function (Blueprint $table): void {
                $table->dropColumn('description');
            });
        }
    }
};
