/**
 * Project code generation.
 *
 * Format: `YEAR-SECTORVERSION-NORMALIZED NAME`
 *
 *   2026 + TLB + 2 + "Marasy Al bahr" → 2026-TLB02-MARASY AL BAHR
 *   26   + TOP + 1 + "Marasy Al Shat" → 26-TOP01-MARASY AL SHAT
 *
 * The year is whatever the admin typed — two or four digits, both valid.
 * The version is always zero-padded to two digits and glued to the sector
 * code with no separator. The name is uppercased with its spaces preserved
 * — hyphens are reserved as the separators between the three segments and
 * never appear inside the name itself.
 */

export interface ProjectCodeParts {
  /** Two- or four-digit year, e.g. "26" or "2026". */
  year: string;
  /** The sector's short code, e.g. "TLB". Blank until a sector is picked. */
  sectorCode: string;
  /** Version as typed, e.g. "2" or "02". Out-of-range values are ignored. */
  version: string;
  /** Raw project name, e.g. "Marasy Al bahr". */
  name: string;
}

/**
 * Uppercase, strip punctuation, and collapse whitespace/hyphen runs to a
 * single space. Spaces inside the name are preserved — the business format
 * is "2026-C01-BIS VILLA", not "2026-C01-BIS-VILLA". The hyphen is the
 * separator between the code's segments, so any hyphen the admin types in
 * the name (e.g. "BOLD - ALDH") collapses to a space → "BOLD ALDH".
 */
function normalizeName(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .replace(/[\s-]+/g, ' ')
    .trim()
    .toUpperCase();
}

/** "2" → "02". Returns '' when the version isn't a whole number in 1–99. */
function padVersion(version: string): string {
  const parsed = Number.parseInt(version.trim(), 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 99) return '';
  return String(parsed).padStart(2, '0');
}

/**
 * Build the project code from its parts.
 *
 * Returns '' when fewer than two segments are available — the form treats
 * that as "not enough input yet" and leaves the code field alone rather
 * than writing a half-built code the admin has to clean up.
 */
export function buildProjectCode({
  year,
  sectorCode,
  version,
  name,
}: ProjectCodeParts): string {
  // The version rides on the sector code, so it only appears once a
  // sector is picked — a bare "02" segment would be meaningless.
  const sector = sectorCode.trim().toUpperCase();
  const sectorSegment = sector ? `${sector}${padVersion(version)}` : '';

  const segments = [year.trim(), sectorSegment, normalizeName(name)].filter(Boolean);

  return fitProjectCode(segments.length > 1 ? segments.join('-') : '');
}

function fitProjectCode(code: string): string {
  // Trim any trailing separator or space left dangling by the 64-char cut.
  return code.length <= 64 ? code : code.slice(0, 64).replace(/[-\s]+$/g, '');
}
