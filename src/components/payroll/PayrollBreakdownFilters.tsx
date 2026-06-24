/**
 * Filter bar for the payroll period-detail Projects and Clients tabs.
 *
 * Controlled + presentational. The Projects tab shows the project +
 * client selects; the Clients tab hides the project select (pass
 * `showProject={false}`). Both share the hours / total-pay sort. Drives
 * the breakdown tables and their filtered Excel exports.
 */

import { RotateCcw } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { BreakdownSort, SortDirection } from '@/types/payroll';
import type { SelectOption } from '@/components/payroll/PayrollEmployeesFilters';

export interface BreakdownFilterState {
  projectId: string; // 'all' | uuid
  clientId: string; // 'all' | uuid
  sort: 'default' | BreakdownSort;
  direction: SortDirection;
}

export const BREAKDOWN_FILTER_DEFAULTS: BreakdownFilterState = {
  projectId: 'all',
  clientId: 'all',
  sort: 'default',
  direction: 'desc',
};

const SORT_LABELS: Record<BreakdownFilterState['sort'], string> = {
  default: 'Default',
  hours: 'Hours',
  total_pay: 'Total pay',
};

interface Props {
  value: BreakdownFilterState;
  onChange: (patch: Partial<BreakdownFilterState>) => void;
  onClear: () => void;
  activeCount: number;
  showProject: boolean;
  projects: SelectOption[];
  clients: SelectOption[];
  projectsLoading?: boolean;
  clientsLoading?: boolean;
  disabled?: boolean;
}

export function PayrollBreakdownFilters({
  value,
  onChange,
  onClear,
  activeCount,
  showProject,
  projects,
  clients,
  projectsLoading = false,
  clientsLoading = false,
  disabled = false,
}: Props) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-end">
        {showProject && (
          <Field label="Project" className="min-w-[180px] flex-1">
            <Select
              value={value.projectId}
              onValueChange={projectId => onChange({ projectId })}
              disabled={disabled || projectsLoading}
            >
              <SelectTrigger aria-label="Filter by project">
                <SelectValue placeholder="All projects" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All projects</SelectItem>
                {projects.map(option => (
                  <SelectItem key={option.id} value={option.id}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}

        <Field label="Client" className="min-w-[180px] flex-1">
          <Select
            value={value.clientId}
            onValueChange={clientId => onChange({ clientId })}
            disabled={disabled || clientsLoading}
          >
            <SelectTrigger aria-label="Filter by client">
              <SelectValue placeholder="All clients" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All clients</SelectItem>
              {clients.map(option => (
                <SelectItem key={option.id} value={option.id}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Sort by" className="min-w-[180px] flex-1">
          <div className="flex gap-2">
            <Select
              value={value.sort}
              onValueChange={sort => onChange({ sort: sort as BreakdownFilterState['sort'] })}
              disabled={disabled}
            >
              <SelectTrigger aria-label="Sort by" className="flex-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(SORT_LABELS) as BreakdownFilterState['sort'][]).map(key => (
                  <SelectItem key={key} value={key}>
                    {SORT_LABELS[key]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={value.direction}
              onValueChange={direction => onChange({ direction: direction as SortDirection })}
              disabled={disabled || value.sort === 'default'}
            >
              <SelectTrigger aria-label="Sort direction" className="w-[88px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="asc">Asc</SelectItem>
                <SelectItem value="desc">Desc</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </Field>

        <div className="flex items-center gap-2 pb-0.5">
          {activeCount > 0 && <Badge variant="secondary">{activeCount}</Badge>}
          <Button
            variant="ghost"
            size="sm"
            onClick={onClear}
            disabled={disabled || activeCount === 0}
            className="text-muted-foreground"
          >
            <RotateCcw className="me-2 h-4 w-4" />
            Clear
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function Field({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`space-y-1.5 ${className ?? ''}`}>
      <Label className="text-xs font-medium text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}
