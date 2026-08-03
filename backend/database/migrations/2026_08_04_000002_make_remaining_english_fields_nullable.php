<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Finishes what 2026_07_30_000001 started. That migration relaxed assessments,
 * skills and recommendations; these eleven columns were still NOT NULL, so the
 * English fields could not be made optional platform-wide.
 *
 * The validation rules are relaxed in the same commit. Relaxed rules without the
 * column change would only move the failure from a clean 422 to a
 * "column cannot be null" 500.
 */
return new class extends Migration
{
    /** Types verified against information_schema before this was written. */
    private const COLUMNS = [
        'areas'            => ['column' => 'name_en',  'type' => 'string', 'length' => 255],
        'departments'      => ['column' => 'name_en',  'type' => 'string', 'length' => 255],
        'schools'          => ['column' => 'name_en',  'type' => 'string', 'length' => 255],
        'districts'        => ['column' => 'name_en',  'type' => 'string', 'length' => 255],
        'levels'           => ['column' => 'name_en',  'type' => 'string', 'length' => 255],
        'categories'       => ['column' => 'name_en',  'type' => 'string', 'length' => 255],
        'questions'        => ['column' => 'text_en',  'type' => 'text',   'length' => null],
        'journeys'         => ['column' => 'title_en', 'type' => 'string', 'length' => 200],
        'journey_phases'   => ['column' => 'title_en', 'type' => 'string', 'length' => 200],
        'journey_stations' => ['column' => 'title_en', 'type' => 'string', 'length' => 200],
        'activities'       => ['column' => 'title_en', 'type' => 'string', 'length' => 255],
    ];

    public function up(): void
    {
        foreach (self::COLUMNS as $table => $spec) {
            Schema::table($table, function (Blueprint $blueprint) use ($spec) {
                $spec['type'] === 'text'
                    ? $blueprint->text($spec['column'])->nullable()->change()
                    : $blueprint->string($spec['column'], $spec['length'])->nullable()->change();
            });
        }
    }

    public function down(): void
    {
        foreach (self::COLUMNS as $table => $spec) {
            // Backfill first, or rows saved Arabic-only would block the rollback.
            DB::table($table)->whereNull($spec['column'])->update([$spec['column'] => '']);

            Schema::table($table, function (Blueprint $blueprint) use ($spec) {
                $spec['type'] === 'text'
                    ? $blueprint->text($spec['column'])->nullable(false)->change()
                    : $blueprint->string($spec['column'], $spec['length'])->nullable(false)->change();
            });
        }
    }
};
