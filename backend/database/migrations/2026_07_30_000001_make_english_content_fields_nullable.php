<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * The English content fields become optional: the platform is Arabic-first and
 * admins were being blocked from saving a skill / assessment / recommendation
 * they only had Arabic copy for.
 *
 * The FormRequests were relaxed to `nullable` alongside this. Without the column
 * change the relaxed rules would just move the failure from a clean 422 to a
 * "column cannot be null" 500, so the two have to ship together.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('assessments', function (Blueprint $table) {
            $table->string('title_en')->nullable()->change();
        });

        Schema::table('skills', function (Blueprint $table) {
            $table->string('name_en')->nullable()->change();
        });

        Schema::table('recommendations', function (Blueprint $table) {
            $table->string('title_en')->nullable()->change();
            $table->text('body_en')->nullable()->change();
        });
    }

    public function down(): void
    {
        // Backfill before restoring NOT NULL, or rows saved Arabic-only would
        // block the rollback.
        DB::table('assessments')->whereNull('title_en')->update(['title_en' => '']);
        DB::table('skills')->whereNull('name_en')->update(['name_en' => '']);
        DB::table('recommendations')->whereNull('title_en')->update(['title_en' => '']);
        DB::table('recommendations')->whereNull('body_en')->update(['body_en' => '']);

        Schema::table('assessments', function (Blueprint $table) {
            $table->string('title_en')->nullable(false)->change();
        });

        Schema::table('skills', function (Blueprint $table) {
            $table->string('name_en')->nullable(false)->change();
        });

        Schema::table('recommendations', function (Blueprint $table) {
            $table->string('title_en')->nullable(false)->change();
            $table->text('body_en')->nullable(false)->change();
        });
    }
};
