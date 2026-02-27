<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     *
     * This migration updates all tables to use UUIDs instead of auto-incrementing integers.
     * This is required for Supabase compatibility.
     *
     * Note: This migration drops and recreates foreign key constraints to handle type changes.
     */
    public function up(): void
    {
        // Helper function to drop foreign key constraints
        $dropForeignKey = function ($table, $foreignKey) {
            try {
                $constraintName = DB::select("
                    SELECT CONSTRAINT_NAME
                    FROM information_schema.KEY_COLUMN_USAGE
                    WHERE TABLE_SCHEMA = DATABASE()
                    AND TABLE_NAME = '{$table}'
                    AND CONSTRAINT_NAME = '{$foreignKey}'
                ");
                if (!empty($constraintName)) {
                    DB::statement("ALTER TABLE {$table} DROP FOREIGN KEY {$foreignKey}");
                }
            } catch (\Exception $e) {
                // Constraint might not exist, continue
            }
        };

        // Drop foreign keys that reference users.id
        $dropForeignKey('providers', 'providers_user_id_foreign');
        $dropForeignKey('bookings', 'bookings_user_id_foreign');
        $dropForeignKey('reviews', 'reviews_user_id_foreign');
        $dropForeignKey('saved_items', 'saved_items_user_id_foreign');
        $dropForeignKey('idempotency_keys', 'idempotency_keys_user_id_foreign');
        $dropForeignKey('admin_audit_logs', 'admin_audit_logs_admin_id_foreign');
        $dropForeignKey('checkin_audit_logs', 'checkin_audit_logs_provider_id_foreign');
        $dropForeignKey('sync_cursors', 'sync_cursors_user_id_foreign');

        // Drop foreign keys that reference providers.id
        $dropForeignKey('listings', 'listings_provider_id_foreign');
        $dropForeignKey('bookings', 'bookings_provider_id_foreign');
        $dropForeignKey('reviews', 'reviews_provider_id_foreign');

        // Drop foreign keys that reference listings.id
        $dropForeignKey('bookings', 'bookings_listing_id_foreign');
        $dropForeignKey('reviews', 'reviews_listing_id_foreign');
        $dropForeignKey('saved_items', 'saved_items_listing_id_foreign');
        $dropForeignKey('listing_occurrences', 'listing_occurrences_listing_id_foreign');
        $dropForeignKey('consultation_slots', 'consultation_slots_listing_id_foreign');

        // Drop foreign keys that reference bookings.id
        $dropForeignKey('reviews', 'reviews_booking_id_foreign');
        $dropForeignKey('checkin_audit_logs', 'checkin_audit_logs_booking_id_foreign');

        // Drop foreign keys that reference listing_occurrences.id
        $dropForeignKey('bookings', 'bookings_listing_occurrence_id_foreign');

        // Update users table (must be first as it's referenced by others)
        Schema::table('users', function (Blueprint $table) {
            DB::statement('ALTER TABLE users MODIFY id CHAR(36) NOT NULL');
        });

        // Update providers table
        Schema::table('providers', function (Blueprint $table) {
            DB::statement('ALTER TABLE providers MODIFY id CHAR(36) NOT NULL');
            DB::statement('ALTER TABLE providers MODIFY user_id CHAR(36) NOT NULL');
        });

        // Re-add providers foreign key
        DB::statement('ALTER TABLE providers ADD CONSTRAINT providers_user_id_foreign FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE');

        // Update listings table
        Schema::table('listings', function (Blueprint $table) {
            DB::statement('ALTER TABLE listings MODIFY id CHAR(36) NOT NULL');
            DB::statement('ALTER TABLE listings MODIFY provider_id CHAR(36) NOT NULL');
        });

        // Re-add listings foreign keys
        DB::statement('ALTER TABLE listings ADD CONSTRAINT listings_provider_id_foreign FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE CASCADE');

        // Update listing_occurrences table
        if (Schema::hasTable('listing_occurrences')) {
            Schema::table('listing_occurrences', function (Blueprint $table) {
                DB::statement('ALTER TABLE listing_occurrences MODIFY id CHAR(36) NOT NULL');
                DB::statement('ALTER TABLE listing_occurrences MODIFY listing_id CHAR(36) NOT NULL');
            });
            DB::statement('ALTER TABLE listing_occurrences ADD CONSTRAINT listing_occurrences_listing_id_foreign FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE');
        }

        // Update consultation_slots table
        if (Schema::hasTable('consultation_slots')) {
            Schema::table('consultation_slots', function (Blueprint $table) {
                DB::statement('ALTER TABLE consultation_slots MODIFY id CHAR(36) NOT NULL');
                DB::statement('ALTER TABLE consultation_slots MODIFY listing_id CHAR(36) NOT NULL');
            });
            DB::statement('ALTER TABLE consultation_slots ADD CONSTRAINT consultation_slots_listing_id_foreign FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE');
        }

        // Update bookings table
        Schema::table('bookings', function (Blueprint $table) {
            DB::statement('ALTER TABLE bookings MODIFY id CHAR(36) NOT NULL');
            DB::statement('ALTER TABLE bookings MODIFY user_id CHAR(36) NOT NULL');
            DB::statement('ALTER TABLE bookings MODIFY listing_id CHAR(36) NOT NULL');
            DB::statement('ALTER TABLE bookings MODIFY provider_id CHAR(36) NOT NULL');
            if (Schema::hasColumn('bookings', 'listing_occurrence_id')) {
                DB::statement('ALTER TABLE bookings MODIFY listing_occurrence_id CHAR(36) NULL');
            }
        });

        // Re-add bookings foreign keys
        DB::statement('ALTER TABLE bookings ADD CONSTRAINT bookings_user_id_foreign FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE');
        DB::statement('ALTER TABLE bookings ADD CONSTRAINT bookings_listing_id_foreign FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE');
        DB::statement('ALTER TABLE bookings ADD CONSTRAINT bookings_provider_id_foreign FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE CASCADE');
        if (Schema::hasColumn('bookings', 'listing_occurrence_id') && Schema::hasTable('listing_occurrences')) {
            DB::statement('ALTER TABLE bookings ADD CONSTRAINT bookings_listing_occurrence_id_foreign FOREIGN KEY (listing_occurrence_id) REFERENCES listing_occurrences(id) ON DELETE SET NULL');
        }

        // Update reviews table
        Schema::table('reviews', function (Blueprint $table) {
            DB::statement('ALTER TABLE reviews MODIFY id CHAR(36) NOT NULL');
            DB::statement('ALTER TABLE reviews MODIFY user_id CHAR(36) NOT NULL');
            DB::statement('ALTER TABLE reviews MODIFY listing_id CHAR(36) NOT NULL');
            DB::statement('ALTER TABLE reviews MODIFY provider_id CHAR(36) NOT NULL');
            if (Schema::hasColumn('reviews', 'booking_id')) {
                DB::statement('ALTER TABLE reviews MODIFY booking_id CHAR(36) NULL');
            }
        });

        // Re-add reviews foreign keys
        DB::statement('ALTER TABLE reviews ADD CONSTRAINT reviews_user_id_foreign FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE');
        DB::statement('ALTER TABLE reviews ADD CONSTRAINT reviews_listing_id_foreign FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE');
        DB::statement('ALTER TABLE reviews ADD CONSTRAINT reviews_provider_id_foreign FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE CASCADE');
        if (Schema::hasColumn('reviews', 'booking_id')) {
            DB::statement('ALTER TABLE reviews ADD CONSTRAINT reviews_booking_id_foreign FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE');
        }

        // Update saved_items table
        Schema::table('saved_items', function (Blueprint $table) {
            DB::statement('ALTER TABLE saved_items MODIFY id CHAR(36) NOT NULL');
            DB::statement('ALTER TABLE saved_items MODIFY user_id CHAR(36) NOT NULL');
            DB::statement('ALTER TABLE saved_items MODIFY listing_id CHAR(36) NOT NULL');
        });

        // Re-add saved_items foreign keys
        DB::statement('ALTER TABLE saved_items ADD CONSTRAINT saved_items_user_id_foreign FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE');
        DB::statement('ALTER TABLE saved_items ADD CONSTRAINT saved_items_listing_id_foreign FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE');

        // Update idempotency_keys table
        if (Schema::hasTable('idempotency_keys')) {
            Schema::table('idempotency_keys', function (Blueprint $table) {
                DB::statement('ALTER TABLE idempotency_keys MODIFY id CHAR(36) NOT NULL');
                if (Schema::hasColumn('idempotency_keys', 'user_id')) {
                    DB::statement('ALTER TABLE idempotency_keys MODIFY user_id CHAR(36) NULL');
                }
            });
            if (Schema::hasColumn('idempotency_keys', 'user_id')) {
                DB::statement('ALTER TABLE idempotency_keys ADD CONSTRAINT idempotency_keys_user_id_foreign FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE');
            }
        }

        // Update admin_audit_logs table
        if (Schema::hasTable('admin_audit_logs')) {
            Schema::table('admin_audit_logs', function (Blueprint $table) {
                DB::statement('ALTER TABLE admin_audit_logs MODIFY id CHAR(36) NOT NULL');
                if (Schema::hasColumn('admin_audit_logs', 'admin_id')) {
                    DB::statement('ALTER TABLE admin_audit_logs MODIFY admin_id CHAR(36) NULL');
                }
            });
            if (Schema::hasColumn('admin_audit_logs', 'admin_id')) {
                DB::statement('ALTER TABLE admin_audit_logs ADD CONSTRAINT admin_audit_logs_admin_id_foreign FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE SET NULL');
            }
        }

        // Update checkin_audit_logs table
        if (Schema::hasTable('checkin_audit_logs')) {
            Schema::table('checkin_audit_logs', function (Blueprint $table) {
                DB::statement('ALTER TABLE checkin_audit_logs MODIFY id CHAR(36) NOT NULL');
                if (Schema::hasColumn('checkin_audit_logs', 'provider_id')) {
                    DB::statement('ALTER TABLE checkin_audit_logs MODIFY provider_id CHAR(36) NULL');
                }
                if (Schema::hasColumn('checkin_audit_logs', 'booking_id')) {
                    DB::statement('ALTER TABLE checkin_audit_logs MODIFY booking_id CHAR(36) NULL');
                }
            });
            if (Schema::hasColumn('checkin_audit_logs', 'provider_id')) {
                DB::statement('ALTER TABLE checkin_audit_logs ADD CONSTRAINT checkin_audit_logs_provider_id_foreign FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE SET NULL');
            }
            if (Schema::hasColumn('checkin_audit_logs', 'booking_id')) {
                DB::statement('ALTER TABLE checkin_audit_logs ADD CONSTRAINT checkin_audit_logs_booking_id_foreign FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE SET NULL');
            }
        }

        // Update sync_cursors table
        if (Schema::hasTable('sync_cursors')) {
            Schema::table('sync_cursors', function (Blueprint $table) {
                DB::statement('ALTER TABLE sync_cursors MODIFY id CHAR(36) NOT NULL');
                if (Schema::hasColumn('sync_cursors', 'user_id')) {
                    DB::statement('ALTER TABLE sync_cursors MODIFY user_id CHAR(36) NOT NULL');
                }
            });
            if (Schema::hasColumn('sync_cursors', 'user_id')) {
                DB::statement('ALTER TABLE sync_cursors ADD CONSTRAINT sync_cursors_user_id_foreign FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE');
            }
        }
    }

    /**
     * Reverse the migrations.
     *
     * WARNING: This will convert UUIDs back to integers, which may cause data loss
     * if UUIDs cannot be converted to integers. Only use if you haven't migrated data yet.
     */
    public function down(): void
    {
        // This migration is not easily reversible
        // Only run if you haven't migrated data yet
        throw new \Exception('Cannot reverse UUID migration after data has been migrated');
    }
};

