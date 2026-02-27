<?php

namespace App\Services\Migration;

use Carbon\Carbon;
use Illuminate\Support\Facades\Log;

/**
 * Base mapper class for transforming Supabase data to Laravel format.
 * 
 * Provides common transformation utilities and fail-fast validation.
 */
abstract class BaseMapper
{
    /**
     * Statistics for mapping operations.
     */
    protected int $mapped = 0;
    protected int $skipped = 0;
    protected int $invalid = 0;
    protected array $invalidRecords = [];

    /**
     * Transform a Supabase record to Laravel format.
     * 
     * @param array $record Supabase record
     * @return array Laravel-formatted record
     * @throws MappingException If record cannot be mapped
     */
    abstract public function map(array $record): array;

    /**
     * Validate a record before mapping.
     * 
     * @param array $record Supabase record
     * @return bool True if valid
     */
    abstract protected function validate(array $record): bool;

    /**
     * Get statistics.
     */
    public function getStats(): array
    {
        return [
            'mapped' => $this->mapped,
            'skipped' => $this->skipped,
            'invalid' => $this->invalid,
            'invalid_records' => $this->invalidRecords,
        ];
    }

    /**
     * Reset statistics.
     */
    public function resetStats(): void
    {
        $this->mapped = 0;
        $this->skipped = 0;
        $this->invalid = 0;
        $this->invalidRecords = [];
    }

    /**
     * Normalize timestamp to UTC Carbon instance.
     * 
     * @param mixed $timestamp ISO 8601 timestamp string or null
     * @return Carbon|null UTC Carbon instance or null
     */
    protected function normalizeTimestamp($timestamp): ?Carbon
    {
        if (empty($timestamp)) {
            return null;
        }

        try {
            return Carbon::parse($timestamp)->utc();
        } catch (\Exception $e) {
            $this->logInvalid("Invalid timestamp: {$timestamp}", ['timestamp' => $timestamp]);
            return null;
        }
    }

    /**
     * Normalize date string to Y-m-d format.
     * 
     * @param mixed $date Date string or null
     * @return string|null Y-m-d formatted date or null
     */
    protected function normalizeDate($date): ?string
    {
        if (empty($date)) {
            return null;
        }

        try {
            return Carbon::parse($date)->format('Y-m-d');
        } catch (\Exception $e) {
            $this->logInvalid("Invalid date: {$date}", ['date' => $date]);
            return null;
        }
    }

    /**
     * Normalize time string to H:i:s format.
     * 
     * @param mixed $time Time string or null
     * @return string|null H:i:s formatted time or null
     */
    protected function normalizeTime($time): ?string
    {
        if (empty($time)) {
            return null;
        }

        try {
            $parsed = Carbon::parse($time);
            return $parsed->format('H:i:s');
        } catch (\Exception $e) {
            $this->logInvalid("Invalid time: {$time}", ['time' => $time]);
            return null;
        }
    }

    /**
     * Normalize array value (handles PostgreSQL arrays and JSON strings).
     * 
     * @param mixed $value Array, JSON string, or null
     * @return array|null PHP array or null
     */
    protected function normalizeArray($value): ?array
    {
        if ($value === null) {
            return null;
        }

        if (is_array($value)) {
            return $value;
        }

        if (is_string($value)) {
            $decoded = json_decode($value, true);
            if (json_last_error() === JSON_ERROR_NONE && is_array($decoded)) {
                return $decoded;
            }
        }

        $this->logInvalid("Invalid array value", ['value' => $value]);
        return null;
    }

    /**
     * Normalize boolean value.
     * 
     * @param mixed $value Boolean, string, or other
     * @return bool
     */
    protected function normalizeBoolean($value): bool
    {
        if (is_bool($value)) {
            return $value;
        }

        if (is_string($value)) {
            return in_array(strtolower($value), ['true', '1', 'yes', 'on'], true);
        }

        return (bool) $value;
    }

    /**
     * Normalize decimal/float value.
     * 
     * @param mixed $value Numeric value
     * @param float|null $default Default value if null/empty
     * @return float|null
     */
    protected function normalizeDecimal($value, ?float $default = null): ?float
    {
        if ($value === null || $value === '') {
            return $default;
        }

        return (float) $value;
    }

