#!/usr/bin/env python3
"""
PR #7: Supabase Data Extraction Script

This script performs read-only extraction of data from Supabase Postgres database.
It exports data for migration to Laravel MySQL.

Requirements:
- Supabase service role credentials (read-only access)
- Python 3.8+
- psycopg2-binary, python-dotenv

Usage:
    python scripts/01_export_supabase.py

Output:
    data/exports/{table_name}_{timestamp}.json
"""

import os
import sys
import json
import psycopg2
from datetime import datetime
from pathlib import Path
from dotenv import load_dotenv
from typing import Dict, List, Any, Optional

# Load environment variables
# Try multiple paths to support running from project root or migration directory
script_dir = Path(__file__).parent.parent  # migration/ directory
env_paths = [
    script_dir / 'config' / 'supabase.env',
    Path('migration/config/supabase.env'),
    Path('config/supabase.env'),
]
env_loaded = False
for env_path in env_paths:
    if env_path.exists():
        load_dotenv(env_path)
        env_loaded = True
        break

if not env_loaded:
    print("⚠️  Warning: Could not find config/supabase.env. Trying default location...")
    load_dotenv('config/supabase.env')

# Configuration
SUPABASE_HOST = os.getenv('SUPABASE_DB_HOST')
SUPABASE_DB = os.getenv('SUPABASE_DB_NAME', 'postgres')
SUPABASE_USER = os.getenv('SUPABASE_DB_USER')
SUPABASE_PASSWORD = os.getenv('SUPABASE_DB_PASSWORD')
SUPABASE_PORT = os.getenv('SUPABASE_DB_PORT', '5432')

# Output directory
EXPORT_DIR = Path('data/exports')
EXPORT_DIR.mkdir(parents=True, exist_ok=True)

# Logging
LOG_DIR = Path('data/logs')
LOG_DIR.mkdir(parents=True, exist_ok=True)


def log(message: str, level: str = 'INFO'):
    """Log message to console and file."""
    timestamp = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    log_message = f"[{timestamp}] [{level}] {message}"
    print(log_message)
    
    log_file = LOG_DIR / f"export_{datetime.now().strftime('%Y%m%d')}.log"
    with open(log_file, 'a', encoding='utf-8') as f:
        f.write(log_message + '\n')


def get_db_connection():
    """Create and return Supabase Postgres connection."""
    try:
        conn = psycopg2.connect(
            host=SUPABASE_HOST,
            database=SUPABASE_DB,
            user=SUPABASE_USER,
            password=SUPABASE_PASSWORD,
            port=SUPABASE_PORT,
            connect_timeout=10
        )
        log(f"Connected to Supabase database: {SUPABASE_DB}@{SUPABASE_HOST}")
        return conn
    except psycopg2.Error as e:
        log(f"Failed to connect to Supabase: {e}", 'ERROR')
        sys.exit(1)


def export_table(
    conn: psycopg2.extensions.connection,
    table_name: str,
    query: str,
    description: str = ""
) -> tuple[str, int]:
    """
    Export a table to JSON file.
    
    Args:
        conn: Database connection
        table_name: Name of the table (for filename)
        query: SQL query to execute
        description: Description of what's being exported
        
    Returns:
        Tuple of (output_file_path, row_count)
    """
    try:
        cursor = conn.cursor()
        log(f"Exporting {table_name}... {description}")
        
        cursor.execute(query)
        columns = [desc[0] for desc in cursor.description]
        rows = cursor.fetchall()
        
        # Convert rows to dictionaries
        data = []
        for row in rows:
            row_dict = {}
            for i, col in enumerate(columns):
                value = row[i]
                # Handle PostgreSQL-specific types
                if isinstance(value, datetime):
                    # Convert to ISO format string
                    value = value.isoformat()
                elif hasattr(value, 'isoformat'):
                    # Handle date objects
                    value = value.isoformat()
                elif isinstance(value, (list, tuple)):
                    # Handle array types (e.g., TEXT[])
                    value = list(value)
                elif value is None:
                    value = None
                else:
                    # Keep as-is (strings, numbers, etc.)
                    value = value
                row_dict[col] = value
            data.append(row_dict)
        
        # Generate output filename
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        output_file = EXPORT_DIR / f"{table_name}_{timestamp}.json"
        
        # Write JSON file
        with open(output_file, 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=2, default=str, ensure_ascii=False)
        
        row_count = len(data)
        log(f"✅ Exported {row_count} rows from {table_name} to {output_file}")
        
        # Also create a symlink to latest
        latest_file = EXPORT_DIR / f"{table_name}_latest.json"
        if latest_file.exists():
            latest_file.unlink()
        latest_file.symlink_to(output_file.name)
        
        cursor.close()
        return str(output_file), row_count
        
    except psycopg2.Error as e:
        log(f"❌ Error exporting {table_name}: {e}", 'ERROR')
        raise
    except Exception as e:
        log(f"❌ Unexpected error exporting {table_name}: {e}", 'ERROR')
        raise


