<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tasks', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->uuid('project_id');
            $table->string('title', 500);
            $table->text('description')->nullable();
            $table->uuid('task_status_id');
            $table->date('admin_due_date')->nullable();
            $table->date('engineer_due_date')->nullable();
            $table->uuid('reporter_user_id')->nullable();
            $table->unsignedInteger('order')->default(0);
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('project_id')
                ->references('id')->on('projects')
                ->cascadeOnDelete();

            $table->foreign('task_status_id')
                ->references('id')->on('task_statuses');

            $table->foreign('reporter_user_id')
                ->references('id')->on('users')
                ->nullOnDelete();

            $table->index(['project_id', 'task_status_id']);
            $table->index(['task_status_id', 'order']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tasks');
    }
};
