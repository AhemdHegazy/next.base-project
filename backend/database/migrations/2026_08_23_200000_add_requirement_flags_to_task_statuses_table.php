<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('task_statuses', function (Blueprint $table): void {
            $table->boolean('requires_responsible')->default(true)->after('is_terminal');
            $table->boolean('requires_accountable')->default(false)->after('requires_responsible');
            $table->boolean('requires_consulted')->default(false)->after('requires_accountable');
            $table->boolean('requires_informed')->default(false)->after('requires_consulted');
            $table->boolean('requires_due_date')->default(false)->after('requires_informed');
        });
    }

    public function down(): void
    {
        Schema::table('task_statuses', function (Blueprint $table): void {
            $table->dropColumn([
                'requires_responsible',
                'requires_accountable',
                'requires_consulted',
                'requires_informed',
                'requires_due_date',
            ]);
        });
    }
};
