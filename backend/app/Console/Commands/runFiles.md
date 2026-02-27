# Import all data
php artisan migrate:data:all

# Import single table
php artisan migrate:data:users

# Force update existing records
php artisan migrate:data:all --force

# Validate after import
php artisan migrate:data:validate
