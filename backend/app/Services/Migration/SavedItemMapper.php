<?php

namespace App\Services\Migration;

use Carbon\Carbon;

/**
 * Maps Supabase saved_listings to Laravel saved_items table.
 * 
 * Transformation:
 * - saved_listings (Supabase) → saved_items (Laravel)
 */
class SavedItemMapper extends BaseMapper
{
    /**
     * Transform Supabase saved item record to Laravel format.
     * 
     * @param array $record Supabase record
     * @return array Laravel-formatted record
     * @throws MappingException If record is invalid
     */
    public function map(array $record): array
    {
        if (!$this->validate($record)) {
            throw new MappingException("Invalid saved item record");
        }

        $this->incrementMapped();

        return [
            'id' => $this->requireField($record, 'id'),
            'user_id' => $this->requireField($record, 'user_id'),
            'listing_id' => $this->requireField($record, 'listing_id'),
            'version' => 1,
            'created_at' => $this->normalizeTimestamp($this->optionalField($record, 'created_at')) ?? Carbon::now(),
            'updated_at' => $this->normalizeTimestamp($this->optionalField($record, 'updated_at')) ?? 
                           $this->normalizeTimestamp($this->optionalField($record, 'created_at')) ?? Carbon::now(),
        ];
    }

    /**
     * Validate saved item record.
     * 
     * @param array $record Supabase record
     * @return bool True if valid
     */
    protected function validate(array $record): bool
    {
        if (empty($record['id'])) {
            $this->logInvalid("Missing required field: id", $record);
            return false;
        }

        if (empty($record['user_id'])) {
            $this->logInvalid("Missing required field: user_id", $record);
            return false;
        }

        if (empty($record['listing_id'])) {
            $this->logInvalid("Missing required field: listing_id", $record);
            return false;
        }

        return true;
    }
}

