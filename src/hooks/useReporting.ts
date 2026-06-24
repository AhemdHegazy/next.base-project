/**
 * TanStack Query hooks for the Reporting module.
 *
 * The cache key includes the full filter object so any change — date
 * range, employee list, client multi-select — auto-refetches without
 * the caller having to invalidate explicitly.
 */

import { useQuery } from '@tanstack/react-query';
import { getInvoicingReport, getTimeTrackingReport } from '@/services/reportingGateway';
import type { InvoicingReportFilters, TimeTrackingReportFilters } from '@/types/reporting';

const REPORTS_KEY = ['reports'] as const;

export function useTimeTrackingReport(filters: TimeTrackingReportFilters) {
  return useQuery({
    queryKey: [...REPORTS_KEY, 'time-tracking', filters],
    queryFn: () => getTimeTrackingReport(filters),
    enabled: !!filters.from && !!filters.to,
    staleTime: 60 * 1000,
    placeholderData: previous => previous,
  });
}

export function useInvoicingReport(filters: InvoicingReportFilters) {
  return useQuery({
    queryKey: [...REPORTS_KEY, 'invoicing', filters],
    queryFn: () => getInvoicingReport(filters),
    enabled: !!filters.from && !!filters.to,
    staleTime: 60 * 1000,
    placeholderData: previous => previous,
  });
}
