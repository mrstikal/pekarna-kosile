'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useParams, usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Dialog } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import { useMe } from '@/lib/queries/auth';
import { useMeta } from '@/lib/queries/meta';

interface DemoStatus {
  running: boolean;
  lastFinishedAt: string | null;
  lastError: string | null;
  resetId: string | null;
}

export function DemoBanner() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const pathname = usePathname();
  const meta = useMeta();
  const me = useMe();
  const [running, setRunning] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const startedResetId = useRef<string | null>(null);
  const observedResetId = useRef<string | null>(null);
  const storedResetId = useRef<string | null>(null);
  const redirected = useRef(false);
  const storageKey = `demo-reset:${slug}`;

  useEffect(() => {
    storedResetId.current = window.sessionStorage.getItem(storageKey);
  }, [storageKey]);

  const start = useMutation({
    mutationFn: () => apiFetch<{ resetId: string }>(slug, '/demo/reset', { method: 'POST' }),
    onSuccess: (data) => {
      startedResetId.current = data.resetId;
      redirected.current = false;
      setRunning(true);
      setConfirmOpen(false);
    },
  });

  const demoMode = Boolean(meta.data?.demoMode);
  const status = useQuery({
    queryKey: [slug, 'demo-reset-status'],
    queryFn: () => apiFetch<DemoStatus>(slug, '/demo/reset-status'),
    enabled: demoMode,
    refetchInterval: (query) =>
      query.state.data?.running || running ? 5000 : 30000,
  });
  const isRunning = running || status.data?.running === true;

  useEffect(() => {
    if (!status.data?.running || !status.data.resetId) {
      return;
    }
    observedResetId.current = status.data.resetId;
    redirected.current = false;
    window.sessionStorage.setItem(storageKey, status.data.resetId);
  }, [status.data, storageKey]);

  useEffect(() => {
    if (!status.data || status.data.running || redirected.current) {
      return;
    }
    if (status.data.lastError) {
      startedResetId.current = null;
      observedResetId.current = null;
      storedResetId.current = null;
      window.sessionStorage.removeItem(storageKey);
      setRunning(false);
      return;
    }
    if (me.data?.role !== 'OWNER' || !pathname?.includes('/sprava')) {
      return;
    }
    const resetId = status.data.resetId;
    if (
      resetId !== null &&
      (resetId === startedResetId.current ||
        resetId === observedResetId.current ||
        resetId === storedResetId.current)
    ) {
      redirected.current = true;
      startedResetId.current = null;
      observedResetId.current = null;
      storedResetId.current = null;
      window.sessionStorage.removeItem(storageKey);
      setRunning(false);
      router.push(`/${slug}/prihlaseni`);
    }
  }, [me.data?.role, pathname, router, slug, status.data, storageKey]);

  if (!demoMode) {
    return null;
  }

  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-warn-600 bg-amber-50 px-4 py-2 text-base text-warn-600">
      <span>Demo – fiktivní data. Data se každou noc ve 2:00 obnovují.</span>
      {me.data?.role === 'OWNER' ? (
        isRunning ? (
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
