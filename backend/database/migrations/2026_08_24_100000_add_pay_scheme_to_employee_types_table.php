<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('employee_types', function (Blueprint $table): void {
            $table->enum('pay_scheme', ['full_time', 'part_time', 'freelance'])
                ->default('full_time')
                ->after('name');
        });

        DB::table('employee_types')->where('code', 'full_time')->update(['pay_scheme' => 'full_time']);
        DB::table('employee_types')->where('code', 'part_time')->update(['pay_scheme' => 'part_time']);
        DB::table('employee_types')->where('code', 'contract')->update(['pay_scheme' => 'freelance']);
    }

    public function down(): void
    {
        Schema::table('employee_types', function (Blueprint $table): void {
            $table->dropColumn('pay_scheme');
        });
    }
};
