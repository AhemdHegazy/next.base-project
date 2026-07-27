<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Phase 4 — Leave Management.
 *
 * Admin-configurable leave types. Business logic must never depend on
 * a row's UUID — the stable `code` (annual / sick / emergency / unpaid)
 * is the only identifier code may branch on, and even that should stay
 * rare: behaviour is driven by the boolean config columns instead.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('leave_types', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('code', 32)->unique();
            $table->string('name_en', 64);
            $table->string('name_ar', 64)->nullable();
            $table->text('description')->nullable();

            // Behaviour switches — everything configurable per type.
            $table->boolean('is_paid')->default(true);
            $table->boolean('requires_attachment')->default(false);
            $table->boolean('allow_half_day')->default(true);
            $table->boolean('allow_negative_balance')->default(false);
            $table->boolean('deduct_from_balance')->default(true);

            // Default annual allocation used by bulk-allocate. Null for
            // types with no yearly entitlement (e.g. unpaid leave).
            $table->decimal('default_days_per_year', 5, 2)->nullable();

            // Calendar / badge color, hex.
            $table->string('color', 7)->default('#2563eb');

            $table->boolean('is_active')->default(true);
            $table->unsignedSmallInteger('sort_order')->default(0);

            $table->uuid('created_by')->nullable();
            $table->uuid('updated_by')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('created_by')->references('id')->on('users')->nullOnDelete();
            $table->foreign('updated_by')->references('id')->on('users')->nullOnDelete();

            $table->index('is_active');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('leave_types');
    }
};
