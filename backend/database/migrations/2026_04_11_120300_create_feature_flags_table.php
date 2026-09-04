<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cycle Craft ERP — Phase 0 Task 00-04
 *
 * The feature_flags table is the single source of truth for which
 * modules are turned on. Every module from Phase 1 onward is gated by
 * a row in this table; admins flip them from /admin/settings/modules
 * without a deploy.
 *
 * `is_core` rows cannot be disabled (the admin UI shows the switch as
 * disabled with a tooltip explaining why). Currently only `employees`
 * is core because every other module references the `employees` table.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('feature_flags', function (Blueprint $table): void {
            $table->uuid('id')->primary();

            // Machine name — used by middleware (`feature:employees`),
            // the React `useFeature('employees')` hook, and the seeder.
            $table->string('key', 64)->unique();

            // Display label for the admin settings page.
            $table->string('name', 128);

            // Optional one-line explanation shown next to the switch.
            $table->text('description')->nullable();

            $table->boolean('is_enabled')->default(true);

            // Core flags cannot be disabled. Used to protect modules
            // that the rest of the system structurally depends on.
            $table->boolean('is_core')->default(false);

            // Grouping for the settings UI.
            $table->string('category', 32)->default('module');

            // Last admin to flip the switch — populated by the service.
            $table->uuid('updated_by')->nullable();

            $table->timestamps();

            $table->foreign('updated_by')
                ->references('id')->on('users')
                ->nullOnDelete();

            $table->index('is_enabled');
            $table->index('category');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('feature_flags');
    }
};
