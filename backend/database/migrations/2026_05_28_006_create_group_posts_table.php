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
            // FK added later by 2026_07_15_000000_add_deferred_category_foreign_keys:
            // `categories` is only created in 2026_06_01_000004, so constraining it
            // here breaks a from-scratch migrate (this file sorts first).
            $table->foreignId('category_id');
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
