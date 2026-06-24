<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('project_payments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('project_id')->constrained('projects')->cascadeOnDelete();
            $table->unsignedBigInteger('amount_piasters');
            $table->date('paid_on')->indexed();
            $table->foreignUuid('attachment_id')->nullable()->constrained('project_attachments')->nullOnDelete();
            $table->text('note')->nullable();
            $table->foreignUuid('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['project_id', 'paid_on'], 'pp_project_paid_on_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('project_payments');
    }
};
