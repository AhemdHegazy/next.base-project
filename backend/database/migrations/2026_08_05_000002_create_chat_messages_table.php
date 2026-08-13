<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('chat_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('conversation_id')->constrained('chat_conversations')->cascadeOnDelete();
            $table->foreignId('sender_id')->constrained('users')->cascadeOnDelete();
            $table->enum('type', ['text', 'image', 'file', 'voice'])->default('text');
            $table->text('body')->nullable();                        // null for attachment-only messages
            $table->string('attachment_path')->nullable();
            $table->string('attachment_name')->nullable();
            $table->string('attachment_mime', 100)->nullable();
            $table->unsignedBigInteger('attachment_size')->nullable();
            $table->unsignedInteger('duration_seconds')->nullable(); // voice only
            $table->timestamp('read_at')->nullable();                // set when the RECIPIENT opens the thread
            $table->timestamps();

            $table->index(['conversation_id', 'id']);       // thread paging / after_id polling
            $table->index(['conversation_id', 'read_at']);  // unread counting
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('chat_messages');
    }
};
