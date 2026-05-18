<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Sample migration. See docs/04_phase2_database_schema.md §2.1 for the
 * authoritative column list.
 *
 * NOTE: every Arabic-bearing table sets charset + collation explicitly so we
 * don't depend on the server-wide default (ADR 002).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('users', function (Blueprint $table) {
            $table->charset = 'utf8mb4';
            $table->collation = 'utf8mb4_unicode_520_ci';

            $table->bigIncrements('id');
            $table->string('name_ar', 150);
            $table->string('name_en', 150)->nullable();
            $table->string('email', 190)->unique();
            $table->string('phone_e164', 20)->unique()->nullable();
            $table->string('password');
            $table->date('date_of_birth')->nullable();
            $table->enum('gender', ['male', 'female', 'prefer_not_say'])->nullable();
            $table->string('avatar_path', 255)->nullable();
            $table->enum('locale', ['ar', 'en'])->default('ar');
            $table->string('timezone', 64)->default('Asia/Riyadh');
            $table->enum('status', ['invited', 'active', 'suspended', 'archived'])->default('invited');
            $table->timestamp('email_verified_at')->nullable();
            $table->timestamp('phone_verified_at')->nullable();
            $table->timestamp('last_login_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index('status');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('users');
    }
};
