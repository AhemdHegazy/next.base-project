<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cycle Craft ERP — Phase 1
 *
 * Employee types reference table. Replaces the hard-coded
 * `EmploymentType` enum (full_time/part_time/contract) with a real
 * table admins can extend. The `code` column is a short machine
 * identifier so existing rows like `full_time` stay meaningful.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('employee_types', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('code', 32)->unique();
            $table->string('name', 64);
            $table->text('description')->nullable();
            $table->boolean('is_active')->default(true);
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();

            $table->index('is_active');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('employee_types');
    }
};
