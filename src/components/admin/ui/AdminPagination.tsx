import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import type { PaginatedMeta } from '@/services/adminApiService';

const PER_PAGE_OPTIONS = [10, 15, 25, 50, 100];

interface Props {
  meta: PaginatedMeta | undefined;
  page: number;
  onPage: (p: number) => void;
  perPage?: number;
  onPerPage?: (n: number) => void;
}

export function AdminPagination({ meta, page, onPage, perPage, onPerPage }: Props) {
  const [jumpInput, setJumpInput] = useState('');

  if (!meta) return null;

  const cur = meta.current_page ?? page;
  const last = meta.last_page ?? 1;
  const total = meta.total ?? 0;

  const handleJumpKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const n = parseInt(jumpInput, 10);
      if (!isNaN(n) && n >= 1 && n <= last) onPage(n);
      setJumpInput('');
      (e.target as HTMLInputElement).blur();
    } else if (e.key === 'Escape') {
      setJumpInput('');
      (e.target as HTMLInputElement).blur();
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground admin-page-in" dir="rtl">
      {/* Right: per-page selector + total */}
      <div className="flex items-center gap-3">
        {onPerPage && perPage !== undefined && (
          <div className="flex items-center gap-1.5">
            <span className="whitespace-nowrap">عدد السطور:</span>
            <Select value={String(perPage)} onValueChange={(v) => { onPerPage(Number(v)); }}>
              <SelectTrigger className="h-8 w-[70px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PER_PAGE_OPTIONS.map((n) => (
                  <SelectItem key={n} value={String(n)}>{n}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <span>إجمالي: {total}</span>
      </div>

      {/* Left: previous / page jump / next */}
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" disabled={cur <= 1} onClick={() => onPage(Math.max(1, page - 1))}>
          السابق
        </Button>

        <div className="flex items-center gap-1">
          <span>صفحة</span>
          <Input
            className="h-8 w-14 text-center px-1"
            type="number"
            min={1}
            max={last}
            value={jumpInput !== '' ? jumpInput : cur}
            onChange={(e) => setJumpInput(e.target.value)}
            onKeyDown={handleJumpKey}
            onFocus={(e) => { setJumpInput(String(cur)); e.target.select(); }}
            onBlur={() => setJumpInput('')}
          />
          <span>من {last}</span>
        </div>

        <Button variant="outline" size="sm" disabled={cur >= last} onClick={() => onPage(page + 1)}>
          التالي
        </Button>
      </div>
    </div>
  );
}
