<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Per-skill scores now resolve a level of their own, the same way
 * attempt_category_scores already does.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('attempt_skill_scores', 'level_id')) {
            return;
        }

        Schema::table('attempt_skill_scores', function (Blueprint $table) {
            $table->foreignId('level_id')->nullable()->after('score_percentage')
                ->constrained('levels')->nullOnDelete();
        });
    }

    public function down(): void
    {
        if (! Schema::hasColumn('attempt_skill_scores', 'level_id')) {
            return;
        }

        Schema::table('attempt_skill_scores', function (Blueprint $table) {
            $table->dropForeign(['level_id']);
            $table->dropColumn('level_id');
        });
    }
};
