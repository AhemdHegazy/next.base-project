<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Strengths / development areas / goals can be tied to an assessment domain
 * (المجال). Follow-up items do not use this column.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('plan_sections', function (Blueprint $table) {
            $table->foreignId('category_id')
                ->nullable()
                ->after('item_type')
                ->constrained('categories')
                ->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('plan_sections', function (Blueprint $table) {
            $table->dropConstrainedForeignId('category_id');
        });
    }
};
