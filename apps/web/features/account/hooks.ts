'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from '@/features/vault/api';
import * as api from './api';

export const accountKeys = {
  profile: ['account', 'profile'] as const,
  sessions: ['account', 'sessions'] as const,
};

export const useProfile = () => useQuery({ queryKey: accountKeys.profile, queryFn: api.getProfile, staleTime: 60_000 });
export const useSessions = () => useQuery({ queryKey: accountKeys.sessions, queryFn: api.listSessions });

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.updateProfile,
    onSuccess: () => {
      toast.success('Profile saved');
      return qc.invalidateQueries({ queryKey: accountKeys.profile });
    },
    onError: (err) => toast.error(err.message || 'Could not save your profile. Try again in a moment.'),
  });
}

export function useRevokeSessions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string | 'others') => (id === 'others' ? api.revokeOtherSessions() : api.revokeSession(id)),
    onSuccess: (_, id) => {
      toast.success(id === 'others' ? 'Signed out of your other devices' : 'Signed out of that device');
      return qc.invalidateQueries({ queryKey: accountKeys.sessions });
    },
    onError: (err) => {
      // The password dialog handles this one.
      if (err instanceof ApiError && err.code === 'REAUTH_REQUIRED') return;
      toast.error('Could not sign out. Try again in a moment.');
    },
  });
}
