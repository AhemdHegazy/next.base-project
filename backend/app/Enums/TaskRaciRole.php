<?php

namespace App\Enums;

enum TaskRaciRole: string
{
    case Responsible = 'responsible';
    case Accountable = 'accountable';
    case Consulted   = 'consulted';
    case Informed    = 'informed';

    public function label(): string
    {
        return match($this) {
            self::Responsible => 'Responsible',
            self::Accountable => 'Accountable',
            self::Consulted   => 'Consulted',
            self::Informed    => 'Informed',
        };
    }

    /**
     * The canonical hand-off order a task walks: Responsible does the work,
     * Accountable signs off, Consulted reviews, Informed closes the loop.
     * Roles nobody is assigned to are skipped by TaskRaciChainService.
     *
     * @return list<self>
     */
    public static function chain(): array
    {
        return [self::Responsible, self::Accountable, self::Consulted, self::Informed];
    }

    /** Position in chain() — lower runs first. */
    public function chainIndex(): int
    {
        return (int) array_search($this, self::chain(), true);
    }
}
