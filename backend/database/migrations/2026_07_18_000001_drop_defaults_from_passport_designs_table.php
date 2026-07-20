<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('passport_designs', function (Blueprint $table) {
            $table->dropColumn(['default_future_path', 'default_role', 'subtitle_ar']);
        });
    }

    public function down(): void
    {
        Schema::table('passport_designs', function (Blueprint $table) {
            $table->string('default_future_path', 255)->nullable();
            $table->string('default_role', 255)->nullable();
            $table->string('subtitle_ar', 255)->nullable();
        });
    }
};
