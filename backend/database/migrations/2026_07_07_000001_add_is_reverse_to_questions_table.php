<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('questions', function (Blueprint $table) {
            // Reverse-scored (negative-worded) Likert items: agreeing scores LOW.
            // Default false keeps every existing question positive-scored until seeded.
            $table->boolean('is_reverse')->default(false)->after('type');
        });
    }

    public function down(): void
    {
        Schema::table('questions', function (Blueprint $table) {
            $table->dropColumn('is_reverse');
        });
    }
};
