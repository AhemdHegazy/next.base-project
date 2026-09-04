<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Brand Identity
    |--------------------------------------------------------------------------
    |
    | Company-level identity that `APP_NAME` cannot carry on its own. The
    | product name itself lives in `config('app.name')` — do not duplicate it
    | here. These values are the defaults baked into invoice branding, PDF
    | footers and seeded finance records; an admin can override the rendered
    | invoice copy at runtime from /admin/settings/invoice-branding.
    |
    | Nothing in app/ may hardcode a company name, address or phone number.
    | Read it from here instead.
    |
    */

    'company'   => env('BRAND_COMPANY', 'Cycle Craft Engineering Consultants'),
    'tagline'   => env('BRAND_TAGLINE', 'Structural & Civil Engineering'),
    'mail'      => env('BRAND_MAIL', 'info@cyclecraft-erp.example'),
    'website'   => env('BRAND_WEBSITE', 'www.cyclecraft-erp.example'),
    'phone'     => env('BRAND_PHONE', '(+20) 2 0000 0000'),
    'address'   => env('BRAND_ADDRESS', '12 Nile Tower, Zamalek, Cairo'),
    'signatory' => env('BRAND_SIGNATORY', 'Layla Hassan — Operations Director'),

];
