<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('activities', function (Blueprint $table) {
            $table->id();
            $table->unsignedTinyInteger('station'); // 1, 2, or 3
            $table->string('title_ar');
            $table->string('title_en');
            $table->string('type'); // live, assessment, content, workshop, plan, community, podcast, mentoring
            $table->string('modality')->nullable(); // sync / async
            $table->unsignedSmallInteger('duration_hours')->default(0);
            $table->unsignedSmallInteger('duration_minutes')->default(0);
            $table->unsignedTinyInteger('min_score')->default(8);
            $table->unsignedTinyInteger('max_score')->default(10);
            $table->json('rubric_json')->nullable();
            $table->unsignedSmallInteger('order')->default(0);
            $table->timestamps();

            $table->index(['station', 'order']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('activities');
    }
};
