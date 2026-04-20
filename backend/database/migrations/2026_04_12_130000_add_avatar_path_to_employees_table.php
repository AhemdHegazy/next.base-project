<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Adds `avatar_path` to the employees table so HR can upload a
 * profile picture per engineer. Optional field — the frontend
 * falls back to generated initials when it's null.
 *
 * Stored as a relative storage path under the `public` disk
 * (e.g. `avatars/abc-123.jpg`), exactly like `projects.image_path`.
 * The EmployeeResource exposes both `avatar_path` (raw) and
 * `avatar_url` (fully resolved via Storage::url) so the frontend
 * doesn't have to care about the disk configuration.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('employees', function (Blueprint $table): void {
            $table->string('avatar_path', 500)->nullable()->after('national_id');
        });
    }

    public function down(): void
    {
        Schema::table('employees', function (Blueprint $table): void {
            $table->dropColumn('avatar_path');
        });
    }
};
