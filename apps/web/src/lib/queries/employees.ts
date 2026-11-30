'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { EmployeeDto, EmployeeInput, EmployeeUpdateInput } from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { apiFetch } from '../api';

export function useEmployees() {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: [slug, 'employees'],
    queryFn: () => apiFetch<EmployeeDto[]>(slug, '/employees'),
  });
}

export function useCreateEmployee() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: EmployeeInput) => apiFetch<EmployeeDto>(slug, '/employees', { method: 'POST', body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [slug, 'employees'] }),
  });
}

export function useUpdateEmployee() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: EmployeeUpdateInput }) =>
      apiFetch<EmployeeDto>(slug, `/employees/${id}`, { method: 'PUT', body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [slug, 'employees'] }),
  });
}

export function useDeleteEmployee() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(slug, `/employees/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [slug, 'employees'] }),
  });
}
