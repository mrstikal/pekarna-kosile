'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Dialog } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import { useMe } from '@/lib/queries/auth';
import { useMeta } from '@/lib/queries/meta';

interface DemoStatus {
  running: boolean;
  lastFinishedAt: string | null;
  lastError: string | null;
}

export function DemoBanner() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const meta = useMeta();
  const me = useMe();
  const [running, setRunning] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const started = useRef(false);

  const start = useMutation({
    mutationFn: () => apiFetch<{ resetId: string }>(slug, '/demo/reset', { method: 'POST' }),
    onSuccess: () => {
      started.current = true;
      setRunning(true);
      setConfirmOpen(false);
    },
  });

  const status = useQuery({
    queryKey: [slug, 'demo-reset-status'],
    queryFn: () => apiFetch<DemoStatus>(slug, '/demo/reset-status'),
    enabled: running,
    refetchInterval: running ? 5000 : false,
  });

  useEffect(() => {
    if (started.current && running && status.data && !status.data.running) {
      router.push(`/${slug}/prihlaseni`);
    }
  }, [router, running, slug, status.data]);

  if (!meta.data?.demoMode) {
    return null;
  }

  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-warn-600 bg-amber-50 px-4 py-2 text-base text-warn-600">
      <span>Demo – fiktivní data. Data se každou noc ve 2:00 obnovují.</span>
      {me.data?.role === 'OWNER' ? (
        running ? (
          <span className="font-medium">Demo se obnovuje…</span>
        ) : (
          <Button variant="secondary" onClick={() => setConfirmOpen(true)}>
            Obnovit demo
          </Button>
        )
      ) : null}
      {status.data?.lastError ? <Alert tone="bad">{status.data.lastError}</Alert> : null}

      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)} title="Obnovit demo">
        <p className="text-base">
          Všechna data se přegenerují a všichni budou odhlášeni. Trvá to několik minut.
        </p>
        <div className="mt-4 flex gap-2">
          <Button onClick={() => start.mutate()} loading={start.isPending}>
            Obnovit demo
          </Button>
          <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
            Zpět
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
