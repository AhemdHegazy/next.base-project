<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Platform switches for staff self-registration. When enabled, the account is
 * created active and can sign in immediately — no admin approval step.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('site_settings', function (Blueprint $table) {
            $table->boolean('teacher_registration_auto_approve')->default(false)->after('english_fields_enabled');
            $table->boolean('manager_registration_auto_approve')->default(false)->after('teacher_registration_auto_approve');
        });
    }

    public function down(): void
    {
        Schema::table('site_settings', function (Blueprint $table) {
            $table->dropColumn(['teacher_registration_auto_approve', 'manager_registration_auto_approve']);
        });
    }
};
