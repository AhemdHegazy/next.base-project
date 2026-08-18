<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Authentication Language Lines
    |--------------------------------------------------------------------------
    |
    | Copy shown to the user when authentication fails. AuthController resolves
    | these through __('auth.*'); without this file Laravel hands the raw key
    | back to the client and the login screen prints "auth.invalidCredentials".
    |
    */

    'failed'   => 'بيانات الدخول هذه غير مطابقة لسجلاتنا.',
    'password' => 'كلمة المرور المدخلة غير صحيحة.',
    'throttle' => 'محاولات دخول كثيرة جداً. يرجى المحاولة مرة أخرى بعد :seconds ثانية.',

    // Custom keys used by App\Http\Controllers\Api\AuthController::login().
    // The wording matches the login screens so the copy stays identical whether
    // it comes from the API or from the client's own fallback.
    'invalidCredentials' => 'البريد الإلكتروني أو كلمة المرور غير صحيحة',
    'accountInactive'    => 'الحساب غير نشط، يرجى التواصل مع الإدارة التعليمية',

];
