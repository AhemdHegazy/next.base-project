# PR #7: Data Migration Commands

This document describes the Laravel Artisan commands for importing data from Supabase exports into MySQL.

---

## Overview

The migration commands import JSON export files (created by `migration/scripts/01_export_supabase.py`) into Laravel MySQL database. All commands are **idempotent** - safe to re-run without creating duplicates.

**Key Features:**
- ✅ Idempotent imports (checks for existing records)
- ✅ Transaction-wrapped (atomic per table)
- ✅ Foreign key handling (temporarily disabled during import)
- ✅ Data transformation (Supabase format → Laravel format)
- ✅ Comprehensive logging
- ✅ Progress tracking

---

## Prerequisites

1. **Export Data First**
   ```bash
   cd migration
   python scripts/01_export_supabase.py
   ```

2. **Laravel Migrations Run**
   ```bash
   cd backend
   php artisan migrate
   ```

3. **Export Files Available**
   - Files should be in `migration/data/exports/`
   - Expected: `{table}_latest.json` files

---

## Available Commands

### Individual Table Commands

#### 1. Import Users
```bash
php artisan migrate:data:users
php artisan migrate:data:users --force  # Update existing records
php artisan migrate:data:users --file=/path/to/users_export.json
```

**Imports:** Users from `auth.users` + `profiles` (merged)

#### 2. Import Providers
```bash
php artisan migrate:data:providers
php artisan migrate:data:providers --force
```

**Imports:** Provider profiles

#### 3. Import Listings
```bash
php artisan migrate:data:listings
php artisan migrate:data:listings --force
```

**Imports:** Events and consultations

#### 4. Import Listing Occurrences
```bash
php artisan migrate:data:listing-occurrences
php artisan migrate:data:listing-occurrences --force
```

