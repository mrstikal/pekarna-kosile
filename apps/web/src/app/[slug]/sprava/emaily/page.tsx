'use client';

import type { EmailDto } from '@bakery/contracts';
import { formatDateShortCs, formatMinute, toBusinessMoment } from '@bakery/domain';
import { useState } from 'react';
import {
  Alert,
  Dialog,
  PageHeader,
  Table,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '@/components/ui';
import { RequireRole } from '@/components/auth/RequireRole';
import { useEmails } from '@/lib/queries/emails';

const KIND_LABELS: Record<string, string> = {
  reservationConfirmed: 'Potvrzení rezervace',
  reservationChanged: 'Změna rezervace',
  reservationCancelled: 'Zrušení rezervace',
  linkApproved: 'Spárování účtu',
  orderToSupplier: 'Objednávka dodavateli',
  orderReminder: 'Připomínka objednávky',
};

function EmailsContent() {
  const emails = useEmails();
  const [selected, setSelected] = useState<EmailDto | null>(null);

  return (
    <div className="space-y-4">
      <PageHeader title="Odeslané e-maily" />
      {emails.isError ? <Alert tone="bad">E-maily se nepodařilo načíst.</Alert> : null}

      <div className="overflow-x-auto rounded-lg border border-brand-100 bg-white">
        <Table>
          <THead>
            <TR>
              <TH>Čas</TH>
              <TH>Komu</TH>
              <TH>Předmět</TH>
              <TH>Druh</TH>
              <TH>Stav</TH>
            </TR>
          </THead>
          <TBody>
            {(emails.data ?? []).map((email) => {
              const moment = toBusinessMoment(new Date(email.createdAt));
              return (
                <TR
                  key={email.id}
                  className="cursor-pointer hover:bg-brand-50"
                  onClick={() => setSelected(email)}
                >
                  <TD className="whitespace-nowrap tabular-nums">
                    {formatDateShortCs(moment.date)} {formatMinute(moment.minute)}
                  </TD>
                  <TD>{email.to}</TD>
                  <TD>{email.subject}</TD>
                  <TD>{KIND_LABELS[email.kind] ?? email.kind}</TD>
                  <TD>{email.transport === 'outbox' ? 'Zachyceno (demo)' : 'Odesláno'}</TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
        {emails.data && emails.data.length === 0 ? (
          <p className="p-4 text-base text-neutral-600">Žádné e-maily.</p>
        ) : null}
      </div>

      <Dialog
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.subject ?? 'E-mail'}
      >
        <p className="text-sm text-neutral-600">Komu: {selected?.to}</p>
        <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap rounded-md bg-brand-50 p-3 text-base">
          {selected?.body}
        </pre>
      </Dialog>
    </div>
  );
}

export default function EmailsPage() {
  return (
    <RequireRole roles={['OWNER', 'STAFF']}>
      <EmailsContent />
    </RequireRole>
  );
}
