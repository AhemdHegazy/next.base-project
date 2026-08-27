<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $duplicates = DB::table('projects')
            ->selectRaw("
                COALESCE(client_id, '__NO_CLIENT__') as normalized_client_id,
                project_kind_id,
                version,
                COUNT(*) as duplicate_count,
                GROUP_CONCAT(code ORDER BY code SEPARATOR ', ') as project_codes
            ")
            ->whereNotNull('version')
            ->groupByRaw("COALESCE(client_id, '__NO_CLIENT__'), project_kind_id, version")
            ->havingRaw('COUNT(*) > 1')
            ->get();

        if ($duplicates->isNotEmpty()) {
            $summary = $duplicates
                ->map(fn ($row): string => sprintf(
                    'client=%s sector=%s version=%s count=%s codes=[%s]',
                    $row->normalized_client_id === '__NO_CLIENT__' ? 'NULL' : $row->normalized_client_id,
                    $row->project_kind_id,
                    $row->version,
                    $row->duplicate_count,
                    $row->project_codes,
                ))
                ->implode('; ');

            throw new RuntimeException(
                'Cannot add projects client/sector/version unique index while duplicate rows exist. Resolve duplicates first: '.$summary,
            );
        }

        // Physical sentinel — MariaDB rejects generated columns that reference
        // FK columns with ON DELETE SET NULL (error 1901 / MDEV-31931).
        // Project::saving keeps this in sync with client_id.
        Schema::table('projects', function (Blueprint $table): void {
            $table->string('client_id_for_unique', 36)
                ->default('__NO_CLIENT__')
                ->after('client_id');
        });

        DB::update(
            "UPDATE `projects` SET `client_id_for_unique` = COALESCE(`client_id`, '__NO_CLIENT__')",
        );

        Schema::table('projects', function (Blueprint $table): void {
            $table->unique(
                ['client_id_for_unique', 'project_kind_id', 'version'],
                'projects_client_kind_version_unique',
            );
        });
    }

    public function down(): void
    {
        Schema::table('projects', function (Blueprint $table): void {
            $table->dropUnique('projects_client_kind_version_unique');
            $table->dropColumn('client_id_for_unique');
        });
    }
};
