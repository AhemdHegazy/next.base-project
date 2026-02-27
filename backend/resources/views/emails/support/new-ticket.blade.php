<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <title>New Support Ticket – BaseProject</title>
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
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="600" style="max-width: 600px; background-color: #FFFFFF; border-radius: 12px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
                    <!-- Header -->
                    <tr>
                        <td align="center" style="padding: 40px 40px 20px 40px;">
                            <div style="font-size: 28px; font-weight: bold; color: #1DB5A6; letter-spacing: -0.5px;">BaseProject</div>
                        </td>
                    </tr>
                    
                    <!-- Title -->
                    <tr>
                        <td style="padding: 0 40px 20px 40px;">
                            <h1 style="margin: 0; font-size: 24px; font-weight: bold; color: #1A1A1A; line-height: 1.4;">New Support Ticket Created 🎫</h1>
                        </td>
                    </tr>
                    
                    <!-- Message -->
                    <tr>
                        <td style="padding: 0 40px 30px 40px;">
                            <p style="margin: 0 0 16px 0; font-size: 16px; line-height: 1.6; color: #1A1A1A;">A new support ticket has been submitted and requires your attention.</p>
                        </td>
                    </tr>
                    
                    <!-- Ticket Details Box -->
                    <tr>
                        <td style="padding: 0 40px 30px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #F9FAFB; border-radius: 12px; padding: 24px; border-left: 4px solid #1DB5A6;">
                                <tr>
                                    <td>
                                        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                                            <tr>
                                                <td style="padding-bottom: 12px;">
                                                    <strong style="font-size: 14px; color: #6B7280; text-transform: uppercase; letter-spacing: 0.5px;">Ticket ID</strong>
                                                    <div style="font-size: 16px; font-weight: bold; color: #1A1A1A; margin-top: 4px;">{{ $ticket->id }}</div>
                                                </td>
                                            </tr>
                                            <tr>
                                                <td style="padding-bottom: 12px;">
                                                    <strong style="font-size: 14px; color: #6B7280; text-transform: uppercase; letter-spacing: 0.5px;">Subject</strong>
                                                    <div style="font-size: 16px; font-weight: 600; color: #1A1A1A; margin-top: 4px;">{{ $ticket->subject }}</div>
                                                </td>
                                            </tr>
                                            <tr>
                                                <td style="padding-bottom: 12px;">
                                                    <strong style="font-size: 14px; color: #6B7280; text-transform: uppercase; letter-spacing: 0.5px;">Category</strong>
                                                    <div style="font-size: 16px; color: #1A1A1A; margin-top: 4px;">{{ $ticket->category }}</div>
                                                </td>
                                            </tr>
                                            <tr>
                                                <td style="padding-bottom: 12px;">
                                                    <strong style="font-size: 14px; color: #6B7280; text-transform: uppercase; letter-spacing: 0.5px;">Role</strong>
                                                    <div style="font-size: 16px; color: #1A1A1A; margin-top: 4px; text-transform: capitalize;">{{ $ticket->role }}</div>
                                                </td>
                                            </tr>
                                            @if($ticket->booking_code)
                                            <tr>
                                                <td style="padding-bottom: 12px;">
                                                    <strong style="font-size: 14px; color: #6B7280; text-transform: uppercase; letter-spacing: 0.5px;">Booking Code</strong>
                                                    <div style="font-size: 16px; color: #1A1A1A; margin-top: 4px;">{{ $ticket->booking_code }}</div>
                                                </td>
                                            </tr>
                                            @endif
                                            <tr>
                                                <td style="padding-bottom: 0;">
                                                    <strong style="font-size: 14px; color: #6B7280; text-transform: uppercase; letter-spacing: 0.5px;">Status</strong>
                                                    <div style="display: inline-block; margin-top: 4px; padding: 4px 12px; background-color: #FEF3C7; color: #92400E; border-radius: 6px; font-size: 14px; font-weight: 600; text-transform: capitalize;">{{ $ticket->status }}</div>
                                                </td>
                                            </tr>
                                        </table>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
                    
                    <!-- Description -->
                    <tr>
                        <td style="padding: 0 40px 30px 40px;">
                            <strong style="font-size: 14px; color: #6B7280; text-transform: uppercase; letter-spacing: 0.5px;">Description</strong>
                            <div style="margin-top: 8px; padding: 16px; background-color: #F9FAFB; border-radius: 8px; font-size: 15px; line-height: 1.6; color: #1A1A1A; white-space: pre-wrap;">{{ $ticket->description }}</div>
                        </td>
                    </tr>
                    
                    <!-- CTA Button -->
                    <tr>
                        <td align="center" style="padding: 0 40px 30px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                                <tr>
                                    <td align="center" style="background-color: #1DB5A6; border-radius: 8px; padding: 14px 32px;">
                                        <a href="{{ $adminUrl }}/support/tickets/{{ $ticket->id }}" style="display: inline-block; font-size: 16px; font-weight: 600; color: #FFFFFF; text-decoration: none; line-height: 1.2;">View Ticket in Admin Panel</a>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
                    
                    <!-- Footer -->
                    <tr>
                        <td style="padding: 30px 40px; border-top: 1px solid #E5E7EB;">
                            <p style="margin: 0 0 8px 0; font-size: 12px; line-height: 1.5; color: #6B7280; text-align: center;">This is an automated notification from BaseProject Support System.</p>
                            <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #6B7280; text-align: center;">&copy; {{ date('Y') }} BaseProject. All rights reserved.</p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
