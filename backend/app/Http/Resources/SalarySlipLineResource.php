<?php

namespace App\Http\Resources;

use App\Models\SalarySlipLine;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin SalarySlipLine
 */
class SalarySlipLineResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'salary_slip_id' => $this->salary_slip_id,
            'project_id' => $this->project_id,
            'project_name' => $this->project_name,
            'project_code' => $this->project_code,
            'client_name' => $this->client_name,
            'regular_hours' => (float) $this->regular_hours,
            'overtime_hours' => (float) $this->overtime_hours,
            'regular_pay_piasters' => (int) $this->regular_pay_piasters,
            'overtime_pay_piasters' => (int) $this->overtime_pay_piasters,
            'total_pay_piasters' => (int) $this->total_pay_piasters,
        ];
    }
}
