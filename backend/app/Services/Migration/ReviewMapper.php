<?php

namespace App\Services\Migration;

use Carbon\Carbon;

/**
 * Maps Supabase reviews to Laravel reviews table.
 * 
 * Transformation:
 * - rating validated (1-5)
 */
class ReviewMapper extends BaseMapper
{
    /**
     * Transform Supabase review record to Laravel format.
     * 
     * @param array $record Supabase record
     * @return array Laravel-formatted record
     * @throws MappingException If record is invalid
     */
    public function map(array $record): array
    {
        if (!$this->validate($record)) {
            throw new MappingException("Invalid review record");
        }

        $this->incrementMapped();

        return [
            'id' => $this->requireField($record, 'id'),
            'booking_id' => $this->optionalField($record, 'booking_id'),
            'user_id' => $this->requireField($record, 'user_id'),
            'listing_id' => $this->requireField($record, 'listing_id'),
            'provider_id' => $this->requireField($record, 'provider_id'),
            'rating' => EnumMappers::mapRating($this->optionalField($record, 'rating', 5)),
            'comment' => $this->optionalField($record, 'comment'),
            'tags' => $this->normalizeArray($this->optionalField($record, 'tags')),
            'is_flagged' => $this->normalizeBoolean($this->optionalField($record, 'is_flagged', false)),
            'flag_reason' => $this->optionalField($record, 'flag_reason'),
            'version' => 1,
            'created_at' => $this->normalizeTimestamp($this->optionalField($record, 'created_at')) ?? Carbon::now(),
            'updated_at' => $this->normalizeTimestamp($this->optionalField($record, 'updated_at')) ?? 
                           $this->normalizeTimestamp($this->optionalField($record, 'created_at')) ?? Carbon::now(),
        ];
    }

    /**
     * Validate review record.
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

        if (empty($record['provider_id'])) {
            $this->logInvalid("Missing required field: provider_id", $record);
            return false;
        }

        return true;
    }
}

