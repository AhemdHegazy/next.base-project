<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
    <meta charset="UTF-8">
    <title>جواز المعرفة - {{ $record->student?->name ?? ($fields['student_name'] ?? '') }}</title>
    <style>
        @page { margin: 0; size: A4 landscape; }
        body {
            margin: 0;
            padding: 0;
            font-family: 'tajawal', 'DejaVu Sans', sans-serif;
            direction: rtl;
            color: #1a1a1a;
        }
        .page {
            width: 297mm;
            height: 210mm;
            position: relative;
            page-break-after: always;
            overflow: hidden;
        }
        .page:last-child { page-break-after: auto; }

        /* Cover */
        .cover {
            width: 100%;
            height: 100%;
            @if($coverImage)
                background-image: linear-gradient(rgba(0,0,0,.35), rgba(0,0,0,.35)), url('file://{{ $coverImage }}');
            @else
                background-color: {{ $coverColor }};
            @endif
            background-size: cover;
            background-position: center;
            color: #ffffff;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            padding: 28mm 24mm;
            box-sizing: border-box;
        }
        .cover-header { text-align: center; }
        .cover-header .country {
            font-size: 14pt;
            opacity: .9;
            margin-bottom: 6mm;
        }
        .cover-header .program {
            font-size: 12pt;
            opacity: .85;
        }
        .cover-title {
            text-align: center;
            font-size: 36pt;
            font-weight: bold;
            margin: 8mm 0 4mm;
            line-height: 1.2;
        }
        .cover-subtitle {
            text-align: center;
            font-size: 16pt;
            opacity: .92;
        }
        .cover-domain {
            text-align: center;
        }
        .cover-domain .label {
            font-size: 12pt;
            opacity: .8;
            margin-bottom: 4mm;
        }
        .cover-domain .value {
            font-size: 32pt;
            font-weight: bold;
            padding: 4mm 8mm;
            border: 2px solid rgba(255,255,255,.5);
            border-radius: 4mm;
            display: inline-block;
        }
        .cover-footer {
            text-align: center;
            font-size: 11pt;
            opacity: .85;
            letter-spacing: 1pt;
        }

        /* Inside */
        .inside {
            width: 100%;
            height: 100%;
            background: #fdfdfb;
            padding: 22mm 24mm;
            box-sizing: border-box;
            display: flex;
            flex-direction: column;
        }
        .inside-header {
            text-align: center;
            border-bottom: 2px solid {{ $coverColor }};
            padding-bottom: 8mm;
            margin-bottom: 10mm;
        }
        .inside-header .ar {
            font-size: 22pt;
            font-weight: bold;
            color: {{ $coverColor }};
        }
        .inside-header .en {
            font-size: 11pt;
            color: #666;
            margin-top: 2mm;
            letter-spacing: 1pt;
        }
        .inside-cert {
            font-size: 12pt;
            line-height: 1.9;
            text-align: justify;
            color: #333;
            margin-bottom: 10mm;
        }
        .fields-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: auto;
        }
        .fields-table td {
            padding: 5mm 6mm;
            border-bottom: 1px solid #eaeaea;
            font-size: 12pt;
            vertical-align: top;
        }
        .fields-table td.label {
            width: 38%;
            font-weight: bold;
            color: {{ $coverColor }};
            background: #faf7f0;
        }
        .badge-wrap {
            position: absolute;
            top: 18mm;
            left: 18mm;
            width: 38mm;
            height: 38mm;
        }
        .badge-wrap img {
            width: 100%;
            height: 100%;
            object-fit: contain;
        }
        .badge-placeholder {
            width: 100%;
            height: 100%;
            border: 2px dashed {{ $coverColor }};
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 10pt;
            color: {{ $coverColor }};
            text-align: center;
        }
        .footer-note {
            text-align: center;
            margin-top: 6mm;
            font-size: 9pt;
            color: #888;
        }
    </style>
</head>
<body>

{{-- ============== COVER ============== --}}
<div class="page">
    <div class="cover">
        <div class="cover-header">
            <div class="country">المملكة العربية السعودية</div>
            <div class="program">برنامج مهارات المستقبل — Future Skills Program</div>
        </div>

        <div>
            <div class="cover-title">جواز المعرفة المهاري</div>
            <div class="cover-subtitle">Skills Knowledge Passport</div>
        </div>

        <div class="cover-domain">
            <div class="label">المجال</div>
            <div class="value">
                {{ $record->category?->name_ar ?? ($fields['domain'] ?? 'مهارات متكاملة') }}
            </div>
        </div>

        <div class="cover-footer">
            {{ config('app.name', 'منصة مهارات المستقبل') }}
        </div>
    </div>
</div>

{{-- ============== INSIDE ============== --}}
<div class="page">
    <div class="inside">
        <div class="inside-header">
            <div class="ar">جواز المعرفة المهاري</div>
            <div class="en">SKILLS KNOWLEDGE PASSPORT</div>
        </div>

        <div class="inside-cert">
            يوثّق هذا الجواز مشاركة حامله في برنامج «مهارات المستقبل» بنجاح،
            واستكماله لمتطلبات الرحلة المهارية المعتمدة في مجال
            <strong>{{ $record->category?->name_ar ?? ($fields['domain'] ?? 'مهارات متكاملة') }}</strong>،
            وحصوله على المؤشرات اللازمة للاستحقاق.
            <br><br>
            This passport certifies the holder's successful participation in the Future Skills Program,
            completion of the required journey milestones, and attainment of the eligibility indicators
            in the domain above.
        </div>

        <table class="fields-table">
            <tr>
                <td class="label">اسم الطالب / Student Name</td>
                <td>{{ $fields['student_name'] ?? $record->student?->name }}</td>
            </tr>
            <tr>
                <td class="label">المدرسة / School</td>
                <td>{{ $fields['school'] ?? '' }}</td>
            </tr>
            <tr>
                <td class="label">المدينة / City</td>
                <td>{{ $fields['city'] ?? '' }}</td>
            </tr>
            <tr>
                <td class="label">المجال / Domain</td>
                <td>{{ $record->category?->name_ar ?? ($fields['domain'] ?? '') }}</td>
            </tr>
            <tr>
                <td class="label">المسار المستقبلي / Future Path</td>
                <td>{{ $fields['future_path'] ?? '' }}</td>
            </tr>
            <tr>
                <td class="label">الدور / Role</td>
                <td>{{ $fields['role'] ?? 'مؤثر مهاري' }}</td>
            </tr>
            <tr>
                <td class="label">مجموع النقاط / Total Score</td>
                <td>{{ $record->total_score ?? '—' }}</td>
            </tr>
            <tr>
                <td class="label">تاريخ الإصدار / Issued</td>
                <td>{{ optional($record->issued_at)->format('Y-m-d') }}</td>
            </tr>
            <tr>
                <td class="label">الرقم التسلسلي / Serial</td>
                <td style="font-family: monospace; letter-spacing: 1pt;">{{ $record->uuid }}</td>
            </tr>
        </table>

        @if($badgeImage)
            <div class="badge-wrap">
                <img src="{{ $badgeImage }}" alt="badge">
            </div>
        @else
            <div class="badge-wrap">
                <div class="badge-placeholder">بادج<br>المؤثر<br>المهاري</div>
            </div>
        @endif

        <div class="footer-note">
            {{ config('app.url') }} · passport/{{ $record->uuid }}
        </div>
    </div>
</div>

</body>
</html>