<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Adds the `categories` foreign keys that 2026_05_28_006 (group_posts) and
 * 2026_05_28_009 (passport_records) used to declare inline.
 *
 * Those files sort BEFORE 2026_06_01_000004_create_categories_table, so
 * constraining `categories` there made a from-scratch migrate fail with
 * "Failed to open the referenced table 'categories'" — which broke
 * RefreshDatabase for the entire test suite. The columns stay where they
 * were; only the constraints moved here, after `categories` exists.
 *
 * Deployed databases already have these FKs (they were created in batch
 * order, not filename order), so each add is skipped when already present.
 */
return new class extends Migration
{
    /** @var array<string, string> table => onDelete behaviour */
    private array $targets = [
        'group_posts'      => 'cascade',
        'passport_records' => 'set null',
    ];

    public function up(): void
    {
        if (! Schema::hasTable('categories')) {
            return;
        }

        foreach ($this->targets as $table => $onDelete) {
            if (! Schema::hasTable($table) || $this->hasCategoryForeignKey($table)) {
                continue;
            }

            Schema::table($table, function (Blueprint $blueprint) use ($onDelete) {
                $foreign = $blueprint->foreign('category_id')->references('id')->on('categories');

                $onDelete === 'cascade' ? $foreign->cascadeOnDelete() : $foreign->nullOnDelete();
            });
        }
    }

    public function down(): void
    {
        foreach (array_keys($this->targets) as $table) {
            if (! Schema::hasTable($table) || ! $this->hasCategoryForeignKey($table)) {
                continue;
            }

            Schema::table($table, fn (Blueprint $blueprint) => $blueprint->dropForeign(['category_id']));
        }
    }

    /**
     * MySQL-only introspection; other drivers (the hand-built SQLite harness in
     * the test suite) report "no FK" and simply skip, which is correct for them.
     */
    private function hasCategoryForeignKey(string $table): bool
    {
        if (DB::getDriverName() !== 'mysql') {
            return true;
        }

        return DB::table('information_schema.KEY_COLUMN_USAGE')
            ->whereRaw('TABLE_SCHEMA = DATABASE()')
            ->where('TABLE_NAME', $table)
            ->where('COLUMN_NAME', 'category_id')
            ->where('REFERENCED_TABLE_NAME', 'categories')
            ->exists();
    }
};
