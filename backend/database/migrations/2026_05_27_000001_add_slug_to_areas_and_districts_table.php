<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('areas', function (Blueprint $table) {
            $table->string('slug')->nullable()->unique()->after('name_en');
        });

        Schema::table('districts', function (Blueprint $table) {
            $table->string('slug')->nullable()->unique()->after('name_en');
        });

        // Backfill slugs for existing records
        \DB::table('areas')->orderBy('id')->each(function ($area) {
            $slug = Str::slug($area->name_en ?: $area->name_ar);
            $base = $slug;
            $i = 1;
            while (\DB::table('areas')->where('slug', $slug)->where('id', '!=', $area->id)->exists()) {
                $slug = $base . '-' . $i++;
            }
            \DB::table('areas')->where('id', $area->id)->update(['slug' => $slug]);
        });

        \DB::table('districts')->orderBy('id')->each(function ($district) {
            $slug = Str::slug($district->name_en ?: $district->name_ar);
            $base = $slug;
            $i = 1;
            while (\DB::table('districts')->where('slug', $slug)->where('id', '!=', $district->id)->exists()) {
                $slug = $base . '-' . $i++;
            }
            \DB::table('districts')->where('id', $district->id)->update(['slug' => $slug]);
        });
    }

    public function down(): void
    {
        Schema::table('areas', function (Blueprint $table) {
            $table->dropColumn('slug');
        });

        Schema::table('districts', function (Blueprint $table) {
            $table->dropColumn('slug');
        });
    }
};
