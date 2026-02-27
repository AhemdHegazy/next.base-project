# Migrations Cleanup Summary

## Overview
Cleaned up database migrations to keep only those essential for the authentication + admin template.

---

## Migrations Kept (13 files)

### 1. Laravel Framework Defaults
- ✅ `0001_01_01_000000_create_users_table.php` - Base users table
- ✅ `0001_01_01_000001_create_cache_table.php` - Cache table (for caching)
- ✅ `0001_01_01_000002_create_jobs_table.php` - Jobs table (for queues)

### 2. Users Table Extensions
- ✅ `2026_01_08_182732_extend_users_table.php` - Add phone, avatar_url, phone_verified_at
- ✅ `2026_01_08_190619_add_roles_to_users_table.php` - Add role enum (user, admin)
- ✅ `2026_01_09_135020_add_suspended_at_to_users_table.php` - Add suspension support
- ✅ `2026_01_16_222308_add_otp_fields_to_users_table.php` - Add OTP verification fields

### 3. UUID Support
- ✅ `2026_01_08_200000_update_tables_to_uuid.php` - Convert users.id to UUID

### 4. Password Reset
- ✅ `2026_01_17_003000_create_password_reset_otps_table.php` - Password reset via OTP

### 5. Admin Audit Logs
- ✅ `2026_01_08_192546_create_admin_audit_logs_table.php` - Create admin audit logs
- ✅ `2026_01_09_000000_update_admin_audit_logs_add_metadata.php` - Add metadata columns
- ✅ `2026_01_14_002516_update_admin_audit_logs_resource_id_to_string.php` - UUID support

### 6. Performance Indexes
- ✅ `2026_01_30_000001_add_performance_indexes.php` - Database indexes for optimization

---

## Migrations Deleted (86 files)

### Categories Deleted
- **Providers** (7 migrations) - Provider management system
- **Listings** (14 migrations) - Listing/events system
- **Bookings** (5 migrations) - Booking system
- **Reviews** (2 migrations) - Review system
- **Saved Items** (2 migrations) - Saved items/filters
- **Categories** (7 migrations) - Category management
- **Onboarding** (15 migrations) - User onboarding flow
- **Consultation Slots** (1 migration) - Consultation scheduling
- **Sync System** (3 migrations) - Offline sync
- **Idempotency** (2 migrations) - Request idempotency
- **Check-in** (1 migration) - Check-in system
- **Settings** (1 migration) - App settings
- **Interests** (1 migration) - User interests
- **Verifications** (2 migrations) - Youth verifications
- **Outcomes** (2 migrations) - Outcome tracking
- **Pricing Experiments** (2 migrations) - A/B testing
- **Billing** (2 migrations) - Billing system
- **Youth Feedback** (1 migration) - Feedback system
- **Quality Scores** (2 migrations) - Quality monitoring
- **Discount Thresholds** (1 migration) - Pricing rules
- **Manual Overrides** (1 migration) - Admin overrides
- **Provider Risk** (1 migration) - Risk assessment
- **Rule Enforcement** (1 migration) - Rule logs
- **Notifications** (1 migration) - Notification system
- **Redemptions** (1 migration) - Redemption system
- **Soft Deletes** (3 migrations) - Soft delete updates
- **Support Tickets** (2 migrations) - Support system
- **FAQs** (2 migrations) - FAQ system
- **Policies** (2 migrations) - Policy management
- **Targets** (2 migrations) - Target audience
- **Locations** (5 migrations) - Location management
- **Universities** (2 migrations) - University data
- **Fields** (3 migrations) - Study fields

---

## Final Database Schema

After running these 13 migrations, you'll have:

### Tables Created
1. **users** - User accounts with roles, OTP, suspension
2. **password_reset_tokens** - Laravel default (may not be used)
3. **sessions** - Laravel default
4. **cache** - Cache storage
5. **cache_locks** - Cache locks
6. **jobs** - Queue jobs
7. **job_batches** - Batch jobs
8. **failed_jobs** - Failed queue jobs
9. **password_reset_otps** - OTP-based password reset
10. **admin_audit_logs** - Admin action logging

### Users Table Columns
- `id` (UUID)
- `name`
- `email` (unique)
- `password`
- `role` (enum: 'user', 'admin')
- `phone`
- `phone_verified_at`
- `avatar_url`
- `suspended_at`
- `otp_code` (hashed)
- `otp_expires_at`
- `otp_verified_at`
- `email_verified_at`
- `remember_token`
- `created_at`
- `updated_at`
- `deleted_at` (soft deletes)

### Indexes
- Users: `email`, `role`, `suspended_at`, `created_at`, composite indexes
- Password Reset OTPs: composite indexes for efficient lookups
- Admin Audit Logs: resource and admin activity indexes

---

## Migration Order

Migrations will run in this order:
1. Base Laravel tables (users, cache, jobs)
2. Users table extensions (phone, role, suspension, OTP)
3. UUID conversion
4. Password reset OTPs table
5. Admin audit logs table + updates
6. Performance indexes

---

## Before You Run Migrations

### Option 1: Fresh Start (Recommended)
If you haven't run migrations yet or want a clean start:

```bash
cd backend
php artisan migrate:fresh
```

### Option 2: Existing Database
If you have an existing database with data:

```bash
cd backend

# Backup your database first!
mysqldump -u username -p database_name > backup.sql

# Then run migrations
php artisan migrate
```

**Warning:** The UUID conversion migration may fail if you have existing data with integer IDs. You may need to adjust or skip that migration.

---

## Post-Migration Checklist

After running migrations:

1. ✅ Verify tables exist:
```sql
SHOW TABLES;
```

2. ✅ Check users table structure:
```sql
DESCRIBE users;
```

3. ✅ Verify indexes:
```sql
SHOW INDEX FROM users;
```

4. ✅ Test authentication:
   - Register a user
   - Login
   - Test OTP verification
   - Test password reset

5. ✅ Test admin features:
   - Create admin user
   - Login as admin
   - View dashboard
   - Manage users

---

## Seeding (Optional)

Create a seeder for initial admin user:

```php
// database/seeders/AdminSeeder.php
<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class AdminSeeder extends Seeder
{
    public function run(): void
    {
        User::create([
            'name' => 'Admin',
            'email' => 'admin@example.com',
            'password' => Hash::make('password123'),
            'role' => 'admin',
            'email_verified_at' => now(),
        ]);
    }
}
```

Run seeder:
```bash
php artisan db:seed --class=AdminSeeder
```

---

## Rollback Plan

If you need to rollback:

```bash
# Rollback last batch
php artisan migrate:rollback

# Rollback all migrations
php artisan migrate:reset

# Rollback and re-run all migrations
php artisan migrate:refresh
```

---

## Summary

- **Before:** 99 migration files
- **After:** 13 migration files
- **Deleted:** 86 migrations (87%)
- **Database:** Clean, minimal schema for auth + admin template

**Status:** ✅ **Ready for fresh migration**
