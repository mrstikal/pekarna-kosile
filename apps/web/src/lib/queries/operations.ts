'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  BakeProgramInput,
  ExceptionInput,
  OperationsDto,
  ResourceInput,
  SettingsInput,
  SlotsInput,
  WaveInput,
} from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { apiFetch } from '../api';

export function operationsQueryKey(slug: string) {
  return [slug, 'operations'] as const;
}

function useInvalidateOperations() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return (data: OperationsDto) => {
    queryClient.setQueryData(operationsQueryKey(slug), data);
    queryClient.invalidateQueries({ queryKey: [slug, 'meta'] });
    queryClient.invalidateQueries({ queryKey: [slug, 'calendar'] });
    queryClient.invalidateQueries({ queryKey: [slug, 'plans'] });
    queryClient.invalidateQueries({ queryKey: [slug, 'public-days'] });
  };
}

export function useOperations() {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: operationsQueryKey(slug),
    queryFn: () => apiFetch<OperationsDto>(slug, '/operations'),
  });
}

export function useUpdateSettings() {
  const { slug } = useParams<{ slug: string }>();
  const onSuccess = useInvalidateOperations();
  return useMutation({
    mutationFn: (input: SettingsInput) =>
      apiFetch<OperationsDto>(slug, '/settings', { method: 'PUT', body: input }),
    onSuccess,
  });
}

export function useUpdateShifts() {
  const { slug } = useParams<{ slug: string }>();
  const onSuccess = useInvalidateOperations();
  return useMutation({
    mutationFn: (input: {
      shifts: { weekday: number; startMinute: number; endMinute: number; bakers: number }[];
    }) => apiFetch<OperationsDto>(slug, '/shifts', { method: 'PUT', body: input }),
    onSuccess,
  });
}

export function useUpdateSlots() {
  const { slug } = useParams<{ slug: string }>();
  const onSuccess = useInvalidateOperations();
  return useMutation({
    mutationFn: (input: SlotsInput) =>
      apiFetch<OperationsDto>(slug, '/slots', { method: 'PUT', body: input }),
    onSuccess,
  });
}

export function useUpdateWave() {
  const { slug } = useParams<{ slug: string }>();
  const onSuccess = useInvalidateOperations();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: WaveInput }) =>
      apiFetch<OperationsDto>(slug, `/waves/${id}`, { method: 'PUT', body: input }),
    onSuccess,
  });
}

export function useUpdateResource() {
  const { slug } = useParams<{ slug: string }>();
  const onSuccess = useInvalidateOperations();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ResourceInput }) =>
      apiFetch<OperationsDto>(slug, `/resources/${id}`, { method: 'PUT', body: input }),
    onSuccess,
  });
}

export function useUpdateBakeProgram() {
  const { slug } = useParams<{ slug: string }>();
  const onSuccess = useInvalidateOperations();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: BakeProgramInput }) =>
      apiFetch<OperationsDto>(slug, `/bake-programs/${id}`, { method: 'PUT', body: input }),
    onSuccess,
  });
}

export function useUpsertException() {
  const { slug } = useParams<{ slug: string }>();
  const onSuccess = useInvalidateOperations();
  return useMutation({
    mutationFn: (input: ExceptionInput) =>
      apiFetch<OperationsDto>(slug, '/calendar-exceptions', { method: 'POST', body: input }),
    onSuccess,
  });
}

export function useDeleteException() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (date: string) =>
      apiFetch<OperationsDto>(slug, `/calendar-exceptions/${date}`, { method: 'DELETE' }),
    onSuccess: (data) => {
      queryClient.setQueryData(operationsQueryKey(slug), data);
      queryClient.invalidateQueries({ queryKey: [slug, 'calendar'] });
      queryClient.invalidateQueries({ queryKey: [slug, 'public-days'] });
    },
  });
}
