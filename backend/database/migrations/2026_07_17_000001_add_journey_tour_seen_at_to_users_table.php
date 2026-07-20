<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // Stamped the first time the student finishes/dismisses the journey tour.
            // Stored per-account (not localStorage) so the tour doesn't re-appear when
            // the student signs in from another device.
            $table->timestamp('journey_tour_seen_at')->nullable()->after('is_active');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('journey_tour_seen_at');
        });
    }
};
