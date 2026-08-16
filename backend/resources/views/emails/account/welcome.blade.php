<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>مرحباً بك في منصة رحلة المعرفة بمهارات المستقبل</title>
</head>
<body style="font-family: 'Tajawal', Arial, sans-serif; direction: rtl; text-align: right; line-height: 1.8; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
    <div style="background-color: #f8f9fa; padding: 30px; border-radius: 8px;">
        <h1 style="color: #1F6B4C; margin-top: 0; text-align: right;">أهلًا بكم {{ $name }}</h1>

        <p style="text-align: right;">
            يسرّنا انضمامكم إلى <strong>منصة رحلة المعرفة بمهارات المستقبل</strong>.
            تمّ إنشاء حساب بصفة <strong>{{ $roleLabel }}</strong> باسمكم، وأصبح جاهزًا للاستخدام.
        </p>

        <p style="text-align: right;">اسم المستخدم الخاص بكم هو بريدكم الإلكتروني:</p>

        <div style="background-color: #fff; border: 2px solid #1F6B4C; border-radius: 4px; padding: 15px; margin: 20px 0; text-align: center;">
            <strong style="font-size: 16px; color: #2c3e50;" dir="ltr">{{ $email }}</strong>
        </div>

        @if ($plainPassword)
            <p style="text-align: right;">وكلمة المرور المؤقتة الخاصة بكم:</p>

            <div style="background-color: #fff; border: 2px solid #1F6B4C; border-radius: 4px; padding: 15px; margin: 20px 0; text-align: center;">
                <strong style="font-size: 18px; color: #2c3e50; letter-spacing: 2px;" dir="ltr">{{ $plainPassword }}</strong>
            </div>

            <p style="text-align: right; color: #7f8c8d; font-size: 14px;">
                نوصي بتغيير كلمة المرور فور تسجيل الدخول لأوّل مرّة، وعدم إطلاع أحد عليها.
            </p>
        @else
            <p style="text-align: right;">
                لتعيين كلمة المرور، استخدموا رابط «نسيت كلمة المرور» في صفحة تسجيل الدخول،
                وستصلكم رسالة بخطوات إعادة التعيين.
            </p>
        @endif

        <div style="text-align: center; margin: 30px 0;">
            <a href="{{ $loginUrl }}"
               style="background-color: #1F6B4C; color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 6px; display: inline-block; font-weight: bold;">
                تسجيل الدخول
            </a>
        </div>

        <p style="text-align: right;">
            نتمنّى لكم تجربة موفّقة، ونحن سعداء بمرافقتكم في هذه الرحلة.
        </p>

        <p style="margin-top: 30px; color: #7f8c8d; font-size: 14px; text-align: right;">
            هذه رسالة آلية من منصة رحلة المعرفة بمهارات المستقبل، ولا حاجة للردّ عليها.
        </p>
    </div>
</body>
</html>
