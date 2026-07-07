<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('plan_sections', function (Blueprint $table) {
            $table->id();
            $table->foreignId('plan_id')->constrained('plans')->cascadeOnDelete();
            $table->enum('item_type', [
                'strengths_point',
                'fields_of_development',
                'goals_selection',
                'followup_activities',
                'followup_challenges',
                'followup_future_steps',
                'guidelines',
            ]);
            $table->text('description')->nullable();
            $table->unsignedSmallInteger('order')->default(0);
            $table->timestamps();

            $table->index(['plan_id', 'item_type', 'order']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('plan_sections');
    }
};