'use client';

import { Card, PageHeader } from '@/components/ui';
import { ROLE_LABELS_CS } from '@/components/layout/nav';
import type { Role } from '@/components/layout/nav';
import { useMe } from '@/lib/queries/auth';

const ROLE_SENTENCES: Record<Role, string> = {
  OWNER: 'Máte plný přístup k řízení pekárny.',
  STAFF: 'Máte přístup k prodeji, rezervacím a zákazníkům.',
  BAKER: 'Máte přístup k výrobě a kontrole úkolů.',
  CUSTOMER: 'Máte přístup ke svým rezervacím.',
};

export default function AdminHomePage() {
  const me = useMe();
  if (!me.data) {
    return null;
  }
  const role = me.data.role as Role;
  return (
    <div className="space-y-4">
      <PageHeader title={`Vítejte, ${me.data.displayName}`} />
      <Card>
        <p className="text-base text-neutral-700">
          {ROLE_SENTENCES[role] ?? 'Vítejte v aplikaci.'} Vaše role: {ROLE_LABELS_CS[role] ?? me.data.role}.
        </p>
      </Card>
    </div>
  );
}
