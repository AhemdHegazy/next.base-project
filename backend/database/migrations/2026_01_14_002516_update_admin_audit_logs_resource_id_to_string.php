<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     * 
     * Updates resource_id column to support UUID strings (CHAR(36))
     * instead of unsignedBigInteger, since all resources now use UUIDs.
     */
    public function up(): void
    {
        if (Schema::hasTable('admin_audit_logs')) {
            // Drop the index on resource_id first
            Schema::table('admin_audit_logs', function (Blueprint $table) {
                $table->dropIndex(['resource_type', 'resource_id']);
            });

            // Change resource_id from unsignedBigInteger to string (CHAR(36) for UUIDs)
            DB::statement('ALTER TABLE admin_audit_logs MODIFY resource_id CHAR(36) NULL');

            // Re-add the index
            Schema::table('admin_audit_logs', function (Blueprint $table) {
                $table->index(['resource_type', 'resource_id']);
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (Schema::hasTable('admin_audit_logs')) {
            // Drop the index
            Schema::table('admin_audit_logs', function (Blueprint $table) {
                $table->dropIndex(['resource_type', 'resource_id']);
            });

            // Change resource_id back to unsignedBigInteger
            DB::statement('ALTER TABLE admin_audit_logs MODIFY resource_id BIGINT UNSIGNED NULL');

            // Re-add the index
            Schema::table('admin_audit_logs', function (Blueprint $table) {
                $table->index(['resource_type', 'resource_id']);
            });
        }
    }
};
