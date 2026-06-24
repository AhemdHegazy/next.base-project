/**
 * Filter bar for the payroll period-detail Employees tab.
 *
 * Presentational + fully controlled: the page owns the state and passes
 * `value` + an `onChange` patch callback. Drives the slip table, the
 * filtered Grand-Total row, and the filtered Employees/Workbook exports.
 *
 * Layout: a primary row (search + active-count + Clear) over a
 * responsive grid of the remaining filters. Uses logical spacing
 * (`ps-*` / `start-*`) so it flips correctly under RTL. Strings are
 * hardcoded English to match the rest of the app (no i18n infra).
 */

import { RotateCcw, Search, SlidersHorizontal } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import type { SalarySlipSort, SalarySlipStatus, SortDirection } from '@/types/payroll';

export interface SelectOption {
  id: string;
  label: string;
}

export interface EmployeesFilterState {
  search: string;
  status: 'all' | SalarySlipStatus;
  projectId: string; // 'all' | uuid
  clientId: string; // 'all' | uuid
  hasOvertime: boolean;
  minHours: string;
  maxHours: string;
  minPay: string; // EGP, as typed
  maxPay: string; // EGP, as typed
  sort: SalarySlipSort;
  direction: SortDirection;
}

export const EMPLOYEES_FILTER_DEFAULTS: EmployeesFilterState = {
  search: '',
  status: 'all',
  projectId: 'all',
  clientId: 'all',
  hasOvertime: false,
  minHours: '',
  maxHours: '',
  minPay: '',
  maxPay: '',
  sort: 'name',
  direction: 'asc',
};

const SORT_LABELS: Record<SalarySlipSort, string> = {
  name: 'Name',
  total_hours: 'Total hours',
  total_pay: 'Total pay',
  status: 'Status',
};

interface Props {
  value: EmployeesFilterState;
  onChange: (patch: Partial<EmployeesFilterState>) => void;
  onClear: () => void;
  activeCount: number;
  projects: SelectOption[];
  clients: SelectOption[];
  projectsLoading?: boolean;
  clientsLoading?: boolean;
  disabled?: boolean;
}

export function PayrollEmployeesFilters({
  value,
  onChange,
  onClear,
  activeCount,
  projects,
  clients,
  projectsLoading = false,
  clientsLoading = false,
  disabled = false,
}: Props) {
  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        {/* Primary row: search + active count + clear */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by employee name or code…"
              value={value.search}
              onChange={event => onChange({ search: event.target.value })}
              className="ps-9"
              aria-label="Search employees"
              disabled={disabled}
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <SlidersHorizontal className="h-4 w-4" />
              <span className="hidden sm:inline">Filters</span>
              {activeCount > 0 && (
                <Badge variant="secondary" className="ms-0.5">
                  {activeCount}
                </Badge>
              )}
            </span>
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
        </div>

        {/* Filter grid */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FilterField label="Status">
            <Select
              value={value.status}
              onValueChange={status => onChange({ status: status as EmployeesFilterState['status'] })}
              disabled={disabled}
            >
              <SelectTrigger aria-label="Filter by status">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
              </SelectContent>
            </Select>
          </FilterField>

          <FilterField label="Project">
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
          </FilterField>

          <FilterField label="Client">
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
          </FilterField>

          <FilterField label="Sort by">
            <div className="flex gap-2">
              <Select
                value={value.sort}
                onValueChange={sort => onChange({ sort: sort as SalarySlipSort })}
                disabled={disabled}
              >
                <SelectTrigger aria-label="Sort by" className="flex-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(SORT_LABELS) as SalarySlipSort[]).map(key => (
                    <SelectItem key={key} value={key}>
                      {SORT_LABELS[key]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={value.direction}
                onValueChange={direction => onChange({ direction: direction as SortDirection })}
                disabled={disabled}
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
          </FilterField>

          <FilterField label="Total hours">
            <RangeInputs
              minValue={value.minHours}
              maxValue={value.maxHours}
              onMinChange={minHours => onChange({ minHours })}
              onMaxChange={maxHours => onChange({ maxHours })}
              disabled={disabled}
              ariaPrefix="total hours"
            />
          </FilterField>

          <FilterField label="Total pay (EGP)">
            <RangeInputs
              minValue={value.minPay}
              maxValue={value.maxPay}
              onMinChange={minPay => onChange({ minPay })}
              onMaxChange={maxPay => onChange({ maxPay })}
              disabled={disabled}
              ariaPrefix="total pay"
            />
          </FilterField>

          <FilterField label="Overtime">
            <div className="flex h-10 items-center gap-2 rounded-md border border-input bg-background px-3">
              <Switch
                id="payroll-has-overtime"
                checked={value.hasOvertime}
                onCheckedChange={hasOvertime => onChange({ hasOvertime })}
                disabled={disabled}
              />
              <Label htmlFor="payroll-has-overtime" className="cursor-pointer text-sm font-normal">
                Has overtime only
              </Label>
            </div>
          </FilterField>
        </div>
      </CardContent>
    </Card>
  );
}

function FilterField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function RangeInputs({
  minValue,
  maxValue,
  onMinChange,
  onMaxChange,
  disabled,
  ariaPrefix,
}: {
  minValue: string;
  maxValue: string;
  onMinChange: (value: string) => void;
  onMaxChange: (value: string) => void;
  disabled?: boolean;
  ariaPrefix: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <Input
        type="number"
        min={0}
        inputMode="decimal"
        placeholder="Min"
        value={minValue}
        onChange={event => onMinChange(event.target.value)}
        aria-label={`Minimum ${ariaPrefix}`}
        disabled={disabled}
      />
      <span className="text-muted-foreground">–</span>
      <Input
        type="number"
        min={0}
        inputMode="decimal"
        placeholder="Max"
        value={maxValue}
        onChange={event => onMaxChange(event.target.value)}
        aria-label={`Maximum ${ariaPrefix}`}
        disabled={disabled}
      />
    </div>
  );
}
