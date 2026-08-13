<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('doc_doc_tag', function (Blueprint $table) {
            $table->id();
            $table->foreignId('doc_id')->nullable()->constrained('docs')->cascadeOnDelete();
            $table->foreignId('doc_tag_id')->nullable()->constrained('doc_tags')->cascadeOnDelete();
            $table->timestamps();

            $table->unique(['doc_id', 'doc_tag_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('doc_doc_tag');
    }
};
