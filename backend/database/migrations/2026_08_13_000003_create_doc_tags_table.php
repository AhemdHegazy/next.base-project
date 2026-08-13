<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('doc_tags', function (Blueprint $table) {
            $table->id();
            $table->string('name_ar')->nullable();
            $table->string('slug', 160)->nullable()->unique();
            $table->string('color', 9)->nullable();
            $table->integer('order')->nullable()->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('doc_tags');
    }
};
