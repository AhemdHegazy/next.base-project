<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Categories are global now — their owning assessment lives in the
 * assessment_category pivot.
 *
 * This also removes a live data-loss hazard: the column's FK was
 * cascadeOnDelete, so with categories shared, deleting ANY ONE assessment
 * would have deleted all four domains — cascading into every other
 * assessment's questions, plus group_posts, passport_designs and every
 * historical attempt_category_scores row.
 *
 * ONE-WAY: down() restores the column but cannot know which single assessment
 * a shared domain belonged to.
 */
return new class extends Migration
{
    public function up(): void
    {
        // The FK must go before the index it relies on: MySQL can satisfy a FK
        // with the leftmost prefix of (assessment_id, order), in which case
        // dropping that index first fails with "needed in a foreign key constraint".
        Schema::table('categories', function (Blueprint $table) {
            $table->dropForeign(['assessment_id']);
        });

        Schema::table('categories', function (Blueprint $table) {
            if (Schema::hasIndex('categories', ['assessment_id', 'order'])) {
                $table->dropIndex(['assessment_id', 'order']);
            }

            $table->dropColumn('assessment_id');
        });

        Schema::table('categories', function (Blueprint $table) {
            $table->index('order');
        });
    }

    public function down(): void
    {
        Schema::table('categories', function (Blueprint $table) {
            $table->dropIndex(['order']);
            $table->foreignId('assessment_id')->nullable()->after('id')->constrained()->cascadeOnDelete();
            $table->index(['assessment_id', 'order']);
        });
    }
};
