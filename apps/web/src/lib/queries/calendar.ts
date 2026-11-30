'use client';

import { useQuery } from '@tanstack/react-query';
import type { DayInfoDto } from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { apiFetch } from '../api';

export function calendarQueryKey(slug: string, from: string, to: string) {
  return [slug, 'calendar', from, to] as const;
}

export function useCalendar(from: string, to: string, enabled = true) {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: calendarQueryKey(slug, from, to),
    queryFn: () => apiFetch<DayInfoDto[]>(slug, `/calendar?from=${from}&to=${to}`),
    enabled,
  });
}
