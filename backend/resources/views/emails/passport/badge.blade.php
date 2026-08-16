<!DOCTYPE html>
<html dir="rtl" lang="ar">

<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>تم حصولك على شارة المعرفة بمهارات المستقبل</title>
</head>

<body
    style="font-family: 'Tajawal', Arial, sans-serif; direction: rtl; text-align: right; line-height: 1.8; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
    <div style="background-color: #f8f9fa; padding: 30px; border-radius: 8px;">
        <h1 style="color: #1F6B4C; margin-top: 0; text-align: right;">تهانينا {{ $name }}</h1>

        <p style="text-align: right;">
            يسرّنا إبلاغكم بحصولكم على <strong>شارة المعرفة بمهارات المستقبل</strong> 🏅،
            وهي أعلى وسام في رحلة المعرفة، ولا تُمنح إلا لمن أتمّ متطلّبات الرحلة كاملةً
            وأثبت تمكّنه من مهاراتها.
        </p>

        @if ($badgeUrl)
            <div style="text-align: center; margin: 24px 0;">
                <img src="{{ $badgeUrl }}" alt="شارة المعرفة بمهارات المستقبل" width="180"
                    style="max-width: 180px; height: auto;" />
            </div>
        @endif

        <p style="text-align: right;">
            تظهر الشارة الآن على جوازكم المهاري، ويمكنكم استعراض الجواز والشارة معًا،
            وتنزيلهما أو مشاركتهما مع من تشاؤون، عبر الزرّ أدناه.
        </p>

        <div style="text-align: center; margin: 30px 0;">
            <a href="{{ $passportUrl }}"
                style="background-color: #1F6B4C; color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 6px; display: inline-block; font-weight: bold;">
                عرض الجواز والشارة
            </a>
        </div>

        <p style="text-align: right;">نسأل الله لكم دوام التوفيق في مسيرتكم.</p>

        <p style="margin-top: 30px; color: #7f8c8d; font-size: 14px; text-align: right;">
            هذه رسالة آلية من منصة رحلة المعرفة بمهارات المستقبل، ولا حاجة للردّ عليها.
        </p>
    </div>
</body>

</html>
