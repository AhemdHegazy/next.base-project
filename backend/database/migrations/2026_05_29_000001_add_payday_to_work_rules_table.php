<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('work_rules', function (Blueprint $table): void {
            $table->unsignedTinyInteger('payday')->nullable()->after('weekend_days');
        });
    }

    public function down(): void
    {
        Schema::table('work_rules', function (Blueprint $table): void {
            $table->dropColumn('payday');
        });
    }
};
