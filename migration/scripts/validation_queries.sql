-- Data Migration Validation Queries
-- Run these queries to validate the migrated data

-- ============================================
-- 1. ROW COUNT VALIDATION
-- ============================================

SELECT 'users' as table_name, COUNT(*) as row_count FROM users
UNION ALL
SELECT 'providers', COUNT(*) FROM providers
UNION ALL
SELECT 'listings', COUNT(*) FROM listings
UNION ALL
SELECT 'bookings', COUNT(*) FROM bookings
UNION ALL
SELECT 'reviews', COUNT(*) FROM reviews
UNION ALL
SELECT 'saved_items', COUNT(*) FROM saved_items;

-- ============================================
-- 2. ORPHANED RECORDS VALIDATION
-- ============================================

-- Orphaned providers (providers without users)
SELECT 
    'orphaned_providers' as issue_type,
    COUNT(*) as count
FROM providers p
LEFT JOIN users u ON p.user_id = u.id
WHERE u.id IS NULL;

-- Orphaned listings (listings without providers)
SELECT 
    'orphaned_listings' as issue_type,
    COUNT(*) as count
FROM listings l
LEFT JOIN providers p ON l.provider_id = p.id
WHERE p.id IS NULL;

-- Orphaned bookings (bookings without users or listings)
SELECT 
    'orphaned_bookings' as issue_type,
    COUNT(*) as count
FROM bookings b
LEFT JOIN users u ON b.user_id = u.id
LEFT JOIN listings l ON b.listing_id = l.id
WHERE u.id IS NULL OR l.id IS NULL;

-- Orphaned reviews (reviews without bookings)
SELECT 
    'orphaned_reviews' as issue_type,
    COUNT(*) as count
FROM reviews r
LEFT JOIN bookings b ON r.booking_id = b.id
WHERE b.id IS NULL;

-- Orphaned saved items (saved items without users or listings)
SELECT 
    'orphaned_saved_items' as issue_type,
    COUNT(*) as count
FROM saved_items s
LEFT JOIN users u ON s.user_id = u.id
LEFT JOIN listings l ON s.listing_id = l.id
WHERE u.id IS NULL OR l.id IS NULL;

-- ============================================
-- 3. DATA INTEGRITY VALIDATION
-- ============================================

-- Users with null email
SELECT 
    'null_emails' as issue_type,
    COUNT(*) as count
FROM users
WHERE email IS NULL;

-- Listings with invalid status
SELECT 
    'invalid_listing_status' as issue_type,
    COUNT(*) as count
FROM listings
WHERE status NOT IN ('draft', 'published', 'archived', 'cancelled');

-- Bookings with invalid status
SELECT 
    'invalid_booking_status' as issue_type,
    COUNT(*) as count
FROM bookings
WHERE status NOT IN ('pending', 'confirmed', 'completed', 'cancelled', 'no_show');

-- Listings with negative price
SELECT 
    'negative_prices' as issue_type,
    COUNT(*) as count
FROM listings
WHERE price < 0;

-- Invalid UUID format (should be 36 characters)
SELECT 
    'invalid_uuid_format' as issue_type,
    COUNT(*) as count
FROM users
WHERE LENGTH(id) != 36;

-- ============================================
-- 4. BUSINESS LOGIC VALIDATION
-- ============================================

-- Ratings outside valid range (1-5)
SELECT 
    'invalid_ratings' as issue_type,
    COUNT(*) as count
FROM reviews
WHERE rating < 1 OR rating > 5;

-- Rating averages that don't match calculated averages
SELECT 
    'rating_mismatch' as issue_type,
    COUNT(*) as count
FROM (
    SELECT 
        l.id,
        l.rating_average,
        l.rating_count,
        COALESCE(AVG(r.rating), 0) as calculated_avg,
        COUNT(r.id) as calculated_count
    FROM listings l
    LEFT JOIN reviews r ON l.id = r.listing_id
    GROUP BY l.id, l.rating_average, l.rating_count
    HAVING ABS(l.rating_average - COALESCE(AVG(r.rating), 0)) > 0.01
       OR l.rating_count != COUNT(r.id)
) as mismatches;

-- ============================================
-- 5. JSON FIELD VALIDATION
-- ============================================

-- Invalid JSON in gallery_urls
SELECT 
    'invalid_gallery_json' as issue_type,
    COUNT(*) as count
FROM listings
WHERE gallery_urls IS NOT NULL
  AND JSON_VALID(gallery_urls) = 0;

-- Invalid JSON in tags
SELECT 
    'invalid_tags_json' as issue_type,
    COUNT(*) as count
FROM listings
WHERE tags IS NOT NULL
  AND JSON_VALID(tags) = 0;

-- Invalid JSON in interests
SELECT 
    'invalid_interests_json' as issue_type,
    COUNT(*) as count
FROM users
WHERE interests IS NOT NULL
  AND JSON_VALID(interests) = 0;

-- ============================================
-- 6. SAMPLE DATA VERIFICATION
-- ============================================

-- Get sample users
SELECT * FROM users ORDER BY created_at DESC LIMIT 10;

-- Get sample listings
SELECT * FROM listings ORDER BY created_at DESC LIMIT 10;

-- Get sample bookings
SELECT * FROM bookings ORDER BY created_at DESC LIMIT 10;

-- ============================================
-- 7. RELATIONSHIP INTEGRITY
-- ============================================

-- Check foreign key constraints
SELECT 
    TABLE_NAME,
    CONSTRAINT_NAME,
    REFERENCED_TABLE_NAME,
    REFERENCED_COLUMN_NAME
FROM information_schema.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA = DATABASE()
  AND REFERENCED_TABLE_NAME IS NOT NULL
ORDER BY TABLE_NAME, CONSTRAINT_NAME;

-- ============================================
-- 8. PERFORMANCE VALIDATION
-- ============================================

-- Check indexes exist
SELECT 
    TABLE_NAME,
    INDEX_NAME,
    COLUMN_NAME
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN ('users', 'providers', 'listings', 'bookings', 'reviews', 'saved_items')
ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX;

