<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cycle Craft ERP — drop the marketplace-era columns from `users`.
 *
 * `interests`, `area`, and `is_student` are leftovers from the previous
 * project this repo used to host. The ERP has no concept of any of them
 * (the user → employee → department graph replaces all three). Removing
 * them now keeps the User model honest and stops new code from
 * accidentally relying on dead columns.
 *
 * Their indexes (added in 2026_01_08_182732_extend_users_table) are
 * dropped first so the column drop succeeds.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            // Drop the indexes that were created alongside these columns.
            // Wrapped in try/catch via Schema::hasColumn so re-running on a
            // partially-cleaned DB is safe.
            if (Schema::hasColumn('users', 'area')) {
                $table->dropIndex(['area']);
            }

            if (Schema::hasColumn('users', 'is_student')) {
                $table->dropIndex(['is_student']);
            }
        });

        Schema::table('users', function (Blueprint $table): void {
            $columnsToDrop = array_filter(
                ['interests', 'area', 'is_student'],
                fn (string $column) => Schema::hasColumn('users', $column),
            );

            if (! empty($columnsToDrop)) {
                $table->dropColumn($columnsToDrop);
            }
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->json('interests')->nullable()->after('avatar_url');
            $table->string('area')->nullable()->after('interests');
            $table->boolean('is_student')->default(false)->after('area');
        });

        Schema::table('users', function (Blueprint $table): void {
            $table->index('area');
            $table->index('is_student');
        });
    }
};
