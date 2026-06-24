<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('salary_slip_lines', function (Blueprint $table): void {
            $table->uuid('id')->primary();

            $table->uuid('salary_slip_id');

            // Nullable because non-billable entries (vacation, sick, etc.) have no project.
            $table->uuid('project_id')->nullable();

            // Denormalized snapshots so payroll history survives project renames/deletions.
            $table->string('project_name', 255)->nullable();
            $table->string('project_code', 64)->nullable();
            $table->string('client_name', 255)->nullable();

            $table->decimal('regular_hours', 10, 2)->default(0);
            $table->decimal('overtime_hours', 10, 2)->default(0);

            $table->unsignedBigInteger('regular_pay_piasters')->default(0);
            $table->unsignedBigInteger('overtime_pay_piasters')->default(0);
            $table->unsignedBigInteger('total_pay_piasters')->default(0);

            $table->timestamps();

            $table->foreign('salary_slip_id')
                ->references('id')->on('salary_slips')
                ->cascadeOnDelete();

            $table->foreign('project_id')
                ->references('id')->on('projects')
                ->nullOnDelete();

            $table->index('salary_slip_id');
            $table->index('project_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('salary_slip_lines');
    }
};
