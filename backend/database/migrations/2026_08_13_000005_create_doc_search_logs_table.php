<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('doc_search_logs', function (Blueprint $table) {
            $table->id();
            // Guests are never logged — their history lives in localStorage only.
            $table->foreignId('user_id')->nullable()->constrained('users')->cascadeOnDelete();
            $table->string('query', 191)->nullable();
            $table->integer('results_count')->nullable();
            $table->string('audience', 20)->nullable();
            $table->timestamps();

            $table->index(['user_id', 'created_at']);
            $table->index('query');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('doc_search_logs');
    }
};
