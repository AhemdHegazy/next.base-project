<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('admin_audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignUuid('admin_id')->constrained('users')->onDelete('cascade');
            $table->string('action'); // e.g., 'provider.approve', 'listing.feature', 'booking.status_update'
            $table->string('resource_type'); // e.g., 'Provider', 'Listing', 'Booking', 'Review'
            $table->unsignedBigInteger('resource_id')->nullable(); // ID of the affected resource
            $table->json('old_values')->nullable(); // Previous state (for updates)
            $table->json('new_values')->nullable(); // New state (for updates)
            $table->text('description')->nullable(); // Human-readable description
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->timestamps();

            // Indexes
            $table->index('admin_id');
            $table->index('action');
            $table->index('resource_type');
            $table->index(['resource_type', 'resource_id']);
            $table->index('created_at');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('admin_audit_logs');
    }
};
