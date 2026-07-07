<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('attempt_category_scores', function (Blueprint $table) {
            $table->id();
            $table->foreignId('attempt_id')->constrained('assessment_attempts')->cascadeOnDelete();
            $table->foreignId('category_id')->constrained()->cascadeOnDelete();
            $table->unsignedSmallInteger('total_points');
            $table->unsignedSmallInteger('earned_points');
            $table->unsignedTinyInteger('score_percentage');
            $table->foreignId('level_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamps();
            $table->unique(['attempt_id', 'category_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('attempt_category_scores');
    }
};
