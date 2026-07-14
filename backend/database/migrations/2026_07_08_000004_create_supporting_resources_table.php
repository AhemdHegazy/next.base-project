<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('supporting_resources', function (Blueprint $table) {
            $table->id();
            $table->string('title_ar', 255);
            $table->string('title_en', 255)->nullable();
            $table->enum('type', [
                'video_youtube', 'podcast', 'image', 'pdf', 'article', 'study', 'link',
            ]);
            $table->text('description_ar')->nullable();
            $table->string('url', 1000)->nullable();
            $table->string('file_path', 500)->nullable();
            $table->longText('body_markdown')->nullable();
            $table->unsignedInteger('order')->default(0);
            $table->boolean('is_published')->default(true);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('supporting_resources');
    }
};