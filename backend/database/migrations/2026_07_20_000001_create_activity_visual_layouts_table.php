<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('activity_visual_layouts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('activity_id')->unique()->constrained('activities')->cascadeOnDelete();
            $table->unsignedTinyInteger('schema_version')->default(1);
            $table->string('background_image_path', 500)->nullable();
            $table->string('background_image_original_name', 255)->nullable();
            $table->decimal('aspect_ratio', 8, 4)->nullable();
            $table->enum('image_fit', ['contain', 'cover'])->default('contain');
            $table->enum('pending_effect', ['none', 'grayscale'])->default('none');
            $table->unsignedTinyInteger('overlay_opacity')->default(0);
            $table->json('elements_json')->nullable();
            $table->json('settings_json')->nullable();
            $table->timestamps();

            $table->index(['schema_version']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('activity_visual_layouts');
    }
};
