<?php

namespace App\Services\Migration;

use Carbon\Carbon;

/**
 * Maps Supabase listing_occurrences to Laravel listing_occurrences table.
 */
class ListingOccurrenceMapper extends BaseMapper
{
    /**
     * Transform Supabase listing occurrence record to Laravel format.
     * 
     * @param array $record Supabase record
     * @return array Laravel-formatted record
     * @throws MappingException If record is invalid
     */
    public function map(array $record): array
    {
        if (!$this->validate($record)) {
            throw new MappingException("Invalid listing occurrence record");
        }

        $this->incrementMapped();

        return [
            'id' => $this->requireField($record, 'id'),
            'listing_id' => $this->requireField($record, 'listing_id'),
            'occurrence_date' => $this->normalizeDate($this->requireField($record, 'occurrence_date')),
            'start_time' => $this->normalizeTime($this->optionalField($record, 'start_time')),
            'end_time' => $this->normalizeTime($this->optionalField($record, 'end_time')),
            'max_capacity' => $this->normalizeInteger($this->optionalField($record, 'max_capacity')),
            'current_bookings' => $this->normalizeInteger($this->optionalField($record, 'current_bookings', 0), 0),
            'is_available' => $this->normalizeBoolean($this->optionalField($record, 'is_available', true)),
            'created_at' => $this->normalizeTimestamp($this->optionalField($record, 'created_at')) ?? Carbon::now(),
            'updated_at' => $this->normalizeTimestamp($this->optionalField($record, 'updated_at')) ?? Carbon::now(),
        ];
    }

    /**
     * Validate listing occurrence record.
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

        if (empty($record['listing_id'])) {
            $this->logInvalid("Missing required field: listing_id", $record);
            return false;
        }

        if (empty($record['occurrence_date'])) {
            $this->logInvalid("Missing required field: occurrence_date", $record);
            return false;
        }

        return true;
    }
}

