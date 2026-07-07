<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('group_posts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('step_id')->constrained('activities')->cascadeOnDelete();
            $table->foreignId('category_id')->constrained('categories')->cascadeOnDelete();
            $table->foreignId('author_id')->nullable()->constrained('users')->nullOnDelete();
            $table->json('content_json');
            $table->boolean('is_pinned')->default(false);
            $table->boolean('is_nominated')->default(false);
            $table->timestamps();

            $table->index(['step_id', 'category_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('group_posts');
    }
};
