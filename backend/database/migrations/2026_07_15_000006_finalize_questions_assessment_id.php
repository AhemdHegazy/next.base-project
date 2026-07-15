<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Locks in questions.assessment_id now that 2026_07_15_000005 has backfilled it.
 *
 * cascadeOnDelete is deliberate: it preserves today's delete path (deleting an
 * assessment removed its categories and, through them, its questions). Once
 * categories.assessment_id is dropped in 000007, this FK is the only thing
 * keeping that behaviour.
 */
return new class extends Migration
{
    public function up(): void
    {
        $orphans = DB::table('questions')->whereNull('assessment_id')->count();

        if ($orphans > 0) {
            throw new RuntimeException(
                "{$orphans} question(s) still have a NULL assessment_id. "
                .'2026_07_15_000005_globalize_categories_data must run first.'
            );
        }

        Schema::table('questions', function (Blueprint $table) {
            $table->unsignedBigInteger('assessment_id')->nullable(false)->change();
        });

        Schema::table('questions', function (Blueprint $table) {
            $table->foreign('assessment_id')->references('id')->on('assessments')->cascadeOnDelete();
            $table->index(['assessment_id', 'category_id', 'order']);
        });
    }

    public function down(): void
    {
        Schema::table('questions', function (Blueprint $table) {
            $table->dropForeign(['assessment_id']);
            $table->dropIndex(['assessment_id', 'category_id', 'order']);
        });

        Schema::table('questions', function (Blueprint $table) {
            $table->unsignedBigInteger('assessment_id')->nullable()->change();
        });
    }
};
