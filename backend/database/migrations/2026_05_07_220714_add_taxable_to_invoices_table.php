<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Adds a `taxable` flag so invoices can be classified as:
 *   - taxable=false, vat_applicable=false  → Not Taxable (0%, no line)
 *   - taxable=true,  vat_applicable=false  → Taxable, no VAT (0%, indicated)
 *   - taxable=true,  vat_applicable=true   → Taxable + VAT (apply vat_percent)
 *
 * Existing rows backfill to `taxable=true` since the previous column-set
 * implicitly treated every invoice as taxable.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('invoices', function (Blueprint $table) {
            $table->boolean('taxable')->default(true)->after('invoice_date');
        });
    }

    public function down(): void
    {
        Schema::table('invoices', function (Blueprint $table) {
            $table->dropColumn('taxable');
        });
    }
};
