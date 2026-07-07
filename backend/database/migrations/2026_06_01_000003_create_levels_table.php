<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('levels', function (Blueprint $table) {
            $table->id();
            $table->string('name_ar');
            $table->string('name_en');
            $table->text('description_ar')->nullable();
            $table->text('description_en')->nullable();
            $table->unsignedSmallInteger('min_score')->default(0);
            $table->unsignedSmallInteger('max_score')->default(100);
            $table->string('color')->nullable();
            $table->unsignedSmallInteger('order')->default(0);
            $table->foreignId('assessment_id')->nullable()->constrained('assessments')->nullOnDelete();
            // category_id references categories (migration 000004) — no FK to avoid ordering conflict
            $table->unsignedBigInteger('category_id')->nullable()->index();
            $table->enum('type', ['assessment', 'category'])->default('assessment');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('levels');
    }
};
