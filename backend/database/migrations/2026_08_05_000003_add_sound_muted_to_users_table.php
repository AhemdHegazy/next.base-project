<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * "Mute all sounds" — one account-level flag covering both the notification ding
 * and the chat pop, so the choice follows the user across devices instead of
 * living in one browser's localStorage.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // Nullable per CLAUDE.md. NULL means "never chose" and reads as not muted.
            $table->boolean('sound_muted')->nullable()->after('is_active');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('sound_muted');
        });
    }
};
