<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('chat_conversations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('teacher_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('student_id')->constrained('users')->cascadeOnDelete();
            // Sorts the teacher's list and drives the "last message" preview.
            $table->timestamp('last_message_at')->nullable();
            $table->timestamps();

            $table->unique(['teacher_id', 'student_id']); // exactly one thread per pair
            $table->index('teacher_id');
            $table->index('student_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('chat_conversations');
    }
};
