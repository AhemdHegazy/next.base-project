<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Forensic record of the one-way category merge in 2026_07_15_000005.
 *
 * Once categories.assessment_id is dropped, this is the ONLY place that
 * records which rows used to hang off a duplicate category. It is not a
 * rollback mechanism — restore from a dump for that.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('category_merge_audit', function (Blueprint $table) {
            $table->id();
            $table->string('table_name', 64);
            $table->string('action', 32)->default('remap');   // remap | delete
            $table->unsignedBigInteger('row_id');
            $table->unsignedBigInteger('old_category_id');
            $table->unsignedBigInteger('new_category_id')->nullable();
            $table->json('context')->nullable();
            $table->timestamp('created_at')->nullable();

            $table->index(['table_name', 'old_category_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('category_merge_audit');
    }
};
