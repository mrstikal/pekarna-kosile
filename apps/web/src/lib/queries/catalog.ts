'use client';

import { useQuery } from '@tanstack/react-query';
import type { PublicProductDto } from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { apiFetch } from '../api';

export function catalogQueryKey(slug: string) {
  return [slug, 'catalog'] as const;
}

export function usePublicCatalog() {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: catalogQueryKey(slug),
    queryFn: () => apiFetch<PublicProductDto[]>(slug, '/public/catalog'),
  });
}
