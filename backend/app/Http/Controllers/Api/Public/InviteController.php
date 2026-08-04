<?php

namespace App\Http\Controllers\Api\Public;

use App\Exceptions\InviteUnavailable;
use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\User;
use Illuminate\Http\JsonResponse;

/**
 * Resolves a teacher's invite code for the public /join/{code} screen.
 *
 * Deliberately returns only display strings — a name and the geography the student
 * will inherit. Nothing here is authenticated, so no ids and no contact details.
 */
class InviteController extends Controller
{
    use ApiResponse;

    public function show(string $code): JsonResponse
    {
        $teacher = User::with(['area', 'department', 'school'])
            ->where('role', 'teacher')
            ->where('invite_code', $code)
            ->first();

        // InviteUnavailable renders itself, so the three refusals need no try/catch and
        // stay worded identically to the registration endpoint's.
        if (! $teacher) {
            throw InviteUnavailable::notFound();
        }

        if (! $teacher->is_active) {
            throw InviteUnavailable::inactive();
        }

        $count = $teacher->assignedStudents()->count();

        if ($count >= User::MAX_STUDENTS) {
            throw InviteUnavailable::full();
        }

        return $this->successResponse([
            'teacher'    => ['name' => $teacher->name],
            'area'       => $teacher->area?->name_ar,
            'department' => $teacher->department?->name_ar,
            'school'     => $teacher->school?->name_ar,
            'seats_left' => User::MAX_STUDENTS - $count,
        ]);
    }
}
