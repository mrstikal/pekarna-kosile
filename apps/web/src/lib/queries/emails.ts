'use client';

import { useQuery } from '@tanstack/react-query';
import type { EmailDto } from '@bakery/contracts';
import { useParams } from 'next/navigation';
import { apiFetch } from '../api';

export function emailsQueryKey(slug: string, limit: number) {
  return [slug, 'emails', limit] as const;
}

export function useEmails(limit = 50) {
  const { slug } = useParams<{ slug: string }>();
  return useQuery({
    queryKey: emailsQueryKey(slug, limit),
    queryFn: () => apiFetch<EmailDto[]>(slug, `/emails?limit=${limit}`),
  });
}
