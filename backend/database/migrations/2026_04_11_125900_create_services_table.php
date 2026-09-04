<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cycle Craft ERP — Phase 1
 *
 * Service catalog. Replaces the `service_name` free-text field on
 * `projects` with a FK to this short vocabulary. Pre-seeded with the
 * customer's existing list (Concrete Design, Steel Design, Technical
 * Report, …) via `ServiceSeeder`.
 *
 * Must run BEFORE `create_projects_table` so `projects.service_id` can
 * declare its FK.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('services', function (Blueprint $table): void {
            $table->uuid('id')->primary();

            // Bilingual labels, same pattern as clients.
            $table->string('name_en', 64);
            $table->string('name_ar', 64)->nullable();

            $table->boolean('is_active')->default(true);

            // Drives ordering in the project form's Service dropdown.
            $table->unsignedSmallInteger('sort_order')->default(0);

            $table->timestamps();

            $table->index('is_active');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('services');
    }
};
