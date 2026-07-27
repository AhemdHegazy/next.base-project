<?php

namespace App\Services;

use App\Models\ProjectKind;

/**
 * Generates project codes for create and update flows.
 *
 * Format: YEAR-SECTOR_CODE_PADDED_VERSION-NORMALIZED_PROJECT_NAME
 * Example: 2026-COMP01-ASD MRE
 *
 * The project-name segment keeps its spaces — hyphens are reserved as the
 * separators between the three segments and never appear inside the name
 * itself. This mirrors the frontend `src/pages/admin/projects/projectCode.ts`
 * so the live preview and the saved value are always identical.
 */
class ProjectCodeGenerator
{
    public function build(null|string|int $year, ?string $sectorCode, null|string|int $version, ?string $name): string
    {
        return $this->generateFromSectorCode(
            year: (string) $year,
            sectorCode: (string) $sectorCode,
            version: (int) $version,
            name: (string) $name,
        );
    }

    public function generate(string $year, string $projectKindId, int $version, string $name): string
    {
        $sectorCode = ProjectKind::query()->whereKey($projectKindId)->value('code');

        return $this->generateFromSectorCode(
            year: $year,
            sectorCode: (string) $sectorCode,
            version: $version,
            name: $name,
        );
    }

    public function generateFromSectorCode(string $year, string $sectorCode, int $version, string $name): string
    {
        return implode('-', [
            trim($year),
            strtoupper(trim($sectorCode)).str_pad((string) $version, 2, '0', STR_PAD_LEFT),
            $this->normalizeName($name),
        ]);
    }

    public function normalizeName(string $name): string
    {
        // Strip punctuation, then collapse every run of whitespace/hyphens
        // into a single space. Spaces inside the name are preserved so the
        // segment reads "BIS VILLA", not "BIS-VILLA"; a hyphen the user
        // types (e.g. "BOLD - ALDH") collapses to a space → "BOLD ALDH".
        $normalized = preg_replace('/[^A-Za-z0-9\s-]+/', '', $name) ?? '';
        $normalized = preg_replace('/[\s-]+/', ' ', trim($normalized)) ?? '';

        return strtoupper(trim($normalized));
    }
}
