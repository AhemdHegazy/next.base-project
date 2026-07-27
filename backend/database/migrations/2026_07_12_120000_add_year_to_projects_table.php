<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table): void {
            $table->string('year', 4)->nullable()->after('code');
        });

        // Also widen the `code` column from 32 to 64 chars to accommodate
        // the new auto-generated format (e.g. 2024-BOLD-ALDH-COMP).
        Schema::table('projects', function (Blueprint $table): void {
            $table->string('code', 64)->change();
        });
    }

    public function down(): void
    {
        Schema::table('projects', function (Blueprint $table): void {
            $table->dropColumn('year');
        });

        Schema::table('projects', function (Blueprint $table): void {
            $table->string('code', 32)->change();
        });
    }
};
