<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('supporting_resource_files', function (Blueprint $table) {
            $table->id();
            $table->foreignId('resource_id')->constrained('supporting_resources')->cascadeOnDelete();
            $table->string('file_path', 500);
            $table->string('caption_ar', 255)->nullable();
            $table->unsignedInteger('order')->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('supporting_resource_files');
    }
};