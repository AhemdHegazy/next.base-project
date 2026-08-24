import { laravelGet } from '@/integrations/laravel/client';

export type ProjectHoursStatus = 'submitted' | 'approved';

export interface ProjectHoursEngineer {
  employee_id: string;
  name: string;
  status: ProjectHoursStatus;
  regular_hours: number;
  overtime_hours: number;
  total_hours: number;
}

export interface ProjectHoursBreakdown {
  estimated_hours_admin: number | null;
  total_hours: number;
  regular_hours: number;
  overtime_hours: number;
  submitted_hours: number;
  submitted_regular_hours: number;
  submitted_overtime_hours: number;
  approved_hours: number;
  approved_regular_hours: number;
  approved_overtime_hours: number;
  from: string | null;
  to: string | null;
  by_engineer: ProjectHoursEngineer[];
}

export interface ProjectHoursParams {
  from?: string;
  to?: string;
}

export const projectHoursGateway = {
  async getBreakdown(projectId: string, params?: ProjectHoursParams): Promise<ProjectHoursBreakdown> {
    return laravelGet<ProjectHoursBreakdown>(
      `/projects/${projectId}/hours-breakdown`,
      params as Record<string, string | undefined>,
    );
  },
};
