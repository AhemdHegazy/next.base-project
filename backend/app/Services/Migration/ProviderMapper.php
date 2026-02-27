<?php

namespace App\Services\Migration;

use App\Models\Provider;
use Carbon\Carbon;

/**
 * Maps Supabase providers to Laravel providers table.
 * 
 * Transformation:
 * - verification_status → verification_status (validated)
 * - is_verified derived from verification_status
 */
class ProviderMapper extends BaseMapper
{
    /**
     * Transform Supabase provider record to Laravel format.
     * 
     * @param array $record Supabase record
     * @return array Laravel-formatted record
     * @throws MappingException If record is invalid
     */
    public function map(array $record): array
    {
        if (!$this->validate($record)) {
            throw new MappingException("Invalid provider record");
        }

        $this->incrementMapped();

        $verificationStatus = EnumMappers::mapVerificationStatus(
            $this->optionalField($record, 'verification_status', Provider::STATUS_PENDING)
        );
        $isVerified = $verificationStatus === Provider::STATUS_VERIFIED;

        return [
            'id' => $this->requireField($record, 'id'),
            'user_id' => $this->requireField($record, 'user_id'),
            'display_name' => $this->optionalField($record, 'display_name', ''),
            'bio' => $this->optionalField($record, 'bio'),
            'avatar_url' => $this->optionalField($record, 'avatar_url'),
            'cover_image_url' => $this->optionalField($record, 'cover_image_url'),
            'expertise_areas' => $this->normalizeArray($this->optionalField($record, 'expertise_areas')),
            'area' => $this->optionalField($record, 'area'),
            'phone' => $this->optionalField($record, 'phone'),
            'email' => $this->optionalField($record, 'email'),
            'website' => $this->optionalField($record, 'website'),
            'instagram' => $this->optionalField($record, 'instagram'),
            'linkedin' => $this->optionalField($record, 'linkedin'),
            'verification_status' => $verificationStatus,
            'is_active' => $this->normalizeBoolean($this->optionalField($record, 'is_active', true)),
            'is_verified' => $isVerified,
            'rating_average' => $this->normalizeDecimal($this->optionalField($record, 'rating_average', 0), 0),
            'rating_count' => $this->normalizeInteger($this->optionalField($record, 'rating_count', 0), 0),
            'version' => 1,
            'created_at' => $this->normalizeTimestamp($this->optionalField($record, 'created_at')) ?? Carbon::now(),
            'updated_at' => $this->normalizeTimestamp($this->optionalField($record, 'updated_at')) ?? Carbon::now(),
        ];
    }

    /**
     * Validate provider record.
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

        return true;
    }
}

