<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SiteSettingResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'                                  => $this->id,
            'english_fields_enabled'              => $this->english_fields_enabled,
            'teacher_registration_auto_approve'   => $this->teacher_registration_auto_approve,
            'manager_registration_auto_approve'   => $this->manager_registration_auto_approve,
            'contact_email'            => $this->contact_email,
            'contact_email_visible'    => $this->contact_email_visible,
            'contact_location_ar'      => $this->contact_location_ar,
            'contact_location_en'      => $this->contact_location_en,
            'contact_location_url'     => $this->contact_location_url,
            'contact_location_visible' => $this->contact_location_visible,
            'contact_phone'            => $this->contact_phone,
            'contact_phone_visible'    => $this->contact_phone_visible,
            'contact_whatsapp'         => $this->contact_whatsapp,
            'contact_whatsapp_visible' => $this->contact_whatsapp_visible,
            'social_x_url'             => $this->social_x_url,
            'social_x_visible'         => $this->social_x_visible,
            'social_instagram_url'     => $this->social_instagram_url,
            'social_instagram_visible' => $this->social_instagram_visible,
            'social_linkedin_url'      => $this->social_linkedin_url,
            'social_linkedin_visible'  => $this->social_linkedin_visible,
            'social_youtube_url'       => $this->social_youtube_url,
            'social_youtube_visible'   => $this->social_youtube_visible,
        ];
    }
}
