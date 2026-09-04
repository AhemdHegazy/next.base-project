<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>{{ $invoice->subject }}</title>
    <style>
        body { font-family: -apple-system, "Segoe UI", Arial, sans-serif; color: #1f2937; line-height: 1.55; }
        .wrap { max-width: 640px; margin: 0 auto; padding: 24px; }
        .body { white-space: pre-line; }
        .meta { color: #6b7280; font-size: 13px; border-top: 1px solid #e5e7eb; margin-top: 24px; padding-top: 16px; }
        .signoff { margin-top: 18px; }
    </style>
</head>
<body>
    <div class="wrap">
        <div class="body">{{ $body }}</div>

        <div class="meta">
            Invoice <strong>{{ $invoice->invoice_number }}</strong>
            attached as <code>INV-{{ $invoice->invoice_number }}.pdf</code>.
        </div>

        <div class="signoff">— {{ config('app.name') }}</div>
    </div>
</body>
</html>
