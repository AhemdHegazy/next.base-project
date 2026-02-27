<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <title>Verify your email – BaseProject</title>
    <!--[if mso]>
    <style type="text/css">
        body, table, td {font-family: Arial, Helvetica, sans-serif !important;}
    </style>
    <![endif]-->
</head>
<body style="margin: 0; padding: 0; background-color: #F9FAFB; font-family: Arial, Helvetica, sans-serif;">
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #F9FAFB;">
        <tr>
            <td align="center" style="padding: 40px 20px;">
                <!-- Main Card -->
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="480" style="max-width: 480px; background-color: #FFFFFF; border-radius: 12px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
                    <!-- Header -->
                    <tr>
                        <td align="center" style="padding: 40px 40px 20px 40px;">
                            <div style="font-size: 28px; font-weight: bold; color: #1DB5A6; letter-spacing: -0.5px;">BaseProject</div>
                        </td>
                    </tr>
                    
                    <!-- Greeting -->
                    <tr>
                        <td style="padding: 0 40px 20px 40px;">
                            <h1 style="margin: 0; font-size: 24px; font-weight: bold; color: #1A1A1A; line-height: 1.4;">Hello{{ isset($userName) && $userName ? ' ' . $userName : '' }}! 👋</h1>
                        </td>
                    </tr>
                    
                    <!-- Message -->
                    <tr>
                        <td style="padding: 0 40px 30px 40px;">
                            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 1.6; color: #1A1A1A;">Welcome to BaseProject! We're excited to have you join our community of ambitious youth discovering amazing opportunities.</p>
                            <p style="margin: 0; font-size: 16px; line-height: 1.6; color: #1A1A1A;">To get started, please verify your email address using the code below:</p>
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
                            <div style="background-color: #FEF3C7; border-left: 4px solid #F59E0B; padding: 16px 20px; border-radius: 6px;">
                                <p style="margin: 0; font-size: 14px; line-height: 1.5; color: #1A1A1A;">
                                    <strong style="color: #92400E;">⏰ Expires in {{ isset($expiresMinutes) ? $expiresMinutes : '5' }} minutes</strong><br>
                                    <span style="color: #78350F;">Please use this code promptly to verify your email.</span>
                                </p>
                            </div>
                        </td>
                    </tr>
                    
                    <!-- Security Note -->
                    <tr>
                        <td style="padding: 0 40px 30px 40px;">
                            <div style="background-color: #FEE2E2; border-left: 4px solid #EF4444; padding: 16px 20px; border-radius: 6px;">
                                <p style="margin: 0; font-size: 14px; line-height: 1.5; color: #1A1A1A;">
                                    <strong style="color: #991B1B;">🔒 Security Notice</strong><br>
                                    <span style="color: #7F1D1D;">Never share this code with anyone. BaseProject staff will never ask for your verification code via email or phone.</span>
                                </p>
                            </div>
                        </td>
                    </tr>
                    
                    <!-- Footer Note -->
                    <tr>
                        <td style="padding: 0 40px 40px 40px;">
                            <p style="margin: 0; font-size: 14px; line-height: 1.6; color: #6B7280;">If you didn't create an account with BaseProject, you can safely ignore this email.</p>
                        </td>
                    </tr>
                    
                    <!-- Footer -->
                    <tr>
                        <td style="padding: 30px 40px; border-top: 1px solid #E5E7EB;">
                            <p style="margin: 0 0 8px 0; font-size: 12px; line-height: 1.5; color: #6B7280; text-align: center;">This is an automated message from BaseProject. Please do not reply to this email.</p>
                            <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #6B7280; text-align: center;">&copy; {{ date('Y') }} BaseProject. All rights reserved.</p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
