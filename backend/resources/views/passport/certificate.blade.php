<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
    <meta charset="UTF-8">
    <title>جواز المعرفة - {{ $record->student?->name ?? ($fields['student_name'] ?? '') }}</title>
    <style>
        @page { margin: 0; }
        body {
            margin: 0;
            padding: 0;
            font-family: 'amiri', 'tajawal', 'DejaVu Sans', sans-serif;
            direction: rtl;
            color: #1a1a1a;
        }

        /* A full-bleed A4-landscape image page. Explicit mm dimensions — never a
           percentage height, which mPDF can't resolve (that collapsed the cover). */
        .sheet {
            width: 297mm;
            height: 210mm;
            overflow: hidden;
            background-repeat: no-repeat;
            background-position: center center;
            background-size: cover;
        }

        /* One placed value on the inner data page — absolute vs the page (0 margins),
           positioned in mm from the field's stored percentage coordinates. */
        .inner-field {
            position: absolute;
            white-space: nowrap;
        }

        /* Fallback data page for legacy designs that have no inner image. */
        .inside {
            width: 297mm;
            height: 210mm;
            box-sizing: border-box;
            background: #fdfdfb;
            padding: 22mm 24mm;
            overflow: hidden;
        }
        .inside-header {
            text-align: center;
            border-bottom: 2px solid {{ $coverColor }};
            padding-bottom: 8mm;
            margin-bottom: 10mm;
        }
        .inside-header .ar { font-size: 22pt; font-weight: bold; color: {{ $coverColor }}; }
        .inside-header .en { font-size: 11pt; color: #666; margin-top: 2mm; letter-spacing: 1pt; }
        .inside-cert { font-size: 12pt; line-height: 1.9; text-align: justify; color: #333; margin-bottom: 10mm; }
        .fields-table { width: 100%; border-collapse: collapse; }
        .fields-table td { padding: 5mm 6mm; border-bottom: 1px solid #eaeaea; font-size: 12pt; vertical-align: top; }
        .fields-table td.label { width: 38%; font-weight: bold; color: {{ $coverColor }}; background: #faf7f0; }
        .footer-note { text-align: center; margin-top: 6mm; font-size: 9pt; color: #888; }
    </style>
</head>
<body>

@php
    // Resolved values for every dynamic field, shared by both render paths.
    $valueMap = [
        'student_name' => $fields['student_name'] ?? ($record->student?->name ?? ''),
        'domain'       => $record->category?->name_ar ?? ($fields['domain'] ?? ''),
        'school'       => $fields['school'] ?? '',
        'city'         => $fields['city'] ?? '',
        'role'         => $fields['role'] ?? 'مؤثر مهاري',
        'future_path'  => $fields['future_path'] ?? '',
    ];
    $hasInnerLayout = !empty($innerImage) && !empty($fieldPositions);
@endphp

{{-- ============== PAGE 1: COVER (full-bleed image, no overlay) ============== --}}
<div class="sheet" style="@if($coverImage) background-image: url('file://{{ $coverImage }}'); @else background-color: {{ $coverColor }}; @endif"></div>

@if($hasInnerLayout)
    {{-- ============== PAGE 2: INNER (image + placed fields) ============== --}}
    {{--
      Positions are percentages of the page, converted to mm so mPDF places them.
      The React overlay (PassportRender) uses the same percentages, so preview == PDF.
      `center` is treated as right-anchored at x (mPDF handles transforms poorly);
      right/left are fully supported.
    --}}
    @php $pageW = 297; $pageH = 210; @endphp
    <pagebreak />
    <div class="sheet" style="background-image: url('file://{{ $innerImage }}');"></div>
    @foreach($fieldPositions as $f)
        @php
            $key = $f['key'] ?? null;
            if (!$key || !array_key_exists($key, $valueMap)) { continue; }
            $leftMm = round((($f['x'] ?? 0) / 100) * $pageW, 2);
            $topMm  = round((($f['y'] ?? 0) / 100) * $pageH, 2);
            $sizePt = round((($f['font_pct'] ?? 3) / 100) * $pageH * 2.83465, 1); // mm→pt
            $align  = in_array($f['align'] ?? 'right', ['right', 'center', 'left'], true) ? $f['align'] : 'right';
            $font   = in_array($f['font'] ?? 'amiri', ['amiri', 'tajawal', 'cairo'], true) ? $f['font'] : 'amiri';
            $color  = $f['color'] ?? '#1a1a1a';
            $edge   = $align === 'left' ? "left:{$leftMm}mm" : 'right:' . round($pageW - $leftMm, 2) . 'mm';
        @endphp
        <div class="inner-field"
             style="top:{{ $topMm }}mm; {{ $edge }}; font-family:{{ $font }};
                    font-size:{{ $sizePt }}pt; color:{{ $color }}; text-align:{{ $align }};">
            {{ $valueMap[$key] }}
        </div>
    @endforeach
@else
    {{-- ============== PAGE 2 fallback: data table (legacy designs) ============== --}}
    <pagebreak />
    <div class="inside">
        <div class="inside-header">
            <div class="ar">جواز المعرفة المهاري</div>
            <div class="en">SKILLS KNOWLEDGE PASSPORT</div>
        </div>

        <div class="inside-cert">
            يوثّق هذا الجواز مشاركة حامله في برنامج «مهارات المستقبل» بنجاح،
            واستكماله لمتطلبات الرحلة المهارية المعتمدة في مجال
            <strong>{{ $valueMap['domain'] ?: 'مهارات متكاملة' }}</strong>،
            وحصوله على المؤشرات اللازمة للاستحقاق.
            <br><br>
            This passport certifies the holder's successful participation in the Future Skills Program,
            completion of the required journey milestones, and attainment of the eligibility indicators
            in the domain above.
        </div>

        <table class="fields-table">
            <tr><td class="label">اسم الطالب / Student Name</td><td>{{ $valueMap['student_name'] }}</td></tr>
            <tr><td class="label">المدرسة / School</td><td>{{ $valueMap['school'] }}</td></tr>
            <tr><td class="label">المدينة / City</td><td>{{ $valueMap['city'] }}</td></tr>
            <tr><td class="label">المجال / Domain</td><td>{{ $valueMap['domain'] }}</td></tr>
            <tr><td class="label">المسار المستقبلي / Future Path</td><td>{{ $valueMap['future_path'] }}</td></tr>
            <tr><td class="label">الدور / Role</td><td>{{ $valueMap['role'] }}</td></tr>
            <tr><td class="label">مجموع النقاط / Total Score</td><td>{{ $record->total_score ?? '—' }}</td></tr>
            <tr><td class="label">تاريخ الإصدار / Issued</td><td>{{ optional($record->issued_at)->format('Y-m-d') }}</td></tr>
            <tr><td class="label">الرقم التسلسلي / Serial</td><td style="font-family: monospace; letter-spacing: 1pt;">{{ $record->uuid }}</td></tr>
        </table>

        <div class="footer-note">
            {{ config('app.url') }} · passport/{{ $record->uuid }}
        </div>
    </div>
@endif

</body>
</html>
