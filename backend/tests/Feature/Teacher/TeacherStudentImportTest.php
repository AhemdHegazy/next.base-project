<?php

use App\Models\Area;
use App\Models\Department;
use App\Models\School;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->area = Area::factory()->create();
    $this->department = Department::factory()->create(['area_id' => $this->area->id]);
    $this->school = School::factory()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->department->id,
    ]);

    $this->teacher = User::factory()->teacher()->create([
        'area_id'       => $this->area->id,
        'department_id' => $this->department->id,
        'school_id'     => $this->school->id,
    ]);
});

function teacherStudentExcel(array $rows): UploadedFile
{
    $spreadsheet = new Spreadsheet();
    $sheet = $spreadsheet->getActiveSheet();
    $sheet->fromArray(array_merge([['الاسم', 'البريد الإلكتروني', 'كلمة المرور']], $rows));

    $path = tempnam(sys_get_temp_dir(), 'students').'.xlsx';
    (new Xlsx($spreadsheet))->save($path);

    return new UploadedFile($path, 'students.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null, true);
}

test('teacher can download the student import template', function () {
    $this->actingAs($this->teacher, 'sanctum')
        ->get('/api/v1/teacher/students/import/template')
        ->assertOk()
        ->assertHeader('content-type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
});

test('teacher can bulk import students from excel', function () {
    $file = teacherStudentExcel([
        ['طالب واحد', 'one@example.com', 'password123'],
        ['طالب اثنان', 'two@example.com', ''], // default Welcome@2025
    ]);

    $this->actingAs($this->teacher, 'sanctum')
        ->post('/api/v1/teacher/students/import', ['file' => $file], ['Accept' => 'application/json'])
        ->assertOk()
        ->assertJsonPath('data.imported', 2)
        ->assertJsonPath('data.errors', []);

    $one = User::where('email', 'one@example.com')->first();
    $two = User::where('email', 'two@example.com')->first();

    expect($one)->not->toBeNull()
        ->and($one->role)->toBe('student')
        ->and($one->school_id)->toBe($this->school->id)
        ->and(Hash::check('password123', $one->password))->toBeTrue()
        ->and($two)->not->toBeNull()
        ->and(Hash::check('Welcome@2025', $two->password))->toBeTrue();

    expect(
        DB::table('teacher_student')->where('teacher_id', $this->teacher->id)->count()
    )->toBe(2);
});

test('teacher import reports duplicate emails and continues', function () {
    User::factory()->student()->create(['email' => 'taken@example.com']);

    $file = teacherStudentExcel([
        ['موجود', 'taken@example.com', 'password123'],
        ['جديد', 'fresh@example.com', 'password123'],
    ]);

    $this->actingAs($this->teacher, 'sanctum')
        ->post('/api/v1/teacher/students/import', ['file' => $file], ['Accept' => 'application/json'])
        ->assertOk()
        ->assertJsonPath('data.imported', 1)
        ->assertJsonPath('data.errors.0.row', 2);
});

test('teacher without school cannot import students', function () {
    $this->teacher->update(['school_id' => null]);

    $file = teacherStudentExcel([
        ['طالب', 'orphan@example.com', 'password123'],
    ]);

    $this->actingAs($this->teacher, 'sanctum')
        ->post('/api/v1/teacher/students/import', ['file' => $file], ['Accept' => 'application/json'])
        ->assertStatus(422);
});
