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

        Schema::table('projects', function (Blueprint $table): void {
            // MySQL unique indexes treat NULL values as distinct. This
            // generated column gives null-client draft projects a stable
            // sentinel so the business rule is enforced for them too.
            $table->string('client_id_for_unique', 36)
                ->virtualAs("COALESCE(`client_id`, '__NO_CLIENT__')")
                ->after('client_id');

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
