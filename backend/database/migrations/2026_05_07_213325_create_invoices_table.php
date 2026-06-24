<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Project-scoped invoice header. Snapshots the branding HTML + logo
 * path at create time so historical PDFs stay correct when settings
 * change. Money columns use the chosen currency's minor units (e.g.
 * piasters for EGP, cents for USD) — generic across currencies.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('invoices', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('project_id')->constrained('projects')->cascadeOnDelete();
            $table->foreignUuid('client_id')->constrained('clients')->restrictOnDelete();
            $table->foreignUuid('currency_id')->constrained('currencies')->restrictOnDelete();
            $table->foreignUuid('bank_account_id')->nullable()->constrained('bank_accounts')->nullOnDelete();

            $table->string('invoice_number', 64);
            $table->string('subject', 255);
            $table->date('invoice_date');

            $table->boolean('vat_applicable')->default(false);
            $table->decimal('vat_percent', 5, 2)->default(10.00);

            $table->unsignedBigInteger('subtotal_minor_units')->default(0);
            $table->unsignedBigInteger('vat_minor_units')->default(0);
            $table->unsignedBigInteger('total_minor_units')->default(0);

            // Snapshots of branding at create time
            $table->text('signature_html_snapshot')->nullable();
            $table->text('footer_html_snapshot')->nullable();
            $table->string('logo_path_snapshot', 500)->nullable();

            $table->enum('status', ['draft', 'sent', 'paid', 'cancelled'])->default('draft');
            $table->timestamp('sent_at')->nullable();
            $table->timestamp('paid_at')->nullable();

            $table->foreignUuid('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['project_id', 'invoice_number'], 'inv_project_number_unique');
            $table->index(['project_id', 'status'], 'inv_project_status_idx');
            $table->index('invoice_date');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('invoices');
    }
};
