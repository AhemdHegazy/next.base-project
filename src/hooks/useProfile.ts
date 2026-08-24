/**
 * TanStack Query hooks for self-service profile editing.
 *
 * Every mutation refreshes two sources of truth on success:
 *   1. `reloadSession()` — re-pulls `/auth/me` so the auth context (and
 *      therefore the layout header's name + avatar) updates immediately.
 *   2. the `['employees','me']` query — the profile page reads the rich
 *      employee record from here, so it must refetch after an edit.
 *
 * Components call these; they never touch the gateway directly.
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import {
  changeMyPassword,
  deleteMyAvatar,
  deleteMyIdImage,
  updateMyProfile,
  uploadMyAvatar,
  uploadMyIdImage,
  type ChangePasswordPayload,
  type ProfileIdImageSide,
  type UpdateProfilePayload,
} from '@/services/profileGateway';

const MY_EMPLOYEE_KEY = ['employees', 'me'] as const;

export function useUpdateMyProfile() {
  const queryClient = useQueryClient();
  const { reloadSession } = useAuth();

  return useMutation({
    mutationFn: (payload: UpdateProfilePayload) => updateMyProfile(payload),
    onSuccess: async () => {
      await reloadSession();
      await queryClient.invalidateQueries({ queryKey: MY_EMPLOYEE_KEY });
    },
  });
}

export function useUploadMyAvatar() {
  const queryClient = useQueryClient();
  const { reloadSession } = useAuth();

  return useMutation({
    mutationFn: (file: File) => uploadMyAvatar(file),
    onSuccess: async () => {
      await reloadSession();
      await queryClient.invalidateQueries({ queryKey: MY_EMPLOYEE_KEY });
    },
  });
}

export function useDeleteMyAvatar() {
  const queryClient = useQueryClient();
  const { reloadSession } = useAuth();

  return useMutation({
    mutationFn: () => deleteMyAvatar(),
    onSuccess: async () => {
      await reloadSession();
      await queryClient.invalidateQueries({ queryKey: MY_EMPLOYEE_KEY });
    },
  });
}

export function useChangeMyPassword() {
  return useMutation({
    mutationFn: (payload: ChangePasswordPayload) => changeMyPassword(payload),
  });
}

export function useUploadMyIdImage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ side, file }: { side: ProfileIdImageSide; file: File }) =>
      uploadMyIdImage(side, file),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: MY_EMPLOYEE_KEY });
    },
  });
}

export function useDeleteMyIdImage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (side: ProfileIdImageSide) => deleteMyIdImage(side),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: MY_EMPLOYEE_KEY });
    },
  });
}
