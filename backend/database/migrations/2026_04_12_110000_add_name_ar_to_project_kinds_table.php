<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Adds `name_ar` to `project_kinds` so admins can label project
 * kinds in Arabic alongside the English display name.
 *
 * The existing `name` column stays as the English label (renaming
 * would churn every consumer). `name_ar` is nullable for backward
 * compatibility — rows created before this migration get the Arabic
 * label on next edit from the admin page. The `Employee.display_name`
 * locale-aware accessor already has a precedent for this pattern.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('project_kinds', function (Blueprint $table): void {
            $table->string('name_ar', 64)->nullable()->after('name');
        });
    }

    public function down(): void
    {
        Schema::table('project_kinds', function (Blueprint $table): void {
            $table->dropColumn('name_ar');
        });
    }
};
