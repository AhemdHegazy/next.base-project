<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('passport_records', function (Blueprint $table) {
            // 0 = nothing celebrated yet, 1 = passport celebration shown,
            // 2 = badge (المؤثر المهاري) celebration shown. Advances only, capped
            // by what's earned. Distinct from passport_notified_at/badge_notified_at,
            // which gate emails — this gates the on-screen confetti/popup.
            $table->unsignedTinyInteger('celebration_level')->default(0)->after('has_badge');
        });
    }

    public function down(): void
    {
        Schema::table('passport_records', function (Blueprint $table) {
            $table->dropColumn('celebration_level');
        });
    }
};
