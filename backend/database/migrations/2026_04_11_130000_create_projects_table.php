<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cycle Craft ERP — Phase 1 / Phase 2 project core
 *
 * Every module in Phase 2+ (Time Tracking, Reports, Payroll) attaches
 * to this table. The schema has since grown from its original
 * free-text minimum — `client_name`, `service_name`, and the `C/T`
 * project-kind enum have all been promoted to real reference tables
 * (`clients`, `services`, `project_kinds`) so admins can manage the
 * vocabulary from the admin UI without migrations.
 *
 * Project codes follow the customer's existing convention:
 *   25-BLD4   (year 25, building project 4)
 *   24-R24    (year 24, review project 24)
 *   23-M01    (year 23, mall project 01)
 *
 * Phase 6 will extend this further with `project_manager_id`,
 * `estimated_hours`, start/end/submission dates, priority, etc.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('projects', function (Blueprint $table): void {
            $table->uuid('id')->primary();

            $table->string('code', 32)->unique();
            $table->string('name', 255);

            // Client + service are now real FKs to the respective
            // reference tables. Nullable so a draft project can exist
            // before its client/service is finalized.
            $table->uuid('client_id')->nullable();
            $table->uuid('service_id')->nullable();

            // Project kind is required — every project must belong to
            // a known kind (Concrete, Technical, Steel, …). Seeded with
            // two defaults by `ProjectKindSeeder`.
            $table->uuid('project_kind_id');

            // Optional rich text describing the project — shown on the
            // detail page and exports. Free-form plain text; HTML is
            // escaped at render time.
            $table->text('description')->nullable();

            // Relative storage path (e.g. `projects/abc-123.jpg`) under
            // the `public` disk. The frontend resolves it to a URL via
            // `Storage::url(...)` so swapping disks later doesn't break
            // existing rows.
            $table->string('image_path', 500)->nullable();

            $table->enum('status', ['active', 'archived'])->default('active');

            $table->timestamps();
            $table->softDeletes();

            // FKs declared after the columns so the schema reads top-down.
            $table->foreign('client_id')
                ->references('id')->on('clients')
                ->nullOnDelete();

            $table->foreign('service_id')
                ->references('id')->on('services')
                ->nullOnDelete();

            $table->foreign('project_kind_id')
                ->references('id')->on('project_kinds')
                ->restrictOnDelete();

            $table->index('status');
            $table->index('code');
            $table->index('client_id');
            $table->index('service_id');
            $table->index('project_kind_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('projects');
    }
};
