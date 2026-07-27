<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('project_manager', function (Blueprint $table): void {
            $table->uuid('project_id');
            $table->uuid('employee_id');
            $table->timestamps();

            $table->primary(['project_id', 'employee_id']);
            $table->foreign('project_id')
                ->references('id')
                ->on('projects')
                ->cascadeOnDelete();
            $table->foreign('employee_id')
                ->references('id')
                ->on('employees')
                ->cascadeOnDelete();
            $table->index('employee_id');
        });

        DB::table('projects')
            ->join('employees', 'employees.id', '=', 'projects.project_manager_id')
            ->whereNotNull('projects.project_manager_id')
            ->orderBy('projects.id')
            ->select('projects.id as project_id', 'projects.project_manager_id as employee_id')
            ->chunk(500, function ($rows): void {
                $now = now();
                $payload = [];

                foreach ($rows as $row) {
                    $payload[] = [
                        'project_id' => $row->project_id,
                        'employee_id' => $row->employee_id,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                }

                if ($payload !== []) {
                    DB::table('project_manager')->insertOrIgnore($payload);
                }
            });
    }

    public function down(): void
    {
        Schema::dropIfExists('project_manager');
    }
};
