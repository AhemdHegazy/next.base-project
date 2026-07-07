<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('journey_phases', function (Blueprint $table) {
            $table->id();
            $table->foreignId('journey_id')->constrained('journeys')->cascadeOnDelete();
            $table->string('title_ar', 200);
            $table->string('title_en', 200);
            $table->unsignedTinyInteger('order')->default(0);
            $table->decimal('duration_hours', 5, 1)->nullable();
            $table->boolean('is_external')->default(false);
            $table->timestamps();

            $table->index(['journey_id', 'order']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('journey_phases');
    }
};
