<?php

namespace App\Http\Resources;

use App\Models\Employee;
use App\Models\Project;
use App\Models\ProjectAttachment;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

/**
 * @mixin Project
 *
 * The frontend consumes both the raw FK ids (for form state) and
 * nested summary objects (for display). The controller eager-loads
 * `client`, `service`, and `projectKind` so every response already
 * has the joined data — no N+1.
 */
class ProjectResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $primaryService = $this->relationLoaded('services') && $this->services->isNotEmpty()
            ? $this->services->first()
            : ($this->relationLoaded('service') ? $this->service : null);

        return [
            'id' => $this->id,
            'code' => $this->code,
            'year' => $this->year,
            // Null on projects created before versioning shipped; the
            // admin sets it on the next edit.
            'version' => $this->version,
            'name' => $this->name,

            'client_id' => $this->client_id,
            // Deprecated compatibility field: new code should read
            // `services`; this mirrors the first selected service.
            'service_id' => $primaryService ? $primaryService->id : $this->service_id,
            'project_kind_id' => $this->project_kind_id,

            'client' => $this->whenLoaded('client', fn () => $this->client ? [
                'id' => $this->client->id,
                'name_en' => $this->client->name_en,
                'name_ar' => $this->client->name_ar,
            ] : null),

            'service' => $primaryService ? [
                'id' => $primaryService->id,
                'name_en' => $primaryService->name_en,
                'name_ar' => $primaryService->name_ar,
            ] : null,

            'services' => $this->whenLoaded('services', fn () => $this->services->map(fn ($service) => [
                'id' => $service->id,
                'name_en' => $service->name_en,
                'name_ar' => $service->name_ar,
            ])->values()->all()),

            'project_kind' => $this->whenLoaded('projectKind', fn () => $this->projectKind ? [
                'id' => $this->projectKind->id,
                'code' => $this->projectKind->code,
                'name' => $this->projectKind->name,
            ] : null),

            'country_id' => $this->country_id,
            'country' => $this->whenLoaded('country', fn () => $this->country ? [
                'id' => $this->country->id,
                'name_en' => $this->country->name_en,
                'name_ar' => $this->country->name_ar,
                'code' => $this->country->code,
            ] : null),

            'project_manager_id' => $this->project_manager_id,
            'project_manager' => $this->whenLoaded('projectManager', fn () => $this->projectManager ? [
                'id' => $this->projectManager->id,
                'employee_code' => $this->projectManager->employee_code,
                'display_name' => $this->projectManager->display_name,
            ] : null),
            'managers' => $this->whenLoaded('managers', fn () => $this->managers->map(fn (Employee $manager) => [
                'id' => $manager->id,
                'employee_code' => $manager->employee_code,
                'display_name' => $manager->display_name,
                'user_id' => $manager->user_id,
                'can_add_files' => (bool) ($manager->pivot->can_add_files ?? true),
            ])->values()->all()),

            // Accountants — finance role assigned to this project. The
            // pivot is the source of truth; `accountant_id` / `accountant`
            // remain as a legacy mirror of the first id so older clients
            // keep working. Defaulted to the oldest accountant user at
            // create time when omitted.
            'accountant_id' => $this->accountant_id,
            'accountant' => $this->whenLoaded('accountant', fn () => $this->accountant ? [
                'id' => $this->accountant->id,
                'name' => $this->accountant->name,
                'email' => $this->accountant->email,
            ] : null),
            'accountants' => $this->whenLoaded('accountants', fn () => $this->accountants->map(fn (User $accountant) => [
                'id' => $accountant->id,
                'name' => $accountant->name,
                'email' => $accountant->email,
                'can_add_files' => (bool) ($accountant->pivot->can_add_files ?? true),
            ])->values()->all()),

            'assigned_employees' => $this->whenLoaded('employees', fn () => $this->employees->map(fn (Employee $e) => [
                'id' => $e->id,
                'employee_code' => $e->employee_code,
                'display_name' => $e->display_name,
                'pivot_role' => $e->pivot->role ?? null,
            ])->all()),

            'description' => $this->description,

            // Profitability planning fields. Money is integer piasters
            // (matches the codebase-wide convention); hours are decimal
            // strings as cast by the model. Engineers may see these on
            // projects they're assigned to so the frontend can render
            // estimates next to the hours card; the cost rollup itself
            // is gated separately on the metrics endpoint.
            'estimated_hours_admin' => $this->estimated_hours_admin,
            'estimated_hours_manager' => $this->estimated_hours_manager,
            'contract_price_piasters' => $this->contract_price_piasters,
            'margin_price_piasters' => $this->margin_price_piasters,

            // Hours-budget breach fields. `estimated_hours` is the
            // resolved threshold (admin estimate, falling back to the
            // manager estimate) — null when the project has no budget.
            // The actual/over fields come from a separate ALL-non-rejected
            // rollup (NOT the approved-only metrics endpoint) and are
            // populated by ProjectHoursBudgetService::hydrate() on the
            // list / show / my-projects paths. They let the frontend tint
            // over-budget rows red without a second request. When the
            // project wasn't hydrated (e.g. a fresh store/update response)
            // they default to a safe "not over" state.
            'estimated_hours' => $this->resolvedEstimate(),
            'actual_hours_all' => $this->resource->getAttribute('budget_actual_hours') !== null
                ? (float) $this->resource->getAttribute('budget_actual_hours')
                : null,
            'is_over_estimate' => (bool) ($this->resource->getAttribute('budget_is_over') ?? false),
            'over_by' => (float) ($this->resource->getAttribute('budget_over_by') ?? 0.0),

            'next_payment_date' => $this->next_payment_date?->toDateString(),
            'next_payment_value_piasters' => $this->next_payment_value_piasters,

            'address' => $this->address,
            'contact_person_name' => $this->contact_person_name,
            'contact_person_email' => $this->contact_person_email,
            'contact_person_phone' => $this->contact_person_phone,

            // Keep the raw relative path for back-office debugging and
            // expose a resolved public URL the frontend can drop into
            // an <img src>. Returns null when no image is attached.
            'image_path' => $this->image_path,
            'image_url' => $this->image_path
                ? Storage::disk('public')->url($this->image_path)
                : null,

            // Admin-managed lifecycle status (replaces the old enum). The
            // FK id drives form state; the nested object drives display.
            // `projectStatus` is eager-loaded by the controller, so it's
            // present on list + show responses.
            'project_status_id' => $this->project_status_id,
            'project_status' => $this->whenLoaded('projectStatus', fn () => $this->projectStatus ? [
                'id' => $this->projectStatus->id,
                'name' => $this->projectStatus->name,
                'color' => $this->projectStatus->color,
                'is_terminal' => $this->projectStatus->is_terminal,
            ] : null),

            // Backward-compatible coarse label derived from `is_terminal`.
            // Kept so any straggling consumer that still reads a flat
            // active/archived string keeps working; new code should read
            // `project_status` instead.
            'status' => $this->whenLoaded(
                'projectStatus',
                fn () => $this->projectStatus?->is_terminal ? 'archived' : 'active',
            ),

            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),

            // Whether the authenticated user may upload files on this project.
            'can_add_files' => $request->user()?->can('create', [ProjectAttachment::class, $this->resource]) ?? false,
        ];
    }

    /**
     * The resolved budget estimate: admin estimate, falling back to the
     * manager estimate. Null when the project carries neither — such a
     * project has no budget and is never flagged as over.
     */
    private function resolvedEstimate(): ?float
    {
        if ($this->estimated_hours_admin !== null) {
            return (float) $this->estimated_hours_admin;
        }

        if ($this->estimated_hours_manager !== null) {
            return (float) $this->estimated_hours_manager;
        }

        return null;
    }
}
