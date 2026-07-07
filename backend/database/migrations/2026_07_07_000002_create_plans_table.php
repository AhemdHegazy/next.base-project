<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('plans', function (Blueprint $table) {
            $table->id();
            $table->foreignId('activity_id')->constrained('activities')->cascadeOnDelete();
            $table->foreignId('student_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('journey_id')->nullable()->constrained('journeys')->nullOnDelete();
            $table->foreignId('assessment_attempt_id')->nullable()->constrained('assessment_attempts')->nullOnDelete();
            $table->foreignId('step_submission_id')->nullable()->constrained('step_submissions')->nullOnDelete();
            $table->text('comment')->nullable();
            $table->timestamps();

            $table->unique(['activity_id', 'student_id']);
            $table->index(['student_id', 'updated_at']);
            $table->index('journey_id');
            $table->index('step_submission_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('plans');
    }
};