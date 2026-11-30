'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Alert, PageHeader } from '@/components/ui';
import { AlertsCard } from '@/components/dashboard/AlertsCard';
import { ChannelsChart } from '@/components/dashboard/ChannelsChart';
import { LowStockCard } from '@/components/dashboard/LowStockCard';
import { OrderCard } from '@/components/dashboard/OrderCard';
import { PricingCard } from '@/components/dashboard/PricingCard';
import { TodayCard } from '@/components/dashboard/TodayCard';
import { TomorrowCard } from '@/components/dashboard/TomorrowCard';
import { useMe } from '@/lib/queries/auth';
import { useDashboard } from '@/lib/queries/dashboard';

export default function AdminHomePage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const me = useMe();
  const dashboard = useDashboard(me.data?.role === 'OWNER');

  useEffect(() => {
    if (me.data?.role === 'STAFF') {
      router.replace(`/${slug}/sprava/vydej`);
    }
    if (me.data?.role === 'BAKER') {
      router.replace(`/${slug}/sprava/vyroba`);
    }
  }, [me.data, router, slug]);

  if (!me.data || me.data.role === 'STAFF' || me.data.role === 'BAKER') {
    return null;
  }

  if (dashboard.isError) {
    return <Alert tone="bad">Přehled se nepodařilo načíst.</Alert>;
  }

  const data = dashboard.data;
  if (!data) {
    return null;
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Přehled" />
      <div className="grid gap-4 md:grid-cols-2">
        <TodayCard today={data.today} slug={slug} />
        <TomorrowCard tomorrow={data.tomorrow} slug={slug} />
        <OrderCard order={data.order} slug={slug} />
        <LowStockCard items={data.lowStock} slug={slug} />
        <PricingCard pricing={data.pricing} slug={slug} />
        <AlertsCard alerts={data.alerts} slug={slug} />
      </div>
      <ChannelsChart channels={data.channels} />
    </div>
  );
}
