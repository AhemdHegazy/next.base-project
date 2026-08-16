<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <title>تأكيد البريد الإلكتروني</title>
    <!--[if mso]>
    <style type="text/css">
        body, table, td {font-family: Arial, Helvetica, sans-serif !important;}
    </style>
    <![endif]-->
</head>
<body style="margin: 0; padding: 0; background-color: #F9FAFB; font-family: 'Tajawal', Arial, Helvetica, sans-serif;">
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #F9FAFB;">
        <tr>
            <td align="center" style="padding: 40px 20px;">
                <!-- Main Card -->
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="480" style="max-width: 480px; background-color: #FFFFFF; border-radius: 12px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
                    <!-- Header -->
                    <tr>
                        <td align="center" style="padding: 40px 40px 20px 40px;">
                            <div style="font-size: 28px; font-weight: bold; color: #1DB5A6; letter-spacing: -0.5px;">رحلة المعرفة بمهارات المستقبل</div>
                        </td>
                    </tr>
                    
                    <!-- Greeting -->
                    <tr>
                        <td style="padding: 0 40px 20px 40px;">
                            <h1 style="margin: 0; font-size: 24px; font-weight: bold; color: #1A1A1A; line-height: 1.4;">أهلًا بكم{{ isset($userName) && $userName ? ' ' . $userName : '' }} 👋</h1>
                        </td>
                    </tr>
                    
                    <!-- Message -->
                    <tr>
                        <td style="padding: 0 40px 30px 40px;">
                            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 1.6; color: #1A1A1A;">يسرّنا انضمامكم إلى منصة رحلة المعرفة بمهارات المستقبل، حيث ترافقكم رحلة متدرّجة لبناء مهارات المستقبل واكتشاف قدراتكم.</p>
                            <p style="margin: 0; font-size: 16px; line-height: 1.6; color: #1A1A1A;">للبدء، يُرجى تأكيد بريدكم الإلكتروني باستخدام الرمز الآتي:</p>
                        </td>
                    </tr>
                    
                    <!-- OTP Code Box -->
                    <tr>
                        <td align="center" style="padding: 0 40px 30px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #F0FDFA; border: 2px solid #1DB5A6; border-radius: 12px; padding: 32px 24px;">
                                <tr>
                                    <td align="center">
                                        <div style="font-size: 36px; font-weight: bold; color: #1DB5A6; letter-spacing: 8px; font-family: 'Courier New', Courier, monospace; line-height: 1.2;">{{ $otp }}</div>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
                    
                    <!-- Expiration Notice -->
                    <tr>
                        <td style="padding: 0 40px 20px 40px;">
                            <div style="background-color: #FEF3C7; border-right: 4px solid #F59E0B; padding: 16px 20px; border-radius: 6px;">
                                <p style="margin: 0; font-size: 14px; line-height: 1.5; color: #1A1A1A;">
                                    <strong style="color: #92400E;">⏰ تنتهي صلاحية هذا الرمز خلال {{ isset($expiresMinutes) ? $expiresMinutes : '5' }} دقائق</strong><br>
                                    <span style="color: #78350F;">يُرجى استخدام الرمز قبل انقضاء المدّة لتأكيد بريدكم.</span>
                                </p>
                            </div>
                        </td>
                    </tr>
                    
                    <!-- Security Note -->
                    <tr>
                        <td style="padding: 0 40px 30px 40px;">
                            <div style="background-color: #FEE2E2; border-right: 4px solid #EF4444; padding: 16px 20px; border-radius: 6px;">
                                <p style="margin: 0; font-size: 14px; line-height: 1.5; color: #1A1A1A;">
                                    <strong style="color: #991B1B;">🔒 تنبيه أمني</strong><br>
                                    <span style="color: #7F1D1D;">لا تُطلعوا أحدًا على هذا الرمز مطلقًا. ولن يطلبه منكم فريق رحلة المعرفة بمهارات المستقبل عبر البريد الإلكتروني أو الهاتف.</span>
                                </p>
                            </div>
                        </td>
                    </tr>
                    
                    <!-- Footer Note -->
                    <tr>
                        <td style="padding: 0 40px 40px 40px;">
                            <p style="margin: 0; font-size: 14px; line-height: 1.6; color: #6B7280;">إن لم تكونوا قد أنشأتم حسابًا على منصة رحلة المعرفة بمهارات المستقبل، فيمكنكم تجاهل هذه الرسالة بأمان.</p>
                        </td>
                    </tr>
                    
                    <!-- Footer -->
                    <tr>
                        <td style="padding: 30px 40px; border-top: 1px solid #E5E7EB;">
                            <p style="margin: 0 0 8px 0; font-size: 12px; line-height: 1.5; color: #6B7280; text-align: center;">هذه رسالة آلية من منصة رحلة المعرفة بمهارات المستقبل، ولا حاجة للردّ عليها.</p>
                            <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #6B7280; text-align: center;">&copy; {{ date('Y') }} رحلة المعرفة بمهارات المستقبل. جميع الحقوق محفوظة.</p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
