<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <title>Welcome to BaseProject 🎉</title>
    <!--[if mso]>
    <style type="text/css">
        body, table, td {font-family: Arial, Helvetica, sans-serif !important;}
        .button {padding: 14px 32px !important;}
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
                    
                    <!-- Welcome Message -->
                    <tr>
                        <td style="padding: 0 40px 20px 40px;">
                            <h1 style="margin: 0; font-size: 28px; font-weight: bold; color: #1A1A1A; line-height: 1.4;">Welcome to BaseProject 🎉</h1>
                        </td>
                    </tr>
                    
                    <!-- Main Content -->
                    <tr>
                        <td style="padding: 0 40px 30px 40px;">
                            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 1.6; color: #1A1A1A;">Hi{{ isset($userName) && $userName ? ' ' . $userName : '' }}!</p>
                            <p style="margin: 0 0 24px 0; font-size: 16px; line-height: 1.6; color: #1A1A1A;">Your email has been verified and your account is now active. You're all set to start your journey with BaseProject!</p>
                            
                            <!-- Value Proposition -->
                            <div style="background-color: #F0FDFA; border-radius: 8px; padding: 24px; margin: 24px 0;">
                                <p style="margin: 0 0 16px 0; font-size: 16px; font-weight: bold; color: #1A1A1A;">What you can do with BaseProject:</p>
                                <ul style="margin: 0; padding-left: 20px; color: #1A1A1A; font-size: 15px; line-height: 1.8;">
                                    <li style="margin-bottom: 8px;"><strong>Discover opportunities</strong> – Find events, courses, and consultations tailored to your interests</li>
                                    <li style="margin-bottom: 8px;"><strong>Learn from experts</strong> – Connect with verified providers and industry professionals</li>
                                    <li style="margin-bottom: 8px;"><strong>Grow your career</strong> – Build skills and network with like-minded youth</li>
                                </ul>
                            </div>
                        </td>
                    </tr>
                    
                    <!-- CTA Button -->
                    <tr>
                        <td align="center" style="padding: 0 40px 40px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                                <tr>
                                    <td align="center" style="background-color: #1DB5A6; border-radius: 8px;">
                                        <a href="{{ isset($appUrl) ? $appUrl : url('/') }}" style="display: inline-block; padding: 16px 32px; font-size: 16px; font-weight: bold; color: #FFFFFF; text-decoration: none; border-radius: 8px; line-height: 1.2;">Start Exploring</a>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
                    
                    <!-- Additional Message -->
                    <tr>
                        <td style="padding: 0 40px 30px 40px;">
                            <p style="margin: 0; font-size: 14px; line-height: 1.6; color: #6B7280;">Need help getting started? Check out our <a href="{{ isset($appUrl) ? $appUrl : url('/') }}" style="color: #1DB5A6; text-decoration: underline;">onboarding guide</a> or reach out to our friendly support team.</p>
                        </td>
                    </tr>
                    
                    <!-- Sign-off -->
                    <tr>
                        <td style="padding: 0 40px 40px 40px;">
                            <p style="margin: 0 0 8px 0; font-size: 16px; line-height: 1.6; color: #1A1A1A;">Happy exploring!</p>
                            <p style="margin: 0; font-size: 16px; line-height: 1.6; color: #1A1A1A;">The BaseProject Team</p>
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
