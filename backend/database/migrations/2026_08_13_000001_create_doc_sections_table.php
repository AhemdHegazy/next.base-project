<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('doc_sections', function (Blueprint $table) {
            $table->id();
            $table->string('title_ar')->nullable();
            // 160 rather than 255: a utf8mb4 unique index on a full-length string
            // costs 1020 bytes, which is fine on InnoDB 8 but wasteful for a slug.
            $table->string('slug', 160)->nullable()->unique();
            $table->string('icon', 60)->nullable();
            $table->integer('order')->nullable()->default(0);
            $table->boolean('is_published')->nullable()->default(true);
            $table->timestamps();

            $table->index(['is_published', 'order']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('doc_sections');
    }
};
