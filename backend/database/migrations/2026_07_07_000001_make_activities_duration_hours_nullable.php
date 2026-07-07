<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('activities', function (Blueprint $table) {
            // Optional duration for journey steps/activities — mirror journey_stations.
            $table->decimal('duration_hours', 5, 1)->nullable()->default(null)->change();
        });
    }

    public function down(): void
    {
        DB::table('activities')->whereNull('duration_hours')->update(['duration_hours' => 0]);

        Schema::table('activities', function (Blueprint $table) {
            $table->unsignedSmallInteger('duration_hours')->default(0)->change();
        });
    }
};
