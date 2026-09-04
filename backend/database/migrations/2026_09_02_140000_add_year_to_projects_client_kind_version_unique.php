<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Year joins (client, sector, version) in the project uniqueness key.
 *
 * The same client may now re-run the same sector + version in a different
 * year; only an exact (client, sector, version, year) repeat is refused.
 *
 * `year` is nullable and MySQL lets NULLs repeat inside a unique index, so
 * the index reads a generated sentinel column rather than the raw one —
 * the same trick `client_id_for_unique` uses for the nullable client FK.
 * Widening a key can never invalidate existing rows, so `up()` needs no
 * duplicate check; `down()` narrows the key again and therefore does.
 */
return new class extends Migration
{
    private const NO_YEAR_SENTINEL = '__NO_YEAR__';

    public function up(): void
    {
        if (! Schema::hasColumn('projects', 'year_for_unique')) {
            Schema::table('projects', function (Blueprint $table): void {
                $table->string('year_for_unique', 16)
                    ->virtualAs("IFNULL(`year`, '".self::NO_YEAR_SENTINEL."')")
                    ->after('year');
            });
        }

        $this->dropIndexIfExists('projects', 'projects_client_kind_version_unique');

        Schema::table('projects', function (Blueprint $table): void {
            $table->unique(
                $this->indexColumns(withYear: true),
                'projects_client_kind_version_unique',
            );
        });
    }

    public function down(): void
    {
        $this->assertNoYearOnlyDuplicates();

        $this->dropIndexIfExists('projects', 'projects_client_kind_version_unique');

        if (Schema::hasColumn('projects', 'year_for_unique')) {
            Schema::table('projects', function (Blueprint $table): void {
                $table->dropColumn('year_for_unique');
            });
        }

        Schema::table('projects', function (Blueprint $table): void {
            $table->unique(
                $this->indexColumns(withYear: false),
                'projects_client_kind_version_unique',
            );
        });
    }

    /**
     * `projects_active_for_unique` is what keeps soft-deleted rows from
     * reserving the key. It is absent only if the soft-delete migration
     * was rolled back, in which case the pre-soft-delete shape applies.
     *
     * @return list<string>
     */
    private function indexColumns(bool $withYear): array
    {
        $columns = ['client_id_for_unique', 'project_kind_id', 'version'];

        if ($withYear) {
            $columns[] = 'year_for_unique';
        }

        if (Schema::hasColumn('projects', 'projects_active_for_unique')) {
            $columns[] = 'projects_active_for_unique';
        }

        return $columns;
    }

    /**
     * Rolling back re-narrows the key, so rows that only differ by year —
     * exactly what this migration allows — would collide. Fail loudly with
     * the offending codes instead of leaving the index silently missing.
     */
    private function assertNoYearOnlyDuplicates(): void
    {
        $duplicates = DB::table('projects')
            ->selectRaw("
                COALESCE(client_id, '__NO_CLIENT__') as normalized_client_id,
                project_kind_id,
                version,
                COUNT(*) as duplicate_count,
                GROUP_CONCAT(code ORDER BY code SEPARATOR ', ') as project_codes
            ")
            ->whereNull('deleted_at')
            ->whereNotNull('version')
            ->groupByRaw("COALESCE(client_id, '__NO_CLIENT__'), project_kind_id, version")
            ->havingRaw('COUNT(*) > 1')
            ->get();

        if ($duplicates->isEmpty()) {
            return;
        }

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
            'Cannot drop year from the projects client/sector/version unique index while projects share a client, sector and version across different years. Resolve these first: '.$summary,
        );
    }

    private function indexExists(string $table, string $index): bool
    {
        return DB::table('information_schema.statistics')
            ->where('table_schema', Schema::getConnection()->getDatabaseName())
            ->where('table_name', $table)
            ->where('index_name', $index)
            ->exists();
    }

    private function dropIndexIfExists(string $table, string $index): void
    {
        if (! $this->indexExists($table, $index)) {
            return;
        }

        Schema::table($table, function (Blueprint $blueprint) use ($index): void {
            $blueprint->dropUnique($index);
        });
    }
};
