<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('related_value_skills', function (Blueprint $table) {
            $table->id();
            $table->foreignId('category_id')->constrained()->cascadeOnDelete();
            $table->foreignId('skill_id')->nullable()->constrained()->nullOnDelete(); // optional link
            $table->string('title');
            $table->string('icon', 100)->nullable();  // lucide icon key
            $table->string('type', 100);              // free-text label
            $table->unsignedSmallInteger('order')->default(0);
            $table->timestamps();
            $table->index(['category_id', 'order']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('related_value_skills');
    }
};
