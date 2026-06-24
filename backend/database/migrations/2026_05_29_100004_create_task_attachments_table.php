<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('task_attachments', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->uuid('task_id');
            $table->string('file_path', 500);
            $table->string('file_name', 255);
            $table->string('mime_type', 127);
            $table->unsignedBigInteger('file_size_bytes');
            $table->uuid('uploaded_by_user_id')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('task_id')
                ->references('id')->on('tasks')
                ->cascadeOnDelete();

            $table->foreign('uploaded_by_user_id')
                ->references('id')->on('users')
                ->nullOnDelete();

            $table->index('task_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('task_attachments');
    }
};
