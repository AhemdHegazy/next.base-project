/**
 * Role-aware shell for the payroll pages (FEAT-010).
 *
 * Shared by admins (`/admin/payroll/*`) and accountants
 * (`/accountant/payroll/*`). Mutation buttons key off Access grants:
 *   - Generate: payroll.create or payroll.create_single
 *   - Mark paid / delete / export: admin + payroll.create
 */

import type { ComponentType, ReactNode } from 'react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AccountantLayout } from '@/components/layout/AccountantLayout';
import { useAuth } from '@/contexts/AuthContext';
import { usePermission } from '@/hooks/usePermission';

type LayoutComponent = ComponentType<{ children: ReactNode; title?: string }>;

export interface PayrollArea {
  isAdmin: boolean;
  canGenerate: boolean;
  canManage: boolean;
  basePath: string;
  Layout: LayoutComponent;
}

export function usePayrollArea(): PayrollArea {
  const { user } = useAuth();
  const isAccountant = user?.role === 'accountant';
  const canCreate = usePermission('payroll.create');
  const canCreateSingle = usePermission('payroll.create_single');

  return {
    isAdmin: user?.role === 'admin',
    canGenerate: canCreate || canCreateSingle,
    canManage: user?.role === 'admin' && canCreate,
    basePath: isAccountant ? '/accountant/payroll' : '/admin/payroll',
    Layout: (isAccountant ? AccountantLayout : AdminLayout) as LayoutComponent,
  };
}
