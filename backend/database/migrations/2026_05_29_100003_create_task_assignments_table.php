<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('task_assignments', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->uuid('task_id');
            $table->uuid('employee_id');
            $table->enum('raci_role', ['responsible', 'accountable', 'consulted', 'informed']);
            $table->timestamps();

            $table->foreign('task_id')
                ->references('id')->on('tasks')
                ->cascadeOnDelete();

            $table->foreign('employee_id')
                ->references('id')->on('employees')
                ->cascadeOnDelete();

            $table->unique(['task_id', 'employee_id', 'raci_role']);
            $table->index('employee_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('task_assignments');
    }
};
