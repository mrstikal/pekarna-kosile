'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LoginInput, MeDto, RegisterInput } from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { apiFetch, ApiError } from '../api';

export function meQueryKey(slug: string) {
  return [slug, 'me'] as const;
}

export function useMe() {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: meQueryKey(slug),
    queryFn: async () => {
      try {
        return await apiFetch<MeDto>(slug, '/auth/me');
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          return null;
        }
        throw error;
      }
    },
  });
}

export function useLogin() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) => apiFetch<MeDto>(slug, '/auth/login', { method: 'POST', body: input }),
    onSuccess: (me) => {
      queryClient.removeQueries();
      queryClient.setQueryData(meQueryKey(slug), me);
    },
  });
}

export function useRegister() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RegisterInput) => apiFetch<MeDto>(slug, '/auth/register', { method: 'POST', body: input }),
    onSuccess: (me) => {
      queryClient.removeQueries();
      queryClient.setQueryData(meQueryKey(slug), me);
    },
  });
}

export function useLogout() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch<void>(slug, '/auth/logout', { method: 'POST', body: {} }),
    onSettled: () => {
      queryClient.removeQueries();
      queryClient.setQueryData(meQueryKey(slug), null);
    },
  });
}
