'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ClosureDto, ClosureInput } from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { apiFetch } from '../api';

export function closureQueryKey(slug: string, date: string) {
  return [slug, 'closures', date] as const;
}

export function useClosure(date: string) {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: closureQueryKey(slug, date),
    queryFn: () => apiFetch<ClosureDto>(slug, `/closures/${date}`),
    enabled: date !== '',
  });
}

export function useSaveClosure(date: string) {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ClosureInput) =>
      apiFetch<ClosureDto>(slug, `/closures/${date}`, { method: 'PUT', body: input }),
    onSuccess: (closure) => {
      queryClient.setQueryData(closureQueryKey(slug, date), closure);
    },
  });
}
