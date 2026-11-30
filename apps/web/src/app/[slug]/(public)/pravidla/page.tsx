'use client';

import { formatMinute } from '@bakery/domain';
import { Alert, Card, PageHeader, Spinner } from '@/components/ui';
import { useMeta } from '@/lib/queries/meta';

export default function RulesPage() {
  const meta = useMeta();
  if (!meta.data) {
    return (
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    );
  }
  const settings = meta.data.settings;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Pravidla rezervací" />
      <Card>
        <ul className="list-disc space-y-2 pl-5 text-base text-neutral-800">
          <li>
            Rezervace na další den, které navýší výrobu, přijímáme do{' '}
            {formatMinute(settings.planCutoffMinute)} předchozího dne.
          </li>
          <li>Po uzávěrce můžete rezervovat jen to, co máme naplánováno navíc.</li>
          <li>
            Na dnešek lze online rezervovat nejpozději {settings.sameDayLeadMinutes} minut před začátkem
            výdejního okna.
          </li>
          <li>
            Rezervace přijímáme nejvýše {settings.horizonDays} dní dopředu (sezónní výrobky{' '}
            {settings.seasonalHorizonDays} dní).
          </li>
          <li>
            Online lze objednat nejvýše {settings.onlineMaxLineQty} ks jednoho výrobku a{' '}
            {settings.onlineMaxTotalQty} ks celkem.
          </li>
          <li>Platí se při výdeji.</li>
          <li>
            Nevyzvednutou rezervaci uvolníme do prodeje {settings.noShowGraceMinutes} minut po konci
            výdejního okna. Po {settings.noShowBlockThreshold} nevyzvednutých rezervacích za{' '}
            {settings.noShowWindowDays} dní pozastavíme online rezervace.
          </li>
        </ul>
      </Card>
      <Alert tone="info">Rezervace je závazná. Pokud nemůžete přijít, rezervaci prosím zrušte.</Alert>
    </div>
  );
}
