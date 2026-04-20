/**
 * Shared pagination footer for admin data tables.
 *
 * Wraps the shadcn pagination primitives with:
 *   - "Showing X to Y of Z <label>" count
 *   - A per-page selector (default 10 / 25 / 50 / 100)
 *   - Prev / windowed page numbers / Next controls
 *
 * Keeps every admin list page on the same pagination UX so there's one
 * place to fix bugs and adjust the look. The component is purely
 * presentational — the consumer owns `page`, `perPage`, `total`, and
 * `totalPages`, and hands back the change callbacks.
 *
 * Behavioural notes:
 * - Hidden when `total === 0` — the table's own empty state handles
 *   that case, so rendering pagination there would be noise.
 * - Changing the page size auto-resets to page 1 so the user never
 *   lands on an invalid/empty page after shrinking the page size.
 */

import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

export interface DataTablePaginationProps {
  /** Current page, 1-indexed. */
  page: number;
  /** Number of rows per page. */
  perPage: number;
  /** Total items across all pages (from the API's `meta.total`). */
  total: number;
  /** Total number of pages (from the API's `meta.last_page`). */
  totalPages: number;
  /** Called when the user navigates to a different page. */
  onPageChange: (page: number) => void;
  /** Called when the user picks a different page size. */
  onPerPageChange: (perPage: number) => void;
  /** Override the per-page dropdown options. */
  pageSizeOptions?: number[];
  /** Word used in the count sentence — e.g. {singular:'employee',plural:'employees'}. */
  itemLabel?: { singular: string; plural: string };
  /** Disable all controls (e.g. while a background refetch is running). */
  disabled?: boolean;
  className?: string;
}

const DEFAULT_PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

export function DataTablePagination({
  page,
  perPage,
  total,
  totalPages,
  onPageChange,
  onPerPageChange,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  itemLabel = { singular: 'row', plural: 'rows' },
  disabled = false,
  className,
}: DataTablePaginationProps) {
  if (total === 0) return null;

  const firstItem = (page - 1) * perPage + 1;
  const lastItem = Math.min(page * perPage, total);
  const visiblePages = buildPageWindow(page, totalPages);

  const goToPage = (target: number) => {
    if (disabled) return;
    const clamped = Math.max(1, Math.min(totalPages, target));
    if (clamped !== page) {
      onPageChange(clamped);
    }
  };

  return (
    <div
      className={cn(
        'flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      <p className="text-xs text-muted-foreground sm:text-sm">
        Showing <span className="font-medium text-foreground">{firstItem}</span>
        {' '}to <span className="font-medium text-foreground">{lastItem}</span>
        {' '}of <span className="font-medium text-foreground">{total}</span>{' '}
        {total === 1 ? itemLabel.singular : itemLabel.plural}
      </p>

      <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:gap-4">
        <div className="flex items-center justify-end gap-2">
          <span className="hidden text-xs text-muted-foreground sm:inline">
            Per page
          </span>
          <Select
            value={String(perPage)}
            onValueChange={value => {
              const next = Number(value);
              onPerPageChange(next);
              // Reset to page 1 so a smaller page size can't leave the
              // user stranded past the new last page.
              if (page !== 1) {
                onPageChange(1);
              }
            }}
            disabled={disabled}
          >
            <SelectTrigger className="h-8 w-[80px]" aria-label="Rows per page">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {pageSizeOptions.map(size => (
                <SelectItem key={size} value={String(size)}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Pagination className="mx-0 w-auto justify-end">
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                onClick={() => goToPage(page - 1)}
                className={cn(
                  'cursor-pointer select-none',
                  (page <= 1 || disabled) && 'pointer-events-none opacity-50',
                )}
                aria-disabled={page <= 1 || disabled}
              />
            </PaginationItem>

            {visiblePages.map(pageNumber => (
              <PaginationItem key={pageNumber}>
                <PaginationLink
                  isActive={pageNumber === page}
                  onClick={() => goToPage(pageNumber)}
                  className={cn(
                    'cursor-pointer select-none',
                    disabled && 'pointer-events-none opacity-50',
                  )}
                >
                  {pageNumber}
                </PaginationLink>
              </PaginationItem>
            ))}

            <PaginationItem>
              <PaginationNext
                onClick={() => goToPage(page + 1)}
                className={cn(
                  'cursor-pointer select-none',
                  (page >= totalPages || disabled) && 'pointer-events-none opacity-50',
                )}
                aria-disabled={page >= totalPages || disabled}
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </div>
    </div>
  );
}

/**
 * Build a strip of up to 5 consecutive page numbers centred on the
 * current page. Mirrors the heuristic Users.tsx used before the
 * refactor so behaviour stays familiar:
 *   - ≤5 pages   → show them all
 *   - near start → [1..5]
 *   - near end   → [last-4 .. last]
 *   - otherwise  → [current-2 .. current+2]
 */
function buildPageWindow(current: number, totalPages: number): number[] {
  const MAX_VISIBLE = 5;

  if (totalPages <= MAX_VISIBLE) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  if (current <= 3) {
    return [1, 2, 3, 4, 5];
  }

  if (current >= totalPages - 2) {
    return [
      totalPages - 4,
      totalPages - 3,
      totalPages - 2,
      totalPages - 1,
      totalPages,
    ];
  }

  return [current - 2, current - 1, current, current + 1, current + 2];
}
