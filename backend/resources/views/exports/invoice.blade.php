{{--
    Project invoice — rendered to PDF via mPDF.

    Layout matches the supplied Rigid Engineering Consultants template:
      - logo top-left
      - "INVOICE" centered title + subject subline
      - meta block (client, project, date, number)
      - items table with shaded header
      - right-aligned totals block (Subtotal / VAT / Total Due)
      - bank details
      - signature block
      - dark navy footer with contact info — rendered via mPDF's
        <htmlpagefooter> mechanism so it repeats correctly without
        needing position:fixed (which made mPDF balloon to 500+ pages).

    Inputs:
      $invoice            — App\Models\Invoice with snapshots + totals
      $currency           — App\Models\Currency
      $client, $project   — basic models
      $bankAccount        — App\Models\BankAccount|null (eager-loaded with currency)
      $items              — collection of InvoiceItem rows
      $logoAbsolutePath   — string|null absolute filesystem path; mPDF prefers paths over URLs
--}}
@php
    /** @var \App\Models\Invoice $invoice */
    /** @var \App\Models\Currency $currency */
    $factor = (int) (10 ** $currency->decimals);
    $fmt = function (int $minor) use ($currency, $factor): string {
        $major = $minor / $factor;
        return number_format($major, $currency->decimals, '.', ',');
    };
    $code = $currency->code;
@endphp
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Invoice {{ $invoice->invoice_number }}</title>
    <style>
        /* Page size + margins are set via the mPDF constructor in
           InvoicePdfService — keep them out of the stylesheet so the
           two don't fight (mPDF re-runs layout if @page disagrees with
           its constructor args, which made the page count blow up). */
        * { box-sizing: border-box; }
        body {
            font-family: 'cambria', 'DejaVu Sans', serif;
            font-size: 10.5px;
            color: #1f2937;
            margin: 0;
        }
        .logo-row { margin-bottom: 6px; }
        .logo-row img { max-height: 70px; }
        .doc-title {
            font-size: 26px;
            font-weight: 700;
            color: #1e3a5f;
            text-align: center;
            margin: 12px 0 4px 0;
            letter-spacing: 1px;
        }
        .subject-line {
            text-align: center;
            font-size: 11px;
            margin-bottom: 22px;
        }
        .meta {
            margin-bottom: 16px;
            line-height: 1.5;
        }
        .meta b { font-weight: 700; }

        table.items {
            width: 100%;
            border-collapse: collapse;
            margin-top: 8px;
        }
        table.items th, table.items td {
            border: 1px solid #b8c2cf;
            padding: 6px 8px;
            vertical-align: middle;
        }
        table.items thead th {
            background-color: #cfd8e3;
            color: #1e3a5f;
            font-weight: 700;
            text-align: center;
            font-size: 11px;
        }
        table.items td.num,
        table.items th.num {
            text-align: right;
        }
        table.items td.idx,
        table.items th.idx {
            text-align: center;
            width: 28px;
        }
        table.items td.pct,
        table.items th.pct {
            text-align: center;
            width: 70px;
        }

        .totals {
            margin-top: 6px;
            text-align: right;
            line-height: 1.55;
        }
        .totals .label { display: inline-block; min-width: 110px; font-weight: 700; }
        .totals .total-due { font-weight: 700; }

        .bank-title {
            color: #1e3a5f;
            font-size: 13px;
            font-weight: 700;
            margin: 22px 0 4px 0;
        }
        .bank-details { line-height: 1.5; }

        .signature {
            margin-top: 30px;
            line-height: 1.45;
        }
        .stamp {
            margin-top: 8px;
        }
        .stamp img {
            max-height: 30mm;
            max-width: 50mm;
            opacity: 0.9;
        }

        .nl { white-space: pre-line; }

        /* Footer band — rendered inside <htmlpagefooter>. mPDF lays the
           footer in the bottom margin reserved by @page; the band fills
           that strip with a dark navy background. */
        table.footer-band {
            width: 100%;
            border-collapse: collapse;
            background-color: #34465c;
            color: #f1f5f9;
            font-size: 9.5px;
            line-height: 1.4;
        }
        table.footer-band td {
            padding: 4mm 6mm;
            vertical-align: middle;
        }
        table.footer-band td.col-info { width: 80%; }
        table.footer-band td.col-mark { width: 20%; text-align: right; }
        .mark {
            display: inline-block;
            width: 12mm;
            height: 12mm;
            background-color: #ffffff;
            color: #1e3a5f;
            text-align: center;
            line-height: 12mm;
            font-weight: 700;
            font-size: 14px;
        }
    </style>
