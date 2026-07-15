<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>تم إصدار جواز المعرفة المهاري</title>
</head>
<body style="font-family: 'Tajawal', Arial, sans-serif; direction: rtl; text-align: right; line-height: 1.8; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
    <div style="background-color: #f8f9fa; padding: 30px; border-radius: 8px;">
        <h1 style="color: #1F6B4C; margin-top: 0; text-align: right;">مبروك يا {{ $name }}!</h1>

        <p style="text-align: right;">لقد أصدرت جواز المعرفة المهاري في مجال <strong>{{ $domain }}</strong>.</p>

        <p style="text-align: right;">يمكنك الاطلاع على جوازك ومشاركته من خلال الرابط التالي:</p>

        <div style="text-align: center; margin: 30px 0;">
            <a href="{{ $passportUrl }}"
               style="background-color: #1F6B4C; color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 6px; display: inline-block; font-weight: bold;">
                عرض الجواز
            </a>
        </div>

        <p style="margin-top: 30px; color: #7f8c8d; font-size: 14px; text-align: right;">
            هذه رسالة آلية، يرجى عدم الرد عليها.
        </p>
    </div>
</body>
</html>
