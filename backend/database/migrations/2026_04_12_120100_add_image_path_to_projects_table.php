<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Second catch-up for `projects` — adds `image_path` on databases
 * that predate the column being added to the original
 * `create_projects_table` migration.
 *
 * Same shape as `add_description_to_projects_table` — idempotent
 * (checks `Schema::hasColumn` first) so it's safe to run on any DB,
 * fresh or stale. On a fresh database created from the current
 * `create_projects_table` file the column already exists and this
 * migration is a no-op.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('projects', 'image_path')) {
            Schema::table('projects', function (Blueprint $table): void {
                // Relative storage path under the `public` disk
                // (e.g. `projects/abc-123.jpg`). The frontend resolves
                // it to a URL via `Storage::url()` so swapping disks
                // later doesn't break existing rows.
                $table->string('image_path', 500)->nullable()->after('description');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('projects', 'image_path')) {
            Schema::table('projects', function (Blueprint $table): void {
                $table->dropColumn('image_path');
            });
        }
    }
};
