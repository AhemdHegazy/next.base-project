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
     * Adds metadata column to admin_audit_logs table.
     * Metadata combines old_values, new_values, and description into a single JSON field
     * for compatibility with requirements while maintaining separate fields for querying.
     */
    public function up(): void
    {
        Schema::table('admin_audit_logs', function (Blueprint $table) {
            // Add metadata column that stores combined JSON
            // This is in addition to old_values and new_values for compatibility
            $table->json('metadata')->nullable()->after('description');
        });

        // Populate metadata for existing records
        // Metadata combines old_values, new_values, and description
        // Use Eloquent to ensure database-agnostic approach
        $auditLogs = DB::table('admin_audit_logs')
            ->whereNull('metadata')
            ->get();

        foreach ($auditLogs as $log) {
            $oldValues = $log->old_values ? json_decode($log->old_values, true) : [];
            $newValues = $log->new_values ? json_decode($log->new_values, true) : [];
            $description = $log->description ?? '';

            DB::table('admin_audit_logs')
                ->where('id', $log->id)
                ->update([
                    'metadata' => json_encode([
                        'old_values' => $oldValues,
                        'new_values' => $newValues,
                        'description' => $description,
                    ]),
                ]);
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('admin_audit_logs', function (Blueprint $table) {
            $table->dropColumn('metadata');
        });
    }
};

