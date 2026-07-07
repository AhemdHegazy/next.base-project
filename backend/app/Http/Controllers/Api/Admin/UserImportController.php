<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Users\Actions\CreateUser;
use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Department;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use PhpOffice\PhpSpreadsheet\Cell\DataValidation;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\StreamedResponse;

class UserImportController extends Controller
{
    use ApiResponse;

    public function template(Request $request): StreamedResponse
    {
        $request->validate(['role' => 'required|in:manager,teacher,student']);
        $role = $request->role;

        $spreadsheet = new Spreadsheet();
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('البيانات');
        $sheet->setRightToLeft(true);

        // Headers
        $sheet->setCellValue('A1', 'الاسم');
        $sheet->setCellValue('B1', 'البريد الإلكتروني');
        $sheet->setCellValue('C1', 'كلمة المرور');

        $lastCol = 'C';

        if ($role === 'manager') {
            $sheet->setCellValue('D1', 'الإدارة التعليمية');
            $lastCol = 'D';

            // Populate departments lookup sheet
            $departments = Department::orderBy('name_ar')->get(['name_ar']);
            $deptSheet   = $spreadsheet->createSheet();
            $deptSheet->setTitle('الإدارات');
            $deptSheet->setRightToLeft(true);
            $deptSheet->setCellValue('A1', 'الإدارة التعليمية');
            foreach ($departments as $i => $dept) {
                $deptSheet->setCellValue('A' . ($i + 2), $dept->name_ar);
            }
            $deptCount = $departments->count() + 1; // +1 for header row

            // Data validation dropdown on D2:D2001
            $validation = $sheet->getCell('D2')->getDataValidation();
            $validation->setType(DataValidation::TYPE_LIST);
            $validation->setErrorStyle(DataValidation::STYLE_INFORMATION);
            $validation->setAllowBlank(true);
            $validation->setShowDropDown(false);
            $validation->setShowInputMessage(true);
            $validation->setPromptTitle('اختر الإدارة');
            $validation->setPrompt('اختر الإدارة التعليمية من القائمة');
            $validation->setShowErrorMessage(true);
            $validation->setFormula1("'\u{627}\u{644}\u{625}\u{62F}\u{627}\u{631}\u{627}\u{62A}'!\$A\$2:\$A\${$deptCount}");
            $validation->setSqref('D2:D2001');

            $spreadsheet->setActiveSheetIndex(0);
        }

        // Style header row
        $headerRange = "A1:{$lastCol}1";
        $sheet->getStyle($headerRange)->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => '1F2937']],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => 'F3F4F6']],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER],
        ]);

        // Column widths
        $sheet->getColumnDimension('A')->setWidth(30);
        $sheet->getColumnDimension('B')->setWidth(35);
        $sheet->getColumnDimension('C')->setWidth(20);
        if ($role === 'manager') {
            $sheet->getColumnDimension('D')->setWidth(42);
        }

        // Freeze header row
        $sheet->freezePane('A2');

        $roleNames = ['manager' => 'المنسقون', 'teacher' => 'الميسرون', 'student' => 'الطلاب'];
        $filename  = 'نموذج-' . ($roleNames[$role] ?? $role) . '.xlsx';

        return response()->streamDownload(function () use ($spreadsheet) {
            $writer = new Xlsx($spreadsheet);
            $writer->save('php://output');
        }, $filename, [
            'Content-Type'        => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Cache-Control'       => 'no-cache, must-revalidate',
            'Content-Disposition' => 'attachment; filename="' . rawurlencode($filename) . '"',
        ]);
    }

    public function import(Request $request): JsonResponse
    {
        $request->validate([
            'file'          => 'required|file|mimes:xlsx,xls',
            'role'          => 'required|in:manager,teacher,student',
            'department_id' => 'nullable|exists:departments,id',
            'school_id'     => 'nullable|exists:schools,id',
        ]);

        $role         = $request->role;
        $departmentId = $request->department_id ? (int) $request->department_id : null;
        $schoolId     = $request->school_id     ? (int) $request->school_id     : null;

        // Resolve area_id for teacher/student from the selected department
        $area_id = null;
        if ($departmentId && $role !== 'manager') {
            $dept    = Department::find($departmentId);
            $area_id = $dept?->area_id;
        }

        $spreadsheet = \PhpOffice\PhpSpreadsheet\IOFactory::load($request->file('file')->getPathname());
        $rows        = $spreadsheet->getActiveSheet()->toArray(null, true, true, false);

        $imported = 0;
        $errors   = [];

        foreach ($rows as $index => $row) {
            // Skip header row
            if ($index === 0) continue;

            $name       = trim((string) ($row[0] ?? ''));
            $email      = trim((string) ($row[1] ?? ''));
            $password   = trim((string) ($row[2] ?? '')) ?: 'Welcome@2025';
            $deptNameAr = trim((string) ($row[3] ?? '')); // managers only

            $rowNum = $index + 1;

            // Skip blank rows
            if ($name === '' && $email === '') continue;

            if ($name === '' || $email === '') {
                $errors[] = ['row' => $rowNum, 'message' => 'الاسم والبريد الإلكتروني مطلوبان'];
                continue;
            }

            if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
                $errors[] = ['row' => $rowNum, 'message' => "البريد الإلكتروني '{$email}' غير صالح"];
                continue;
            }

            if (User::where('email', $email)->exists()) {
                $errors[] = ['row' => $rowNum, 'message' => "البريد الإلكتروني '{$email}' مستخدم مسبقاً"];
                continue;
            }

            try {
                $payload = [
                    'name'     => $name,
                    'email'    => $email,
                    'password' => $password,
                    'role'     => $role,
                ];

                if ($role === 'manager') {
                    if ($deptNameAr === '') {
                        $errors[] = ['row' => $rowNum, 'message' => 'يجب تحديد الإدارة التعليمية'];
                        continue;
                    }
                    $dept = Department::where('name_ar', $deptNameAr)->first();
                    if (!$dept) {
                        $errors[] = ['row' => $rowNum, 'message' => "الإدارة التعليمية '{$deptNameAr}' غير موجودة"];
                        continue;
                    }
                    $payload['department_id'] = $dept->id;
                    $payload['area_id']       = $dept->area_id;
                } else {
                    if ($departmentId) $payload['department_id'] = $departmentId;
                    if ($schoolId)     $payload['school_id']     = $schoolId;
                    if ($area_id)      $payload['area_id']       = $area_id;
                }

                (new CreateUser)->execute($payload);
                $imported++;
            } catch (\Exception $e) {
                $errors[] = ['row' => $rowNum, 'message' => $e->getMessage()];
            }
        }

        return $this->successResponse(['imported' => $imported, 'errors' => $errors]);
    }
}
