<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('employees', function (Blueprint $table): void {
            $table->uuid('employee_type_id')->nullable()->after('position_id');
            $table->foreign('employee_type_id')
                ->references('id')->on('employee_types')
                ->nullOnDelete();
            $table->index('employee_type_id');
        });

        // Backfill from the legacy employment_type enum column via matching codes.
        $map = DB::table('employee_types')->pluck('id', 'code');

        foreach (['full_time', 'part_time', 'contract'] as $code) {
            if (! isset($map[$code])) {
                continue;
            }

            DB::table('employees')
                ->where('employment_type', $code)
                ->whereNull('employee_type_id')
                ->update(['employee_type_id' => $map[$code]]);
        }
    }

    public function down(): void
    {
        Schema::table('employees', function (Blueprint $table): void {
            $table->dropForeign(['employee_type_id']);
            $table->dropIndex(['employee_type_id']);
            $table->dropColumn('employee_type_id');
        });
    }
};
