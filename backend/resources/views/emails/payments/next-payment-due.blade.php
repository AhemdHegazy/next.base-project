<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <title>Upcoming Payment Due – {{ config('app.name') }}</title>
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
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="480" style="max-width: 480px; background-color: #FFFFFF; border-radius: 12px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
                    <tr>
                        <td align="center" style="padding: 40px 40px 20px 40px;">
                            <div style="font-size: 28px; font-weight: bold; color: #090C11; letter-spacing: -0.5px;">{{ config('app.name') }}</div>
                        </td>
                    </tr>

                    <tr>
                        <td style="padding: 0 40px 20px 40px;">
                            <h1 style="margin: 0; font-size: 22px; font-weight: bold; color: #1A1A1A; line-height: 1.4;">Upcoming Payment Due</h1>
                        </td>
                    </tr>

                    <tr>
                        <td style="padding: 0 40px 20px 40px;">
                            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 1.6; color: #1A1A1A;">
                                A payment for the following project is due today:
                            </p>
                        </td>
                    </tr>

                    <tr>
                        <td style="padding: 0 40px 20px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #F0F4FF; border: 1px solid #C7D2FE; border-radius: 8px; padding: 20px;">
                                <tr>
                                    <td style="padding: 8px 0;">
                                        <span style="font-size: 14px; color: #4B5563;">Project:</span>
                                        <span style="font-size: 14px; font-weight: bold; color: #1A1A1A;"> {{ $projectCode }} — {{ $projectName }}</span>
                                    </td>
                                </tr>
                                <tr>
                                    <td style="padding: 8px 0;">
                                        <span style="font-size: 14px; color: #4B5563;">Due Date:</span>
                                        <span style="font-size: 14px; font-weight: bold; color: #1A1A1A;"> {{ $dueDate }}</span>
                                    </td>
                                </tr>
                                <tr>
                                    <td style="padding: 8px 0;">
                                        <span style="font-size: 14px; color: #4B5563;">Amount:</span>
                                        <span style="font-size: 14px; font-weight: bold; color: #1A1A1A;"> EGP {{ $amountEgp }}</span>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <tr>
                        <td align="center" style="padding: 10px 40px 30px 40px;">
                            <a href="{{ url($projectUrl) }}" style="display: inline-block; background-color: #090C11; color: #FFFFFF; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-size: 16px; font-weight: bold;">View Project</a>
                        </td>
                    </tr>

                    <tr>
                        <td style="padding: 30px 40px; border-top: 1px solid #E5E7EB;">
                            <p style="margin: 0 0 8px 0; font-size: 12px; line-height: 1.5; color: #6B7280; text-align: center;">This is an automated message from {{ config('app.name') }}. Please do not reply to this email.</p>
                            <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #6B7280; text-align: center;">&copy; {{ date('Y') }} {{ config('app.name') }}. All rights reserved.</p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
