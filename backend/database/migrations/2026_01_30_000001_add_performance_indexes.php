<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     * 
     * Adds performance indexes for common queries:
     * - User lookups by email
     * - User searches by name/email
     * - User filtering by role and status
     * - Password reset OTP lookups
     * - Admin audit log queries
     */
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // Index for role filtering
            if (!$this->indexExists('users', 'users_role_index')) {
                $table->index('role', 'users_role_index');
            }
            
            // Index for status filtering (suspended_at)
            if (!$this->indexExists('users', 'users_suspended_at_index')) {
                $table->index('suspended_at', 'users_suspended_at_index');
            }
            
            // Composite index for role + status filtering
            if (!$this->indexExists('users', 'users_role_suspended_index')) {
                $table->index(['role', 'suspended_at'], 'users_role_suspended_index');
            }
            
            // Index for created_at filtering and sorting
            if (!$this->indexExists('users', 'users_created_at_index')) {
                $table->index('created_at', 'users_created_at_index');
            }
        });

        Schema::table('password_reset_otps', function (Blueprint $table) {
            // Composite index for efficient OTP lookups
            if (!$this->indexExists('password_reset_otps', 'password_reset_otps_lookup_index')) {
                $table->index(['email', 'used_at', 'expires_at'], 'password_reset_otps_lookup_index');
            }
            
            // Index for user_id lookups
            if (!$this->indexExists('password_reset_otps', 'password_reset_otps_user_id_index')) {
                $table->index('user_id', 'password_reset_otps_user_id_index');
            }
        });

        Schema::table('admin_audit_logs', function (Blueprint $table) {
            // Composite index for resource lookups
            if (!$this->indexExists('admin_audit_logs', 'admin_audit_logs_resource_index')) {
                $table->index(['resource_type', 'resource_id', 'created_at'], 'admin_audit_logs_resource_index');
            }
            
            // Index for admin activity queries
            if (!$this->indexExists('admin_audit_logs', 'admin_audit_logs_admin_index')) {
                $table->index(['admin_id', 'created_at'], 'admin_audit_logs_admin_index');
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropIndex('users_email_index');
            $table->dropIndex('users_role_index');
            $table->dropIndex('users_suspended_at_index');
            $table->dropIndex('users_role_suspended_index');
            $table->dropIndex('users_created_at_index');
        });

        Schema::table('password_reset_otps', function (Blueprint $table) {
            $table->dropIndex('password_reset_otps_lookup_index');
            $table->dropIndex('password_reset_otps_user_id_index');
        });

        Schema::table('admin_audit_logs', function (Blueprint $table) {
            $table->dropIndex('admin_audit_logs_resource_index');
            $table->dropIndex('admin_audit_logs_admin_index');
        });
    }

    /**
     * Check if an index exists on a table.
     */
    private function indexExists(string $table, string $index): bool
    {
        $connection = Schema::getConnection();
        $databaseName = $connection->getDatabaseName();
        
        $result = $connection->select(
            "SELECT COUNT(*) as count 
             FROM information_schema.statistics 
             WHERE table_schema = ? 
             AND table_name = ? 
             AND index_name = ?",
            [$databaseName, $table, $index]
        );
        
        return $result[0]->count > 0;
    }
};
