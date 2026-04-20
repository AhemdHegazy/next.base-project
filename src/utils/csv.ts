/**
 * Tiny client-side CSV export helper.
 *
 * Used by admin list pages (Users, Employees, settings reference
 * tables) to let admins download the current view as a spreadsheet
 * without a dedicated backend endpoint.
 *
 * The export is **scoped to the rows the page has already loaded** —
 * so if the user is viewing page 1 of 25, the CSV contains page 1
 * only. To export everything, bump `per_page` to the backend cap
 * (100) first and then click Export.
 */

/** One column definition for the CSV export. */
export interface CsvColumn<T> {
  /** Header shown on row 1 of the CSV. */
  header: string;
  /** Returns the cell value for a row. Strings get quoted, numbers/booleans get stringified. */
  value: (row: T) => string | number | boolean | null | undefined;
}

/**
 * Quote a value for CSV. RFC 4180:
 *  - fields containing commas, quotes, or newlines are wrapped in quotes
 *  - embedded quotes are escaped by doubling them
 *  - null / undefined becomes an empty cell
 */
function quote(value: unknown): string {
  if (value === null || value === undefined) return '';
  const s = String(value);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Serialise rows to a CSV string.
 * Prepends a UTF-8 BOM so Excel opens Arabic / accented content correctly.
 */
export function rowsToCsv<T>(rows: T[], columns: CsvColumn<T>[]): string {
  const header = columns.map(col => quote(col.header)).join(',');
  const body = rows
    .map(row => columns.map(col => quote(col.value(row))).join(','))
    .join('\r\n');

  // BOM + header + body
  return '\ufeff' + header + '\r\n' + body;
}

/**
 * Trigger a browser download of the given CSV string as a file.
 * Uses a short-lived object URL that's revoked after the click.
 */
export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * One-shot helper: build a CSV from rows + columns and immediately
 * prompt the browser to download it. Most callers just want this.
 */
export function exportRowsToCsv<T>(
  filename: string,
  rows: T[],
  columns: CsvColumn<T>[],
): void {
  downloadCsv(filename, rowsToCsv(rows, columns));
}
