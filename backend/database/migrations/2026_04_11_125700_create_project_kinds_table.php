<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cycle Craft ERP — Phase 1
 *
 * Reference table for "project kind" — what used to be a char(1) enum
 * on `projects` with cases C (Concrete) and T (Technical). Promoted to
 * a real table so admins can add new kinds (Steel, Geotechnical, MEP…)
 * from the admin UI without a migration.
 *
 * Must run BEFORE `create_projects_table` so the `project_kind_id` FK
 * can be declared on the initial projects schema.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('project_kinds', function (Blueprint $table): void {
            $table->uuid('id')->primary();

            // Short machine code — kept for continuity with the
            // customer's existing Excel labels (C/T on timesheet rows).
            // Unique so a given code never points to two kinds.
            $table->string('code', 8)->unique();

            $table->string('name', 64);

            $table->boolean('is_active')->default(true);

            // Drives ordering in the project form's Kind dropdown.
            $table->unsignedSmallInteger('sort_order')->default(0);

            $table->timestamps();

            $table->index('is_active');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('project_kinds');
    }
};
