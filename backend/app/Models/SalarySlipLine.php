<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

/**
 * @property string      $id
 * @property string      $salary_slip_id
 * @property string|null $project_id
 * @property string|null $project_name
 * @property string|null $project_code
 * @property string|null $client_name
 * @property float       $regular_hours
 * @property float       $overtime_hours
 * @property int         $regular_pay_piasters
 * @property int         $overtime_pay_piasters
 * @property int         $total_pay_piasters
 */
class SalarySlipLine extends Model
{
    use HasFactory;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'salary_slip_id',
        'project_id',
        'project_name',
        'project_code',
        'client_name',
        'regular_hours',
        'overtime_hours',
        'regular_pay_piasters',
        'overtime_pay_piasters',
        'total_pay_piasters',
    ];

    protected function casts(): array
    {
        return [
            'regular_hours' => 'float',
            'overtime_hours' => 'float',
            'regular_pay_piasters' => 'integer',
            'overtime_pay_piasters' => 'integer',
            'total_pay_piasters' => 'integer',
        ];
    }

    protected static function boot(): void
    {
        parent::boot();

        static::creating(function (SalarySlipLine $line): void {
            if (empty($line->id)) {
                $line->id = (string) Str::uuid();
            }
        });
    }

    public function slip(): BelongsTo
    {
        return $this->belongsTo(SalarySlip::class, 'salary_slip_id');
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }
}
