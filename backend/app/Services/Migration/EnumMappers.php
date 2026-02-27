<?php

namespace App\Services\Migration;

use App\Models\Listing;
use App\Models\Provider;

/**
 * Enum and status mapping utilities.
 * 
 * Provides fail-fast enum mapping with explicit valid values.
 */
class EnumMappers
{
    /**
     * Valid user roles.
     */
    public const VALID_ROLES = ['user', 'provider', 'admin'];

    /**
     * Valid listing types.
     */
    public const VALID_LISTING_TYPES = ['event', 'consultation'];

    /**
     * Valid listing statuses.
     */
    public const VALID_LISTING_STATUSES = [
        Listing::STATUS_DRAFT,
        Listing::STATUS_PUBLISHED,
        Listing::STATUS_ARCHIVED,
        Listing::STATUS_CANCELLED,
    ];

    /**
     * Valid listing formats.
     */
    public const VALID_LISTING_FORMATS = ['in_person', 'online', 'hybrid'];

    /**
     * Valid schedule types.
     */
    public const VALID_SCHEDULE_TYPES = ['single', 'recurring', 'date_range'];

    /**
     * Valid provider verification statuses.
     */
    public const VALID_VERIFICATION_STATUSES = [
        Provider::STATUS_PENDING,
        Provider::STATUS_VERIFIED,
        Provider::STATUS_REJECTED,
    ];

    /**
     * Valid booking statuses.
     */
    public const VALID_BOOKING_STATUSES = ['pending', 'confirmed', 'completed', 'cancelled', 'no_show'];

    /**
     * Valid payment statuses.
     */
    public const VALID_PAYMENT_STATUSES = ['pending', 'paid', 'refunded', 'failed'];

    /**
     * Valid day of week values (0-6).
     */
    public const DAY_OF_WEEK_MIN = 0;
    public const DAY_OF_WEEK_MAX = 6;

    /**
     * Valid rating range (1-5).
     */
    public const RATING_MIN = 1;
    public const RATING_MAX = 5;

    /**
     * Map user role.
     * 
     * @param mixed $value Role value
     * @param string|null $default Default if invalid
     * @return string Mapped role
     * @throws MappingException If invalid and no default
     */
    public static function mapRole($value, ?string $default = 'user'): string
    {
        return self::mapEnumValue($value, self::VALID_ROLES, $default, 'role');
    }

    /**
     * Map listing type.
     * 
     * @param mixed $value Type value
     * @param string|null $default Default if invalid
     * @return string Mapped type
     * @throws MappingException If invalid and no default
     */
    public static function mapListingType($value, ?string $default = 'event'): string
    {
        return self::mapEnumValue($value, self::VALID_LISTING_TYPES, $default, 'listing_type');
    }

    /**
     * Map listing status.
     * 
     * @param mixed $value Status value
     * @param string|null $default Default if invalid
     * @return string Mapped status
     * @throws MappingException If invalid and no default
     */
    public static function mapListingStatus($value, ?string $default = Listing::STATUS_DRAFT): string
    {
        return self::mapEnumValue($value, self::VALID_LISTING_STATUSES, $default, 'listing_status');
    }

    /**
     * Map listing format.
     * 
     * @param mixed $value Format value
     * @param string|null $default Default if invalid
     * @return string Mapped format
     * @throws MappingException If invalid and no default
     */
    public static function mapListingFormat($value, ?string $default = 'in_person'): string
    {
        return self::mapEnumValue($value, self::VALID_LISTING_FORMATS, $default, 'listing_format');
    }

    /**
     * Map schedule type.
     * 
     * @param mixed $value Schedule type value
     * @param string|null $default Default if invalid
     * @return string Mapped schedule type
     * @throws MappingException If invalid and no default
     */
    public static function mapScheduleType($value, ?string $default = 'single'): string
    {
        return self::mapEnumValue($value, self::VALID_SCHEDULE_TYPES, $default, 'schedule_type');
    }

    /**
     * Map verification status.
     * 
     * @param mixed $value Verification status value
     * @param string|null $default Default if invalid
     * @return string Mapped verification status
     * @throws MappingException If invalid and no default
     */
    public static function mapVerificationStatus($value, ?string $default = Provider::STATUS_PENDING): string
    {
        return self::mapEnumValue($value, self::VALID_VERIFICATION_STATUSES, $default, 'verification_status');
    }

    /**
     * Map booking status.
     * 
     * @param mixed $value Booking status value
     * @param string|null $default Default if invalid
     * @return string Mapped booking status
     * @throws MappingException If invalid and no default
     */
    public static function mapBookingStatus($value, ?string $default = 'pending'): string
    {
        return self::mapEnumValue($value, self::VALID_BOOKING_STATUSES, $default, 'booking_status');
    }

    /**
     * Map payment status.
     * 
     * @param mixed $value Payment status value
     * @param string|null $default Default if invalid
     * @return string Mapped payment status
     * @throws MappingException If invalid and no default
     */
    public static function mapPaymentStatus($value, ?string $default = 'pending'): string
    {
        return self::mapEnumValue($value, self::VALID_PAYMENT_STATUSES, $default, 'payment_status');
    }

    /**
     * Map day of week (0-6).
     * 
     * @param mixed $value Day of week value
     * @param int|null $default Default if invalid
     * @return int Mapped day of week
     * @throws MappingException If invalid and no default
     */
    public static function mapDayOfWeek($value, ?int $default = 0): int
    {
        $intValue = (int) ($value ?? $default ?? 0);

        if ($intValue >= self::DAY_OF_WEEK_MIN && $intValue <= self::DAY_OF_WEEK_MAX) {
            return $intValue;
        }

        if ($default !== null) {
            return $default;
        }

        throw new MappingException("Invalid day_of_week: {$value}. Must be between " . self::DAY_OF_WEEK_MIN . " and " . self::DAY_OF_WEEK_MAX);
    }

    /**
     * Map rating (1-5).
     * 
     * @param mixed $value Rating value
     * @param int|null $default Default if invalid
     * @return int Mapped rating
     * @throws MappingException If invalid and no default
     */
    public static function mapRating($value, ?int $default = 5): int
    {
        $intValue = (int) ($value ?? $default ?? 5);

        if ($intValue >= self::RATING_MIN && $intValue <= self::RATING_MAX) {
            return $intValue;
        }

        if ($default !== null) {
            return $default;
        }

        throw new MappingException("Invalid rating: {$value}. Must be between " . self::RATING_MIN . " and " . self::RATING_MAX);
    }

    /**
     * Map enum value with fail-fast validation.
     * 
     * @param mixed $value Input value
     * @param array $validValues Valid enum values
     * @param string|null $default Default value if invalid
     * @param string $fieldName Field name for error messages
     * @return string Mapped value
     * @throws MappingException If value is invalid and no default provided
     */
    protected static function mapEnumValue($value, array $validValues, ?string $default, string $fieldName): string
    {
        if ($value === null || $value === '') {
            if ($default !== null) {
                return $default;
            }
            throw new MappingException("Required {$fieldName} is null or empty");
        }

        $normalized = strtolower((string) $value);

        // Exact match (case-insensitive)
        foreach ($validValues as $valid) {
            if (strtolower($valid) === $normalized) {
                return $valid;
            }
        }

        // Invalid value - fail fast or use default
        if ($default !== null) {
            return $default;
        }

        throw new MappingException("Invalid {$fieldName}: '{$value}'. Valid values: " . implode(', ', $validValues));
    }
}

