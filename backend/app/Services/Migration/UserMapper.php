<?php

namespace App\Services\Migration;

use Carbon\Carbon;

/**
 * Maps Supabase auth.users + profiles to Laravel users table.
 * 
 * Transformation:
 * - auth.users + profiles (merged) → users
 * - password_hash → password (will be hashed by model)
 * - role from user_roles table → role
 */
class UserMapper extends BaseMapper
{
    /**
     * Transform Supabase user record to Laravel format.
     * 
     * @param array $record Supabase record (merged auth.users + profiles)
     * @return array Laravel-formatted record
     * @throws MappingException If record is invalid
     */
    public function map(array $record): array
    {
        if (!$this->validate($record)) {
            throw new MappingException("Invalid user record");
        }

        $this->incrementMapped();

        return [
            'id' => $this->requireField($record, 'id'),
            'name' => $this->optionalField($record, 'name', $this->extractNameFromEmail($record['email'] ?? '')),
            'email' => $this->requireField($record, 'email'),
            'password' => $this->optionalField($record, 'password_hash'), // Will be hashed by model cast
            'role' => EnumMappers::mapRole($this->optionalField($record, 'role', 'user')),
            'phone' => $this->optionalField($record, 'phone'),
            'phone_verified_at' => $this->normalizeTimestamp(
                $this->optionalField($record, 'phone_confirmed_at') ?? 
                $this->optionalField($record, 'phone_verified_at')
            ),
            'email_verified_at' => $this->normalizeTimestamp(
                $this->optionalField($record, 'email_confirmed_at') ?? 
                $this->optionalField($record, 'confirmed_at')
            ),
            'avatar_url' => $this->optionalField($record, 'avatar_url'),
            'interests' => $this->normalizeArray($this->optionalField($record, 'interests')),
            'area' => $this->optionalField($record, 'area'),
            'is_student' => $this->normalizeBoolean($this->optionalField($record, 'is_student', false)),
            'version' => 1,
            'created_at' => $this->normalizeTimestamp($this->optionalField($record, 'created_at')) ?? Carbon::now(),
            'updated_at' => $this->normalizeTimestamp($this->optionalField($record, 'updated_at')) ?? Carbon::now(),
        ];
    }

    /**
     * Validate user record.
     * 
     * @param array $record Supabase record
     * @return bool True if valid
     */
    protected function validate(array $record): bool
    {
        // Required fields
        if (empty($record['id'])) {
            $this->logInvalid("Missing required field: id", $record);
            return false;
        }

        if (empty($record['email'])) {
            $this->logInvalid("Missing required field: email", $record);
            return false;
        }

        // Validate UUID format
        if (!$this->isValidUuid($record['id'])) {
            $this->logInvalid("Invalid UUID format: {$record['id']}", $record);
            return false;
        }

        return true;
    }

    /**
     * Extract name from email if name is missing.
     * 
     * @param string $email Email address
     * @return string Extracted name
     */
    protected function extractNameFromEmail(string $email): string
    {
        if (empty($email)) {
            return 'User';
        }

        $parts = explode('@', $email);
        return $parts[0] ?? 'User';
    }

    /**
     * Check if string is valid UUID.
     * 
     * @param string $uuid UUID string
     * @return bool True if valid UUID
     */
    protected function isValidUuid(string $uuid): bool
    {
        return preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $uuid) === 1;
    }
}

