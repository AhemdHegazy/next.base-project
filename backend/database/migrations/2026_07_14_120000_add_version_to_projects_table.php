<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table): void {
            // Nullable so existing rows keep a blank version rather than
            // being silently backfilled with a wrong one — the admin picks
            // the real value the next time they edit the project. New
            // projects always carry a version (required by StoreProjectRequest).
            $table->unsignedTinyInteger('version')->nullable()->after('year');
        });
    }

    public function down(): void
    {
        Schema::table('projects', function (Blueprint $table): void {
            $table->dropColumn('version');
        });
    }
};
