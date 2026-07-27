<?php

namespace Tests\Unit;

use App\Services\ProjectCodeGenerator;
use PHPUnit\Framework\TestCase;

/**
 * Pure-unit coverage for the project code generator. Mirrors the
 * frontend `projectCode.test.ts` cases so the two implementations stay in
 * lock-step — the backend is the authority, the frontend is a live
 * preview of the same value.
 *
 * Format: {YEAR}-{SECTOR}{VERSION}-{PROJECT_NAME_UPPERCASE}
 * The name segment keeps its spaces; hyphens are only segment separators.
 */
class ProjectCodeGeneratorTest extends TestCase
{
    private ProjectCodeGenerator $generator;

    protected function setUp(): void
    {
        parent::setUp();
        $this->generator = new ProjectCodeGenerator();
    }

    public function test_keeps_the_space_in_a_two_word_name(): void
    {
        $this->assertSame(
            '2026-C01-BIS VILLA',
            $this->generator->build('2026', 'C', 1, 'Bis villa'),
        );
    }

    public function test_keeps_the_spaces_in_a_name_that_contains_a_digit(): void
    {
        $this->assertSame(
            '2026-E03-PLOT 8 SCHOOL',
            $this->generator->build('2026', 'E', 3, 'Plot 8 School'),
        );
    }

    public function test_keeps_the_spaces_in_a_long_multi_word_name(): void
    {
        $this->assertSame(
            '2026-INT02-NEW ADMINISTRATIVE CAPITAL',
            $this->generator->build('2026', 'INT', 2, 'New Administrative Capital'),
        );
    }

    public function test_collapses_multiple_spaces_into_a_single_space(): void
    {
        $this->assertSame(
            '2026-C01-BIS VILLA',
            $this->generator->build('2026', 'C', 1, 'Bis   villa'),
        );
    }

    public function test_trims_leading_and_trailing_whitespace(): void
    {
        $this->assertSame(
            '2026-C01-BIS VILLA',
            $this->generator->build('2026', 'C', 1, '  Bis villa  '),
        );
    }

    public function test_never_converts_spaces_to_hyphens(): void
    {
        $code = $this->generator->build('2026', 'E', 3, 'Plot 8 School');

        // The only hyphens are the two segment separators.
        $this->assertSame(2, substr_count($code, '-'));
    }

    public function test_uppercases_and_zero_pads_the_version(): void
    {
        $this->assertSame(
            '26-TOP01-MARASY AL SHAT',
            $this->generator->build('26', 'top', 1, 'Marasy Al Shat'),
        );
    }

    public function test_strips_punctuation_while_keeping_word_spaces(): void
    {
        $this->assertSame(
            '2026-TLB03-BOLD AL DHAFRA PHASE 2',
            $this->generator->build('2026', 'TLB', 3, '  BOLD -- Al   Dhafra (Phase 2)!  '),
        );
    }

    public function test_collapses_a_spaced_hyphen_in_the_name_to_a_single_space(): void
    {
        $this->assertSame(
            '2024-COMP01-BOLD ALDH',
            $this->generator->build('2024', 'COMP', 1, 'BOLD - ALDH'),
        );
    }

    public function test_normalize_name_keeps_spaces_and_uppercases(): void
    {
        $this->assertSame('BIS VILLA', $this->generator->normalizeName('Bis villa'));
        $this->assertSame('PLOT 8 SCHOOL', $this->generator->normalizeName('  Plot   8 School  '));
    }
}
