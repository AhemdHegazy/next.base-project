<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('passport_designs', function (Blueprint $table) {
            $table->string('inner_image_path', 500)->nullable()->after('cover_image_path');
            $table->json('field_positions')->nullable()->after('badge_image_path');
        });
    }

    public function down(): void
    {
        Schema::table('passport_designs', function (Blueprint $table) {
            $table->dropColumn(['inner_image_path', 'field_positions']);
        });
    }
};
