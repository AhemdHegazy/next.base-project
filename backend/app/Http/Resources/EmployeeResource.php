<?php

namespace App\Http\Resources;

use App\Models\Employee;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use App\Services\AccessService;

/**
 * @mixin Employee
 */
class EmployeeResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        // Compensation is admin-only. Salary + hourly rate are sensitive HR
        // data, so we only serialize them for an admin requester; managers,
        // accountants, and engineers get a response with these keys omitted
        // entirely — including on their own `/employees/me` record. Fail
        // closed: a missing user hides them too.
        $actor = $request->user();
        $canSeeSalary = $actor
            ? app(AccessService::class)->canSeeCompensation($actor)
            : false;

        return [
            'id' => $this->id,
            'employee_code' => $this->employee_code,
            'full_name_en' => $this->full_name_en,
            'full_name_ar' => $this->full_name_ar,
            'display_name' => $this->display_name,
            'department' => $this->department,

            // Position is now a FK to the `positions` reference table.
            // Raw id for form state, nested summary for display — the
            // frontend Employee type carries both.
            'position_id' => $this->position_id,
            'position' => $this->whenLoaded('position', fn () => $this->position ? [
                'id' => $this->position->id,
                'name' => $this->position->name,
            ] : null),

            'employment_type' => $this->employment_type?->value,
            'employee_type_id' => $this->employee_type_id,
            'employee_type' => $this->whenLoaded('employeeType', fn () => $this->employeeType ? [
                'id' => $this->employeeType->id,
                'code' => $this->employeeType->code,
                'name' => $this->employeeType->name,
                'pay_scheme' => $this->employeeType->pay_scheme?->value,
            ] : null),
            'hire_date' => $this->hire_date?->toDateString(),
            'graduation_date' => $this->graduation_date?->toDateString(),

            // Money is exchanged as integer piasters; we also expose the EGP
            // float for read-only displays so the frontend doesn't have to
            // know the conversion factor. Per-employee hourly rate is stored
            // directly (Option B — HR edits it explicitly, it is not derived
            // from basic_salary) and feeds the Phase 5 payroll OT formula:
            //   overtime_amount = hourly_rate × overtime_hours × work_rules.overtime_multiplier
            // All four are gated to admins (see $canSeeSalary above).
            $this->mergeWhen($canSeeSalary, [
                'basic_salary_piasters' => (int) $this->basic_salary,
                'basic_salary_egp' => $this->basic_salary_egp,
                'hourly_rate_piasters' => (int) $this->hourly_rate_piasters,
                'hourly_rate_egp' => $this->hourly_rate_egp,
            ]),

            // Profile picture — null when no upload; the frontend
            // shows generated initials as a fallback. `avatar_path` is
            // the raw storage path (useful for delete operations),
            // `avatar_url` is the fully-resolved public URL.
            'avatar_path' => $this->avatar_path,
            'avatar_url' => $this->avatar_url,

            // National-ID card images (FEAT-001) — same path/url pair shape
            // as the avatar; null when not uploaded.
            'id_front_path' => $this->id_front_path,
            'id_front_url' => $this->id_front_url,
            'id_back_path' => $this->id_back_path,
            'id_back_url' => $this->id_back_url,

            'phone' => $this->phone,
            'address' => $this->address,
            'national_id' => $this->national_id,

            'status' => $this->status?->value,

            'manager_id' => $this->manager_id,
            'manager' => $this->whenLoaded('manager', fn () => [
                'id' => $this->manager?->id,
                'employee_code' => $this->manager?->employee_code,
                'display_name' => $this->manager?->display_name,
            ]),

            'user' => $this->whenLoaded('user', fn () => $this->user ? [
                'id' => $this->user->id,
                'email' => $this->user->email,
                'role' => $this->user->role,
            ] : null),

            'years_of_service' => $this->years_of_service,
            'years_of_experience' => $this->years_of_experience,
            'notes' => $this->notes,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
