'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PlanViewDto, TaskCheckInput, WalkinOverridesInput } from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { apiFetch } from '../api';

export function planQueryKey(slug: string, date: string) {
  return [slug, 'plans', date] as const;
}

export function usePlan(date: string) {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: planQueryKey(slug, date),
    queryFn: () => apiFetch<PlanViewDto>(slug, `/plans/${date}`),
    enabled: date !== '',
  });
}

export function useClosePlan(date: string) {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch<PlanViewDto>(slug, `/plans/${date}/close`, { method: 'POST' }),
    onSuccess: (plan) => {
      queryClient.setQueryData(planQueryKey(slug, date), plan);
    },
  });
}

export function useReleaseWalkin(date: string) {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<PlanViewDto>(slug, `/plans/${date}/release-walkin`, { method: 'POST' }),
    onSuccess: (plan) => {
      queryClient.setQueryData(planQueryKey(slug, date), plan);
    },
  });
}

export function useSetWalkinOverrides(date: string) {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: WalkinOverridesInput) =>
      apiFetch<PlanViewDto>(slug, `/plans/${date}/walkin-overrides`, { method: 'PUT', body: input }),
    onSuccess: (plan) => {
      queryClient.setQueryData(planQueryKey(slug, date), plan);
    },
  });
}

export function useCheckTask(date: string) {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  const queryKey = planQueryKey(slug, date);
  return useMutation({
    mutationFn: (input: TaskCheckInput) =>
      apiFetch<{ taskKey: string; checked: boolean }>(slug, `/plans/${date}/tasks/check`, {
        method: 'POST',
        body: input,
      }),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<PlanViewDto>(queryKey);
      if (previous) {
        queryClient.setQueryData<PlanViewDto>(queryKey, {
          ...previous,
          tasks: previous.tasks.map((task) =>
            task.key === input.taskKey ? { ...task, checked: input.checked } : task,
          ),
        });
      }
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey });
    },
  });
}
