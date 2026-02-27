<?php

namespace App\Services\Migration;

use App\Models\Listing;
use Carbon\Carbon;

/**
 * Maps Supabase listings to Laravel listings table.
 * 
 * Transformation:
 * - type enum → type (validated)
 * - status enum → status (validated)
 * - format enum → format (validated)
 * - schedule_type → schedule_type (validated)
 */
class ListingMapper extends BaseMapper
{
    /**
     * Transform Supabase listing record to Laravel format.
     * 
     * @param array $record Supabase record
     * @return array Laravel-formatted record
     * @throws MappingException If record is invalid
     */
    public function map(array $record): array
    {
        if (!$this->validate($record)) {
            throw new MappingException("Invalid listing record");
        }

        $this->incrementMapped();

        return [
            'id' => $this->requireField($record, 'id'),
            'provider_id' => $this->requireField($record, 'provider_id'),
            'type' => EnumMappers::mapListingType($this->optionalField($record, 'type', 'event')),
            'status' => EnumMappers::mapListingStatus($this->optionalField($record, 'status', Listing::STATUS_DRAFT)),
            'title' => $this->optionalField($record, 'title', ''),
            'subtitle' => $this->optionalField($record, 'subtitle'),
            'description' => $this->optionalField($record, 'description'),
            'cover_image_url' => $this->optionalField($record, 'cover_image_url'),
            'gallery_urls' => $this->normalizeArray($this->optionalField($record, 'gallery_urls')),
            'category' => $this->optionalField($record, 'category', ''),
            'tags' => $this->normalizeArray($this->optionalField($record, 'tags')),
            'format' => EnumMappers::mapListingFormat($this->optionalField($record, 'format', 'in_person')),
            'area' => $this->optionalField($record, 'area'),
            'venue_name' => $this->optionalField($record, 'venue_name'),
            'venue_address' => $this->optionalField($record, 'venue_address'),
            'online_link' => $this->optionalField($record, 'online_link'),
            'price' => $this->normalizeDecimal($this->optionalField($record, 'price', 0), 0),
            'original_price' => $this->normalizeDecimal($this->optionalField($record, 'original_price')),
            'currency' => $this->optionalField($record, 'currency', 'EGP'),
            'max_capacity' => $this->normalizeInteger($this->optionalField($record, 'max_capacity')),
            'current_bookings' => $this->normalizeInteger($this->optionalField($record, 'current_bookings', 0), 0),
            'duration_minutes' => $this->normalizeInteger($this->optionalField($record, 'duration_minutes')),
            'schedule_type' => EnumMappers::mapScheduleType($this->optionalField($record, 'schedule_type', 'single')),
            'start_date' => $this->normalizeDate($this->optionalField($record, 'start_date')),
            'end_date' => $this->normalizeDate($this->optionalField($record, 'end_date')),
            'start_time' => $this->normalizeTime($this->optionalField($record, 'start_time')),
            'end_time' => $this->normalizeTime($this->optionalField($record, 'end_time')),
            'recurring_days' => $this->normalizeArray($this->optionalField($record, 'recurring_days')),
            'is_featured' => $this->normalizeBoolean($this->optionalField($record, 'is_featured', false)),
            'rating_average' => $this->normalizeDecimal($this->optionalField($record, 'rating_average', 0), 0),
            'rating_count' => $this->normalizeInteger($this->optionalField($record, 'rating_count', 0), 0),
            'version' => 1,
            'created_at' => $this->normalizeTimestamp($this->optionalField($record, 'created_at')) ?? Carbon::now(),
            'updated_at' => $this->normalizeTimestamp($this->optionalField($record, 'updated_at')) ?? Carbon::now(),
        ];
    }

    /**
     * Validate listing record.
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

        if (empty($record['provider_id'])) {
            $this->logInvalid("Missing required field: provider_id", $record);
            return false;
        }

        if (empty($record['title'])) {
            $this->logInvalid("Missing required field: title", $record);
            return false;
        }

        return true;
    }
}

