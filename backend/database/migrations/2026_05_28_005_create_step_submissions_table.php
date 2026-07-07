<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('step_submissions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('step_id')->constrained('activities')->cascadeOnDelete();
            $table->foreignId('student_id')->constrained('users')->cascadeOnDelete();
            $table->enum('status', ['not_started', 'in_progress', 'submitted', 'approved'])
                ->default('not_started');
            $table->json('content_json')->nullable();
            $table->unsignedTinyInteger('grade_awarded')->nullable();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('approved_at')->nullable();
            $table->text('teacher_note_ar')->nullable();
            $table->timestamps();

            $table->unique(['step_id', 'student_id']);
            $table->index(['student_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('step_submissions');
    }
};
