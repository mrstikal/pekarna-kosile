'use client';

import { useQuery } from '@tanstack/react-query';
import type { MetaDto } from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { apiFetch } from '../api';

export function metaQueryKey(slug: string) {
  return [slug, 'meta'] as const;
}

export function useMeta() {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: metaQueryKey(slug),
    queryFn: () => apiFetch<MetaDto>(slug, '/meta'),
    staleTime: 60_000,
  });
}
