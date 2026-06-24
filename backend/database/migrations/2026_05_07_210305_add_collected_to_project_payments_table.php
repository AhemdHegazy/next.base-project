<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Adds a `collected` flag to project_payments. Uncollected rows
     * represent draft invoices that don't count toward the project's
     * paid total or progress until they're marked collected.
     *
     * Existing rows are backfilled to `true` because the historical
     * behaviour treated every recorded payment as money in.
     */
    public function up(): void
    {
        Schema::table('project_payments', function (Blueprint $table) {
            $table->boolean('collected')->default(true)->after('paid_on');
            $table->index(['project_id', 'collected'], 'pp_project_collected_idx');
        });
    }

    public function down(): void
    {
        Schema::table('project_payments', function (Blueprint $table) {
            $table->dropIndex('pp_project_collected_idx');
            $table->dropColumn('collected');
        });
    }
};
