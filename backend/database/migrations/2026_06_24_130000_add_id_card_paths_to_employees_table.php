<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * FEAT-001 — store the national-ID card images (front + back).
 *
 * Relative paths under the `public` disk (e.g. `employee-ids/abc.jpg`),
 * exactly like `avatar_path`. The EmployeeResource exposes both the raw path
 * and a resolved `*_url`.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('employees', function (Blueprint $table): void {
            $table->string('id_front_path', 500)->nullable()->after('avatar_path');
            $table->string('id_back_path', 500)->nullable()->after('id_front_path');
        });
    }

    public function down(): void
    {
        Schema::table('employees', function (Blueprint $table): void {
            $table->dropColumn(['id_front_path', 'id_back_path']);
        });
    }
};
