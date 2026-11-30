'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreateReservationResultDto,
  ReservationDetailDto,
  ReservationDto,
  ReservationLinesInput,
  ReservationListQuery,
  ReservationStatusInput,
  StaffReservationInput,
} from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { apiFetch } from '../api';

export function reservationsQueryKey(slug: string, query: ReservationListQuery) {
  return [slug, 'reservations', query] as const;
}

export function useReservations(query: ReservationListQuery) {
  const { slug } = useParams<{ slug: string }>();
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') {
      params.set(key, String(value));
    }
  }
  const suffix = params.toString();
  return useQuery({
    queryKey: reservationsQueryKey(slug, query),
    queryFn: () => apiFetch<ReservationDto[]>(slug, `/reservations${suffix ? `?${suffix}` : ''}`),
  });
}

export function useReservation(id: string | null) {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: [slug, 'reservations', 'detail', id],
    queryFn: () => apiFetch<ReservationDetailDto>(slug, `/reservations/${id}`),
    enabled: id !== null,
  });
}

export function useCreateStaffReservation() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: StaffReservationInput) =>
      apiFetch<CreateReservationResultDto>(slug, '/reservations', { method: 'POST', body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [slug, 'reservations'] });
    },
  });
}

export function useUpdateReservationLines(id: string) {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ReservationLinesInput) =>
      apiFetch<ReservationDto>(slug, `/reservations/${id}/lines`, { method: 'PUT', body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [slug, 'reservations'] });
    },
  });
}

export function useChangeReservationStatus() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ReservationStatusInput }) =>
      apiFetch<ReservationDto>(slug, `/reservations/${id}/status`, { method: 'POST', body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [slug, 'reservations'] });
    },
  });
}
