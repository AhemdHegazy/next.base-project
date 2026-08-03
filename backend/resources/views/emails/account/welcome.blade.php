<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>مرحباً بك في منصة رحلة المعرفة بمهارات المستقبل</title>
</head>
<body style="font-family: 'Tajawal', Arial, sans-serif; direction: rtl; text-align: right; line-height: 1.8; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
    <div style="background-color: #f8f9fa; padding: 30px; border-radius: 8px;">
        <h1 style="color: #1F6B4C; margin-top: 0; text-align: right;">مرحباً {{ $name }}</h1>

        <p style="text-align: right;">تم إنشاء حساب {{ $roleLabel }} لك على منصة رحلة المعرفة بمهارات المستقبل.</p>

        <p style="text-align: right;">اسم المستخدم الخاص بك هو بريدك الإلكتروني:</p>

        <div style="background-color: #fff; border: 2px solid #1F6B4C; border-radius: 4px; padding: 15px; margin: 20px 0; text-align: center;">
            <strong style="font-size: 16px; color: #2c3e50;" dir="ltr">{{ $email }}</strong>
        </div>

        @if ($plainPassword)
            <p style="text-align: right;">وكلمة المرور المؤقتة الخاصة بك:</p>

            <div style="background-color: #fff; border: 2px solid #1F6B4C; border-radius: 4px; padding: 15px; margin: 20px 0; text-align: center;">
                <strong style="font-size: 18px; color: #2c3e50; letter-spacing: 2px;" dir="ltr">{{ $plainPassword }}</strong>
            </div>

            <p style="text-align: right; color: #7f8c8d; font-size: 14px;">
                ننصحك بتغيير كلمة المرور بعد تسجيل الدخول لأول مرة، وعدم مشاركتها مع أي شخص.
            </p>
        @else
            <p style="text-align: right;">
                لتعيين كلمة المرور استخدم رابط "نسيت كلمة المرور" في صفحة الدخول.
            </p>
        @endif

        <div style="text-align: center; margin: 30px 0;">
            <a href="{{ $loginUrl }}"
               style="background-color: #1F6B4C; color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 6px; display: inline-block; font-weight: bold;">
                تسجيل الدخول
            </a>
        </div>

        <p style="margin-top: 30px; color: #7f8c8d; font-size: 14px; text-align: right;">
            هذه رسالة آلية، يرجى عدم الرد عليها.
        </p>
    </div>
</body>
</html>