def export_users(conn: psycopg2.extensions.connection) -> tuple[str, int]:
    """
    Export users from auth.users and merge with profiles.
    This is a read-only query that combines auth.users and public.profiles.
    """
    query = """
        SELECT 
            u.id,
            u.email,
            u.encrypted_password as password_hash,
            u.email_confirmed_at,
            u.phone,
            u.phone_confirmed_at,
            u.confirmed_at,
            u.created_at,
            u.updated_at,
            u.last_sign_in_at,
            -- Profile data
            p.full_name as name,
            p.avatar_url,
            p.interests,
            p.preferred_areas as area,
            -- User role (get primary role from user_roles)
            COALESCE(
                (SELECT role::text FROM public.user_roles 
                 WHERE user_id = u.id 
                 ORDER BY CASE role::text 
                     WHEN 'admin' THEN 1 
                     WHEN 'provider' THEN 2 
                     WHEN 'user' THEN 3 
                 END 
                 LIMIT 1),
                'user'
            ) as role,
            -- Additional fields
            CASE 
                WHEN EXISTS (SELECT 1 FROM public.providers WHERE user_id = u.id) 
                THEN true 
                ELSE false 
            END as is_student  -- Placeholder, adjust based on actual schema
        FROM auth.users u
        LEFT JOIN public.profiles p ON u.id = p.user_id
        ORDER BY u.created_at
    """
    return export_table(conn, 'users', query, "(auth.users + profiles merged)")


def export_providers(conn: psycopg2.extensions.connection) -> tuple[str, int]:
    """Export providers table."""
    query = """
        SELECT 
            id,
            user_id,
            display_name,
            bio,
            avatar_url,
            cover_image_url,
            expertise_areas,
            phone,
            email,
            website,
            instagram,
            linkedin,
            verification_status,
            is_active,
            password_changed,
            rating_average,
            rating_count,
            created_at,
            updated_at
        FROM public.providers
        ORDER BY created_at
    """
    return export_table(conn, 'providers', query)


def export_listings(conn: psycopg2.extensions.connection) -> tuple[str, int]:
    """Export listings table."""
    query = """
        SELECT 
            id,
            provider_id,
            type::text as type,
            status::text as status,
            title,
            subtitle,
            description,
            cover_image_url,
            gallery_urls,
            category,
            tags,
            format::text as format,
            area,
            venue_name,
            venue_address,
            online_link,
            price,
            original_price,
            currency,
            max_capacity,
            current_bookings,
            duration_minutes,
            schedule_type,
            start_date,
            end_date,
            start_time,
            end_time,
            recurring_days,
            availability_slots,
            is_featured,
            rating_average,
            rating_count,
            created_at,
            updated_at
        FROM public.listings
        ORDER BY created_at
    """
    return export_table(conn, 'listings', query)


