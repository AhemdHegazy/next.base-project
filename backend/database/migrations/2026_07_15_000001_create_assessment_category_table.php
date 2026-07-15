<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Links the global skill domains to the assessments that use them.
 *
 * Categories used to be owned by one assessment (categories.assessment_id).
 * They are now a shared set of four domains, and an assessment may use any
 * subset of them — a many-to-many, so it lives in a pivot.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('assessment_category', function (Blueprint $table) {
            $table->foreignId('assessment_id')->constrained()->cascadeOnDelete();
            $table->foreignId('category_id')->constrained()->cascadeOnDelete();

            // Composite PK, deliberately NO id() column: SubmitAttempt, SaveAnswer and
            // AttemptController all call $assessment->categories()->pluck('id'), which
            // emits `select id` against the join — an id here would make that ambiguous.
            $table->primary(['assessment_id', 'category_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('assessment_category');
    }
};
