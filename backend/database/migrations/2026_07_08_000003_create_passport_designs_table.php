<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('passport_designs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('journey_id')->constrained('journeys')->cascadeOnDelete();
            $table->foreignId('category_id')->constrained('categories')->cascadeOnDelete();
            $table->string('cover_color', 9)->nullable();
            $table->string('cover_image_path', 500)->nullable();
            $table->string('badge_image_path', 500)->nullable();
            $table->string('default_future_path', 255)->nullable();
            $table->string('default_role', 255)->nullable();
            $table->string('subtitle_ar', 255)->nullable();
            $table->timestamps();

            $table->unique(['journey_id', 'category_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('passport_designs');
    }
};