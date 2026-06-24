<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('invoice_items', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('invoice_id')->constrained('invoices')->cascadeOnDelete();
            $table->unsignedSmallInteger('position');
            $table->text('description');
            $table->unsignedBigInteger('lump_sum_minor_units');
            $table->decimal('billing_percent', 5, 2);
            // Server-computed: round(lump_sum_minor_units * billing_percent / 100)
            $table->unsignedBigInteger('amount_minor_units');
            $table->timestamps();

            $table->index(['invoice_id', 'position']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('invoice_items');
    }
};
