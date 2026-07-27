<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('project_service')) {
            Schema::create('project_service', function (Blueprint $table): void {
                $table->uuid('project_id');
                $table->uuid('service_id');
                $table->timestamps();

                $table->primary(['project_id', 'service_id']);
                $table->foreign('project_id')->references('id')->on('projects')->cascadeOnDelete();
                $table->foreign('service_id')->references('id')->on('services')->restrictOnDelete();
                $table->index('service_id');
            });
        }

        if (Schema::hasColumn('projects', 'service_id')) {
            DB::table('projects')
                ->join('services', 'services.id', '=', 'projects.service_id')
                ->whereNotNull('projects.service_id')
                ->orderBy('projects.id')
                ->select('projects.id as project_id', 'projects.service_id')
                ->chunk(500, function ($rows): void {
                    $now = now();
                    foreach ($rows as $row) {
                        DB::table('project_service')->updateOrInsert(
                            [
                                'project_id' => $row->project_id,
                                'service_id' => $row->service_id,
                            ],
                            [
                                'created_at' => $now,
                                'updated_at' => $now,
                            ],
                        );
                    }
                });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('project_service');
    }
};
