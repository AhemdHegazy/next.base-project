<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Authentication Language Lines
    |--------------------------------------------------------------------------
    |
    | The English fallback (config('app.fallback_locale')). Every key defined in
    | lang/ar/auth.php must exist here too, otherwise a request served under a
    | non-Arabic locale falls all the way through and leaks the raw key.
    |
    */

    'failed'   => 'These credentials do not match our records.',
    'password' => 'The provided password is incorrect.',
    'throttle' => 'Too many login attempts. Please try again in :seconds seconds.',

    // Custom keys used by App\Http\Controllers\Api\AuthController::login().
    'invalidCredentials' => 'The email or password is incorrect.',
    'accountInactive'    => 'This account is inactive. Please contact the education administration.',

];
