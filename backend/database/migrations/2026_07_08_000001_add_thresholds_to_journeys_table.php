<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('journeys', function (Blueprint $table) {
            $table->unsignedSmallInteger('passport_threshold')->nullable()->after('is_active');
            $table->unsignedSmallInteger('badge_threshold')->nullable()->after('passport_threshold');
        });
    }

    public function down(): void
    {
        Schema::table('journeys', function (Blueprint $table) {
            $table->dropColumn(['passport_threshold', 'badge_threshold']);
        });
    }
};