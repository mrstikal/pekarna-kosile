'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function CatalogIndexPage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();

  useEffect(() => {
    router.replace(`/${slug}/sprava/katalog/suroviny`);
  }, [router, slug]);

  return null;
}
