<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('schools', function (Blueprint $table) {
            $table->id();
            $table->foreignId('department_id')->nullable()->constrained('departments')->nullOnDelete();
            $table->foreignId('area_id')->nullable()->constrained('areas')->nullOnDelete();
            $table->string('name_ar');
            $table->string('name_en');
            $table->string('address')->nullable();
            $table->timestamps();

            $table->index('department_id');
            $table->index('area_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('schools');
    }
};
