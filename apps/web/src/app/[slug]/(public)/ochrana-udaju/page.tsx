'use client';

import { Card, PageHeader, Spinner } from '@/components/ui';
import { useMeta } from '@/lib/queries/meta';

export default function PrivacyPage() {
  const meta = useMeta();
  if (!meta.data) {
    return (
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Ochrana osobních údajů" />
      <Card>
        <div className="space-y-3 text-base text-neutral-800">
          <p>
            Správcem osobních údajů je {meta.data.tenant.name}, {meta.data.tenant.address}. Kontaktovat nás
            můžete na {meta.data.tenant.contactPhone}.
          </p>
          <p>
            Osobní údaje (jméno, telefon, e-mail) zpracováváme za účelem vyřízení rezervace a jejího výdeje.
            Právním základem je plnění smlouvy o rezervaci.
          </p>
          <p>
            Údaje uchováváme po dobu 24 měsíců od poslední rezervace, poté je vymažeme. Máte právo na přístup
            ke svým údajům, jejich opravu a výmaz a právo vznést námitku proti zpracování.
          </p>
          <p>Údaje nepředáváme třetím stranám k marketingu. Tento text je součástí demo provozu.</p>
        </div>
      </Card>
    </div>
  );
}