def export_listing_occurrences(conn: psycopg2.extensions.connection) -> tuple[str, int]:
    """
    Export listing_occurrences table.
    Note: This table may not exist in Supabase (Laravel-only feature).
    Returns empty result if table doesn't exist.
    """
    query = """
        SELECT 
            id,
            listing_id,
            occurrence_date,
            start_time,
            end_time,
            max_capacity,
            current_bookings,
            is_available,
            created_at,
            updated_at
        FROM public.listing_occurrences
        ORDER BY listing_id, occurrence_date
    """
    try:
        return export_table(conn, 'listing_occurrences', query)
    except psycopg2.Error as e:
        if 'does not exist' in str(e) or 'relation' in str(e).lower():
            log(f"⚠️  Table listing_occurrences does not exist in Supabase (skipping)", 'WARN')
            # Create empty file
            output_file = EXPORT_DIR / f"listing_occurrences_{datetime.now().strftime('%Y%m%d_%H%M%S')}.json"
            with open(output_file, 'w', encoding='utf-8') as f:
                json.dump([], f, indent=2)
            latest_file = EXPORT_DIR / "listing_occurrences_latest.json"
            if latest_file.exists():
                latest_file.unlink()
            latest_file.symlink_to(output_file.name)
            return str(output_file), 0
        raise


def export_consultation_slots(conn: psycopg2.extensions.connection) -> tuple[str, int]:
    """
    Export consultation_slots table.
    Note: This table may not exist in Supabase (Laravel-only feature).
    Returns empty result if table doesn't exist.
    """
    query = """
        SELECT 
            id,
            listing_id,
            day_of_week,
            start_time,
            end_time,
            timezone,
            is_active,
            created_at,
            updated_at
        FROM public.consultation_slots
        ORDER BY listing_id, day_of_week
    """
    try:
        return export_table(conn, 'consultation_slots', query)
    except psycopg2.Error as e:
        if 'does not exist' in str(e) or 'relation' in str(e).lower():
            log(f"⚠️  Table consultation_slots does not exist in Supabase (skipping)", 'WARN')
            # Create empty file
            output_file = EXPORT_DIR / f"consultation_slots_{datetime.now().strftime('%Y%m%d_%H%M%S')}.json"
            with open(output_file, 'w', encoding='utf-8') as f:
                json.dump([], f, indent=2)
            latest_file = EXPORT_DIR / "consultation_slots_latest.json"
            if latest_file.exists():
                latest_file.unlink()
            latest_file.symlink_to(output_file.name)
            return str(output_file), 0
        raise


def export_bookings(conn: psycopg2.extensions.connection) -> tuple[str, int]:
    """Export bookings table."""
    query = """
        SELECT 
            id,
            user_id,
            listing_id,
            provider_id,
            status::text as status,
            booking_date,
            booking_time,
            check_in_code,
            qr_code_data,
            checked_in_at,
            amount_paid,
            payment_status,
            payment_method,
            attendee_count,
            notes,
            created_at,
            updated_at
        FROM public.bookings
        ORDER BY created_at
    """
    return export_table(conn, 'bookings', query)


def export_reviews(conn: psycopg2.extensions.connection) -> tuple[str, int]:
    """Export reviews table."""
    query = """
        SELECT 
            id,
            booking_id,
            user_id,
            listing_id,
            provider_id,
            rating,
            comment,
            created_at
        FROM public.reviews
        ORDER BY created_at
    """
    return export_table(conn, 'reviews', query)


def export_saved_items(conn: psycopg2.extensions.connection) -> tuple[str, int]:
    """
    Export saved_items (saved_listings in Supabase).
    Note: Supabase uses 'saved_listings' table name.
    """
    query = """
        SELECT 
            id,
            user_id,
            listing_id,
            created_at
        FROM public.saved_listings
        ORDER BY created_at
    """
    try:
        return export_table(conn, 'saved_items', query, "(from saved_listings table)")
    except psycopg2.Error as e:
        if 'does not exist' in str(e) or 'relation' in str(e).lower():
            log(f"⚠️  Table saved_listings does not exist, trying saved_items...", 'WARN')
            # Try alternative table name
            query_alt = """
                SELECT 
                    id,
                    user_id,
                    listing_id,
                    created_at
                FROM public.saved_items
                ORDER BY created_at
            """
            return export_table(conn, 'saved_items', query_alt)


