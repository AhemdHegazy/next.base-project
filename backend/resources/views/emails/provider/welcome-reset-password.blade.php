<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <title>Welcome to BaseProject – Set Your Password</title>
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
                            <h1 style="margin: 0; font-size: 24px; font-weight: bold; color: #1A1A1A; line-height: 1.4;">Welcome to BaseProject! 🎉</h1>
                        </td>
                    </tr>
                    
                    <!-- Message -->
                    <tr>
                        <td style="padding: 0 40px 30px 40px;">
                            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 1.6; color: #1A1A1A;">Hi {{ $providerName }},</p>
                            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 1.6; color: #1A1A1A;">Welcome to BaseProject! You have been added as a Provider on the BaseProject platform.</p>
                            <p style="margin: 0; font-size: 16px; line-height: 1.6; color: #1A1A1A;">To get started, please set your password by clicking the link below:</p>
                        </td>
                    </tr>
                    
                    <!-- Reset Button -->
                    <tr>
                        <td align="center" style="padding: 0 40px 30px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                                <tr>
                                    <td align="center" style="background-color: #1DB5A6; border-radius: 8px;">
                                        <a href="{{ $resetUrl }}" style="display: inline-block; padding: 16px 32px; font-size: 16px; font-weight: 600; color: #FFFFFF; text-decoration: none; border-radius: 8px;">Set Your Password</a>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
                    
                    <!-- Expiration Warning -->
                    <tr>
                        <td style="padding: 0 40px 20px 40px;">
                            <div style="background-color: #FEF3C7; border-left: 4px solid #F59E0B; padding: 16px 20px; border-radius: 6px;">
                                <p style="margin: 0; font-size: 14px; line-height: 1.5; color: #1A1A1A;">
                                    <strong style="color: #92400E;">⏰ This link expires in {{ isset($expiresHours) ? $expiresHours : '24' }} hours</strong><br>
                                    <span style="color: #78350F;">Please set your password promptly for security reasons.</span>
                                </p>
                            </div>
                        </td>
                    </tr>
                    
                    <!-- Security Notice -->
                    <tr>
                        <td style="padding: 0 40px 30px 40px;">
                            <div style="background-color: #FEE2E2; border-left: 4px solid #EF4444; padding: 16px 20px; border-radius: 6px;">
                                <p style="margin: 0; font-size: 14px; line-height: 1.5; color: #1A1A1A;">
                                    <strong style="color: #991B1B;">🔒 Security Notice</strong><br>
                                    <span style="color: #7F1D1D;">If you did not expect this email, please ignore it.</span>
                                </p>
                            </div>
                        </td>
                    </tr>
                    
                    <!-- Footer Note -->
                    <tr>
                        <td style="padding: 0 40px 40px 40px;">
                            <p style="margin: 0; font-size: 14px; line-height: 1.6; color: #6B7280;">Best regards,<br>BaseProject Team</p>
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
