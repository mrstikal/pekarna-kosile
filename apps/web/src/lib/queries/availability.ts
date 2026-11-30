'use client';

import { useQuery } from '@tanstack/react-query';
import type { AvailabilityDto } from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { apiFetch } from '../api';

export function availabilityQueryKey(slug: string, date: string) {
  return [slug, 'availability', date] as const;
}

export function useAvailability(date: string, enabled = true) {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: availabilityQueryKey(slug, date),
    queryFn: () => apiFetch<AvailabilityDto>(slug, `/availability?date=${date}`),
    enabled,
  });
}
