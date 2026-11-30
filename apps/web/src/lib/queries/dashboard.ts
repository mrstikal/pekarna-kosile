'use client';

import { useQuery } from '@tanstack/react-query';
import type { DashboardDto } from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { apiFetch } from '../api';

export function dashboardQueryKey(slug: string) {
  return [slug, 'dashboard'] as const;
}

export function useDashboard(enabled = true) {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: dashboardQueryKey(slug),
    queryFn: () => apiFetch<DashboardDto>(slug, '/dashboard'),
    enabled,
  });
}
