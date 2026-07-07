import { useState, useMemo, useCallback } from 'react';
import { subDays, subMonths, isAfter, isBefore, startOfDay, endOfDay } from 'date-fns';
import { DateRange } from 'react-day-picker';

export type DateFilterPreset = 'all' | 'last_week' | 'last_month' | 'custom';

export interface ColumnConfig<K extends string> {
  key: K;
  label: string;
  fixed: boolean;
  defaultVisible: boolean;
}

export interface DateFilterState {
  preset: DateFilterPreset;
  range: DateRange | undefined;
}

export function useColumnVisibility<K extends string>(columns: ColumnConfig<K>[], storageKey?: string) {
  const [visibleColumns, setVisibleColumns] = useState<Set<K>>(() => {
    if (storageKey) {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        try { return new Set(JSON.parse(saved) as K[]); } catch { /* fall through */ }
      }
    }
    return new Set(columns.filter(c => c.defaultVisible).map(c => c.key));
  });

  const toggleColumn = useCallback((key: K) => {
    const column = columns.find(c => c.key === key);
    if (column?.fixed) return;
    setVisibleColumns(prev => {
      const next = new Set(prev);
      if (next.has(key)) { next.delete(key); } else { next.add(key); }
      if (storageKey) sessionStorage.setItem(storageKey, JSON.stringify([...next]));
      return next;
    });
  }, [columns, storageKey]);

  const isVisible = useCallback((key: K) => visibleColumns.has(key), [visibleColumns]);

  return { visibleColumns, toggleColumn, isVisible };
}

export function useDateFilter() {
  const [filter, setFilter] = useState<DateFilterState>({
    preset: 'all',
    range: undefined,
  });

  const setPreset = useCallback((preset: DateFilterPreset) => {
    setFilter(prev => ({
      preset,
      range: preset === 'custom' ? prev.range : undefined,
    }));
  }, []);

  const setRange = useCallback((range: DateRange | undefined) => {
    setFilter(prev => ({
      ...prev,
      range,
    }));
  }, []);

  const reset = useCallback(() => {
    setFilter({ preset: 'all', range: undefined });
  }, []);

  const getDateRange = useCallback(() => {
    const now = new Date();
    switch (filter.preset) {
      case 'last_week':
        return { from: subDays(now, 7), to: now };
      case 'last_month':
        return { from: subMonths(now, 1), to: now };
      case 'custom':
        return filter.range ? { from: filter.range.from, to: filter.range.to || filter.range.from } : null;
      default:
        return null;
    }
  }, [filter]);

  const matchesDate = useCallback((dateStr: string | null) => {
    if (!dateStr) return filter.preset === 'all';
    const range = getDateRange();
    if (!range || !range.from) return true;
    
    const date = new Date(dateStr);
    if (isBefore(date, startOfDay(range.from))) return false;
    if (range.to && isAfter(date, endOfDay(range.to))) return false;
    return true;
  }, [filter, getDateRange]);

  return { filter, setPreset, setRange, reset, getDateRange, matchesDate };
}

export function useTableSelection<T extends { id: string }>(items: T[]) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const toggleSelectAll = useCallback(() => {
    setSelectedIds(prev => 
      prev.length === items.length ? [] : items.map(item => item.id)
    );
  }, [items]);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedIds([]);
  }, []);

  const isSelected = useCallback((id: string) => selectedIds.includes(id), [selectedIds]);
  const isAllSelected = selectedIds.length === items.length && items.length > 0;

  return { selectedIds, toggleSelectAll, toggleSelect, clearSelection, isSelected, isAllSelected };
}

export type SortOrder = 'asc' | 'desc';

export function useTableSort<T extends string>(defaultField: T, defaultOrder: SortOrder = 'desc') {
  const [sortField, setSortField] = useState<T>(defaultField);
  const [sortOrder, setSortOrder] = useState<SortOrder>(defaultOrder);

  const toggleSort = useCallback((field: T) => {
    if (sortField === field) {
      setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
  }, [sortField]);

  return { sortField, sortOrder, toggleSort };
}

export function exportToCSV(
  data: Record<string, any>[],
  headers: { key: string; label: string }[],
  filename: string
) {
  const headerRow = headers.map(h => h.label).join(',');
  const rows = data.map(item => 
    headers.map(h => {
      const value = item[h.key];
      const stringValue = value == null ? '' : String(value);
      return `"${stringValue.replace(/"/g, '""')}"`;
    }).join(',')
  );

  const csvContent = [headerRow, ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
}
