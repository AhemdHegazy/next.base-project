<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Levels can now be scoped to a skill, alongside the existing assessment and
 * domain scopes. `skill_id` mirrors `category_id` (indexed, no inline FK is
 * needed here because `skills` is created well before this migration runs).
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('levels', 'skill_id')) {
            Schema::table('levels', function (Blueprint $table) {
                $table->foreignId('skill_id')->nullable()->after('category_id')
                    ->constrained('skills')->nullOnDelete();
            });
        }

        $this->setTypeEnum(['assessment', 'category', 'skill']);
    }

    public function down(): void
    {
        DB::table('levels')->where('type', 'skill')->update(['type' => 'assessment']);

        $this->setTypeEnum(['assessment', 'category']);

        if (Schema::hasColumn('levels', 'skill_id')) {
            Schema::table('levels', function (Blueprint $table) {
                $table->dropForeign(['skill_id']);
                $table->dropColumn('skill_id');
            });
        }
    }

    /**
     * MySQL-only: other drivers store enums as plain strings, so widening the
     * allowed set is a no-op for them.
     *
     * @param  list<string>  $values
     */
    private function setTypeEnum(array $values): void
    {
        if (DB::getDriverName() !== 'mysql') {
            return;
        }

        $list = implode(',', array_map(fn (string $v) => "'{$v}'", $values));

        DB::statement("ALTER TABLE levels MODIFY type ENUM({$list}) NOT NULL DEFAULT 'assessment'");
    }
};
