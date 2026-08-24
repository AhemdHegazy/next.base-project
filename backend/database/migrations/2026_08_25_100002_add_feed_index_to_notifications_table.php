<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * `uuidMorphs('notifiable')` only indexes (notifiable_type, notifiable_id),
 * so NotificationController@index — which orders by `read_at IS NOT NULL`
 * then `created_at desc` — filesorts every call. The bell now polls every
 * 15s, which turns that into ~240 requests/hour/user.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('notifications', function (Blueprint $table): void {
            $table->index(['notifiable_type', 'notifiable_id', 'created_at'], 'notifications_feed_idx');
        });
    }

    public function down(): void
    {
        Schema::table('notifications', function (Blueprint $table): void {
            $table->dropIndex('notifications_feed_idx');
        });
    }
};
