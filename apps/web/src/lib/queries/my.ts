'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { MyReservationInput, ReservationDto } from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { apiFetch } from '../api';

export function useMyReservations() {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: [slug, 'my-reservations'],
    queryFn: () => apiFetch<ReservationDto[]>(slug, '/my/reservations'),
  });
}

export function useCreateMyReservation() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: MyReservationInput) =>
      apiFetch<ReservationDto>(slug, '/my/reservations', { method: 'POST', body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [slug, 'my-reservations'] });
    },
  });
}

export function useCancelMyReservation() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<ReservationDto>(slug, `/my/reservations/${id}/cancel`, { method: 'POST', body: {} }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [slug, 'my-reservations'] });
    },
  });
}
