'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  OrderLinesInput,
  PurchaseOrderDto,
  PurchaseOrderQuery,
  PurchaseOrderSummaryDto,
  ReceiveInput,
} from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { apiFetch } from '../api';

export function ordersQueryKey(slug: string, query: PurchaseOrderQuery) {
  return [slug, 'orders', query] as const;
}

export function usePurchaseOrders(query: PurchaseOrderQuery) {
  const { slug } = useParams<{ slug: string }>();
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') {
      params.set(key, String(value));
    }
  }
  const suffix = params.toString();
  return useQuery({
    queryKey: ordersQueryKey(slug, query),
    queryFn: () =>
      apiFetch<PurchaseOrderSummaryDto[]>(
        slug,
        `/purchase-orders${suffix ? `?${suffix}` : ''}`,
      ),
  });
}

export function usePurchaseOrder(id: string) {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: [slug, 'orders', 'detail', id],
    queryFn: () => apiFetch<PurchaseOrderDto>(slug, `/purchase-orders/${id}`),
    enabled: id !== '',
  });
}

export function useUpdateOrderLines(id: string) {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: OrderLinesInput) =>
      apiFetch<PurchaseOrderDto>(slug, `/purchase-orders/${id}/lines`, {
        method: 'PUT',
        body: input,
      }),
    onSuccess: (order) => {
      queryClient.setQueryData([slug, 'orders', 'detail', id], order);
      queryClient.invalidateQueries({ queryKey: [slug, 'orders'] });
    },
  });
}

export function useSendOrder(id: string) {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<PurchaseOrderDto>(slug, `/purchase-orders/${id}/send`, { method: 'POST' }),
    onSuccess: (order) => {
      queryClient.setQueryData([slug, 'orders', 'detail', id], order);
      queryClient.invalidateQueries({ queryKey: [slug, 'orders'] });
    },
  });
}

export function useReceiveOrder(id: string) {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ReceiveInput) =>
      apiFetch<PurchaseOrderDto>(slug, `/purchase-orders/${id}/receive`, {
        method: 'POST',
        body: input,
      }),
    onSuccess: (order) => {
      queryClient.setQueryData([slug, 'orders', 'detail', id], order);
      queryClient.invalidateQueries({ queryKey: [slug, 'orders'] });
      queryClient.invalidateQueries({ queryKey: [slug, 'stock'] });
    },
  });
}
