<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Currency reference table for the Invoicing module.
 *
 * Each invoice picks one currency, and line totals are stored in
 * integer minor units of THAT currency (e.g. piasters for EGP, cents
 * for USD). Other modules — payroll, project finance, dashboards —
 * stay piasters/EGP-only by design.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('currencies', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->char('code', 3)->unique();
            $table->string('name', 64);
            $table->string('symbol', 8);
            $table->unsignedTinyInteger('decimals')->default(2);
            $table->boolean('is_default')->default(false);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index('is_active');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('currencies');
    }
};