</head>
<body>
    {{-- Footer is set via $mpdf->SetHTMLFooter() in InvoicePdfService;
         keeping it out of the body keeps mPDF's pagination stable. --}}
    <div class="logo-row">
        @if ($logoAbsolutePath)
            <img src="{{ $logoAbsolutePath }}" alt="Logo">
        @endif
    </div>

    <div class="doc-title">INVOICE</div>
    <div class="subject-line">
        <b>Subject:</b> {{ $invoice->subject }}
    </div>

    <div class="meta">
        <div><b>Invoice To:</b> {{ $client->name ?? '—' }}</div>
        <div><b>Project:</b> {{ $project->name ?? '—' }}</div>
        <div>
            <b>Invoice Date:</b> {{ $invoice->invoice_date?->format('d/m/Y') }}
            &nbsp;&nbsp;&nbsp;
            <b>Invoice No.:</b> {{ $invoice->invoice_number }}
        </div>
    </div>

    <table class="items">
        <thead>
            <tr>
                <th class="idx">#</th>
                <th>Description</th>
                <th class="num">Lump Sum Fee ({{ $code }})</th>
                <th class="pct">Billing %</th>
                <th class="num">Amount ({{ $code }})</th>
            </tr>
        </thead>
        <tbody>
            @forelse ($items as $item)
                <tr>
                    <td class="idx">{{ $item->position }}</td>
                    <td>{{ $item->description }}</td>
                    <td class="num">{{ $fmt($item->lump_sum_minor_units) }}</td>
                    <td class="pct">{{ rtrim(rtrim(number_format((float) $item->billing_percent, 2), '0'), '.') }}%</td>
                    <td class="num">{{ $fmt($item->amount_minor_units) }}</td>
                </tr>
            @empty
                <tr><td colspan="5" style="text-align:center; color:#9ca3af;">No items.</td></tr>
            @endforelse
        </tbody>
    </table>

    <div class="totals">
        <div><span class="label">Subtotal:</span> {{ $code }} {{ $fmt($invoice->subtotal_minor_units) }}</div>
        @if (! $invoice->taxable)
            <div><span class="label">Tax:</span> Not Taxable</div>
        @elseif ($invoice->vat_applicable)
            <div>
                <span class="label">VAT
                    {{ rtrim(rtrim(number_format((float) $invoice->vat_percent, 2), '0'), '.') }}%:</span>
                {{ $code }} {{ $fmt($invoice->vat_minor_units) }}
            </div>
        @else
            <div><span class="label">VAT:</span> Not Applicable (taxable, no VAT)</div>
        @endif
        <div class="total-due">
            <span class="label">Total Due:</span> {{ $code }} {{ $fmt($invoice->total_minor_units) }}
        </div>
    </div>

    @if ($bankAccount)
        <div class="bank-title">Bank Details</div>
        <div class="bank-details">
            <div>Account Name: {{ $bankAccount->account_name }}</div>
            <div>Bank Name: {{ $bankAccount->bank_name }}</div>
            @if ($bankAccount->branch)
                <div>Branch: {{ $bankAccount->branch }}</div>
            @endif
            <div>Account No.: {{ $bankAccount->account_number }}</div>
            @if ($bankAccount->iban)
                <div>IBAN: {{ $bankAccount->iban }}</div>
            @endif
            @if ($bankAccount->swift_bic)
                <div>SWIFT/BIC: {{ $bankAccount->swift_bic }}</div>
            @endif
            <div>Currency: {{ optional($bankAccount->currency)->code ?? $code }}</div>
        </div>
    @endif

    @if ($invoice->signature_html_snapshot)
        <div class="signature">{!! nl2br(e($invoice->signature_html_snapshot), false) !!}</div>
    @endif
    @if ($stampAbsolutePath)
        <div class="stamp"><img src="{{ $stampAbsolutePath }}" alt=""></div>
    @endif
</body>
</html>
