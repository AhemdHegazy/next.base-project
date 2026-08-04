import { laravelGet, laravelPost } from '@/integrations/laravel/client';

export interface InviteInfo {
  teacher: { name: string };
  area: string | null;
  department: string | null;
  school: string | null;
  seats_left: number;
}

export interface InviteRegisterPayload {
  name: string;
  email: string;
  phone?: string;
  password: string;
  password_confirmation: string;
}

export interface InviteRegisterResult {
  user: { id: number; name: string; email: string; role: string;
          area_id: number | null; department_id: number | null; school_id: number | null };
  access_token: string;
  token_type: string;
  expires_in: number;
}

export const resolveInvite = (code: string) =>
  laravelGet<InviteInfo>(`/public/invite/${code}`);

export const registerViaInvite = (code: string, payload: InviteRegisterPayload) =>
  laravelPost<InviteRegisterResult>(`/public/invite/${code}/register`, payload);
