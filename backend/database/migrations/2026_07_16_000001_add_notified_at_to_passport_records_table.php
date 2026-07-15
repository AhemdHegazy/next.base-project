<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('passport_records', function (Blueprint $table) {
            $table->timestamp('passport_notified_at')->nullable()->after('issued_at');
            $table->timestamp('badge_notified_at')->nullable()->after('passport_notified_at');
        });

        // Backfill: every passport that already exists was issued before these
        // alerts shipped. CheckPassportEligibility re-runs on every step approval,
        // so leaving these null would blast each of those students with a
        // "passport issued" email for a passport they received weeks ago. Stamping
        // them with issued_at marks them as already-notified.
        DB::table('passport_records')
            ->whereNotNull('issued_at')
            ->update(['passport_notified_at' => DB::raw('issued_at')]);

        DB::table('passport_records')
            ->whereNotNull('issued_at')
            ->where('has_badge', true)
            ->update(['badge_notified_at' => DB::raw('issued_at')]);
    }

    public function down(): void
    {
        Schema::table('passport_records', function (Blueprint $table) {
            $table->dropColumn(['passport_notified_at', 'badge_notified_at']);
        });
    }
};
