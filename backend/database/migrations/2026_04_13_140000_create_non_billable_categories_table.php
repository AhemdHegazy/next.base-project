<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Non-billable hour categories — previously a hardcoded PHP enum,
 * now a dynamic reference table that admins can manage from the UI.
 *
 * The `key` column maps to `timesheet_entries.non_billable_category`
 * (VARCHAR 32), so existing data stays valid after the migration.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('non_billable_categories', function (Blueprint $table): void {
            $table->uuid('id')->primary();

            $table->string('name_en', 64);
            $table->string('name_ar', 64)->nullable();

            // Slug used in timesheet_entries.non_billable_category.
            $table->string('key', 32)->unique();

            $table->boolean('is_active')->default(true);
            $table->unsignedSmallInteger('sort_order')->default(0);

            $table->timestamps();

            $table->index('is_active');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('non_billable_categories');
    }
};
