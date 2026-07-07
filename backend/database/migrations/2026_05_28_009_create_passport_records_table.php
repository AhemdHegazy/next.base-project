<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('passport_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_id')->unique()->constrained('users')->cascadeOnDelete();
            $table->foreignId('step_submission_id')->nullable()->constrained('step_submissions')->nullOnDelete();
            $table->foreignId('category_id')->nullable()->constrained('categories')->nullOnDelete();
            $table->decimal('score_percentage', 5, 2);
            $table->char('uuid', 36)->unique();
            $table->timestamp('issued_at');
            $table->string('pdf_path', 500)->nullable();
            $table->string('badge_path', 500)->nullable();
            $table->json('fields_json'); // city, school, student_name, domain, future_path, role
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('passport_records');
    }
};
