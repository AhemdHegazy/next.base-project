<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('options', function (Blueprint $table) {
            $table->id();
            $table->foreignId('assessment_id')->nullable()->constrained('assessments')->nullOnDelete();
            $table->foreignId('category_id')->nullable()->constrained('categories')->nullOnDelete();
            $table->foreignId('question_id')->nullable()->constrained('questions')->nullOnDelete();
            $table->string('text_ar');
            $table->string('text_en')->nullable();
            $table->unsignedSmallInteger('weight')->default(0);
            $table->enum('type', ['positive', 'negative'])->nullable();
            $table->unsignedSmallInteger('order')->default(0);
            $table->timestamps();
            $table->index(['assessment_id', 'type', 'order']);
            $table->index(['category_id', 'type', 'order']);
            $table->index(['question_id', 'order']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('options');
    }
};
