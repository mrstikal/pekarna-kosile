'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CustomerDetailDto,
  CustomerDto,
  CustomerInput,
  CustomerPatchInput,
  LinkRequestDto,
} from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { apiFetch } from '../api';

export function customersQueryKey(slug: string, q: string) {
  return [slug, 'customers', q] as const;
}

export function useCustomers(q: string, enabled = true) {
  const { slug } = useParams<{ slug: string }>();
  const normalized = q.trim();
  return useQuery({
    queryKey: customersQueryKey(slug, normalized),
    queryFn: () =>
      apiFetch<CustomerDto[]>(
        slug,
        `/customers${normalized ? `?q=${encodeURIComponent(normalized)}` : ''}`,
      ),
    enabled,
  });
}

export function useCustomerSearch(q: string) {
  const { slug } = useParams<{ slug: string }>();
  const normalized = q.trim();
  return useQuery({
    queryKey: [slug, 'customers', 'search', normalized],
    queryFn: () => apiFetch<CustomerDto[]>(slug, `/customers?q=${encodeURIComponent(normalized)}`),
    enabled: normalized.length > 0,
  });
}

export function useCreateCustomer() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CustomerInput) =>
      apiFetch<CustomerDto>(slug, '/customers', { method: 'POST', body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [slug, 'customers'] });
    },
  });
}

export function useCustomerDetail(id: string | null) {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: [slug, 'customers', 'detail', id],
    queryFn: () => apiFetch<CustomerDetailDto>(slug, `/customers/${id}`),
    enabled: id !== null,
  });
}

export function useUpdateCustomer(id: string) {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CustomerPatchInput) =>
      apiFetch<CustomerDto>(slug, `/customers/${id}`, { method: 'PATCH', body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [slug, 'customers'] });
    },
  });
}

export function useLinkRequests() {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: [slug, 'customer-link-requests'],
    queryFn: () => apiFetch<LinkRequestDto[]>(slug, '/customer-link-requests?status=PENDING'),
  });
}

export function useDecideLinkRequest() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) =>
      apiFetch<LinkRequestDto>(slug, `/customer-link-requests/${id}/${action}`, {
        method: 'POST',
        body: {},
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [slug, 'customer-link-requests'] });
      queryClient.invalidateQueries({ queryKey: [slug, 'customers'] });
    },
  });
}
