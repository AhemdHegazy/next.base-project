<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('project_accountant', function (Blueprint $table): void {
            $table->uuid('project_id');
            $table->uuid('user_id');
            $table->timestamps();

            $table->primary(['project_id', 'user_id']);
            $table->foreign('project_id')
                ->references('id')
                ->on('projects')
                ->cascadeOnDelete();
            $table->foreign('user_id')
                ->references('id')
                ->on('users')
                ->cascadeOnDelete();
            $table->index('user_id');
        });

        DB::table('projects')
            ->join('users', 'users.id', '=', 'projects.accountant_id')
            ->whereNotNull('projects.accountant_id')
            ->orderBy('projects.id')
            ->select('projects.id as project_id', 'projects.accountant_id as user_id')
            ->chunk(500, function ($rows): void {
                $now = now();
                $payload = [];

                foreach ($rows as $row) {
                    $payload[] = [
                        'project_id' => $row->project_id,
                        'user_id' => $row->user_id,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                }

                if ($payload !== []) {
                    DB::table('project_accountant')->insertOrIgnore($payload);
                }
            });
    }

    public function down(): void
    {
        Schema::dropIfExists('project_accountant');
    }
};
