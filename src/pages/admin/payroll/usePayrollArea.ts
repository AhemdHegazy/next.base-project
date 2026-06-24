/**
 * Role-aware shell for the payroll pages (FEAT-010).
 *
 * The payroll list / detail / slip-detail / breakdown pages are shared by
 * admins (`/admin/payroll/*`, full control) and accountants
 * (`/accountant/payroll/*`, read-only, backend-scoped to their projects).
 * This hook is the single source of truth for the per-role differences so
 * the pages stay one implementation:
 *   - `Layout`   — the correct shell (AdminLayout vs AccountantLayout)
 *   - `basePath` — the URL prefix for inter-page navigation
 *   - `isAdmin`  — gate every mutating control (Generate / Delete / Mark Paid /
 *                  Export) behind this so accountants get a read-only view.
 */
import type { ComponentType, ReactNode } from 'react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AccountantLayout } from '@/components/layout/AccountantLayout';
import { useAuth } from '@/contexts/AuthContext';

type LayoutComponent = ComponentType<{ children: ReactNode; title?: string }>;

export interface PayrollArea {
  isAdmin: boolean;
  basePath: string;
  Layout: LayoutComponent;
}

export function usePayrollArea(): PayrollArea {
  const { user } = useAuth();
  const isAccountant = user?.role === 'accountant';

  return {
    isAdmin: user?.role === 'admin',
    basePath: isAccountant ? '/accountant/payroll' : '/admin/payroll',
    Layout: (isAccountant ? AccountantLayout : AdminLayout) as LayoutComponent,
  };
}
