import * as XLSX from 'xlsx';

export interface ExcelColumn {
  key: string;
  header: string;
}

export function exportToExcel(
  rows: Record<string, unknown>[],
  columns: ExcelColumn[],
  filename: string
): void {
  const data = rows.map((row) => {
    const out: Record<string, unknown> = {};
    columns.forEach((col) => {
      out[col.header] = row[col.key] ?? '';
    });
    return out;
  });

  const ws = XLSX.utils.json_to_sheet(data, { header: columns.map((c) => c.header) });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  XLSX.writeFile(wb, `${filename}.xlsx`);
}
