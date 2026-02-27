<?php

namespace App\Services\Migration;

use Carbon\Carbon;

/**
 * Maps Supabase consultation_slots to Laravel consultation_slots table.
 */
class ConsultationSlotMapper extends BaseMapper
{
    /**
     * Transform Supabase consultation slot record to Laravel format.
     * 
     * @param array $record Supabase record
     * @return array Laravel-formatted record
     * @throws MappingException If record is invalid
     */
    public function map(array $record): array
    {
        if (!$this->validate($record)) {
            throw new MappingException("Invalid consultation slot record");
        }

        $this->incrementMapped();

        return [
            'id' => $this->requireField($record, 'id'),
            'listing_id' => $this->requireField($record, 'listing_id'),
            'day_of_week' => EnumMappers::mapDayOfWeek($this->optionalField($record, 'day_of_week', 0)),
            'start_time' => $this->normalizeTime($this->optionalField($record, 'start_time')),
            'end_time' => $this->normalizeTime($this->optionalField($record, 'end_time')),
            'timezone' => $this->optionalField($record, 'timezone', 'Africa/Cairo'),
            'is_active' => $this->normalizeBoolean($this->optionalField($record, 'is_active', true)),
            'created_at' => $this->normalizeTimestamp($this->optionalField($record, 'created_at')) ?? Carbon::now(),
            'updated_at' => $this->normalizeTimestamp($this->optionalField($record, 'updated_at')) ?? Carbon::now(),
        ];
    }

    /**
     * Validate consultation slot record.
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

        return true;
    }
}

