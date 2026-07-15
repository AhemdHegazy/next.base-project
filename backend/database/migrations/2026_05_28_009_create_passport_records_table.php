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
            // FK added later by 2026_07_15_000000_add_deferred_category_foreign_keys:
            // `categories` is only created in 2026_06_01_000004, so constraining it
            // here breaks a from-scratch migrate (this file sorts first).
            $table->foreignId('category_id')->nullable();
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
