<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cycle Craft ERP — Project profitability fields
 *
 * Adds the four planner inputs that turn a project record into
 * something we can compare against time-tracking actuals:
 *
 *   - estimated_hours_admin     — admin's planned effort
 *   - estimated_hours_manager   — assigned PM's planned effort
 *   - contract_price_piasters   — مبلغ التعاقد. Crossing it = a loss.
 *   - margin_price_piasters     — early-warning ceiling. Crossing it
 *                                 means we've started eating the
 *                                 expected profit.
 *
 * Money is stored as integer piasters everywhere in this codebase, so
 * the pricing columns mirror `employees.hourly_rate_piasters`.
 *
 * All four columns are nullable — every existing project row predates
 * these planning concepts and there's no sensible backfill.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table): void {
            $table->decimal('estimated_hours_admin', 8, 2)->nullable()->after('description');
            $table->decimal('estimated_hours_manager', 8, 2)->nullable()->after('estimated_hours_admin');
            $table->unsignedBigInteger('contract_price_piasters')->nullable()->after('estimated_hours_manager');
            $table->unsignedBigInteger('margin_price_piasters')->nullable()->after('contract_price_piasters');
        });
    }

    public function down(): void
    {
        Schema::table('projects', function (Blueprint $table): void {
            $table->dropColumn([
                'estimated_hours_admin',
                'estimated_hours_manager',
                'contract_price_piasters',
                'margin_price_piasters',
            ]);
        });
    }
};