def generate_export_summary(results: Dict[str, tuple]) -> None:
    """Generate export summary report."""
    summary = {
        'export_timestamp': datetime.now().isoformat(),
        'tables_exported': {},
        'total_rows': 0,
        'status': 'success'
    }
    
    for table_name, (file_path, row_count) in results.items():
        summary['tables_exported'][table_name] = {
            'file': file_path,
            'row_count': row_count
        }
        summary['total_rows'] += row_count
    
    # Write summary
    summary_file = EXPORT_DIR / f"export_summary_{datetime.now().strftime('%Y%m%d_%H%M%S')}.json"
    with open(summary_file, 'w', encoding='utf-8') as f:
        json.dump(summary, f, indent=2, default=str)
    
    # Also create latest symlink
    latest_summary = EXPORT_DIR / "export_summary_latest.json"
    if latest_summary.exists():
        latest_summary.unlink()
    latest_summary.symlink_to(summary_file.name)
    
    log(f"\n📊 Export Summary:")
    log(f"   Total tables: {len(results)}")
    log(f"   Total rows: {summary['total_rows']}")
    log(f"   Summary file: {summary_file}")
    
    for table_name, (_, row_count) in results.items():
        log(f"   - {table_name}: {row_count} rows")


def main():
    """Main execution function."""
    log("=" * 60)
    log("PR #7: Supabase Data Extraction")
    log("=" * 60)
    
    # Validate configuration
    if not all([SUPABASE_HOST, SUPABASE_USER, SUPABASE_PASSWORD]):
        log("❌ Missing required environment variables. Check config/supabase.env", 'ERROR')
        sys.exit(1)
    
    # Check for placeholder values
    if 'xxxxx' in str(SUPABASE_HOST) or 'your_password_here' in str(SUPABASE_PASSWORD):
        log("❌ Configuration file contains placeholder values!", 'ERROR')
        log("   Please update migration/config/supabase.env with your actual Supabase credentials.", 'ERROR')
        log("", 'ERROR')
        log("   To get your credentials:", 'ERROR')
        log("   1. Go to Supabase Dashboard → Project Settings → Database", 'ERROR')
        log("   2. Find 'Connection string' or 'Connection pooling'", 'ERROR')
        log("   3. Extract: Host, Database, User, Password, Port", 'ERROR')
        log("   4. Update migration/config/supabase.env with these values", 'ERROR')
        log("", 'ERROR')
        log("   Current values:", 'ERROR')
        log(f"   - Host: {SUPABASE_HOST}", 'ERROR')
        log(f"   - User: {SUPABASE_USER}", 'ERROR')
        log(f"   - Password: {'*' * len(str(SUPABASE_PASSWORD)) if SUPABASE_PASSWORD else 'NOT SET'}", 'ERROR')
        sys.exit(1)
    
    # Connect to database
    conn = get_db_connection()
    
    results = {}
    
    try:
        # Export tables in dependency order (for reference, actual order doesn't matter for read-only)
        log("\n📦 Starting data extraction...\n")
        
        # 1. Users (merged with profiles)
        file_path, row_count = export_users(conn)
        results['users'] = (file_path, row_count)
        
        # 2. Providers
        file_path, row_count = export_providers(conn)
        results['providers'] = (file_path, row_count)
        
        # 3. Listings
        file_path, row_count = export_listings(conn)
        results['listings'] = (file_path, row_count)
        
        # 4. Listing occurrences (may not exist)
        file_path, row_count = export_listing_occurrences(conn)
        results['listing_occurrences'] = (file_path, row_count)
        
        # 5. Consultation slots (may not exist)
        file_path, row_count = export_consultation_slots(conn)
        results['consultation_slots'] = (file_path, row_count)
        
        # 6. Bookings
        file_path, row_count = export_bookings(conn)
        results['bookings'] = (file_path, row_count)
        
        # 7. Reviews
        file_path, row_count = export_reviews(conn)
        results['reviews'] = (file_path, row_count)
        
        # 8. Saved items
        file_path, row_count = export_saved_items(conn)
        results['saved_items'] = (file_path, row_count)
        
        # Generate summary
        generate_export_summary(results)
        
        log("\n✅ Export completed successfully!")
        log(f"📁 Output directory: {EXPORT_DIR.absolute()}")
        
    except Exception as e:
        log(f"❌ Export failed: {e}", 'ERROR')
        import traceback
        log(traceback.format_exc(), 'ERROR')
        sys.exit(1)
    finally:
        conn.close()
        log("Database connection closed")


if __name__ == '__main__':
    main()