**Imports:** Event occurrences (may be empty if table doesn't exist in Supabase)

#### 5. Import Consultation Slots
```bash
php artisan migrate:data:consultation-slots
php artisan migrate:data:consultation-slots --force
```

**Imports:** Consultation availability slots (may be empty if table doesn't exist in Supabase)

#### 6. Import Bookings
```bash
php artisan migrate:data:bookings
php artisan migrate:data:bookings --force
```

**Imports:** User bookings

#### 7. Import Reviews
```bash
php artisan migrate:data:reviews
php artisan migrate:data:reviews --force
```

**Imports:** User reviews

#### 8. Import Saved Items
```bash
php artisan migrate:data:saved-items
php artisan migrate:data:saved-items --force
```

**Imports:** User saved/favorited listings

---

### Master Commands

#### Import All (Recommended)
```bash
php artisan migrate:data:all
php artisan migrate:data:all --force
php artisan migrate:data:all --skip-validation
```

**What it does:**
1. Imports all tables in correct dependency order
2. Runs validation after import (unless `--skip-validation`)
3. Displays summary of all migrations

**Dependency Order:**
1. users
2. providers
3. listings
4. listing-occurrences
5. consultation-slots
6. bookings
7. reviews
8. saved-items

#### Validate Migration
```bash
php artisan migrate:data:validate
```

**Validates:**
- Row counts
- Relationship integrity (no orphaned records)
- Data integrity (required fields, valid enums, etc.)

---

## Command Options

### Common Options

**`--file=path`**
- Specify custom export file path
- Example: `--file=/path/to/users_20260109.json`
- Default: Uses `{table}_latest.json` from export directory

**`--force`**
- Update existing records instead of skipping
- Default: Skip existing records (idempotent)

### Master Command Options

**`--skip-validation`**
- Skip validation after import
- Use when running validation separately

---

## Usage Examples

### Basic Import (All Tables)

```bash
# 1. Export from Supabase
cd migration
python scripts/01_export_supabase.py

# 2. Import to MySQL
cd ../backend
php artisan migrate:data:all
```

### Import Single Table

```bash
php artisan migrate:data:users
```

### Re-import with Updates

```bash
php artisan migrate:data:all --force
```

### Import with Custom File

```bash
php artisan migrate:data:users --file=../migration/data/exports/users_20260109_143022.json
```

### Validate After Import

```bash
php artisan migrate:data:all
php artisan migrate:data:validate
```

---

## Output and Logging

### Console Output

Each command displays:
- Progress bar for large imports
- Real-time counts (imported, skipped, errors)
- Summary statistics
- Error details (if any)

**Example Output:**
```
Starting data migration: users
Found 150 records to import
Foreign key checks disabled
 100/100 [████████████████████████████] 100%

============================================================
Migration Summary: users
============================================================
✅ Imported: 150
⏭️  Skipped (already exists): 0
❌ Errors: 0
============================================================
Foreign key checks enabled
```

### Error Handling

- **Errors are logged** but don't stop the import
- **Error summary** displayed at the end
- **First 10 errors** shown in detail
- **Transaction rollback** on critical failures

---

## Data Transformation

### Timestamps
- **Input:** ISO 8601 with timezone (`2024-01-01T12:00:00+00:00`)
- **Output:** UTC Carbon instances
- **Handling:** Preserves timezone, normalizes to UTC

### Arrays
- **Input:** PostgreSQL arrays or JSON strings
- **Output:** PHP arrays (stored as JSON in MySQL)
- **Examples:** `tags`, `gallery_urls`, `interests`, `expertise_areas`

### Enums/Status
- **Input:** String values from Supabase
- **Output:** Validated against Laravel enum constants
- **Mapping:** Invalid values default to safe defaults

### Nullable Fields
- **Handled:** All nullable fields preserved as `null`
- **Validation:** Required fields validated before insert

### UUIDs
- **Preserved:** All UUIDs imported as-is (CHAR(36))
- **No transformation:** Direct 1:1 mapping

---

## Idempotency

All commands are **idempotent** by default:

1. **Check if record exists** by primary key (UUID)
2. **Skip if exists** (unless `--force`)
3. **Insert if new**

**Safe to re-run:**
- Won't create duplicates
- Won't fail on existing records
- Use `--force` to update existing records

---

## Transaction Handling

### Per-Table Transactions
- Each table import wrapped in `DB::transaction()`
- **Rollback on failure:** Entire table import rolled back
- **Atomic operations:** All or nothing per table

### Foreign Key Checks
- **Disabled during import:** Allows out-of-order inserts
- **Re-enabled after import:** Validates relationships
- **Temporary:** Only during import process

---

## Validation

### Automatic Validation
- Runs after `migrate:data:all` (unless `--skip-validation`)
- Can run separately: `php artisan migrate:data:validate`

### Validation Checks

1. **Row Counts**
   - Verifies all tables have data
   - Reports counts for each table

2. **Relationship Integrity**
   - No orphaned providers (all `user_id` valid)
   - No orphaned listings (all `provider_id` valid)
   - No orphaned bookings (all foreign keys valid)
   - No orphaned reviews (all foreign keys valid)

3. **Data Integrity**
   - Required fields not null
   - Valid enum values
   - Valid rating ranges (1-5)
   - Valid status values

---

## Troubleshooting

### Export File Not Found

**Error:** `Export file not found`

**Solutions:**
1. Run extraction script first: `python migration/scripts/01_export_supabase.py`
2. Check file location: `migration/data/exports/{table}_latest.json`
3. Use `--file` option to specify custom path

### Foreign Key Violations

**Error:** `Foreign key constraint fails`

**Solutions:**
1. Import in correct order (use `migrate:data:all`)
2. Check that parent tables imported first
3. Verify export data integrity

### Duplicate Key Errors

**Error:** `Duplicate entry for key 'PRIMARY'`

**Solutions:**
1. Command should be idempotent (skips existing)
2. If persists, check for data corruption
3. Use `--force` to update existing records

### Memory Issues

**Error:** Out of memory for large imports

**Solutions:**
1. Increase PHP memory limit: `php -d memory_limit=512M artisan migrate:data:all`
2. Import tables individually
3. Process in smaller batches (modify command)

### Invalid Data Types

**Error:** Data type mismatch

**Solutions:**
1. Check export file format
2. Verify Laravel model casts match data
3. Review transformation logic in command

---

## Best Practices

### 1. Import Order
- **Always use `migrate:data:all`** for correct dependency order
- Or import manually in order: users → providers → listings → etc.

### 2. Validation
- **Run validation after import:** `php artisan migrate:data:validate`
- **Fix errors before proceeding** to next steps

### 3. Testing
- **Test on staging first** before production
- **Verify sample records** match expectations
- **Check relationships** are intact

### 4. Backup
- **Backup MySQL** before import
- **Keep export files** for rollback if needed

### 5. Idempotency
- **Safe to re-run** commands
- **Use `--force`** only when updating existing data
- **Check skipped counts** to verify idempotency

---

## Compliance with .cursorrules

✅ **Architecture Rules:**
- Backend-only (no frontend changes)
- MySQL with migrations only

✅ **Backend Rules:**
- Preserves UUIDs (no ID mapping)
- Uses Laravel Eloquent models
- Transaction-wrapped operations

✅ **Database Rules:**
- Foreign key constraints enforced
- Soft deletes preserved
- Indexes maintained

---

## Related Documentation

- **[Extraction Guide](../../migration/docs/EXTRACTION_GUIDE.md)** - How to export from Supabase
- **[PR #7 Strategy](../../docs/migration/PR7_STRATEGY.md)** - Overall migration strategy
- **[Migration README](../../migration/README.md)** - Migration scripts overview

---

**Last Updated:** 2026-01-09  
**Status:** ✅ Ready for PR #7

