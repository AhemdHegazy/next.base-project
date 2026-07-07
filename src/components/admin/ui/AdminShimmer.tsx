import { TableRow, TableCell } from '@/components/ui/table';

interface Props { cols: number; rows?: number }

export function AdminShimmer({ cols, rows = 5 }: Props) {
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <TableRow key={i}>
          <TableCell colSpan={cols} className="py-3">
            <div
              className="admin-shimmer-row"
              style={{ animationDelay: `${i * 80}ms`, width: `${70 + (i % 3) * 10}%` }}
            />
          </TableCell>
        </TableRow>
      ))}
    </>
  );
}
