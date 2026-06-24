import { laravelGet, laravelGetPaginated, laravelPost, type LaravelPaginated } from '@/integrations/laravel/client';

export interface DeletionRequest {
  id: string;
  attachment: {
    id: string;
    file_name: string;
    file_type: string;
    project: { id: string; code: string; name: string };
  };
  requested_by: { id: string; name: string; role: string } | null;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewed_by?: { id: string; name: string } | null;
  reviewed_at?: string | null;
  review_note?: string | null;
  created_at: string;
}

export interface ListDeletionRequestsParams {
  status?: string;
  page?: number;
  per_page?: number;
}

export interface PendingCountResponse {
  pending: number;
}

export const deletionRequestsGateway = {
  async list(params?: ListDeletionRequestsParams): Promise<LaravelPaginated<DeletionRequest>> {
    return laravelGetPaginated<DeletionRequest>('/admin/attachment-deletion-requests', params);
  },

  async getCount(): Promise<PendingCountResponse> {
    const response = await laravelGet<{ data: PendingCountResponse }>('/admin/attachment-deletion-requests/count');
    return response.data;
  },

  async approve(requestId: string, reviewNote?: string): Promise<void> {
    await laravelPost(`/admin/attachment-deletion-requests/${requestId}/approve`, { review_note: reviewNote });
  },

  async reject(requestId: string, reviewNote?: string): Promise<void> {
    await laravelPost(`/admin/attachment-deletion-requests/${requestId}/reject`, { review_note: reviewNote });
  },
};
