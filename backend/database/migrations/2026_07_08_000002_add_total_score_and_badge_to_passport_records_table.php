<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('passport_records', function (Blueprint $table) {
            $table->unsignedSmallInteger('total_score')->nullable()->after('score_percentage');
            $table->boolean('has_badge')->default(false)->after('total_score');
        });
    }

    public function down(): void
    {
        Schema::table('passport_records', function (Blueprint $table) {
            $table->dropColumn(['total_score', 'has_badge']);
        });
    }
};