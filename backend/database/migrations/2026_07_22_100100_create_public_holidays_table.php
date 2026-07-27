<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Phase 4 — Leave Management.
 *
 * Company public-holiday calendar. Leave duration excludes these dates
 * (plus the configurable `work_rules.weekend_days`). No table existed
 * before this module — attendance (Phase 3) can reuse it when it ships.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('public_holidays', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name', 128);
            $table->string('name_ar', 128)->nullable();
            // One row per calendar date; multi-day holidays are entered
            // as consecutive rows so the duration calculator stays a
            // simple date-set lookup.
            $table->date('date')->unique();
            $table->text('notes')->nullable();
            $table->uuid('created_by')->nullable();
            $table->timestamps();

            $table->foreign('created_by')->references('id')->on('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('public_holidays');
    }
};
