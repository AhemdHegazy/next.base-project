<?php

namespace App\Http\Controllers\Api\Student;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;

class StudentGradeController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        $grades = auth()->user()->grades()->with(['activity', 'teacher:id,name'])->get();

        return $this->successResponse($grades);
    }
}
