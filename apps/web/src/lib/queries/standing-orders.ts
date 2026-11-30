'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ConflictDto, StandingOrderDto, StandingOrderInput } from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { apiFetch } from '../api';

export function standingOrdersQueryKey(slug: string) {
  return [slug, 'standing-orders'] as const;
}

export function conflictsQueryKey(slug: string, resolved: boolean) {
  return [slug, 'standing-order-conflicts', resolved] as const;
}

export function useStandingOrders() {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: standingOrdersQueryKey(slug),
    queryFn: () => apiFetch<StandingOrderDto[]>(slug, '/standing-orders'),
  });
}

export function useCreateStandingOrder() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: StandingOrderInput) =>
      apiFetch<StandingOrderDto>(slug, '/standing-orders', { method: 'POST', body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: standingOrdersQueryKey(slug) });
      queryClient.invalidateQueries({ queryKey: [slug, 'standing-order-conflicts'] });
    },
  });
}

export function useUpdateStandingOrder() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: StandingOrderInput }) =>
      apiFetch<StandingOrderDto>(slug, `/standing-orders/${id}`, { method: 'PUT', body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: standingOrdersQueryKey(slug) });
      queryClient.invalidateQueries({ queryKey: [slug, 'standing-order-conflicts'] });
    },
  });
}

export function useConflicts(resolved = false) {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: conflictsQueryKey(slug, resolved),
    queryFn: () =>
      apiFetch<ConflictDto[]>(
        slug,
        `/standing-order-conflicts?resolved=${resolved ? 'true' : 'false'}`,
      ),
  });
}

export function useResolveConflict() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<ConflictDto>(slug, `/standing-order-conflicts/${id}/resolve`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [slug, 'standing-order-conflicts'] });
    },
  });
}
