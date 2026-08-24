<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * RACI chain state on the task itself.
 *
 * `current_raci_role` is a plain string, NOT a MySQL enum: the
 * `TaskRaciRole` cast on the model already gives type safety, and a real
 * enum column would need doctrine/dbal gymnastics the day a fifth role or
 * a rename shows up.
 *
 * A null `current_raci_role` is ambiguous on its own — it means both "no
 * assignments, chain never started" and "chain finished". `chain_completed_at`
 * disambiguates, and doubles as the de-dup guard so the chain-completed
 * notification fires exactly once per completion (same trick as
 * `projects.hours_breached_at`).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tasks', function (Blueprint $table): void {
            $table->string('current_raci_role', 20)->nullable()->after('task_status_id');
            $table->timestamp('chain_completed_at')->nullable()->after('current_raci_role');
        });
    }

    public function down(): void
    {
        Schema::table('tasks', function (Blueprint $table): void {
            $table->dropColumn(['current_raci_role', 'chain_completed_at']);
        });
    }
};
