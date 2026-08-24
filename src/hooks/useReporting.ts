/**
 * TanStack Query hooks for the Reporting module.
 *
 * The cache key includes the full filter object so any change — date
 * range, employee list, client multi-select — auto-refetches without
 * the caller having to invalidate explicitly.
 */

import { useQuery } from '@tanstack/react-query';
import {
  getInvoicingReport,
  getInvoicingReportDetails,
  getTimeTrackingReport,
} from '@/services/reportingGateway';
import type {
  InvoicingReportDetailsFilters,
  InvoicingReportFilters,
  TimeTrackingReportFilters,
} from '@/types/reporting';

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

export function useInvoicingReportDetails(
  filters: InvoicingReportDetailsFilters | null,
  enabled = true,
) {
  return useQuery({
    queryKey: [...REPORTS_KEY, 'invoicing-details', filters],
    queryFn: () => getInvoicingReportDetails(filters as InvoicingReportDetailsFilters),
    enabled: enabled && !!filters?.from && !!filters?.to && !!filters?.metric,
    staleTime: 30 * 1000,
    // Keep the previous page while paging/searching the same card, but
    // never reuse another metric's rows — invoice grain vs project grain.
    placeholderData: (previous, previousQuery) => {
      const previousMetric = (previousQuery?.queryKey[2] as InvoicingReportDetailsFilters | undefined)?.metric;
      if (previous && previousMetric === filters?.metric) {
        return previous;
      }
      return undefined;
    },
  });
}
