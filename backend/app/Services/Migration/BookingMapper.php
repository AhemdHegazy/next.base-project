<?php

namespace App\Services\Migration;

use Carbon\Carbon;

/**
 * Maps Supabase bookings to Laravel bookings table.
 * 
 * Transformation:
 * - status enum → status (validated)
 * - payment_status enum → payment_status (validated)
 * - check_in_code → checkin_code (field name mapping)
 */
class BookingMapper extends BaseMapper
{
    /**
     * Transform Supabase booking record to Laravel format.
     * 
     * @param array $record Supabase record
     * @return array Laravel-formatted record
     * @throws MappingException If record is invalid
     */
    public function map(array $record): array
    {
        if (!$this->validate($record)) {
            throw new MappingException("Invalid booking record");
        }

        $this->incrementMapped();

        return [
            'id' => $this->requireField($record, 'id'),
            'user_id' => $this->requireField($record, 'user_id'),
            'listing_id' => $this->requireField($record, 'listing_id'),
            'provider_id' => $this->requireField($record, 'provider_id'),
            'listing_occurrence_id' => $this->optionalField($record, 'listing_occurrence_id'),
            'consultation_slot_id' => $this->optionalField($record, 'consultation_slot_id'),
            'status' => EnumMappers::mapBookingStatus($this->optionalField($record, 'status', 'pending')),
            'booking_date' => $this->normalizeDate($this->requireField($record, 'booking_date')),
            'booking_time' => $this->normalizeTime($this->optionalField($record, 'booking_time')),
            'checkin_code' => $this->optionalField($record, 'check_in_code') ?? $this->optionalField($record, 'checkin_code'),
            'qr_code_data' => $this->optionalField($record, 'qr_code_data'),
            'checked_in_at' => $this->normalizeTimestamp($this->optionalField($record, 'checked_in_at')),
            'amount_paid' => $this->normalizeDecimal($this->optionalField($record, 'amount_paid', 0), 0),
            'payment_status' => EnumMappers::mapPaymentStatus($this->optionalField($record, 'payment_status', 'pending')),
            'payment_method' => $this->optionalField($record, 'payment_method'),
            'attendee_count' => $this->normalizeInteger($this->optionalField($record, 'attendee_count', 1), 1),
            'notes' => $this->optionalField($record, 'notes'),
            'idempotency_key' => $this->optionalField($record, 'idempotency_key'),
            'version' => 1,
            'created_at' => $this->normalizeTimestamp($this->optionalField($record, 'created_at')) ?? Carbon::now(),
            'updated_at' => $this->normalizeTimestamp($this->optionalField($record, 'updated_at')) ?? Carbon::now(),
        ];
    }

    /**
     * Validate booking record.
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

        if (empty($record['booking_date'])) {
            $this->logInvalid("Missing required field: booking_date", $record);
            return false;
        }

        return true;
    }
}

