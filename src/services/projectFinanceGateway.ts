import { laravelGet, laravelGetPaginated, laravelPost, type LaravelPaginated } from '@/integrations/laravel/client';

export interface ProjectFinanceSummary {
  contract_price_piasters: number;
  total_paid_piasters: number;
  total_drafted_piasters: number;
  remaining_piasters: number;
  percent_paid: number;
  payment_count: number;
  collected_count: number;
  draft_count: number;
  attachment_count: number;
  total_hours: number | null;
  actual_price_piasters: number | null;
  next_payment_date: string | null;
  next_payment_value_piasters: number | null;
}

export const projectFinanceGateway = {
  async getSummary(projectId: string): Promise<ProjectFinanceSummary> {
    return laravelGet<ProjectFinanceSummary>(`/projects/${projectId}/finance-summary`);
  },
};
