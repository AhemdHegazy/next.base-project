import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { projectAttachmentsGateway, type ListAttachmentsParams } from '@/services/projectAttachmentsGateway';
import { toast } from '@/hooks/use-toast';

const QUERY_KEY = 'project-attachments';

export function useProjectAttachments(projectId: string | undefined, params?: ListAttachmentsParams) {
  return useQuery({
    queryKey: [QUERY_KEY, projectId, params],
    queryFn: () => projectAttachmentsGateway.list(projectId!, params),
    enabled: !!projectId,
  });
}

export function useUploadAttachment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ projectId, data }: { projectId: string; data: FormData }) =>
      projectAttachmentsGateway.upload(projectId, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY, variables.projectId] });
      toast({ title: 'File uploaded successfully' });
    },
    onError: (error: Error) => {
      toast({
        title: 'Upload failed',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
}

export function useDeleteAttachment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ projectId, attachmentId }: { projectId: string; attachmentId: string }) =>
      projectAttachmentsGateway.delete(projectId, attachmentId),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY, variables.projectId] });
      toast({ title: 'File deleted' });
    },
    onError: (error: Error) => {
      toast({
        title: 'Delete failed',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
}

export function useUpdateAttachmentViewers() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      projectId,
      attachmentId,
      visibleToUserIds,
    }: {
      projectId: string;
      attachmentId: string;
      visibleToUserIds: string[];
    }) => projectAttachmentsGateway.updateViewers(projectId, attachmentId, visibleToUserIds),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY, variables.projectId] });
      toast({ title: 'Visibility updated' });
    },
    onError: (error: Error) => {
      toast({
        title: 'Could not update visibility',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
}

export function useRequestDeletion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ projectId, attachmentId, reason }: { projectId: string; attachmentId: string; reason: string }) =>
      projectAttachmentsGateway.requestDeletion(projectId, attachmentId, reason),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY, variables.projectId] });
      toast({ title: 'Deletion request submitted' });
    },
    onError: (error: Error) => {
      toast({
        title: 'Request failed',
        description: error.message,
        variant: 'destructive',
      });
    },
  });
}
