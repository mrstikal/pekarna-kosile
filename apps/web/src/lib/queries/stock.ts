'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AdjustmentInput,
  MovementDto,
  MovementQuery,
  StockLevelDto,
  WriteOffInput,
} from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { apiFetch } from '../api';

export function stockQueryKey(slug: string) {
  return [slug, 'stock'] as const;
}

export function useStock() {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: stockQueryKey(slug),
    queryFn: () => apiFetch<StockLevelDto[]>(slug, '/stock'),
  });
}

export function useStockMovements(query: MovementQuery) {
  const { slug } = useParams<{ slug: string }>();
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') {
      params.set(key, String(value));
    }
  }
  const suffix = params.toString();
  return useQuery({
    queryKey: [slug, 'stock', 'movements', query],
    queryFn: () => apiFetch<MovementDto[]>(slug, `/stock/movements${suffix ? `?${suffix}` : ''}`),
  });
}

export function useAdjustStock() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AdjustmentInput) =>
      apiFetch<StockLevelDto>(slug, '/stock/adjustments', { method: 'POST', body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [slug, 'stock'] });
    },
  });
}

export function useWriteOffStock() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: WriteOffInput) =>
      apiFetch<StockLevelDto>(slug, '/stock/write-offs', { method: 'POST', body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [slug, 'stock'] });
    },
  });
}
