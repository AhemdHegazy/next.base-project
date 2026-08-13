<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Audience for المادة الإثرائية: published items may target students, teachers, or both.
 * Existing rows stay student-visible only (matches prior behaviour).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('supporting_resources', function (Blueprint $table) {
            $table->boolean('visible_to_students')->nullable()->after('is_published');
            $table->boolean('visible_to_teachers')->nullable()->after('visible_to_students');
        });

        DB::table('supporting_resources')->update([
            'visible_to_students' => true,
            'visible_to_teachers' => false,
        ]);
    }

    public function down(): void
    {
        Schema::table('supporting_resources', function (Blueprint $table) {
            $table->dropColumn(['visible_to_students', 'visible_to_teachers']);
        });
    }
};
