import { laravelGet, laravelPut } from '@/integrations/laravel/client';
import type { AccessCatalog, AccessPermissionKey } from '@/types/access';

export async function getAccessCatalog(): Promise<AccessCatalog> {
  return await laravelGet<AccessCatalog>('/admin/access');
}

export async function updateAccessGrants(
  permission: AccessPermissionKey,
  userIds: string[],
): Promise<AccessCatalog> {
  return await laravelPut<AccessCatalog>(`/admin/access/${permission}`, {
    user_ids: userIds,
  });
}