    /**
     * Normalize integer value.
     * 
     * @param mixed $value Numeric value
     * @param int|null $default Default value if null/empty
     * @return int|null
     */
    protected function normalizeInteger($value, ?int $default = null): ?int
    {
        if ($value === null || $value === '') {
            return $default;
        }

        return (int) $value;
    }

    /**
     * Map enum/status value with fail-fast validation.
     * 
     * @param mixed $value Input value
     * @param array $validValues Valid enum values
     * @param string $default Default value if invalid
     * @param string $fieldName Field name for error messages
     * @return string Mapped value
     * @throws MappingException If value is invalid and no default provided
     */
    protected function mapEnum($value, array $validValues, ?string $default = null, string $fieldName = 'enum'): string
    {
        if ($value === null || $value === '') {
            if ($default !== null) {
                return $default;
            }
            throw new MappingException("Required {$fieldName} is null or empty");
        }

        $normalized = strtolower((string) $value);

        if (in_array($normalized, $validValues, true)) {
            return $normalized;
        }

        // Try case-insensitive match
        foreach ($validValues as $valid) {
            if (strtolower($valid) === $normalized) {
                return $valid;
            }
        }

        // Invalid value - fail fast or use default
        if ($default !== null) {
            $this->logInvalid("Invalid {$fieldName}: {$value}, using default: {$default}", [
                'field' => $fieldName,
                'value' => $value,
                'valid_values' => $validValues,
                'default' => $default,
            ]);
            return $default;
        }

        throw new MappingException("Invalid {$fieldName}: '{$value}'. Valid values: " . implode(', ', $validValues));
    }

    /**
     * Map integer enum with range validation.
     * 
     * @param mixed $value Input value
     * @param int $min Minimum value
     * @param int $max Maximum value
     * @param int|null $default Default value if invalid
     * @param string $fieldName Field name for error messages
     * @return int Mapped value
     * @throws MappingException If value is out of range
     */
    protected function mapIntegerEnum($value, int $min, int $max, ?int $default = null, string $fieldName = 'integer'): int
    {
        $intValue = $this->normalizeInteger($value);

        if ($intValue >= $min && $intValue <= $max) {
            return $intValue;
        }

        if ($default !== null) {
            $this->logInvalid("Invalid {$fieldName}: {$value} (range: {$min}-{$max}), using default: {$default}", [
                'field' => $fieldName,
                'value' => $value,
                'range' => [$min, $max],
                'default' => $default,
            ]);
            return $default;
        }

        throw new MappingException("Invalid {$fieldName}: {$value}. Must be between {$min} and {$max}");
    }

    /**
     * Get required field or throw exception.
     * 
     * @param array $record Record array
     * @param string $field Field name
     * @return mixed Field value
     * @throws MappingException If field is missing
     */
    protected function requireField(array $record, string $field)
    {
        if (!isset($record[$field]) || $record[$field] === null || $record[$field] === '') {
            throw new MappingException("Required field '{$field}' is missing or empty");
        }

        return $record[$field];
    }

    /**
     * Get optional field with default.
     * 
     * @param array $record Record array
     * @param string $field Field name
     * @param mixed $default Default value
     * @return mixed Field value or default
     */
    protected function optionalField(array $record, string $field, $default = null)
    {
        return $record[$field] ?? $default;
    }

    /**
     * Log invalid record.
     * 
     * @param string $message Error message
     * @param array $context Additional context
     */
    protected function logInvalid(string $message, array $context = []): void
    {
        $this->invalid++;
        $this->invalidRecords[] = [
            'message' => $message,
            'context' => $context,
        ];

        Log::warning("Migration mapping invalid: {$message}", $context);
    }

    /**
     * Increment mapped counter.
     */
    protected function incrementMapped(): void
    {
        $this->mapped++;
    }

    /**
     * Increment skipped counter.
     */
    protected function incrementSkipped(): void
    {
        $this->skipped++;
    }
}

