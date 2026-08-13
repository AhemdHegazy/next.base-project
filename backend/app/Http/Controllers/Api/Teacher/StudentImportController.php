<?php

namespace App\Http\Controllers\Api\Teacher;

use App\Domain\Users\Actions\AssignStudentToTeacher;
use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Teacher bulk student import — same Excel shape as admin's student template
 * (name / email / password), but every row is created under the teacher and
 * inherits their school / department / area.
 */
class StudentImportController extends Controller
{
    use ApiResponse;

    public function template(): StreamedResponse
    {
        $spreadsheet = new Spreadsheet();
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('البيانات');
        $sheet->setRightToLeft(true);

        $sheet->setCellValue('A1', 'الاسم');
        $sheet->setCellValue('B1', 'البريد الإلكتروني');
        $sheet->setCellValue('C1', 'كلمة المرور');

        $sheet->getStyle('A1:C1')->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => '1F2937']],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => 'F3F4F6']],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER],
        ]);

        $sheet->getColumnDimension('A')->setWidth(30);
        $sheet->getColumnDimension('B')->setWidth(35);
        $sheet->getColumnDimension('C')->setWidth(20);
        $sheet->freezePane('A2');

        $filename = 'نموذج-الطلاب.xlsx';

        return response()->streamDownload(function () use ($spreadsheet) {
            (new Xlsx($spreadsheet))->save('php://output');
        }, $filename, [
            'Content-Type'        => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Cache-Control'       => 'no-cache, must-revalidate',
            'Content-Disposition' => 'attachment; filename="' . rawurlencode($filename) . '"',
        ]);
    }

    public function import(Request $request, AssignStudentToTeacher $assign): JsonResponse
    {
        $request->validate([
            'file' => 'required|file|mimes:xlsx,xls',
        ]);

        /** @var User $teacher */
        $teacher = $request->user();

        if (! $teacher->school_id || ! $teacher->area_id) {
            return $this->errorResponse(
                'أكمل بيانات المدرسة والمنطقة في ملفك الشخصي قبل استيراد الطلاب.',
                'TEACHER_SCOPE_INCOMPLETE',
                null,
                422,
            );
        }

        $spreadsheet = IOFactory::load($request->file('file')->getPathname());
        $rows = $spreadsheet->getActiveSheet()->toArray(null, true, true, false);

        $imported = 0;
        $errors = [];
        $currentCount = $teacher->assignedStudents()->count();

        foreach ($rows as $index => $row) {
            if ($index === 0) {
                continue;
            }

            $name = trim((string) ($row[0] ?? ''));
            $email = trim((string) ($row[1] ?? ''));
            $password = trim((string) ($row[2] ?? '')) ?: 'Welcome@2025';
            $rowNum = $index + 1;

            if ($name === '' && $email === '') {
                continue;
            }

            if ($name === '' || $email === '') {
                $errors[] = ['row' => $rowNum, 'message' => 'الاسم والبريد الإلكتروني مطلوبان'];
                continue;
            }

            if (! filter_var($email, FILTER_VALIDATE_EMAIL)) {
                $errors[] = ['row' => $rowNum, 'message' => "البريد الإلكتروني '{$email}' غير صالح"];
                continue;
            }

            if (strlen($password) < 8) {
                $errors[] = ['row' => $rowNum, 'message' => 'يجب أن تكون كلمة المرور 8 أحرف على الأقل'];
                continue;
            }

            if (User::where('email', $email)->exists()) {
                $errors[] = ['row' => $rowNum, 'message' => "البريد الإلكتروني '{$email}' مستخدم مسبقاً"];
                continue;
            }

            if ($currentCount + $imported >= User::MAX_STUDENTS) {
                $errors[] = [
                    'row' => $rowNum,
                    'message' => 'وصلت إلى الحد الأقصى لعدد الطلاب ('.User::MAX_STUDENTS.'). توقف الاستيراد.',
                ];
                break;
            }

            try {
                DB::transaction(function () use ($teacher, $name, $email, $password, $assign) {
                    $student = User::create([
                        'name'          => $name,
                        'email'         => $email,
                        'password'      => $password,
                        'role'          => 'student',
                        'is_active'     => true,
                        'area_id'       => $teacher->area_id,
                        'department_id' => $teacher->department_id,
                        'school_id'     => $teacher->school_id,
                    ]);

                    $assign->execute($teacher, $student, $teacher);
                });
                $imported++;
            } catch (\Throwable $e) {
                $errors[] = ['row' => $rowNum, 'message' => $e->getMessage()];
            }
        }

        return $this->successResponse(['imported' => $imported, 'errors' => $errors]);
    }
}
