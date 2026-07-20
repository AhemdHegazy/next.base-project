<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * The first-visit tour grew from a single journey-page spotlight into a full
     * guided walkthrough that spans every main page and runs for managers and
     * teachers too, so the "seen" stamp is no longer journey-specific.
     */
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->renameColumn('journey_tour_seen_at', 'onboarding_tour_seen_at');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->renameColumn('onboarding_tour_seen_at', 'journey_tour_seen_at');
        });
    }
};
