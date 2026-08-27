<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('task_statuses', function (Blueprint $table): void {
            $table->boolean('shows_overdue_badge')->default(true)->after('is_terminal');
        });

        // Preserve current behaviour: terminal columns (Completed) never
        // showed Overdue / Today. Admins can turn the badge back on.
        DB::table('task_statuses')->where('is_terminal', true)->update([
            'shows_overdue_badge' => false,
        ]);
    }

    public function down(): void
    {
        Schema::table('task_statuses', function (Blueprint $table): void {
            $table->dropColumn('shows_overdue_badge');
        });
    }
};
