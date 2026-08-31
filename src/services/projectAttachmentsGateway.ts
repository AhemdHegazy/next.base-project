import { laravelGetPaginated, laravelPost, laravelPatch, laravelUpload, laravelDelete, type LaravelPaginated } from '@/integrations/laravel/client';

export interface ProjectAttachmentViewer {
  id: string;
  name: string;
  role?: string;
}

export interface ProjectAttachment {
  id: string;
  file_name: string;
  file_type: string;
  mime_type: string;
  file_size_bytes: number;
  uploaded_by?: { id: string; name: string } | null;
  visible_to_users?: ProjectAttachmentViewer[];
  download_url: string;
  created_at: string;
}

export interface ListAttachmentsParams {
  file_type?: string;
  page?: number;
  per_page?: number;
}

export const projectAttachmentsGateway = {
  async list(projectId: string, params?: ListAttachmentsParams): Promise<LaravelPaginated<ProjectAttachment>> {
    return laravelGetPaginated<ProjectAttachment>(`/projects/${projectId}/attachments`, params);
  },

  async upload(projectId: string, data: FormData): Promise<ProjectAttachment> {
    return laravelUpload<ProjectAttachment>(`/projects/${projectId}/attachments`, data);
  },

  async updateViewers(
    projectId: string,
    attachmentId: string,
    visibleToUserIds: string[],
  ): Promise<ProjectAttachment> {
    return laravelPatch<ProjectAttachment>(`/projects/${projectId}/attachments/${attachmentId}`, {
      visible_to_user_ids: visibleToUserIds,
    });
  },

  async delete(projectId: string, attachmentId: string): Promise<void> {
    await laravelDelete(`/projects/${projectId}/attachments/${attachmentId}`);
  },

  async requestDeletion(projectId: string, attachmentId: string, reason: string): Promise<void> {
    await laravelPost(`/projects/${projectId}/attachments/${attachmentId}/deletion-request`, { reason });
  },
};
