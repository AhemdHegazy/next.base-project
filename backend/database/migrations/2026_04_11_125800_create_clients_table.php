<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cycle Craft ERP — Phase 1
 *
 * Clients directory. Replaces the `client_name` free-text field on
 * `projects` with a FK. Matches the Phase 6 spec schema so the Phase 6
 * project-management rollout can pick this up without another
 * migration.
 *
 * Must run BEFORE `create_projects_table` so `projects.client_id` can
 * declare its FK.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('clients', function (Blueprint $table): void {
            $table->uuid('id')->primary();

            // Bilingual names — the reporting surface is AR/EN aware
            // and clients appear on Arabic invoice exports.
            $table->string('name_en', 255);
            $table->string('name_ar', 255)->nullable();

            // Contractor / Owner / Consultant / Developer, etc.
            $table->string('type', 64)->nullable();

            // Primary point of contact for the project manager.
            $table->string('contact_person', 128)->nullable();
            $table->string('phone', 32)->nullable();
            $table->string('email', 255)->nullable();

            $table->text('address')->nullable();

            $table->enum('status', ['active', 'inactive'])->default('active');

            $table->timestamps();
            $table->softDeletes();

            $table->index('name_en');
            $table->index('status');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('clients');
    }
};
