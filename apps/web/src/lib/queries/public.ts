'use client';

import { useQuery } from '@tanstack/react-query';
import type { AvailabilityDto, DayInfoDto } from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { apiFetch } from '../api';

export function usePublicDays() {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: [slug, 'public-days'],
    queryFn: () => apiFetch<DayInfoDto[]>(slug, '/public/days'),
  });
}

export function usePublicAvailability(date: string) {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: [slug, 'public-availability', date],
    queryFn: () => apiFetch<AvailabilityDto>(slug, `/public/availability?date=${date}`),
    enabled: Boolean(date),
  });
}
