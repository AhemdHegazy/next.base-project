<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('grade_history', function (Blueprint $table) {
            $table->id();
            $table->foreignId('grade_id')->constrained('student_grades')->cascadeOnDelete();
            $table->foreignId('changed_by')->constrained('users')->restrictOnDelete();
            $table->unsignedTinyInteger('old_score')->nullable();
            $table->unsignedTinyInteger('new_score');
            $table->text('old_notes')->nullable();
            $table->text('new_notes')->nullable();
            $table->timestamp('changed_at')->useCurrent();

            $table->index('grade_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('grade_history');
    }
};
