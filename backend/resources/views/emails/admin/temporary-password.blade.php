<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Temporary Password</title>
</head>
<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
    <div style="background-color: #f8f9fa; padding: 30px; border-radius: 8px;">
        <h1 style="color: #2c3e50; margin-top: 0;">Temporary Password</h1>
        
        <p>Hello {{ $userName }},</p>
        
        <p>Your password has been reset by an administrator. Please use the following temporary password to log in:</p>
        
        <div style="background-color: #fff; border: 2px solid #3498db; border-radius: 4px; padding: 15px; margin: 20px 0; text-align: center;">
            <strong style="font-size: 18px; color: #2c3e50; letter-spacing: 2px;">{{ $temporaryPassword }}</strong>
        </div>
        
        <p><strong>Important:</strong></p>
        <ul>
            <li>This is a temporary password. Please change it immediately after logging in.</li>
            <li>Do not share this password with anyone.</li>
            <li>If you did not request this password reset, please contact support immediately.</li>
        </ul>
        
        <p style="margin-top: 30px; color: #7f8c8d; font-size: 14px;">
            This is an automated message. Please do not reply to this email.
        </p>
    </div>
</body>
</html>
