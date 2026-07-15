<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('career_paths', function (Blueprint $table) {
            $table->id();
            $table->foreignId('category_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->string('icon', 100)->nullable();
            $table->enum('type', ['path', 'role']);
            $table->unsignedSmallInteger('order')->default(0);
            $table->timestamps();
            $table->index(['category_id', 'type', 'order']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('career_paths');
    }
};
