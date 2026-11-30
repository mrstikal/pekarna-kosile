'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  ApplyPriceInput,
  OverheadInput,
  OverheadMonthDto,
  PricingDto,
  PricingSimulationDto,
  PricingSimulationInput,
} from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { apiFetch } from '../api';
import { dashboardQueryKey } from './dashboard';

export function overheadsQueryKey(slug: string, month: string) {
  return [slug, 'costing', 'overheads', month] as const;
}

export function pricingQueryKey(slug: string) {
  return [slug, 'costing', 'pricing'] as const;
}

export function useOverheads(month: string) {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: overheadsQueryKey(slug, month),
    queryFn: () => apiFetch<OverheadMonthDto>(slug, `/overheads/${month}`),
    enabled: month !== '',
  });
}

export function useSaveOverheads(month: string) {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: OverheadInput) =>
      apiFetch<OverheadMonthDto>(slug, `/overheads/${month}`, { method: 'PUT', body: input }),
    onSuccess: (data) => {
      queryClient.setQueryData(overheadsQueryKey(slug, month), data);
      queryClient.invalidateQueries({ queryKey: pricingQueryKey(slug) });
      queryClient.invalidateQueries({ queryKey: dashboardQueryKey(slug) });
    },
  });
}

export function usePricing() {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: pricingQueryKey(slug),
    queryFn: () => apiFetch<PricingDto>(slug, '/pricing'),
  });
}

export function usePricingSimulation() {
  const { slug } = useParams<{ slug: string }>();
  return useMutation({
    mutationFn: (input: PricingSimulationInput) =>
      apiFetch<PricingSimulationDto>(slug, '/pricing/simulate', { method: 'POST', body: input }),
  });
}

export function useApplyPrice() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, input }: { productId: string; input: ApplyPriceInput }) =>
      apiFetch<unknown>(slug, `/products/${productId}/apply-price`, { method: 'POST', body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: pricingQueryKey(slug) });
      queryClient.invalidateQueries({ queryKey: dashboardQueryKey(slug) });
      queryClient.invalidateQueries({ queryKey: [slug, 'admin-catalog', 'products'] });
      queryClient.invalidateQueries({ queryKey: [slug, 'catalog'] });
    },
  });
}
