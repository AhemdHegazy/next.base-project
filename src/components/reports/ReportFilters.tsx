import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { optionName, type FilterOption } from './types';

export interface FilterDef {
  key: string;
  label: string;
  allLabel: string;
  options: FilterOption[];
}

/** A row of shadcn Selects. Hidden options-less filters; `'all'` → undefined. */
export function ReportFilters({ filters, values, onChange }: {
  filters: FilterDef[];
  values: Record<string, number | undefined>;
  onChange: (key: string, value: number | undefined) => void;
}) {
  const visible = filters.filter((f) => f.options.length > 0);
  if (!visible.length) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {visible.map((f) => (
        <Select
          key={f.key}
          value={values[f.key] != null ? String(values[f.key]) : 'all'}
          onValueChange={(v) => onChange(f.key, v === 'all' ? undefined : Number(v))}
        >
          <SelectTrigger className="w-44"><SelectValue placeholder={f.allLabel} /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{f.allLabel}</SelectItem>
            {f.options.map((o) => <SelectItem key={o.id} value={String(o.id)}>{optionName(o)}</SelectItem>)}
          </SelectContent>
        </Select>
      ))}
    </div>
  );
}

/** Shared loading placeholder for the reports pages. */
export function ReportsSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20" />)}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-56" />)}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-56" />)}
      </div>
    </div>
  );
}
