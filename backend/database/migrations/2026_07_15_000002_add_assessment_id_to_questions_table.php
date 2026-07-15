<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A question used to reach its assessment only through its category. Once
 * categories are shared, that link no longer identifies an assessment, so
 * questions carry their own.
 *
 * Nullable and unconstrained here so this cannot fail on existing rows;
 * 2026_07_15_000004 backfills it and 2026_07_15_000005 makes it NOT NULL + FK.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('questions', function (Blueprint $table) {
            $table->foreignId('assessment_id')->nullable()->after('id');
        });
    }

    public function down(): void
    {
        Schema::table('questions', function (Blueprint $table) {
            $table->dropColumn('assessment_id');
        });
    }
};
