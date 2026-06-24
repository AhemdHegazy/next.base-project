<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table) {
            $table->date('next_payment_date')->nullable()->after('margin_price_piasters');
            $table->unsignedBigInteger('next_payment_value_piasters')->nullable()->after('next_payment_date');
            $table->timestamp('next_payment_alert_sent_at')->nullable()->after('next_payment_value_piasters');

            $table->index('next_payment_date', 'p_next_payment_date_idx');
        });
    }

    public function down(): void
    {
        Schema::table('projects', function (Blueprint $table) {
            $table->dropIndex('p_next_payment_date_idx');
            $table->dropColumn(['next_payment_date', 'next_payment_value_piasters', 'next_payment_alert_sent_at']);
        });
    }
};
